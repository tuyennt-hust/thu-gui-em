import type { LetterPage } from './pages'
import './ink.css'

type Forms = {stems:Record<string,[number,string]>, accents:Record<string,string>}
let forms:Forms|undefined
const ns='http://www.w3.org/2000/svg'
const font=new FontFace('Lettering','url('+import.meta.env.BASE_URL+'fonts/GreatVibes.ttf)')
document.fonts.add(font)
export const inkReady=Promise.all([
  font.load().catch(()=>{document.documentElement.classList.add('system-ink')}),
  import.meta.env.DEV && fetch(import.meta.env.BASE_URL+'letterforms')
    .then(r=>r.json()).then(data=>{if(data?.stems && data?.accents) forms=data})
    .catch(()=>{forms=undefined})
])

// A direction-sensitive ribbon follows the centre line. Revealing a prefix
// keeps the original pressure even where the pen crosses its own path.
function sample(d:string) {
  const path=document.createElementNS(ns,'path')
  path.setAttribute('d',d)
  const length=path.getTotalLength()
  const steps=Math.max(2,Math.ceil(length))
  const left:string[]=[],right:string[]=[]
  for(let i=0;i<=steps;i++){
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
  return {length,shape:(fraction:number)=>{
    const n=Math.ceil(steps*fraction)+1
    return 'M'+left.slice(0,n).concat(right.slice(0,n).reverse()).join('L')+'Z'
  }}
}
const cache=new Map<string,ReturnType<typeof sample>>()
const ribbons=new WeakMap<SVGPathElement,ReturnType<typeof sample>>()
function word(text:string, upright:boolean) {
  if(!forms)return
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('preserveAspectRatio','none')
  let x=0
  function stroke(d:string,cx=0,cy=0){
    let pen=cache.get(d)
    if(!pen){pen=sample(d);cache.set(d,pen)}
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
      if(top!==span.offsetTop){
        lines.push({words:[],kind:paragraph.className,page,paragraph:top===-1})
        top=span.offsetTop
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
      return {weight:pen.length+7,paint:(f:number)=>{
        path.style.visibility='visible'
        path.setAttribute('d',pen.shape(f))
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
  function start(){
    const articles=[...spread.querySelectorAll<HTMLElement>('article')]
    const lines=articles.flatMap(a=>measure(a))
    const fresh=lines.filter(l=>!seen.has(l.page))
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
    finish=(skip)=>{
      cancelAnimationFrame(frame)
      finish=undefined
      if(skip){
        for(const task of schedule.slice(index)){
          for(const w of task.line.words)w.style.visibility='visible'
          task.paint(1)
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
    frame=requestAnimationFrame(tick)
  }
  return {start,hasSeen:(page:number)=>seen.has(page),skip:()=>{if(!finish)return false;finish(true);return true},
    dispose:()=>{cancelAnimationFrame(frame);finish=undefined}}
}
