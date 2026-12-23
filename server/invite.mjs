import {mkdir,writeFile} from 'node:fs/promises'
import {digest,randomId} from './auth.mjs'

export async function generate(origin,dir='private'){
  const url=new URL(origin)
  if(origin!==url.origin||url.protocol!=='https:')throw Error('Expected HTTPS origin')
  const id=randomId()
  await mkdir(dir,{recursive:true,mode:0o700})
  await writeFile(dir+'/invitation.txt',origin+'/thu-gui-em/#invite='+id+'\n',{mode:0o600})
  await writeFile(dir+'/invite-digest.env','INVITE_SHA256='+digest(id)+'\n',{mode:0o600})
}
if(import.meta.main){
  try{
    await generate(process.env.LETTER_ORIGIN)
    console.log('Saved private invitation and digest. Replace the server digest and restart all instances to activate.')
  }catch{
    console.error('Cannot write invitation. Check LETTER_ORIGIN and the private directory.')
    process.exitCode=1
  }
}
