import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { existsSync } from 'node:fs'
import { randomInt } from 'node:crypto'

const fixture=String(randomInt(10000)).padStart(4,'0')
process.env.TEST_FIXTURE=fixture
const server=await createServer({server:{host:'127.0.0.1',port:5295,watch:null}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
try {
  for(const variant of ['local','missing','offline']){
    const page=await browser.newPage({viewport:{width:390,height:844}})
    let warned=false
    page.on('console',m=>{if(m.text().includes('Letter overflow'))warned=true})
    if(variant==='offline') await page.route('**/GreatVibes.ttf',r=>r.abort())
    await page.goto(server.resolvedUrls.local[0])
    const result=await page.evaluate(async({fixture,variant})=>{
      const {compose,handwriting,inkReady,installForms}=await import('/thu-gui-em/src/ink.ts')
      if(variant==='local'){
        const data=await fetch('/thu-gui-em/check',{method:'POST',body:fixture})
        installForms((await data.json()).forms)
      }
      const {pages}=await import('/thu-gui-em/src/pages.ts')
      await inkReady
      const root=document.createElement('section')
      root.className='book'
      root.innerHTML='<div class="spread"><article class="leaf" data-page="1"></article></div>'
      document.body.append(root)
      const spread=root.firstChild
      const leaf=spread.firstChild
      const render=text=>compose({paragraphs:[text]})
      const words='Giáng sinh những dịu dàng thương bình yên người ước nguyện kỷ niệm hạnh phúc'
      const normalized=render(words.normalize('NFD'))
      const unsupported=render('Việt 2026')
      const sample=pages.map(p=>compose(p))
      const long=render((words+' ').repeat(14))
      leaf.append(long)
      const reader=handwriting(spread,matchMedia('(prefers-reduced-motion: reduce)'))
      reader.start()
      reader.skip()
      long.scrollTop=long.scrollHeight
      return {
        scroll:long.scrollTop>0,
        normal:normalized.querySelector('.transcript').textContent===words,
        fallback:unsupported.querySelector('.font-word')?.textContent,
        system:document.documentElement.classList.contains('system-ink'),
        svg:sample[0].querySelectorAll('.salutation path').length,
        unsupported:sample.reduce((sum,p)=>sum+p.querySelectorAll('.body-ink .font-word').length,0),
        visible:long.querySelectorAll('.ink-word').length>100
      }
    },{fixture,variant})
    assert(result.normal&&result.scroll&&result.visible&&warned)
    assert.equal(result.system,variant==='offline')
    if(variant==='local'&&existsSync('private/letterforms.json')){
      assert.equal(result.fallback,'2026')
      assert(result.svg>5)
      assert.equal(result.unsupported,0)
    }else assert.equal(result.svg,0)
    console.log('Ink rendering passed',variant)
    await page.close()
  }
}finally{
  await browser.close()
  await server.close()
}
