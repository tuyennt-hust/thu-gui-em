import type { LetterPage } from './pages'
import './ink.css'

type Forms = {stems:Record<string,[number,string]>, accents:Record<string,string>}
let forms:Forms|undefined
const ns='http://www.w3.org/2000/svg'
const font=new FontFace('Lettering','url('+import.meta.env.BASE_URL+'fonts/GreatVibes.ttf)')
document.fonts.add(font)
export const inkReady=font.load().catch(()=>{document.documentElement.classList.add('system-ink')})
export function installForms(data?:Forms){
  if(warmup!==undefined)cancelIdleCallback(warmup)
  warmup=undefined
  pending.clear()
  forms=data?.stems&&data.accents?data:undefined
  cache.clear()
}

// A direction-sensitive ribbon follows the centre line. Revealing a prefix
// keeps the original pressure even where the pen crosses its own path.
function* sample(d:string) {
  const path=document.createElementNS(ns,'path')
  path.setAttribute('d',d)
  const length=path.getTotalLength()
  const steps=Math.max(2,Math.ceil(length))
  const left:string[]=[],right:string[]=[]
  for(let i=0;i<=steps;i++){
    if(i)yield
    const t=i*length/steps
    const a=path.getPointAtLength(Math.max(0,t-1))
    const b=path.getPointAtLength(Math.min(length,t+1))
    const p=path.getPointAtLength(t)
    const dx=b.x-a.x,dy=b.y-a.y,m=Math.hypot(dx,dy)||1
    const pressure=.44+1.02*Math.max(0,dy/m)**2
    for(const side of [-1,1]) {
      const r=side*pressure/m
      ;(side<0?left:right).push((p.x+dy*r).toFixed(2)+' '+(p.y-dx*r).toFixed(2))
    }
  }
  const full='M'+left.concat(right.slice().reverse()).join('L')+'Z'
  return {length,shape:(fraction:number)=>{
    if(fraction===1)return full
    const n=Math.ceil(steps*fraction)+1
    return 'M'+left.slice(0,n).concat(right.slice(0,n).reverse()).join('L')+'Z'
  }}
}
type Pen={length:number,shape:(fraction:number)=>string}
const cache=new Map<string,Pen>()
const ribbons=new WeakMap<SVGPathElement,Pen>()
let warmup:number|undefined

// Share the exact same sampler between idle work and synchronous demand.
// A tap can take over a partly sampled stroke without waiting for another idle slot.
const pending=new Map<string,ReturnType<typeof sample>>()
function advance(d:string){
  let job=pending.get(d)
  if(!job){job=sample(d);pending.set(d,job)}
  const result=job.next()
  if(result.done){
    cache.set(d,result.value)
    pending.delete(d)
  }
}
export function prepareInk(pages:LetterPage[]){
  if(!forms||!window.requestIdleCallback)return
  const strokes=new Set<string>()
  for(const page of pages){
    for(const text of [page.salutation,...page.paragraphs,page.signature]){
      for(const ch of text?.normalize('NFD')??''){
        const lines=forms.stems[ch]?.[1]??forms.accents[ch]
        if(lines)for(const part of lines.split('M').slice(1))strokes.add('M'+part)
      }
    }
  }
  const queue=[...strokes]
  const budget=3
  let i=0,points=0,spent=0
  let waiting=false,ready=false
  function work(deadline:IdleDeadline){
    const start=performance.now()
    const previous=points
    while(i<queue.length && deadline.timeRemaining()>1 && performance.now()-start<budget){
      if(cache.has(queue[i]))i++
      else{
        advance(queue[i])
        points++
      }
    }
    if(points>previous)spent+=performance.now()-start
    // Even one SVG sample can overrun an idle slot on a busy device.
    // Defer expensive work until the envelope has stopped moving.
    if(!ready&&points>=96&&spent>points*budget){
      warmup=undefined
      waiting=true
      return
    }
    warmup=i<queue.length?requestIdleCallback(work):undefined
  }
  warmup=requestIdleCallback(work)
  return ()=>{
    ready=true
    if(waiting)warmup=requestIdleCallback(work)
  }
}
function word(text:string, upright:boolean) {
  if(!forms)return
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('preserveAspectRatio','none')
  let x=0
  function stroke(d:string,cx=0,cy=0){
    while(!cache.has(d))advance(d)
    const pen=cache.get(d)!
    const path=document.createElementNS(ns,'path')
    path.setAttribute('transform','translate('+x+' 0) skewX('+(upright?0:-6)+') translate('+cx+' '+cy+')')
    path.setAttribute('d',pen.shape(1))
    ribbons.set(path,pen)
    svg.append(path)
  }
  for(const ch of text){
    const [base,...marks]=ch.normalize('NFD')
    const glyph=forms.stems[base]
    if(!glyph||marks.some(mark=>!forms!.accents[mark]))return
    const [width,lines]=glyph
    for(const part of lines.split('M').slice(1))stroke('M'+part)
    if(base==='i'&&!marks.some(mark=>'̀́̉̃'.includes(mark)))stroke('M0 -3 v2',6,-25)
    const high=marks.includes('̆')||marks.includes('̂')
    for(const mark of marks){
      const top=high&&'̀́̉̃'.includes(mark)
      const y=mark==='̛'?-19:mark==='̣'?6:top?-35:-25
      stroke(forms.accents[mark],mark==='̛'?18:base==='i'?6:12,y)
    }
    x+=width
  }
  svg.setAttribute('viewBox','-3 -52 '+(x+7)+' 84')
  svg.style.width=(x+7)/54+'em'
  return svg
}

