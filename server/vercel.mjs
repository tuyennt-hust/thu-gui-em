import {isIP} from 'node:net'
import {application} from './app.mjs'
import {assets} from './assets.mjs'
import {redisStore} from './redis.mjs'

// Only invoked by fixed production functions behind Vercel's mandatory TLS edge.
// The dedicated server never selects this ingress from a request header.
export function platform(route,env,store=redisStore(env)){
  if(env.VERCEL!=='1'||env.VERCEL_ENV!=='production'||!env.VERCEL_REGION||
     !env.ASSET_KEY||env.ASSET_KEY===env.SESSION_KEY)throw Error('Invalid platform configuration')
  return application({env,store,files:assets(env.ASSET_KEY,store),ingress(req){
    const address=req.headers['x-forwarded-for']
    if(req.headers['x-forwarded-proto']!=='https'||!isIP(address)||req.url.includes('?'))return
    return {route,address}
  }})
}

export function endpoint(route){
  return async(req,res)=>{
    try{
      await platform(route,process.env)(req,res)
    }catch{
      if(!res.headersSent)res.writeHead(503,{'Cache-Control':'private, no-store'})
      res.end()
    }
  }
}
