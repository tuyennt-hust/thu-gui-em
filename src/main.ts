import './style.css'
import { audioButton, mountControl } from './audio/engine'
import { canUnlock, entry, prepareDesk, validate, type Phase } from './state'
import { stage, startOpening } from './opening'
import { clearFinale } from './finale'

const seal = document.querySelector<HTMLButtonElement>('#seal')!
stage('idle')
const dialog = document.querySelector('dialog')!
const close = document.querySelector<HTMLButtonElement>('#close')!
const input = document.querySelector('input')!
const label = document.querySelector('label')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const fallback = document.querySelector<HTMLElement>('#fallback')!
const photo = new Image()
photo.onload = () => {
  document.body.style.setProperty('--photo', 'url("' + photo.src + '")')
  document.querySelector('main')!.hidden = false
}
photo.onerror = () => { fallback.hidden = false }
void prepareDesk().then(ready=>{
  if(ready)photo.src=import.meta.env.BASE_URL+'desk.webp'
  else fallback.hidden=false
})

let request: AbortController | undefined
function render(phase: Phase) {
  document.body.dataset.phase = phase
  const unavailable = phase === 'unavailable'
  label.hidden = unavailable
  input.readOnly = phase === 'checking'
  if (phase !== 'typing') input.value = ''
  label.querySelectorAll('.slots > i').forEach((slot,index) => {
    slot.textContent = index < input.value.length ? '•' : ''
  })
  feedback.textContent = phase === 'wrong' ? 'Thử lại một lần nữa nhé!' :
    unavailable ? fallback.textContent : ''
}

seal.onclick = () => {
  if (seal.disabled || dialog.open) return
  stage('pin-entry')
  render(canUnlock ? 'typing' : 'unavailable')
  dialog.showModal()
  mountControl(dialog)
  ;(label.hidden ? close : input).focus()
}
function dismiss() {
  if (dialog.dataset.leaving) return
  request?.abort()
  dialog.close()
  stage(document.querySelector('.wish')?'farewell':'idle')
  render('closed')
  seal.focus({preventScroll:true})
}
close.onclick = () => dismiss()
if(import.meta.env.DEV)window.addEventListener('keydown',event=>{
  if(document.body.dataset.stage!=='farewell'||event.key.toLowerCase()!=='r'||
    event.ctrlKey||event.metaKey||event.altKey)return
  clearFinale()
  seal.querySelector('span')!.textContent='Chạm để mở thư'
  dismiss()
})
dialog.oncancel = event => { event.preventDefault(); dismiss() }
dialog.onkeydown = event => {
  if (event.key !== 'Tab') return
  event.preventDefault()
  const order = label.hidden ? [close,audioButton] : [input,close,audioButton]
  const index = order.findIndex(el=>el===document.activeElement)
  order[(index+order.length+(event.shiftKey?-1:1))%order.length].focus()
}
input.oninput = async () => {
  if(input.readOnly||!dialog.open)return
  const { digits, complete } = entry(input.value)
  input.value = digits
  render(complete ? 'checking' : 'typing')
  if (!complete) return
  const active = request = new AbortController()
  const { signal } = active
  const timer=window.setTimeout(()=>active.abort(),20000)
  const result = await validate(digits, signal)
  clearTimeout(timer)
  if(signal.aborted&&dialog.open&&signal===request?.signal)render('unavailable')
  if (signal.aborted) return
  if (result === 'ready') return startOpening(photo,dismiss)
  render(result)
  if (result === 'wrong') input.focus()
  else close.focus()
}

function fitKeyboard() {
  const view = window.visualViewport
  if (!view) return
  dialog.style.top = view.offsetTop + view.height / 2 + 'px'
  dialog.style.maxHeight = Math.max(80,view.height - 16) + 'px'
}
window.visualViewport?.addEventListener('resize', fitKeyboard)
window.visualViewport?.addEventListener('scroll', fitKeyboard)
fitKeyboard()