export function compose(content:LetterPage,page=0) {
  const prose=document.createElement('div')
  prose.className='prose'
  function paragraph(value:string|undefined,kind:string){
    if(!value)return
    const p=document.createElement(kind==='signature'?'address':'p')
    p.className=kind
    const text=value.normalize('NFC')
    const accessible=document.createElement('span')
    accessible.className='transcript'
    accessible.textContent=text
    p.append(accessible)
    for(const token of text.trim().split(/\s+/)){
      const span=document.createElement('span')
      span.className='ink-word'
      span.setAttribute('aria-hidden','true')
      const svg=kind==='closing'?undefined:word(token,kind==='salutation')
      if(svg)span.append(svg)
      else {
        span.classList.add('font-word')
        span.textContent=token
      }
      p.append(span)
    }
    prose.append(p)
  }
  paragraph(content.salutation,'salutation')
  content.paragraphs.forEach((text,i)=>{
    const emphasized=(page===4&&i===1)||(page===7&&i===content.paragraphs.length-1)
    const kind=page===5&&i<2?(i===0?'confession':'echo'):emphasized?'emphasis':'body-ink'
    paragraph(text,kind)
  })
  paragraph(content.closing,'closing')
  paragraph(content.signature,'signature')
  return prose
}

// Measure real glyphs at the current aspect ratio. Keep scrolling available for
// future letters that exceed the readable minimum.
export function fitPages(root:HTMLElement){
  for(const el of root.querySelectorAll<HTMLElement>('.leaf .prose')){
    el.style.fontSize=''
    const preferred=parseFloat(getComputedStyle(el).fontSize)
    let lo=Math.min(preferred,innerHeight<560?14:15),hi=preferred
    const fits=()=>el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth
    if(fits())continue
    for(let n=0;n<6;n++){
      const mid=(lo+hi)/2
      el.style.fontSize=mid+'px'
      if(fits())lo=mid
      else hi=mid
    }
    el.style.fontSize=lo+'px'
  }
}

function event(name:string,detail:object){
  window.dispatchEvent(new CustomEvent('handwriting:'+name,{detail}))
}

type Line={words:HTMLElement[],kind:string,page:number,paragraph:boolean}
function measure(article:HTMLElement){
  const lines:Line[]=[]
  const page=Number(article.dataset.page)
  const prose=article.querySelector<HTMLElement>('.prose')!
  if(import.meta.env.DEV && (prose.scrollHeight>prose.clientHeight+1||prose.scrollWidth>prose.clientWidth+1))
    console.warn('Letter overflow on page '+page+'. Split this text before publishing.')
  for(const paragraph of prose.children){
    let top=-1
    for(const span of paragraph.querySelectorAll<HTMLElement>('.ink-word')){
      const y=span.offsetTop
      if(top!==y){
        lines.push({words:[],kind:paragraph.className,page,paragraph:top===-1})
        top=y
      }
      lines.at(-1)!.words.push(span)
    }
  }
  return lines
}

