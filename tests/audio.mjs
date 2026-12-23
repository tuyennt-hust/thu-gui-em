import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {randomInt} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {cues} from '../src/audio/config.ts'

const dir='.handover/phase-07/regression/'
mkdirSync(dir,{recursive:true})
const score=readFileSync('tools/score.py','utf8')
let cursor=0
for(const [name,[slot,duration]] of Object.entries(cues)){
  const pos=score.indexOf("('"+name+"',")
  assert(pos>cursor && slot===Object.keys(cues).indexOf(name))
  assert.equal(Number(score.slice(pos).split(',')[1]),duration)
  cursor=pos
}
const fixture=String(randomInt(10000)).padStart(4,'0')
process.env.TEST_FIXTURE=fixture
const server=await createServer({server:{host:'127.0.0.1',port:5295,watch:null}})
await server.listen()
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:390,height:844}})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('403'))errors.push(m.text())})
 await p.addInitScript(()=>{
   window.sources=[]
   window.contexts=0
   window.AudioContext=class extends AudioContext{
     constructor(){
       const t=performance.now()
       super()
       window.init=performance.now()-t
       window.ctx=this
       window.contexts++
     }
   }
   const connect=AudioNode.prototype.connect
   AudioNode.prototype.connect=function(...args){
     if(this instanceof AudioBufferSourceNode)this.volume=args[0]
     if(args[0] instanceof AudioDestinationNode){
       window.tap=this.context.createAnalyser()
       connect.call(this,tap)
     }
     return connect.apply(this,args)
   }
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     const name=this.loop?this.buffer.duration<115?'A':'B':args[1]/3
     sources.push({name,node:this,stage:document.body.dataset.stage,t:ctx.currentTime})
     this.addEventListener('ended',()=>this.done=true)
     return start.apply(this,args)
   }
   window.peak=()=>{
     const x=new Float32Array(tap.fftSize)
     tap.getFloatTimeDomainData(x)
     return Math.max(...x.map(Math.abs))
   }
   window.live=()=>sources.filter(s=>s.node.loop&&!s.node.done).map(s=>s.name)
 })
 const url=server.resolvedUrls.local[0]
 const button=p.locator('#audio')
 const seal=p.locator('#seal')
 const key=k=>p.keyboard.press(k)
 const wait=ms=>p.waitForTimeout(ms)
 const stage=name=>p.locator('[data-stage="'+name+'"]').waitFor()
 const live=()=>p.evaluate(()=>live())
 const unlock=async()=>{await seal.click();await p.locator('input').fill(fixture)}
 await p.route('**/local-audio/A',r=>r.fulfill({body:'broken',contentType:'audio/mpeg'}))
 await p.route('**/local-audio/B',r=>r.fulfill({status:204}))
 await p.goto(url)
 await seal.waitFor()
 assert.equal(await p.evaluate(()=>contexts),0)
 await seal.click()
 await key('Tab');await key('Tab')
 assert(await button.evaluate(el=>el.matches(':focus-visible')))
 await key('Enter')
 assert.equal(await button.getAttribute('aria-pressed'),'false')
 await p.reload()
 await seal.waitFor()
 assert.equal(await button.getAttribute('aria-pressed'),'false')
 await p.screenshot({path:dir+'muted-state.png'})
 await button.click()
 const heap=()=>p.evaluate(()=>performance.memory?.usedJSHeapSize)
 const before=await heap()
 await seal.click()
 await p.locator('input').fill(fixture==='0000'?'0001':'0000')
 await p.locator('[data-phase=wrong]').waitFor()
 await wait(600)
 assert.deepEqual(await live(),[])
 await p.locator('input').fill(fixture)
 await stage('letter-ready')
 assert.deepEqual(await live(),['A'])
 assert(await p.evaluate(()=>peak()>.001))
 await p.locator('.note').click()
 await stage('reading')
 await p.waitForFunction(()=>sources.some(s=>s.name===8))
 await key('Enter');await wait(100)
 assert(await p.evaluate(()=>sources.find(s=>s.name===8).node.volume.gain.value<.001))
 const turn=async(k='ArrowRight')=>{await key(k);await stage('reading')}
 for(let i=0;i<3;i++)await turn()
 assert.deepEqual(await live(),['A'])
 await turn()
 await wait(2350)
 assert.deepEqual(await live(),['A','B'])
 const power=await p.evaluate(()=>sources.filter(s=>s.node.loop).reduce((n,s)=>n+s.node.volume.gain.value**2,0))
 assert(Math.abs(power-1)<.015)
 await button.click();await wait(220)
 assert(await p.evaluate(()=>peak()<.0001))
 await button.click()
 const hidden=value=>p.evaluate(value=>{
   Object.defineProperty(document,'hidden',{value,configurable:true})
   document.dispatchEvent(new Event('visibilitychange'))
 },value)
 await hidden(true);await p.waitForFunction(()=>ctx.state==='suspended')
 const frozen=await p.evaluate(()=>ctx.currentTime)
 await wait(200)
 assert.equal(frozen,await p.evaluate(()=>ctx.currentTime))
 await hidden(false);await p.waitForFunction(()=>ctx.state==='running')
 await wait(3100)
 assert.deepEqual(await live(),['B'])
 await turn();await turn('ArrowLeft')
 assert.deepEqual(await live(),['B'])
 const trace=await p.evaluate(()=>sources.map(s=>[s.name,s.stage,+s.t.toFixed(2)]))
 console.log({trace,power,before,after:await heap(),initMs:await p.evaluate(()=>init)})
 for(const n of [0,1,2,3,4,5,6,7,8])assert(trace.some(t=>t[0]===n))
 await key('Escape');await stage('letter-ready');await wait(3450)
 assert.deepEqual(await live(),[])
 assert(await p.evaluate(()=>sources.some(s=>s.name===9)))
 await key('r')
 await p.emulateMedia({reducedMotion:'reduce'})
 for(let i=0;i<2;i++){
   await unlock();await stage('letter-ready');await p.locator('.note').click()
   for(let j=0;j<4;j++)await turn()
   assert.deepEqual(await live(),['A','B'])
   if(i){
     await key('Escape');await stage('letter-ready');await p.locator('.note').click()
     assert.deepEqual(await live(),['A','B'])
   }
   await key('r');await wait(150)
   assert.deepEqual(await live(),[])
 }
 assert.equal(await p.evaluate(()=>sources.filter(s=>s.name===8).length),trace.filter(t=>t[0]===8).length)
 assert.equal(await p.evaluate(()=>contexts),1)
 await p.unroute('**/local-audio/A')
 await p.route('**/local-audio/A',r=>r.fulfill({path:'public/audio/unspoken-words.mp3',contentType:'audio/mpeg'}))
 await p.reload();await unlock()
 await p.waitForFunction(()=>live().length===1)
 assert.deepEqual(await live(),['B']) // A slot used the longer file supplied by the route.
 await key('r')
 await p.addInitScript(()=>{
   Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})
   window.AudioContext=class {constructor(){throw Error('unavailable')}}
 })
 await p.reload();await button.click();await unlock();await stage('letter-ready')
 await p.locator('.note').click();await stage('reading')
 assert.deepEqual(errors,[])
 console.log('audio checks passed')
}finally{await browser.close();await server.close()}
