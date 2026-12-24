// @ts-check
export const pinLength = 4
/** @param {string} value */
export function validPin(value) {
  return value.length === pinLength && /^\d+$/.test(value)
}
