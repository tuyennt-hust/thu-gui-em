import './style.css'
import { entry, validate, type Phase } from './state'

const seal = document.querySelector<HTMLButtonElement>('#seal')!
const caption = seal.querySelector('span')!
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
photo.src = import.meta.env.BASE_URL + 'desk.webp'

let request: AbortController | undefined
let timer: number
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
  caption.textContent = phase === 'ready' ? 'Đã sẵn sàng' : 'Chạm để mở thư'
}

seal.onclick = () => {
  clearTimeout(timer)
  render(import.meta.env.DEV ? 'typing' : 'unavailable')
  dialog.showModal()
  ;(label.hidden ? close : input).focus()
}
function dismiss(ready = false) {
  request?.abort()
  dialog.close()
  render(ready ? 'ready' : 'closed')
  seal.focus({preventScroll:true})
  if (ready) timer = window.setTimeout(() => render('closed'), 2600)
}
close.onclick = () => dismiss()
dialog.oncancel = event => { event.preventDefault(); dismiss() }
dialog.onkeydown = event => {
  if (event.key !== 'Tab') return
  event.preventDefault()
  if (label.hidden || document.activeElement === input) close.focus()
  else input.focus()
}
input.oninput = async () => {
  const { digits, complete } = entry(input.value)
  input.value = digits
  render(complete ? 'checking' : 'typing')
  if (!complete) return
  request = new AbortController()
  const { signal } = request
  const result = await validate(digits, signal)
  if (signal.aborted) return
  if (result === 'ready') return dismiss(true)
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
