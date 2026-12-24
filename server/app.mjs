import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {authentication} from './auth.mjs'

export const base='/thu-gui-em/'
const types={js:'text/javascript',css:'text/css',mp3:'audio/mpeg',wav:'audio/wav',ttf:'font/ttf'}
const sourcePolicy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

export function privateFiles(dir,desk){
  if(!dir||!desk)throw Error('Missing mounts')
  return {
    desk:()=>readFile(desk),
    async letter(){
      const [pages,forms]=await Promise.all(['letter.json','letterforms.json'].map(async name=>
        JSON.parse(await readFile(join(dir,name),'utf8'))))
      if(!Array.isArray(pages)||!pages.length||!forms?.stems||!forms.accents)throw Error('Invalid data')
      return {pages,forms}
    }
  }
}

async function input(req){
  if(req.headers['content-type']!=='text/plain')return null
  const chunks=[]
  let length=0
  for await(const chunk of req){
    length+=chunk.length
    if(length>128)return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function application({env,store,files,dist='dist',ingress=direct}){
  const origin=env.LETTER_ORIGIN
  const url=new URL(origin)
  if(!files||origin!==url.origin||url.protocol!=='https:')throw Error('Invalid origin')
  const auth=authentication(env,store)
  return async(req,res)=>{
    const deny=()=>res.writeHead(403).end()
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Content-Security-Policy',sourcePolicy)
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Strict-Transport-Security','max-age=31536000')
    try{
      if(req.headers.host!==url.host)return deny()
      const connection=ingress(req)
      if(!connection)return deny()
      const {route,address}=connection
      const session={
        cookies:req.headers.cookie,address,
        issue:value=>res.setHeader('Set-Cookie',value)
      }
      if(req.method==='POST'){
        if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin')return deny()
        const body=await input(req)
        if(body===null)return deny()
        if(route==='api/invite'&&await auth.exchange(session,body))return res.writeHead(204).end()
        if(route==='api/unlock'&&await auth.unlock(session,body))return res.writeHead(204).end()
        if(route==='api/letter'&&await auth.consume(session)){
          const content=JSON.stringify(await files.letter())
          return res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(content)
        }
        return deny()
      }
      if(req.method!=='GET')return deny()
      if(route==='desk.webp'){
        if(!await auth.admitted(session))return deny()
        const image=await files.desk()
        return res.writeHead(200,{'Content-Type':'image/webp'}).end(image)
      }
      if(route===''){
        const html=await readFile(join(dist,'index.html'),'utf8')
        return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
          .end(html.replace('<head>','<head><meta name="letter-runtime" content="secure">'))
      }
      if(!/^(assets|audio|fonts)\/[A-Za-z0-9_-]+\.(js|css|mp3|wav|ttf)$/.test(route))return deny()
      const data=await readFile(join(dist,route))
      res.writeHead(200,{'Content-Type':types[route.split('.').at(-1)],'Cache-Control':'public, max-age=3600'}).end(data)
    }catch{
      if(!res.headersSent)res.writeHead(503)
      res.end()
    }
  }
}

function direct(req){
  if(req.socket.encrypted&&req.url.startsWith(base))
    return {route:req.url.slice(base.length),address:req.socket.remoteAddress}
}
