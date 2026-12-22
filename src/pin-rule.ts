export const pinLength = 4
export function validPin(value: string) {
  return value.length === pinLength && /^\d+$/.test(value)
}
