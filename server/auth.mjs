import {createHash,randomBytes,timingSafeEqual,createHmac} from 'node:crypto'
import {validPin} from '../src/pin-rule.ts'

export const randomId=()=>randomBytes(32).toString('base64url')
export const digest=value=>createHash('sha256').update(value).digest('hex')
const validId=s=>typeof s==='string' && /^[A-Za-z0-9_-]{43}$/.test(s)
const equal=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))
const invite='__Host-letter-invite'
const session='__Host-letter-session'
const cookie=(name,id,ttl)=>name+'='+id+'; Max-Age='+ttl+'; Path=/; HttpOnly; Secure; SameSite=Strict'

function readCookie(req,name){
  const pair=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))
  return pair?.slice(name.length+1)
}

export function authentication(env,store){
  const {LETTER_PIN:pin,INVITE_SHA256:hash,SESSION_KEY:key}=env
  if(typeof pin!=='string'||!validPin(pin)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||!validId(key)||!store)
    throw Error('Missing authentication configuration')
  // Rotating any credential invalidates issued grants.
  const opaque=value=>createHmac('sha256',key).update(hash+':'+pin+':'+value).digest('hex')
  const namespace=opaque('attempts')
  const inviteKey=id=>'invite:'+opaque(id)
  const sessionKey=id=>'session:'+opaque(id)
  async function admitted(req){
    const id=readCookie(req,invite)
    if(validId(id)&&await store.get(inviteKey(id))==='1')return id
  }
  return {
    admitted,
    async exchange(req,res,token){
      const valid=validId(token)&&equal(digest(token),hash)
      const source=opaque('exchange:'+req.socket.remoteAddress)
      if(!await store.allow(source,valid,30,200)||!valid)return false
      const id=randomId()
      await store.put(inviteKey(id),'1',86400)
      res.setHeader('Set-Cookie',[cookie(invite,id,86400),cookie(session,'',0)])
      return true
    },
    async unlock(req,res,entered){
      const id=await admitted(req)
      if(!id)return false
      const valid=validPin(entered)&&equal(entered,pin)
      if(!await store.allow(namespace,valid,5,12)||!valid)return false
      const sid=randomId()
      await store.put(sessionKey(sid),opaque('bind:'+id),120)
      res.setHeader('Set-Cookie',cookie(session,sid,120))
      return true
    },
    async consume(req,res){
      const sid=readCookie(req,session)
      if(!validId(sid))return false
      const id=await admitted(req)
      if(!id)return false
      res.setHeader('Set-Cookie',cookie(session,'',0))
      // Consume exactly once even if several functions race.
      return await store.take(sessionKey(sid))===opaque('bind:'+id)
    }
  }
}
