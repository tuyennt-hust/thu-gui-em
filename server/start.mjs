import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import {application,privateFiles} from './app.mjs'
import {redisStore} from './redis.mjs'

try{
  const env=process.env
  const handler=application({env,store:redisStore(env),files:privateFiles(env.LETTER_DIR,env.DESK_FILE)})
  const server=createServer({
    key:readFileSync(env.TLS_KEY_FILE),cert:readFileSync(env.TLS_CERT_FILE),
    minVersion:'TLSv1.2',headersTimeout:10000,requestTimeout:15000
  },handler)
  server.on('error',()=>{console.error('HTTPS listener unavailable');process.exitCode=1})
  server.listen(Number(env.PORT||8443),env.BIND_HOST||'127.0.0.1')
}catch{
  console.error('Private reader unavailable. Check server configuration.')
  process.exitCode=1
}
