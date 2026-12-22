import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import { randomInt } from 'node:crypto'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { pinLength } from './src/pin-rule.ts'

mkdirSync('test-results',{recursive:true})
const fixture = '0' + String(randomInt(1000)).padStart(3,'0')
process.env.TEST_FIXTURE = fixture
const dev = await createServer({server:{host:'127.0.0.1',port:5190}})
await dev.listen()
delete process.env.TEST_FIXTURE
const built = await preview({preview:{host:'127.0.0.1',port:4190}})
const browser = await chromium.launch({channel:'chrome'})
const errors = []
try {
  for (const [width,height,prod] of [[1440,900,false],[390,844,false],[360,800,false],[1440,900,true]]) {
    const mobile = width < 500
    const url = (prod ? built : dev).resolvedUrls.local[0]
    const page = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      reducedMotion:width === 360 ? 'reduce':'no-preference',permissions:['clipboard-read','clipboard-write']})
    page.setDefaultTimeout(4000)
    page.on('pageerror', e=>errors.push(e.message))
    page.on('response', r=>{if(r.status()>=400 && !(r.url().endsWith('/check') && r.status()===403)) errors.push(r.url())})
    await page.goto(url)
    const seal = page.locator('#seal')
    const dialog = page.getByRole('dialog')
    const field = page.getByLabel('Mật mã gồm bốn chữ số')
    const focused = el=>el.evaluate(n=>n===document.activeElement)
    async function shot(name){
      assert.equal(await field.inputValue(),'')
      await page.waitForTimeout(390)
      await page.screenshot({path:'test-results/'+width+'-'+name+'.png'})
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
      if(width===360) assert.equal(await page.locator('.slots').evaluate(n=>getComputedStyle(n).animationName),'none')
      await shot('wrong')
      await page.evaluate(code=>navigator.clipboard.writeText(code),fixture)
      await page.keyboard.press('Control+v')
      await page.evaluate(()=>navigator.clipboard.writeText(''))
      await page.locator('[data-phase=ready] #seal').waitFor()
      assert(await focused(seal))
      await shot('success')
      await page.locator('[data-phase=closed] #seal').waitFor()
      if(mobile){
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
