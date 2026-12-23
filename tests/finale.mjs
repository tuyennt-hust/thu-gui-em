import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {randomInt} from 'node:crypto'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {sample} from '../src/pages.ts'

const fixture=String(randomInt(10000)).padStart(4,'0')
process.env.TEST_FIXTURE=fixture
const dev=await createServer({server:{port:5260,host:'127.0.0.1',watch:null}})
await dev.listen()
const browser=await chromium.launch({channel:'chrome'})
try{
 for(const width of [1440,390]){
  const mobile=width===390
  const p=await browser.newPage({viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())})
  await p.addInitScript(()=>{
    window.finished=0
    window.stages=[]
    window.tracks=[]
    window.addEventListener('letter:stage',e=>stages.push(e.detail))
    window.addEventListener('letter:finished',()=>finished++)
    const connect=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(...args){
      if(this instanceof AudioBufferSourceNode)this.level=args[0]
      return connect.apply(this,args)
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.loop){
        tracks.push(this)
        this.addEventListener('ended',()=>this.done=true)
      }
      return start.apply(this,args)
    }
  })
  await p.goto(dev.resolvedUrls.local[0])
  const key=k=>p.keyboard.press(k)
  const stage=name=>p.waitForSelector('[data-stage='+name+']')
  async function unlock(){
    await p.click('#seal')
    await p.fill('input',fixture)
    await p.click('.note')
    await stage('reading')
  }
  async function lastPage(){
    for(let i=mobile?1:2;i<sample.length;i+=mobile?1:2)await key('ArrowRight')
    await p.waitForSelector('.thanks')
    assert.equal(await p.locator('.thanks').textContent(),'Cảm ơn em vì đã đọc đến tận đây.')
    assert.equal(await p.locator('.thanks').count(),1)
    assert(await p.locator('.thanks').evaluate(el=>el.parentElement.scrollHeight<=el.parentElement.clientHeight+1))
  }
  await unlock()
  await p.waitForFunction(()=>tracks.length===1)
  await lastPage()
  await p.waitForFunction(()=>tracks.length===2)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.waitForTimeout(5300)
  const flake=p.locator('.snow i').first()
  const y=await flake.evaluate(el=>el.getBoundingClientRect().y)
  await p.waitForTimeout(240)
  assert.notEqual(y,await flake.evaluate(el=>el.getBoundingClientRect().y))
  await p.click('nav button:nth-child(2)')
  await stage('book-closing')
  await key('Escape')
  await stage('returning')
  await p.waitForTimeout(1300)
  const level=()=>p.evaluate(()=>tracks[1].level.gain.value)
  const first=await level()
  assert(first>0&&first<1)
  await stage('farewell')
  assert(await level()<first)
  await p.waitForFunction(()=>finished===1)
  await p.waitForFunction(()=>tracks.every(s=>s.done))
  assert.deepEqual(await p.evaluate(()=>stages.slice(-3)),['book-closing','returning','farewell'])
  assert.deepEqual(await p.locator('.wish .transcript').allTextContents(),['Chúc em có một Giáng sinh','và một năm mới an lành.'])
  assert(await p.locator('.wish p').evaluateAll(lines=>lines.every(l=>l.scrollWidth<=l.clientWidth+1)))
  if(existsSync('private/letterforms.json'))assert(await p.locator('.wish svg').count()>0)
  assert(await p.locator('#seal').evaluate(el=>el===document.activeElement))
  await p.click('#seal')
  await key('Escape')
  await stage('farewell')
  await p.emulateMedia({reducedMotion:'reduce'})
  await unlock()
  await p.waitForFunction(()=>tracks.length===3)
  assert(await p.evaluate(()=>tracks[0].buffer===tracks[2].buffer))
  assert.equal(await p.locator('.wish').count(),0)
  await lastPage()
  await key('Escape')
  await stage('farewell')
  assert.equal(await p.evaluate(()=>finished),2)
  assert.equal(await p.locator('.snow').count(),1)
  await key('r')
  await stage('idle')
  assert.equal(await p.locator('.snow,.wish,.book,.rig,[data-winter]').count(),0)
  await unlock()
  await lastPage()
  await p.emulateMedia({reducedMotion:'no-preference'})
  await key('Escape')
  await stage('returning')
  await key('r')
  await stage('idle')
  assert.equal(await p.locator('.snow,.wish,.book,.rig,[data-winter]').count(),0)
  assert.deepEqual(errors,[])
  console.log(width,'finale, fade, reread and reset passed')
  await p.close()
 }
}finally{await browser.close();await dev.close()}
