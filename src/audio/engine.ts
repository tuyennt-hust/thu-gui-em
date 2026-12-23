import {sound} from './config'
import {mixer,smooth,decode} from './mixer'
import {foley} from './effects'
import {soundtrack} from './music'
import '../audio.css'

const key='thu-gui-em.muted'
let muted=false
try {muted=localStorage.getItem(key)==='true'} catch { /* private browsing */ }

export const audioButton=document.createElement('button')
audioButton.id='audio'
audioButton.innerHTML=`<svg viewBox="0 0 36 36" aria-hidden="true">
  <path d="M9 15h4l5-4v14l-5-4H9z"/>
  <path class="waves" d="M21 15q3 3 0 6m3-9q6 6 0 12"/>
  <path class="cross" d="m22 16 5 5m0-5-5 5"/>
</svg>`
function render(){
  audioButton.setAttribute('aria-pressed',String(!muted))
  audioButton.setAttribute('aria-label',muted?'Bật âm thanh':'Tắt âm thanh')
}
render()
document.body.append(audioButton)

// Keep one focusable control in the active modal and above its backdrop.
export function mountControl(dialog:HTMLDialogElement){
  dialog.append(audioButton)
  audioButton.popover='manual'
  audioButton.showPopover?.()
}
function restore(){
  if(audioButton.parentElement===document.body)return
  audioButton.removeAttribute('popover')
  document.body.append(audioButton)
}
document.querySelector('dialog')!.addEventListener('close',()=>{
  if(!document.querySelector('dialog')!.open)restore()
})

function create(){
  const ctx=new AudioContext()
  const mix=mixer(ctx,muted)
  const fx=foley(ctx,mix.effects,decode(ctx,'audio/effects.wav').catch(()=>null))
  return {ctx,mix,fx,music:soundtrack(ctx,mix.music)}
}
let engine:ReturnType<typeof create>|undefined
let away=false
function resume(){
  if(!engine||away||document.hidden)return
  const {ctx,mix}=engine
  if(ctx.state!=='running')void ctx.resume().catch(()=>{})
  smooth(mix.master,muted?0:sound.master)
}
function gesture(){
  try {engine??=create();resume()}catch { /* silent reading remains available */ }
}
audioButton.onclick=()=>{
  muted=!muted
  render()
  try {localStorage.setItem(key,String(muted))}catch { /* session only */ }
  gesture()
}
function visibility(){
  if(!engine)return
  if(away||document.hidden){
    engine.fx.reset()
    engine.mix.master.gain.cancelScheduledValues(engine.ctx.currentTime)
    engine.mix.master.gain.value=0
    void engine.ctx.suspend().catch(()=>{})
  }else resume()
}
document.addEventListener('visibilitychange',visibility)
window.addEventListener('pagehide',()=>{away=true;visibility()})
window.addEventListener('pageshow',()=>{away=false;visibility()})
for(const event of ['pointerdown','keydown','touchend']){
  window.addEventListener(event,()=>{if(engine&&engine.ctx.state!=='running')resume()},{passive:true})
}

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let page=1,previous=''
window.addEventListener('letter:stage',event=>{
  const stage=(event as CustomEvent<string>).detail
  const last=previous
  previous=stage
  if(stage==='pin-entry')gesture()
  if(stage==='idle'||stage==='focusing'||stage==='letter-ready'||stage==='farewell')restore()
  if(!engine)return
  const {music,fx}=engine
  switch(stage){
    case 'idle': music.reset();fx.reset();break
    case 'pin-entry': fx.play('touch');void music.prepare('A');break
    case 'unlocking': music.reset();music.start();break
    case 'focusing': if(!reduced.matches)fx.play('rustle');break
    case 'unsealing': fx.play('release');break
    case 'opening': if(!reduced.matches)fx.play('flap');break
    case 'extracting': if(!reduced.matches)fx.play('slide');break
    case 'book-opening': page=1;music.start();fx.play('open');break
    case 'reading':
      if(last==='book-opening'&&!reduced.matches)fx.play('rustle')
      if(document.querySelector('.spread>article[data-page="5"]'))music.arrive()
      break
    case 'book-closing': fx.lift();fx.play('close');break
  }
})
window.addEventListener('letter:page-turning',event=>{
  const next=(event as CustomEvent<{page:number}>).detail.page
  engine?.fx.lift()
  engine?.fx.play(next>page?'forward':'back')
  page=next
})
for(const event of ['start','pause','complete','skip']){
  window.addEventListener('handwriting:'+event,()=>engine?.fx.lift())
}
window.addEventListener('handwriting:line-start',()=>{
  if(!reduced.matches)engine?.fx.play('pen')
})

window.addEventListener('letter:book-closing',event=>{
  const {final}=(event as CustomEvent<{final:boolean}>).detail
  engine?.music.close(final?12:undefined)
})
window.addEventListener('letter:finished',()=>engine?.music.close(2))
