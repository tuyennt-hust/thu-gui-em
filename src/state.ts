import { pinLength, validPin } from './pin-rule.ts'
import { useLetter } from './pages'

export type Phase = 'closed' | 'typing' | 'checking' | 'wrong' | 'ready' | 'unavailable'

export function entry(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0,pinLength)
  return { digits, complete: validPin(digits) }
}

export async function validate(digits: string, signal: AbortSignal): Promise<Phase> {
  if (!import.meta.env.DEV) return 'unavailable'
  try {
    const result = await fetch(import.meta.env.BASE_URL + 'check', {method:'POST',body:digits,signal})
    if(result.status!==204&&result.status!==200)return result.status===403?'wrong':'unavailable'
    const data=result.status===200?await result.json().catch(()=>null):null
    if(signal.aborted)return 'unavailable'
    useLetter(data)
    return 'ready'
  } catch { return 'unavailable' }
}
