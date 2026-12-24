import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import { randomInt } from 'node:crypto'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { pinLength } from './src/pin-rule.mjs'
import { sample } from './src/pages.ts'

const dir = '.handover/phase-08/regression/'
mkdirSync(dir,{recursive:true})
const fixture = '0' + String(randomInt(1000)).padStart(3,'0')
process.env.TEST_FIXTURE = fixture
const dev = await createServer({server:{host:'127.0.0.1',port:5190,watch:null}})
await dev.listen()
delete process.env.TEST_FIXTURE
const built = await preview({preview:{host:'127.0.0.1',port:4190}})
const browser = await chromium.launch({channel:'chrome'})
const errors = []
try {
  for (const [width,height,prod,reduce=false] of [[390,844,false],[1440,900,false],[360,800,false,true],[844,390,false],[1920,1080,false],[1366,768,false],[768,1024,false],[1440,900,true]]) {
    const mobile = width < 900
    const record = process.env.RECORD && !prod && [390,1440].includes(width)
    const url = (prod ? built : dev).resolvedUrls.local[0]
    const page = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      reducedMotion:reduce ? 'reduce':'no-preference',permissions:['clipboard-read','clipboard-write']})
    page.setDefaultTimeout(10000)
    await page.addInitScript(()=>{
      window.stages=[]
      window.ink=[]
      window.addEventListener('handwriting:line-start',e=>{
        if(e.detail.kind==='salutation') requestAnimationFrame(()=>{
          window.penOrder=[...document.querySelectorAll('.salutation path')].map(p=>getComputedStyle(p).visibility==='visible')
        })
      })
      for(const type of ['start','line-start','pause','skip','complete']){
        window.addEventListener('handwriting:'+type,e=>window.ink.push({type,...e.detail}))
      }
      window.samples=[]
      function measure(time){
        const b=document.querySelector('.note').getBoundingClientRect()
        window.samples.push([time,Math.min(b.x,b.y,innerWidth-b.right,innerHeight-b.bottom)])
        if(document.body.dataset.stage!=='letter-ready') requestAnimationFrame(measure)
      }
      window.addEventListener('letter:stage',e=>{
        window.stages.push(e.detail)
        if(e.detail==='extracting') requestAnimationFrame(measure)
      })
    })
    page.on('pageerror', e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('403')) errors.push(m.text())})
    page.on('response', r=>{if(r.status()>=400 && !(r.url().endsWith('/check') && r.status()===403)) errors.push(r.url())})
    await page.goto(url)
    const seal = page.locator('#seal')
    const dialog = page.getByRole('dialog')
    const field = page.getByLabel('Mật mã gồm bốn chữ số')
    const focused = el=>el.evaluate(n=>n===document.activeElement)
    async function shot(name){
      assert.equal(await field.inputValue(),'')
      await page.waitForTimeout(390)
      await page.screenshot({path:dir+width+'-'+name+'.png'})
    }
    async function openWax(){
      const box = await page.locator('.desk').boundingBox()
      const x = box.x + box.width*909/1281, y = box.y + box.height*580/861
      const hit = await seal.boundingBox()
      assert(hit.width>=48 && Math.abs(hit.x+hit.width/2-x)<1 && Math.abs(hit.y+hit.height/2-y)<1)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
      if(mobile) await page.touchscreen.tap(x,y)
      else await page.mouse.click(x,y)
      await dialog.waitFor()
    }
    await seal.waitFor()
    if(!prod) await shot('closed')
    await openWax()
    if(prod){
      assert(await field.isHidden())
      assert(await page.locator('#feedback').isVisible())
      await shot('production')
    } else {
      assert(await focused(field))
      assert.equal(await page.locator('.slots > i').count(),pinLength)
      await shot('dialog')
      await page.keyboard.press('Tab')
      assert(await focused(page.locator('#close')))
      await page.keyboard.press('Shift+Tab')
      assert(await focused(field))
      await page.keyboard.press('Escape')
      assert(await focused(seal))
      await page.keyboard.press('Enter')
      await page.locator('#close').click()
      assert(await focused(seal))
      await page.keyboard.press('Space')
      await page.keyboard.type('12')
      await page.keyboard.press('Backspace')
      assert.equal(await field.inputValue(),'1')
      await page.keyboard.type('234')
      await page.getByText('Thử lại một lần nữa nhé!').waitFor()
      assert(await focused(field))
      if(reduce) assert.equal(await page.locator('.slots').evaluate(n=>getComputedStyle(n).animationName),'none')
      await shot('wrong')
      await page.evaluate(code=>navigator.clipboard.writeText(code),fixture)
      await page.keyboard.press('Control+v')
      await page.evaluate(()=>navigator.clipboard.writeText(''))
      const ready = page.locator('[data-stage=letter-ready] .note')
      if(!reduce){
        await page.mouse.dblclick(width/2,height/2)
        for(const state of ['focusing','opening','extracting']){
          await page.locator('[data-stage='+state+']').waitFor({state:'attached'})
          if(state==='extracting') await page.waitForTimeout(410)
          await shot(state)
        }
      }
      await ready.waitFor()
      assert(await focused(ready))
      const box = await ready.boundingBox()
      assert(box.x>0 && box.y>0 && box.x+box.width<width && box.y+box.height<height)
      assert.deepEqual(await page.evaluate(()=>window.stages.slice(-6)),['unlocking','focusing','unsealing','opening','extracting','letter-ready'])
      await shot('success')
      const samples=await page.evaluate(()=>window.samples)
      if(!reduce){
        const clearance=Math.min(...samples.map(s=>s[1]))
        console.log(width,'minimum paper clearance',clearance,'fps',Math.round((samples.length-1)*1000/(samples.at(-1)[0]-samples[0][0])))
        assert(clearance>=0)
      }
      const reading=page.locator('[data-stage=reading] .spread')
      const waitRead=async()=>reading.waitFor()
      const current=async()=>Number(await reading.locator('article').first().getAttribute('data-page'))
      const step=[844,1366,1440,1920].includes(width)?2:1
      const total=sample.length
      await page.waitForTimeout(700)
      await shot('closed-book')
      if(width===1440) await page.keyboard.press('Space')
      else if(mobile) await ready.tap()
      else await page.keyboard.press('Enter')
      if(!reduce){
        await shot('cover')
        await page.waitForTimeout(600)
        await shot('book-opening')
      }
      await waitRead()
      assert.equal(await current(),1)
      assert(await page.getByRole('button',{name:'Trang trước'}).isDisabled())
      if(!reduce){
        await page.waitForFunction(()=>window.penOrder!==undefined)
        if(existsSync('private/letterforms.json')){
          const visible=await page.evaluate(()=>window.penOrder)
          assert(visible.length>5)
          assert(visible[0]&&!visible.at(-1))
          assert(!visible.slice(visible.indexOf(false)).includes(true))
        }
        assert.equal(await page.evaluate(()=>window.ink[1].kind),'salutation')
        if(width===1366)await page.keyboard.press('Enter')
        else await reading.locator('.right').dblclick()
        assert.equal(await current(),1)
        assert.equal(await page.evaluate(()=>window.ink.filter(e=>e.type==='skip').length),1)
        await page.waitForTimeout(350)
      }
      assert(!await reading.getAttribute('data-writing'))
      await shot('first')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await current(),1)
      await reading.locator('.right').click()
      if(!reduce){
        await page.keyboard.press('ArrowRight')
        await shot('turn')
      }
      await waitRead()
      assert.equal(await current(),1+step)
      if(width===390){
        await page.setViewportSize({width:844,height:390})
        await page.locator('.double [data-page="2"]').waitFor()
        await page.setViewportSize({width,height})
        await page.locator('.book:not(.double) [data-page="2"]').waitFor()
      }
      if(width===1440){
        await page.mouse.move(width*.3,height/2)
        await page.mouse.down()
        await page.mouse.move(width*.7,height/2,{steps:5})
        await page.mouse.up()
      }else await page.keyboard.press('ArrowLeft')
      await waitRead()
      assert.equal(await current(),1)
      assert(!await reading.getAttribute('data-writing'))
      const bounds=await reading.boundingBox()
      await page.mouse.move(bounds.x+bounds.width*.8,height/2)
      await page.mouse.down()
      await page.mouse.move(bounds.x+bounds.width*.2,height/2,{steps:6})
      await page.mouse.up()
      await waitRead()
      assert.equal(await current(),1+step)
      for(let n=1+step;n<=total;n+=step){
        assert.equal(await current(),n)
        if(n===total+1-step){
          await page.keyboard.press('Space')
          assert(!await reading.getAttribute('data-writing'))
        }
        assert(await reading.locator('article').evaluateAll(els=>els.every(el=>{
          const r=el.getBoundingClientRect()
          return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight &&
            el.querySelector('.prose').getBoundingClientRect().bottom<el.querySelector('footer').getBoundingClientRect().top
        })))
        if(n+step<=total){
          await page.getByRole('button',{name:'Trang sau'}).click()
          await waitRead()
        }
      }
      await shot('last')
      await page.keyboard.press('ArrowRight')
      assert.equal(await current(),total+1-step)
      await page.locator('.thanks').waitFor()
      assert(await page.locator('.last-page .prose').evaluate(el=>{
        const signature=el.querySelector('address')
        return el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1&&
          (!signature||signature.getBoundingClientRect().bottom<=el.querySelector('.thanks').getBoundingClientRect().top)
      }))
      assert.equal(await page.locator('.snow i').count(),38)
      await shot('thanks')
      // The normal close/reopen path remains available before the last page.
      await page.keyboard.press('ArrowLeft')
      await waitRead()
      assert.equal(await page.locator('.thanks').count(),0)
      await page.keyboard.press('Escape')
      await ready.waitFor()
      await ready.click()
      await waitRead()
      assert(!await reading.getAttribute('data-writing'))
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('r')
      assert(await focused(seal))
      if(width===390){
        await page.emulateMedia({reducedMotion:'reduce'})
        await openWax()
        await field.fill(fixture)
        await ready.waitFor()
        await page.emulateMedia({reducedMotion:'no-preference'})
        await ready.click()
        await waitRead()
        assert(await reading.getAttribute('data-writing'))
        await page.keyboard.press('r')
        const count=await page.evaluate(()=>window.ink.length)
        await page.waitForTimeout(750)
        assert.equal(await page.evaluate(()=>window.ink.length),count)
        assert(await focused(seal))
      }
      if(record){
        const demo=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
          recordVideo:{dir,size:{width,height}}})
        await demo.goto(url)
        await demo.locator('#seal').waitFor()
        await demo.waitForTimeout(750)
        await demo.locator('#seal').click()
        await demo.waitForTimeout(700)
        await demo.locator('input').fill(fixture)
        await demo.locator('[data-stage=letter-ready]').waitFor({timeout:12000})
        await demo.waitForTimeout(1000)
        await demo.locator('.note').click()
        await demo.locator('[data-stage=reading]').waitFor()
        for(let n=step;n<total;n+=step){
          await demo.locator('.spread[data-writing]').waitFor({state:'detached',timeout:50000})
          await demo.waitForTimeout(850)
          await demo.locator('.spread>.right').click()
          await demo.locator('[data-stage=reading]').waitFor()
        }
        await demo.locator('.spread[data-writing]').waitFor({state:'detached',timeout:50000})
        await demo.waitForTimeout(1600)
        const video=demo.video()
        await demo.close()
        await video.saveAs(dir+width+'.webm')
        await video.delete()
      }
      if(width<500){
        await page.setViewportSize({width:height,height:width})
        await page.waitForTimeout(150)
        await shot('rotation')
        await openWax()
        await page.setViewportSize({width,height:300})
        await page.waitForTimeout(150)
        const rect = await field.boundingBox()
        assert(rect.y>0 && rect.y+rect.height<300)
        await shot('keyboard')
      }
    }
    console.log(width,height,prod?'preview':'dev','passed')
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  await dev.close()
  await built.close()
}
