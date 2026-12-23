import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {randomInt} from 'node:crypto'
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {application,base} from '../server/app.mjs'
import {randomId,digest} from '../server/auth.mjs'
import {generate} from '../server/invite.mjs'
import {redisStore} from '../server/redis.mjs'
import {localStore} from './local-store.mjs'

const token=randomId()
const pin=String(randomInt(1000)).padStart(4,'0')
const wrong='1'+pin.slice(1)
const origin='https://example.test'
const env={LETTER_ORIGIN:origin,LETTER_PIN:pin,INVITE_SHA256:digest(token),SESSION_KEY:randomId()}
const data={pages:[{paragraphs:['sample only']},{paragraphs:['test only']}],forms:{stems:{},accents:{}}}
const files={desk:()=>Buffer.from('sample'),letter:()=>data}

test('Redis REST transport, atomic commands and failed replies',async t=>{
  const url='https://test.upstash.io'
  const secret=randomId()
  const store=redisStore({UPSTASH_REDIS_REST_URL:url,UPSTASH_REDIS_REST_TOKEN:secret})
  const requests=[]
  const results=[1,0,'OK','1','bound',null]
  t.mock.method(globalThis,'fetch',async(endpoint,options)=>{
    assert(endpoint===url&&options.method==='POST'&&options.redirect==='error')
    assert(options.headers.Authorization==='Bearer '+secret)
    const args=JSON.parse(options.body)
    assert(args.every(x=>typeof x==='string'))
    requests.push(args)
    return Response.json(results.length?{result:results.shift()}:{error:'offline'})
  })
  assert(await store.allow('scope',false,5,12))
  assert(!await store.allow('scope',true,5,12))
  await store.put('key','1',120)
  assert.equal(await store.get('key'),'1')
  assert.equal(await store.take('grant'),'bound')
  assert.equal(await store.take('grant'),null)
  await assert.rejects(store.get('key'),/Storage unavailable/)
  assert.deepEqual(requests.map(a=>a[0]),['EVAL','EVAL','SET','GET','GETDEL','GETDEL','GET'])
  assert.deepEqual(requests[0].slice(2),['2','letter:{scope}:short','letter:{scope}:daily','5','12','0'])
  assert.deepEqual(requests[2].slice(1),['key','1','EX','120'])
})

function client(store,config=env){
  const app=application({store,env:config,files})
  const jar=new Map()
  async function call(route,body='',options={}){
    const req=Readable.from([Buffer.from(body)])
    req.socket={encrypted:true,remoteAddress:'127.0.0.1'}
    req.headers={host:'example.test',origin,'sec-fetch-site':'same-origin','content-type':'text/plain',
      cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...options.headers}
    req.method=options.method||'POST'
    req.url=base+route
    const reply={headersSent:false,headers:{},
      setHeader(k,v){this.headers[k]=v},
      writeHead(status){this.status=status;this.headersSent=true;return this},
      end(value){this.body=value}
    }
    await app(req,reply)
    for(const c of [reply.headers['Set-Cookie']??[]].flat()){
      assert(c.includes('Secure')&&c.includes('HttpOnly')&&c.includes('SameSite=Strict')&&c.startsWith('__Host-'))
      const [k,v]=c.split(';')[0].split('=')
      jar.set(k,v)
    }
    assert(reply.headers['Cache-Control'].includes('no-store'))
    if(reply.status>=400)assert(reply.body===undefined)
    return reply
  }
  return {call,jar}
}

test('invitation plus leading-zero PIN, one-time delivery, replay and rotation',async()=>{
  const store=localStore()
  const {call,jar}=client(store)
  const status=async(...args)=>(await call(...args)).status
  assert.equal(await status('api/unlock',pin),403)
  assert.equal(await status('api/invite'),403)
  assert.equal(await status('api/invite',randomId()),403)
  assert.equal(await status('api/invite',token,{headers:{origin:'https://other.test'}}),403)
  assert.equal(await status('api/invite',token),204)
  assert.equal(await status('api/letter'),403)
  assert.equal(await status('api/unlock',wrong),403)
  assert.equal(await status('api/unlock',pin),204)
  const results=await Promise.all([call('api/letter'),call('api/letter')])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,403])
  assert.deepEqual(JSON.parse(results.find(r=>r.status===200).body),data)
  assert.equal(await status('api/unlock',pin),204)
  const rotated=client(store,{...env,INVITE_SHA256:digest(randomId())})
  for(const [k,v] of jar)rotated.jar.set(k,v)
  assert.equal((await rotated.call('api/letter')).status,403)
  assert.equal((await rotated.call('api/invite',token)).status,403)
  store.close()
})

test('server-side expiry, shared failures, cooldown and daily limit',async()=>{
  let time=0
  const store=localStore(':memory:',()=>time)
  const a=client(store),b=client(store)
  for(const c of [a,b])await c.call('api/invite',token)
  await a.call('api/unlock',pin)
  time+=121000
  assert.equal((await a.call('api/letter')).status,403)
  for(const count of [5,5,2]){
    for(let i=0;i<count;i++)await a.call('api/unlock',wrong)
    assert.equal((await b.call('api/unlock',pin)).status,403)
    time+=901000
  }
  assert.equal((await b.call('api/unlock',pin)).status,403)
  time+=86400000
  assert.equal((await b.call('api/unlock',pin)).status,403)
  await b.call('api/invite',token)
  assert.equal((await b.call('api/unlock',pin)).status,204)
  store.close()
})

test('missing credentials, storage outage, static path denial and public build',async()=>{
  const store=localStore()
  for(const key of Object.keys(env))assert.throws(()=>client(store,{...env,[key]:undefined}))
  assert.throws(()=>redisStore({}))
  const broken=client({allow(){throw Error('offline')}})
  assert.equal((await broken.call('api/invite',token)).status,503)
  const {call}=client(store)
  for(const path of ['desk.webp','letterforms','private/letter.json','private/letterforms.json','.env','api/letter','assets/app.js.map']){
    assert.equal((await call(path,'',{method:'GET'})).status,403)
  }
  for(const path of readdirSync('dist',{recursive:true})){
    assert(!/private|letterforms|\.map$|\.json$|\.pin$|\.webp$/.test(path))
    if(/\.(html|css|js)$/.test(path)){
      const source=readFileSync(join('dist',path),'utf8')
      assert(!/INVITE_SHA256|LETTER_PIN|SESSION_KEY|REDIS_REST_TOKEN/.test(source))
    }
  }
  store.close()
})

test('private link generation and persistent local counters across restarts',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'letter-test-'))
  try{
    await generate(origin,dir)
    const first=readFileSync(join(dir,'invitation.txt'),'utf8')
    await generate(origin,dir)
    const second=readFileSync(join(dir,'invitation.txt'),'utf8')
    assert(first!==second&&second.startsWith(origin+base+'#invite='))
    assert(readFileSync(join(dir,'invite-digest.env'),'utf8').includes(digest(second.trim().split('=')[1])))
    const path=join(dir,'test.db')
    const a=localStore(path)
    a.allow('a',false,1,2)
    a.close()
    const b=localStore(path)
    assert(!b.allow('a',true,1,2))
    b.close()
  }finally{
    for(const file of ['invitation.txt','invite-digest.env','test.db']){
      const path=join(dir,file)
      if(existsSync(path))unlinkSync(path)
    }
    rmdirSync(dir)
  }
})
