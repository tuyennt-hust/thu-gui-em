import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {digest} from './auth.mjs'

export function assets(secret,store){
  if(typeof secret!=='string'||!/^[a-zA-Z0-9_-]{43}$/.test(secret))throw Error('Missing asset key')
  const key=Buffer.from(secret,'base64url')
  const id=name=>'assets:'+digest(secret)+':'+name
  async function read(name){
    const encoded=await store.get(id(name))
    if(!encoded||encoded.length>2000000)throw Error('Missing asset')
    const raw=Buffer.from(encoded,'base64')
    const cipher=createDecipheriv('aes-256-gcm',key,raw.subarray(0,12))
    cipher.setAAD(Buffer.from(name))
    cipher.setAuthTag(raw.subarray(12,28))
    return Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()])
  }
  return {
    desk:()=>read('desk'),
    letter:async()=>JSON.parse((await read('letter')).toString('utf8')),
    seal(name,data){
      const iv=randomBytes(12)
      const cipher=createCipheriv('aes-256-gcm',key,iv)
      cipher.setAAD(Buffer.from(name))
      const encrypted=Buffer.concat([cipher.update(data),cipher.final()])
      return [id(name),Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64')]
    }
  }
}
