import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {randomInt} from 'node:crypto'
import assert from 'node:assert/strict'
import {sample,useLetter,pages} from '../src/pages.ts'

for(const input of [null,[],[null,null],[{},{}],[{paragraphs:['']}],sample.slice(1)]){
  useLetter(input)
  assert.equal(pages,sample)
}
useLetter(sample.slice(0,4))
assert.equal(pages.length,4)
useLetter(null)

const fixture=String(randomInt(10000)).padStart(4,'0')
process.env.TEST_FIXTURE=fixture
delete process.env.LOCAL_LETTER_PREVIEW
const dev=await createServer({server:{host:'127.0.0.1',port:5273,watch:null}})
await dev.listen()
const browser=await chromium.launch({channel:'chrome'})
try{
  const p=await browser.newPage({viewport:{width:390,height:844}})
  let errors=0
  p.on('pageerror',()=>errors++)
  await p.goto(dev.resolvedUrls.local[0])
  const stage=s=>p.waitForSelector('[data-stage="'+s+'"]')
  async function unlock(){
    await p.click('#seal')
    const response=p.waitForResponse(r=>r.url().endsWith('/check'))
    await p.fill('input',fixture)
    const result=await response
    assert.equal(result.status(),200)
    assert((await result.json()).pages===null)
    assert.equal(result.headers()['cache-control'],'no-store')
  }
  async function reset(){
    await p.keyboard.press('r')
    await stage('idle')
    assert.equal(await p.locator('.book,.rig,.wish,.snow').count(),0)
  }
  for(const name of ['unlocking','focusing','unsealing','opening','extracting','letter-ready']){
    await unlock()
    await stage(name)
    await reset()
  }
  for(const name of ['book-opening','reading','page-turning','book-closing']){
    await p.emulateMedia({reducedMotion:'reduce'})
    await unlock()
    await stage('letter-ready')
    await p.emulateMedia({reducedMotion:'no-preference'})
    await p.click('.note')
    if(name!=='book-opening'){
      await stage('reading')
      assert(await p.evaluate(async()=>{
        const {pages,sample}=await import('/thu-gui-em/src/pages.ts')
        return pages===sample
      }))
      if(name==='page-turning')await p.keyboard.press('ArrowRight')
      if(name==='book-closing')await p.keyboard.press('Escape')
    }
    await stage(name)
    await reset()
  }
  assert.equal(errors,0)
  console.log('Sample fallback and stage resets passed')
}finally{await browser.close();await dev.close()}
