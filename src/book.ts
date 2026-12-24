import {ending} from './finale'
import { gsap } from 'gsap'
import { pages } from './pages'
import './book.css'
import { compose, handwriting, fitPages } from './ink'

export type BookStage = 'book-opening'|'reading'|'page-turning'|'book-closing'|'letter-ready'

function sheet(index:number, side:string) {
  const content=pages[index]
  const el=document.createElement('article')
  el.className='leaf '+side
  el.dataset.page=String(index+1)
  el.append(compose(content,index+1),document.createElement('footer'))
  if(index===pages.length-1)el.classList.add('last-page')
  el.querySelector('footer')!.textContent=String(index+1)
  return el
}

export function bindBook(note:HTMLElement, stage:(s:BookStage)=>void, returnHome:()=>void, texture:string) {
  const book=document.createElement('section')
  book.className='book'
  book.hidden=true
  book.setAttribute('aria-label','Thư Giáng sinh')
  book.innerHTML=`<div class="spread"></div>
    <nav aria-label="Đọc thư">
      <button aria-label="Trang trước"><svg viewBox="0 0 32 16"><path d="M30 8H2l7-6M2 8l7 6"/></svg></button>
      <button>Gấp thư</button>
      <button aria-label="Trang sau"><svg viewBox="0 0 32 16"><path d="M2 8h28l-7-6M30 8l-7 6"/></svg></button>
    </nav>`
  document.querySelector('main')!.append(book)
  const spread=book.querySelector<HTMLElement>('.spread')!
  const [prev,close,next]=book.querySelectorAll('button')
  spread.tabIndex=-1
  spread.setAttribute('aria-live','polite')
  book.style.setProperty('--vellum','url('+texture+')')
  const wide=matchMedia('(min-width: 740px) and (min-aspect-ratio: 11/10)')
  const reduced=matchMedia('(prefers-reduced-motion:reduce)')
  const ink=handwriting(spread,reduced)
  const finale=ending(book,close,reduced)
  function completed(){
    if(mode==='reading' && next.disabled && !spread.dataset.writing)finale.offer()
  }
  window.addEventListener('handwriting:complete',completed)
  let blockedUntil=0
  function page(index:number,side:string){
    const el=sheet(index,side)
    if(!ink.hasSeen(index+1))el.classList.add('pending')
    return el
  }
  let position=0
  let active:gsap.core.Timeline|undefined
  let mode:BookStage='letter-ready'
  function emit(value:BookStage) {
    if(value==='page-turning'||value==='book-opening')finale.cancel()
    mode=value
    stage(value)
    if(value!=='reading' && value!=='letter-ready')
      window.dispatchEvent(new CustomEvent('letter:'+value,{detail:{page:position+1,final:next.disabled}}))
  }
  const first=()=>wide.matches ? position-position%2 : position
  function navigation(i:number){
    prev.disabled=i===0
    next.disabled=i+(wide.matches?2:1)>=pages.length
  }
  function draw() {
    const i=first()
    book.classList.toggle('double',wide.matches)
    spread.replaceChildren(...(wide.matches ? [page(i,'left'),page(i+1,'right')] : [page(i,'right')]))
    navigation(i)
    fitPages(spread)
  }
  function finish() {
    active=undefined
    // A single forward turn already has the fitted destination under the wing.
    const leaf=spread.firstElementChild as HTMLElement
    if(!wide.matches&&!book.classList.contains('double')&&leaf.dataset.page===String(position+1)){
      spread.querySelector('.wing')?.remove()
      navigation(position)
    }else draw()
    spread.querySelectorAll('.pending').forEach(el=>el.classList.remove('pending'))
    ink.start()
    emit('reading')
    completed()
    spread.focus({preventScroll:true})
  }
  function play(t:gsap.core.Timeline) {
    active=t
    // A paused timeline has zero timeScale, so GSAP won't auto-remove it.
    if(reduced.matches) t.progress(1).kill()
    else t.play()
  }
  function hinge(front:HTMLElement,back:HTMLElement) {
    const wing=document.createElement('div')
    wing.className='wing'
    wing.setAttribute('aria-hidden','true')
    front.classList.add('recto')
    back.classList.add('verso')
    wing.append(front,back)
    spread.append(wing)
    return wing
  }
  function cover() {
    const board=document.createElement('div')
    board.className='board'
    board.lang='en'
    board.innerHTML='<div>A letter for you<small>Christmas 2026</small></div>'
    return board
  }
  function open() {
    if(mode!=='letter-ready') return
    position=0
    emit('book-opening')
    book.hidden=false
    draw()
    if(wide.matches) spread.firstElementChild!.remove()
    const wing=hinge(cover(),wide.matches?page(0,'left'):cover())
    const from=note.getBoundingClientRect(), to=wing.getBoundingClientRect()
    note.style.visibility='hidden'
    const t=gsap.timeline({paused:true,onComplete:finish})
    t.from(wing,{x:from.left-to.left,y:from.top-to.top,scaleX:from.width/to.width,
      scaleY:from.height/to.height,duration:.72,ease:'power2.inOut'})
      .from(wing.firstElementChild,{backgroundColor:'#fff',color:'#74291c',duration:.65},0)
      .to(wing,{rotationY:-180,duration:1.18,ease:'power2.inOut'},.72)
    play(t)
  }
  function turn(direction:number) {
    if(mode!=='reading'||(direction>0?next:prev).disabled) return
    ink.skip()
    const old=first()
    const step=wide.matches?2:1
    position=old+direction*step
    emit('page-turning')
    const forward=direction>0
    const left=forward?old:position
    const right=left+step
    const reverse=wide.matches ? page(right,'left') :
      Object.assign(document.createElement('div'),{className:'leaf'})
    let front:HTMLElement
    if(!wide.matches){
      const current=spread.firstElementChild as HTMLElement
      for(const word of current.querySelectorAll('.fresh'))word.classList.remove('fresh')
      front=forward?current:page(left,'right')
      if(forward)current.replaceWith(page(right,'right'))
    }else{
      front=page(left+step-1,'right')
      if(!forward)spread.children[0].replaceWith(page(left,'left'))
      else spread.children[step-1].replaceWith(page(right+step-1,'right'))
    }
    const wing=hinge(front,reverse)
    const t=gsap.timeline({paused:true,onComplete:finish})
    t.fromTo(wing,{rotationY:forward?0:-180},{rotationY:forward?-180:0,duration:.96,ease:'power2.inOut'})
      .to(wing,{skewY:forward?-2:2,duration:.48,yoyo:true,repeat:1},0)
      .fromTo(wing.children,{filter:'brightness(1)'},{filter:'brightness(.72)',duration:.48,yoyo:true,repeat:1},0)
    if(!wide.matches) t.fromTo(reverse,{opacity:forward?1:0},{opacity:forward?0:1,duration:.32},forward?.64:0)
    fitPages(spread)
    play(t)
  }
  function shut() {
    if(mode!=='reading') return
    ink.skip()
    const last=next.disabled
    finale.cancel(last)
    emit('book-closing')
    const back=wide.matches?spread.firstElementChild as HTMLElement:cover()
    const wing=hinge(cover(),back)
    const t=gsap.timeline({paused:true,onComplete:()=>{
      active=undefined
      book.hidden=true
      spread.replaceChildren()
      note.style.visibility=''
      if(last)return returnHome()
      emit('letter-ready')
      note.focus({preventScroll:true})
    }})
    t.fromTo(wing,{rotationY:-180},{rotationY:0,duration:1,ease:'power2.inOut'})
    if(last){
      // Return the closed cover to the title sheet before reversing the envelope.
      const target=note.getBoundingClientRect()
      const x=spread.getBoundingClientRect().right-wing.offsetWidth
      const y=spread.getBoundingClientRect().top
      t.set(spread.querySelector('.right'),{visibility:'hidden'})
        .to(wing,{x:target.x-x,y:target.y+target.height/2-y-wing.offsetHeight/2,
          scaleX:target.width/wing.offsetWidth,scaleY:target.height/wing.offsetHeight,
          duration:.72,ease:'power2.inOut'})
        .to(wing.firstElementChild,{backgroundColor:'#fff',color:'#74291c',duration:.65},1)
    }
    play(t)
  }
  let touch:{x:number,y:number}|undefined
  spread.onpointerdown=e=>{
    if(mode==='reading' && e.isPrimary) {
      touch={x:e.clientX,y:e.clientY}
      spread.setPointerCapture(e.pointerId)
    }
  }
  spread.onpointercancel=()=>{touch=undefined}
  spread.onpointerup=e=>{
    if(!touch||!e.isPrimary) return
    const dx=e.clientX-touch.x,dy=e.clientY-touch.y
    touch=undefined
    if(Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)) turn(dx<0?1:-1)
    else if(Math.hypot(dx,dy)<10 && performance.now()>blockedUntil){
      if(ink.skip())blockedUntil=performance.now()+320
      else turn(e.clientX<innerWidth/2?-1:1)
    }
  }
  function key(e:KeyboardEvent) {
    if(mode!=='reading'||e.repeat||e.altKey||e.ctrlKey||e.metaKey) return
    if((e.key==='Enter'||e.key===' ')&&e.target===spread&&ink.skip())e.preventDefault()
    if(e.key==='Escape') shut()
    if(e.key==='ArrowRight') turn(1)
    if(e.key==='ArrowLeft') turn(-1)
  }
  function resize(){
    if(mode!=='reading'){
      active?.progress(1)
      if(book.querySelector('.spread>article'))fitPages(spread)
      return
    }
    ink.skip()
    if(book.classList.contains('double')!==wide.matches){
      finale.cancel()
      draw()
      spread.querySelectorAll('.pending').forEach(el=>el.classList.remove('pending'))
      ink.start()
      completed()
    }else fitPages(spread)
  }
  prev.onclick=()=>turn(-1)
  next.onclick=()=>turn(1)
  close.onclick=shut
  note.onclick=open
  window.addEventListener('keydown',key)
  window.addEventListener('resize',resize)
  reduced.addEventListener('change',resize)
  return ()=>{
    window.removeEventListener('handwriting:complete',completed)
    finale.cancel()
    ink.dispose()
    active?.kill()
    note.onclick=null
    book.remove()
    window.removeEventListener('keydown',key)
    window.removeEventListener('resize',resize)
    reduced.removeEventListener('change',resize)
  }
}
