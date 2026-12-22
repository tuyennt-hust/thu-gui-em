import { pinLength, validPin } from './pin-rule.ts'

export type Phase = 'closed' | 'typing' | 'checking' | 'wrong' | 'ready' | 'unavailable'

export function entry(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0,pinLength)
  return { digits, complete: validPin(digits) }
}

export async function validate(digits: string, signal: AbortSignal): Promise<Phase> {
  if (!import.meta.env.DEV) return 'unavailable'
  try {
    const result = await fetch(import.meta.env.BASE_URL + 'check', {method:'POST',body:digits,signal})
    return result.status === 204 ? 'ready' : result.status === 403 ? 'wrong' : 'unavailable'
  } catch { return 'unavailable' }
}