const speed=1
function writeLine(line:Line){
  const parts=line.words.flatMap(el=>{
    const paths=[...el.querySelectorAll('path')]
    return paths.length?paths.map(path=>{
      const pen=ribbons.get(path)!
      let partial=false
      return {weight:pen.length+7,paint:(f:number)=>{
        path.style.visibility='visible'
        if(f<1||partial)path.setAttribute('d',pen.shape(f))
        partial=f<1
      }}
    }):[{weight:el.textContent!.length*68,paint:(f:number)=>{
      el.style.visibility='visible'
      el.style.clipPath=f===1?'':'inset(-25% '+(100-100*f)+'% -25% -20%)'
    }}]
  })
  const total=parts.reduce((sum,p)=>sum+p.weight,0)
  let index=0,done=0
  return (progress:number)=>{
    while(index<parts.length){
      const part=parts[index]
      const f=progress===1?1:Math.min(1,(progress*total-done)/part.weight)
      part.paint(f)
      if(f<1)break
      done+=part.weight
      index++
    }
  }
}

export function handwriting(spread:HTMLElement,reduced:MediaQueryList){
  const seen=new Set<number>()
  let finish:((skip:boolean)=>void)|undefined
  let frame=0
  let resume:(()=>void)|undefined
  function visibility(){
    if(document.hidden)cancelAnimationFrame(frame)
    resume?.()
  }
  document.addEventListener('visibilitychange',visibility)
  function start(){
    const articles=[...spread.querySelectorAll<HTMLElement>('article')]
    const fresh=articles.filter(a=>!seen.has(Number(a.dataset.page))).flatMap(measure)
    const pages=articles.map(a=>Number(a.dataset.page))
    for(const page of pages)seen.add(page)
    if(!fresh.length||reduced.matches)return
    const schedule=fresh.map((line,i)=>{
      for(const el of line.words)el.style.visibility='hidden'
      const chars=line.words.reduce((n,w)=>n+(w.querySelector('svg')?.viewBox.baseVal.width??w.textContent!.length*24)/24,0)
      let duration=Math.min(2000,Math.max(720,450+chars*30))
      let gap=i===0?(line.page===1?500:250):line.paragraph?520:160
      if(line.kind==='salutation')duration=2000
      if(line.kind==='closing')duration=2100
      if(line.kind==='confession'){gap=1200;duration=2000}
      if(line.kind==='echo'){gap=1500;duration=1700}
      if(fresh[i-1]?.kind==='echo')gap=1000
      if(line.kind==='signature'){gap=1500;duration=2750}
      return {line,duration,gap,paint:writeLine(line)}
    })
    let index=0,started=false,origin=performance.now()
    let hiddenAt:number|undefined
    resume=()=>{
      if(document.hidden)hiddenAt=performance.now()
      else if(hiddenAt!==undefined){
        origin+=performance.now()-hiddenAt
        hiddenAt=undefined
        frame=requestAnimationFrame(tick)
      }
    }
    finish=(skip)=>{
      cancelAnimationFrame(frame)
      finish=undefined
      resume=undefined
      if(skip){
        for(const task of schedule.slice(index)){
          for(const w of task.line.words)w.style.visibility='visible'
          if(started&&task===schedule[index])task.paint(1)
        }
        event('skip',{pages})
      }
      spread.removeAttribute('data-writing')
      event('complete',{pages,skipped:skip})
    }
    spread.dataset.writing='true'
    event('start',{pages})
    function tick(now:number){
      if(index===schedule.length){
        if(now-origin>=650/speed)finish?.(false)
        else frame=requestAnimationFrame(tick)
        return
      }
      const {line,duration,gap,paint}=schedule[index]
      const elapsed=(now-origin)*speed-gap
      if(elapsed>=0){
        if(!started){
          started=true
          event('line-start',{page:line.page,index,kind:line.kind})
          for(const w of line.words){
            w.style.visibility='visible'
            w.classList.add('fresh')
          }
          for(const w of line.words){
            if(w.classList.contains('font-word'))w.style.visibility='hidden'
            for(const path of w.querySelectorAll('path'))path.style.visibility='hidden'
          }
        }
        paint(Math.min(1,elapsed/duration))
        if(elapsed>=duration){
          if(++index===schedule.length&&line.page!==4){finish?.(false);return}
          started=false
          origin=now
          event('pause',{duration:(schedule[index]?.gap??650)/speed})
        }
      }
      frame=requestAnimationFrame(tick)
    }
    if(document.hidden)resume()
    else frame=requestAnimationFrame(tick)
  }
  return {start,hasSeen:(page:number)=>seen.has(page),skip:()=>{if(!finish)return false;finish(true);return true},
    dispose:()=>{document.removeEventListener('visibilitychange',visibility);cancelAnimationFrame(frame);finish=resume=undefined}}
}
