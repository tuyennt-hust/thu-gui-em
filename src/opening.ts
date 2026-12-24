import {wish,clearFinale} from './finale'
import {pages,useLetter} from './pages'
import {installForms,prepareInk} from './ink'
import { gsap } from 'gsap'
import './opening.css'
import { bindBook, type BookStage } from './book'

type Stage = 'returning'|'farewell'|'idle'|'pin-entry'|'unlocking'|'focusing'|'unsealing'|'opening'|'extracting'|'letter-ready'
export function stage(value: Stage|BookStage) {
  document.body.dataset.stage = value
  window.dispatchEvent(new CustomEvent('letter:stage',{detail:value}))
}

// Work in photograph pixels. The top edge is the flap hinge.
const pose = new DOMMatrix([396/434,178/434,-132/290,248/290,786,345])
const inverse = pose.inverse()
const wax = inverse.transformPoint({x:909,y:580})
const desk = document.querySelector<HTMLElement>('.desk')!
const main = document.querySelector('main')!
const seal = document.querySelector<HTMLButtonElement>('#seal')!
const dialog = document.querySelector('dialog')!
function closeControls(inert:boolean){
  dialog.querySelectorAll<HTMLElement>('label,#close').forEach(el=>el.inert=inert)
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

function layer(parent: HTMLElement, name:string, width=434,height=290) {
  const canvas = document.createElement('canvas')
  canvas.className = name
  canvas.width = width
  canvas.height = height
  parent.append(canvas)
  return canvas.getContext('2d')!
}

function artwork(photo:HTMLImageElement) {
  const clean = layer(desk,'clean',1281,861)
  clean.drawImage(photo,0,0)
  clean.clip(new Path2D('M775 334 L1196 514 L1063 805 L620 600 Z'))
  clean.drawImage(photo,842,332,425,32,707,330,574,490)
  clean.drawImage(photo,500,470,105,225,610,435,100,300)
  clean.drawImage(photo,715,737,165,115,605,730,230,100)

  // Let the cleaned timber extend beyond the portrait crop while the book is open.
  const extension=layer(main,'extension',1281,861)
  extension.drawImage(clean.canvas,0,0)
  main.prepend(extension.canvas)
  const rig = document.createElement('div')
  rig.className = 'rig'
  rig.innerHTML = '<div class="lid"></div><button disabled class="note" lang="en"><p>A letter for you</p><small>Christmas 2026</small><em lang="vi">Chạm để mở thư</em></button>'
  main.append(rig)
  const lid = rig.querySelector<HTMLElement>('.lid')!
  const note = rig.querySelector<HTMLButtonElement>('.note')!
  const paper = layer(note,'paper',800,536)
  paper.drawImage(photo,370,240,300,215,0,0,800,536)
  const back = layer(rig,'back')
  back.drawImage(photo,825,418,124,53,0,0,434,290)
  const skin = layer(rig,'pocket')
  skin.setTransform(inverse)
  skin.drawImage(photo,0,0)
  skin.resetTransform()
  // Continue kraft grain across the area hidden by the photographed seal.
  const outer = layer(lid,'outer')
  outer.drawImage(skin.canvas,0,0)
  const patch = document.createElement('canvas')
  patch.width=434
  patch.height=290
  const grain=patch.getContext('2d')!
  grain.filter='blur(11px)'
  grain.fillRect(128,76,178,183)
  grain.filter='none'
  grain.globalCompositeOperation='source-in'
  grain.drawImage(skin.canvas,58,228,315,54,0,0,434,290)
  outer.drawImage(patch,0,0)
  // Fill the upper pocket from the lower fold, preserving the original side shading.
  skin.drawImage(skin.canvas,2,228,430,59,0,0,434,290)
  skin.drawImage(patch,0,0)
  const inside = layer(lid,'inside')
  inside.drawImage(back.canvas,0,0)
  skin.strokeStyle = '#62341a99'
  skin.beginPath()
  skin.moveTo(0,290)
  skin.lineTo(217,146)
  skin.lineTo(434,290)
  skin.stroke()

  const stamp = layer(rig,'stamp',132,126)
  stamp.canvas.style.left = wax.x-66+'px'
  stamp.canvas.style.top = wax.y-63+'px'
  stamp.translate(66,63)
  stamp.rotate(-.422)
  stamp.translate(-909,-580)
  stamp.clip(new Path2D('M855 575 Q855 565 878 535 Q888 522 928 530 Q954 533 966 557 Q968 585 951 610 Q941 633 903 628 Q885 626 870 604 Q853 590 855 575'))
  stamp.drawImage(photo,0,0)
  return {rig,lid,note,clean:clean.canvas,stamp:stamp.canvas,extension:extension.canvas}
}

// The farewell stays mounted until replay. Its callback must not capture
// this run's envelope canvases, book or timeline.
function finishLetter(){
  installForms()
  window.dispatchEvent(new Event('letter:finished'))
}

export function startOpening(photo:HTMLImageElement, reset:()=>void) {
  clearFinale()
  seal.querySelector('span')!.textContent='Chạm để mở thư'
  const {rig,lid,note,clean,stamp,extension} = artwork(photo)
  // Encode the original paper surface off the transition boundary. Reduced
  // motion can reach the book immediately, so keep the synchronous fallback.
  const paper=note.querySelector('canvas')!
  let texture:string|undefined
  if(!reduced.matches)paper.toBlob(blob=>{
    if(!blob||!note.isConnected)return
    const reader=new FileReader()
    reader.onload=()=>{texture=reader.result as string}
    reader.readAsDataURL(blob)
  },'image/webp',.9)
  let disposeBook:(()=>void)|undefined
  const motion = {focus:0,extract:0,center:0}
  const keys = ['a','b','c','d','e','f'] as const
  function measure(){
    const box = desk.getBoundingClientRect()
    const w=main.clientWidth, h=main.clientHeight
    const scale=box.width/1281
    // Reserve room above the hinge for the fully extracted, tilted sheet.
    const zoom=Math.min(w/510,h/700)
    const start = new DOMMatrix().translate(box.x,box.y).scale(scale).multiply(pose)
    return {w,h,start,zoom,limit:Math.min(w/460,h/340)}
  }
  let geometry=measure()
  let focus=-1,extract=-1,center=-1
  function resize(){
    geometry=measure()
    focus=-1
    layout()
  }
  function layout() {
    const {focus:f,extract:e,center:c} = motion
    if(f===focus&&e===extract&&c===center)return
    focus=f
    extract=e
    center=c
    const {w,h,start,zoom,limit}=geometry
    // Delay enlargement until the lifted sheet is clear of the viewport edge.
    const size=gsap.utils.interpolate(zoom,limit,c*c)
    const end = new DOMMatrix().translate(w/2,h/2 + size*(59+82*e))
      .rotate(-3).scale(size).translate(-wax.x,-wax.y)
    const matrix = new DOMMatrix(keys.map(k=>gsap.utils.interpolate(start[k],end[k],f)))
    rig.style.transform = matrix.toString()
    // Keep the sheet in pocket coordinates until its lower edge clears the lip.
    const local = c ? matrix.inverse().transformPoint({x:w/2,y:h/2}) : {x:0,y:0}
    note.style.transform = 'translate('+c*(local.x-217)+'px,'+
      ((1-c)*-295*e+c*(local.y-145))+'px) rotate('+3*c+'deg)'
  }
  const timeline = gsap.timeline({paused:true,onUpdate:layout})
  function cue(value:Stage,time:number) {
    timeline.addLabel(value,time).call(()=>stage(value),[],value)
  }
  seal.disabled=true
  dialog.dataset.leaving='true'
  closeControls(true)
  stage('unlocking')
  const resumeInk=prepareInk(pages)
  layout()
  timeline.to(dialog,{opacity:0,duration:.45},0)
    .to(seal,{opacity:0,duration:.35},0)
    .call(()=>dialog.close(),[],.49)
  cue('focusing',.5)
  timeline.set(rig,{visibility:'visible'},'focusing')
    .set(clean,{visibility:'visible'},.5)
    .to(extension,{opacity:1,duration:1},.5)
    .fromTo(desk,{filter:'blur(0px) brightness(1)'},{filter:'blur(11px) brightness(.48)',duration:.85},'focusing')
    .to(motion,{focus:1,duration:1,ease:'power2.inOut'},.5)
  cue('unsealing',1.5)
  timeline.to(stamp,{scale:1.09,rotation:-9,y:-10,duration:.25},'unsealing')
    .to(stamp,{x:65,y:70,rotation:14,opacity:0,duration:.29},1.74)
  cue('opening',2)
  timeline.to(lid,{rotationX:180,duration:1,ease:'power2.inOut',transformPerspective:2400},'opening')
    .set(lid,{zIndex:1},2.5)
    .to('.inside',{filter:'brightness(.97)',duration:.5},2.5)
  cue('extracting',3)
  timeline.to(motion,{extract:1,duration:1.5,ease:'power2.inOut'},'extracting')
    .set(note,{zIndex:6},4.5)
    .to([lid,'.back','.pocket'],{y:130,opacity:0,duration:.93,ease:'power2.in'},4.5)
    .to(motion,{center:1,duration:1.1,ease:'power2.inOut'},4.5)
    .to(note.querySelectorAll('p,small'),{opacity:1,duration:.55,stagger:.1},5.35)
    .call(()=>{
      note.disabled=false
      disposeBook=bindBook(note,stage,returnHome,texture??paper.toDataURL('image/webp',.9))
      stage('letter-ready')
      resumeInk?.()
      note.focus({preventScroll:true})
    },[],6)
  let returning:gsap.core.Tween|undefined
  function returnHome(){
    stage('returning')
    note.disabled=true
    timeline.pause()
    const cursor={time:6}
    returning=gsap.to(cursor,{time:.501,duration:4.7,ease:'none',
      onUpdate:()=>{
        // Seek only the visual layers. Never replay PIN or opening callbacks.
        timeline.time(cursor.time,true)
        layout()
      },
      onComplete:()=>{
        cleanup()
        document.body.dataset.winter='true'
        document.body.dataset.phase='closed'
        stage('farewell')
        seal.querySelector('span')!.textContent='Đọc lại thư'
        seal.focus({preventScroll:true})
        wish(desk,reduced,finishLetter)
      }})
    if(reduced.matches)returning.progress(1)
  }
  const finish = ()=>{
    if(reduced.matches){
      if(returning)returning.progress(1)
      else timeline.progress(1)
    }
  }
  function cleanup(){
    useLetter(null)
    returning?.kill()
    timeline.kill()
    disposeBook?.()
    rig.remove()
    clean.remove()
    extension.remove()
    gsap.set([dialog,desk,seal],{clearProps:'filter,opacity'})
    delete dialog.dataset.leaving
    closeControls(false)
    seal.disabled=false
    observer.disconnect()
    window.removeEventListener('resize',resize)
    reduced.removeEventListener('change',finish)
    window.removeEventListener('keydown',replay)
  }
  const replay = (event:KeyboardEvent)=>{
    if(event.key.toLowerCase()!=='r'||event.ctrlKey||event.metaKey||event.altKey) return
    cleanup()
    installForms()
    clearFinale()
    reset()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(main)
  observer.observe(desk)
  window.addEventListener('resize',resize)
  reduced.addEventListener('change',finish)
  if(import.meta.env.DEV) window.addEventListener('keydown',replay)
  timeline.play()
  finish()
}
