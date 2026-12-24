import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {Readable} from 'node:stream'
import {randomInt} from 'node:crypto'
import {platform} from '../server/vercel.mjs'
import {randomId,digest} from '../server/auth.mjs'
import {transfer} from '../server/publish-assets.mjs'
import {localStore} from './local-store.mjs'
import {redisStore} from '../server/redis.mjs'

const origin='https://example.test'
const token=randomId()
const pin=String(randomInt(1000)).padStart(4,'0')
const env={VERCEL:'1',VERCEL_ENV:'production',VERCEL_REGION:'test',LETTER_ORIGIN:origin,
  LETTER_PIN:pin,INVITE_SHA256:digest(token),SESSION_KEY:randomId(),ASSET_KEY:randomId()}
const config=JSON.parse(readFileSync('vercel.json'))
const jar=new Map()
async function call(store,route,body='',headers={},method='POST'){
  const req=Readable.from([Buffer.from(body)])
  req.headers={host:'example.test',origin,'sec-fetch-site':'same-origin','content-type':'text/plain',
    'x-forwarded-for':'192.0.2.1','x-forwarded-proto':'https',
    cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...headers}
  req.method=method
  req.url='/api/test'
  req.socket={encrypted:false}
  const res={headers:{},setHeader(k,v){this.headers[k]=v},
    writeHead(status){this.status=status;return this},end(body){this.body=body}}
  await platform(route,env,store)(req,res)
  assert(res.headers['Cache-Control'].includes('no-store'))
  assert(res.headers['Content-Security-Policy'])
  for(const line of [res.headers['Set-Cookie']??[]].flat()){
    assert(line.includes('HttpOnly; Secure; SameSite=Strict'))
    const [k,v]=line.split(';')[0].split('=')
    jar.set(k,v)
  }
  if(res.status>=400)assert(res.body===undefined)
  return res
}

test('strict production ingress, encrypted delivery, expiry and shared lockout',async t=>{
  let now=0
  const store=localStore(':memory:',()=>now)
  t.after(()=>store.close())
  for(const k of Object.keys(env))assert.throws(()=>platform('api/invite',{...env,[k]:undefined},store))
  assert.throws(()=>platform('api/invite',{...env,VERCEL_ENV:'preview'},store))
  for(const headers of [{host:'bad.test','x-forwarded-host':'example.test'},{origin:'https://bad.test'},
    {'x-forwarded-proto':'http'},{'x-forwarded-for':'192.0.2.2, 192.0.2.3'},{'sec-fetch-site':'cross-site'}])
    assert.equal((await call(store,'api/invite',token,headers)).status,403)
  const desk=()=>call(store,'desk.webp','',{},'GET')
  const letter=()=>call(store,'api/letter')
  const unlock=()=>call(store,'api/unlock',pin)
  assert.equal((await desk()).status,403)
  assert.equal((await letter()).status,403)
  assert.equal((await call(store,'api/invite',token)).status,204)
  assert.equal((await desk()).status,503)
  const marker=randomId()
  const image=Buffer.from('RIFF0000WEBP'+marker)
  const data={pages:Array.from({length:10},()=>({signature:marker,paragraphs:['test']})),forms:{stems:{},accents:{}}}
  const names=[]
  store.publish=(name,value)=>{
    assert(!value.includes(marker)&&!Buffer.from(value,'base64').includes(marker))
    names.push(name)
    store.put(name,value,86400)
  }
  await transfer({desk:()=>image,letter:()=>data},store,env.ASSET_KEY)
  assert((await desk()).body.equals(image))
  for(let i=0;i<5;i++)await call(store,'api/unlock','1'+pin.slice(1))
  assert.equal((await unlock()).status,403)
  now+=901000
  assert.equal((await unlock()).status,204)
  now+=121000
  assert.equal((await letter()).status,403)
  await unlock()
  const result=await Promise.all([letter(),letter()])
  assert.deepEqual(result.map(x=>x.status).sort(),[200,403])
  assert(JSON.parse(result.find(x=>x.status===200).body).pages[9].signature===marker)
  store.put(names[0],store.get(names[1]),600)
  assert.equal((await desk()).status,503)
  now+=86400000
  assert.equal((await unlock()).status,403)
})

test('cloud artifact, static licenses, production routes and disabled Git deployments',async()=>{
  assert.equal(config.git.deploymentEnabled,false)
  const files=readdirSync('cloud-output',{recursive:true}).map(f=>f.replaceAll('\\','/'))
  assert(files.includes('thu-gui-em/fonts/OFL-GreatVibes.txt'))
  assert(files.every(f=>!/(private|\.json|\.env|\.map|\.webp|\.pin|\.key|letterforms)/i.test(f)))
  assert(readFileSync('cloud-output/thu-gui-em/index.html','utf8').includes('letter-runtime'))
  assert.equal(config.rewrites.length,4)
  for(const {source,destination} of config.rewrites){
    const file='.'+destination+'.js'
    assert(readFileSync(file,'utf8').includes("endpoint('"+source.slice('/thu-gui-em/'.length)+"')"))
    const handler=(await import('.'+file)).default
    const res={writeHead(s){this.status=s;return this},end(){}}
    await handler({},res)
    assert.equal(res.status,503)
  }
})
test('REST adapter uses write-once encrypted storage and scripted admission reads',async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    calls.push(JSON.parse(opts.body))
    return Response.json({result:['OK','1',null][calls.length-1]})
  })
  const store=redisStore({UPSTASH_REDIS_REST_URL:'https://test.upstash.io',UPSTASH_REDIS_REST_TOKEN:randomId()})
  await store.publish('assets:test','ciphertext')
  assert.equal(await store.get('invite:test'),'1')
  await assert.rejects(store.publish('assets:test','ciphertext'))
  assert.deepEqual(calls[0],['SET','assets:test','ciphertext','NX'])
  assert.equal(calls[1][0],'EVAL')
})
