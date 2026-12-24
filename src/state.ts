import { pinLength, validPin } from './pin-rule.mjs'
import { useLetter } from './pages'
import { installForms } from './ink'

export type Phase = 'closed' | 'typing' | 'checking' | 'wrong' | 'ready' | 'unavailable'

export function entry(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0,pinLength)
  return { digits, complete: validPin(digits) }
}

const secure=location.protocol==='https:'&&!!document.querySelector('meta[name="letter-runtime"]')
export const canUnlock=import.meta.env.DEV||secure

function post(route:string,body:string,signal?:AbortSignal){
  return fetch(import.meta.env.BASE_URL+route,{
    method:'POST',headers:{'Content-Type':'text/plain'},body,cache:'no-store',
    credentials:'same-origin',mode:'same-origin',redirect:'error',signal
  })
}

export async function prepareDesk(){
  if(!secure||!location.hash)return true
  if(!location.hash.startsWith('#invite='))return false
  try{
    const result=await post('api/invite',location.hash.slice(8),AbortSignal.timeout(12000))
    if(result.status!==204)return false
    history.replaceState(null,'',location.pathname)
    return true
  }catch{return false}
}

export async function validate(digits: string, signal: AbortSignal): Promise<Phase> {
  if(!canUnlock||!validPin(digits))return 'unavailable'
  try {
    let result=await post(secure?'api/unlock':'check',digits,signal)
    if(result.status===403)return 'wrong'
    if(secure&&result.status===204)result=await post('api/letter','',signal)
    if(result.status!==200)return 'unavailable'
    const data=await result.json()
    if(signal.aborted)return 'unavailable'
    if(secure&&(!data.forms?.stems||!data.forms.accents))return 'unavailable'
    if(!useLetter(data.pages)&&secure)return 'unavailable'
    installForms(data.forms)
    return 'ready'
  } catch { return 'unavailable' }
}
