import {mkdir,writeFile} from 'node:fs/promises'
import {randomId} from './auth.mjs'

if(import.meta.main){
  try{
    await mkdir('private',{recursive:true,mode:0o700})
    await writeFile('private/cloud-keys.env',
      'ASSET_KEY='+randomId()+'\nSESSION_KEY='+randomId()+'\n',{flag:'wx',mode:0o600})
    console.log('Keys created in the private directory.')
  }catch{
    console.error('Cannot create keys. Existing files will not be overwritten.')
    process.exitCode=1
  }
}
