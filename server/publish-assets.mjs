import {assets} from './assets.mjs'
import {privateFiles} from './app.mjs'
import {redisStore} from './redis.mjs'

export async function transfer(files,store,key){
  const {seal}=assets(key,store)
  const desk=await files.desk()
  const data=await files.letter()
  if(data.pages.length!==10||!data.pages[9].signature||
     desk.toString('ascii',8,12)!=='WEBP')throw Error('Invalid input')
  const pairs=[seal('desk',desk),seal('letter',JSON.stringify(data))]
  if(pairs.some(([,value])=>value.length>2000000))throw Error('Asset too large')
  for(const [name,value] of pairs)await store.publish(name,value)
}

if(import.meta.main){
  try{
    if(process.argv[2]!=='--confirm-private-transfer')throw Error()
    await transfer(privateFiles('private','.reference/desk.webp'),redisStore(process.env),process.env.ASSET_KEY)
    console.log('Encrypted assets stored. Verify through the reader before sharing.')
  }catch{
    console.error('Transfer incomplete. Check configuration and existing asset keys before retrying.')
    process.exitCode=1
  }
}
