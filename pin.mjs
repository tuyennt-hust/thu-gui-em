import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { emitKeypressEvents } from 'node:readline'
import { pinLength, validPin } from './src/pin-rule.mjs'
const file = 'private/test.pin'
if (existsSync(file) && process.argv[2] !== 'reset') process.exit()
const input = process.stdin
if (!input.isTTY) throw Error('Run npm run pin in an interactive terminal')
process.stdout.write('Local test PIN (4 digits, hidden), then Enter: ')
emitKeypressEvents(input)
input.setRawMode(true)
let value = ''
input.on('keypress', (char, key) => {
  if (key.ctrl && key.name === 'c') process.exit(1)
  if (key.name === 'backspace') value = value.slice(0,-1)
  if (/^[0-9]$/.test(char) && value.length < pinLength) value += char
  if (key.name !== 'return' || !validPin(value)) return
  input.setRawMode(false)
  mkdirSync('private', {recursive:true})
  writeFileSync(file, value, {mode:0o600})
  console.log('\nSaved locally.')
  process.exit()
})
