import {compose,handwriting} from './ink'
import './finale.css'

const snow=document.createElement('div')
snow.className='snow'
snow.setAttribute('aria-hidden','true')
for(let i=0;i<38;i++){
  const dot=document.createElement('i')
  dot.style.left=(i*37%100)+'%'
  dot.style.animationDuration=(9+i%9)+'s'
  dot.style.animationDelay=-(i*7%17)+'s'
  snow.append(dot)
}

let clear=()=>{}
export function clearFinale(){
  clear()
  clear=()=>{}
  snow.remove()
  delete document.body.dataset.winter
}
export function ending(book:HTMLElement,close:HTMLButtonElement,reduced:MediaQueryList){
  const thanks=document.createElement('div')
  thanks.className='thanks'
  thanks.setAttribute('role','status')
  book.before(snow)
  let timer:number|undefined
  function cancel(closing=false){
    clearTimeout(timer)
    thanks.remove()
    close.textContent='Gấp thư'
    close.style.visibility=''
    if(closing)document.body.dataset.winter='true'
    else delete document.body.dataset.winter
  }
  function offer(){
    const page=book.querySelector('.spread>article:last-child .prose')
    if(!page)return
    close.style.visibility='hidden'
    const reveal=()=>{
      document.body.dataset.winter='true'
      thanks.textContent='Cảm ơn em vì đã đọc đến tận đây.'
      page.append(thanks)
      close.textContent='Gấp thư lại'
      close.style.visibility=''
    }
    if(reduced.matches)reveal()
    else timer=window.setTimeout(reveal,2000)
  }
  return {cancel,offer}
}

export function wish(desk:HTMLElement,reduced:MediaQueryList,done:()=>void){
  document.querySelector('main')!.append(snow)
  const host=document.createElement('div')
  host.className='wish'
  host.setAttribute('role','status')
  const sheet=document.createElement('article')
  sheet.dataset.page='0'
  sheet.append(compose({paragraphs:['Chúc em có một Giáng sinh','và một năm mới an lành.']}))
  host.append(sheet)
  desk.append(host)
  // Fit the wider line using the actual letterforms, including font fallback.
  function fit(){
    sheet.style.fontSize=''
    sheet.style.width='max-content'
    const scale=Math.min(1,host.clientWidth/sheet.offsetWidth)
    sheet.style.width=''
    sheet.style.fontSize=scale*97+"%"
  }
  fit()
  window.addEventListener('resize',fit)
  const pen=handwriting(host,reduced)
  const skip=()=>pen.skip()
  function finishOnReduce(){if(reduced.matches)skip()}
  function finish(){
    window.removeEventListener('handwriting:complete',finish)
    done()
  }
  clear=()=>{
    window.removeEventListener('resize',fit)
    reduced.removeEventListener('change',finishOnReduce)
    document.querySelector('#seal')!.removeEventListener('click',skip,true)
    window.removeEventListener('handwriting:complete',finish)
    pen.dispose()
    host.remove()
  }
  window.addEventListener('handwriting:complete',finish)
  reduced.addEventListener('change',finishOnReduce)
  document.querySelector('#seal')!.addEventListener('click',skip,true)
  pen.start()
  if(!host.dataset.writing)finish()
}
