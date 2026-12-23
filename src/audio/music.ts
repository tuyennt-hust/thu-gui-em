import { sound,tracks,type Track } from './config'
import { decode,gain } from './mixer'

async function load(ctx:AudioContext,id:Track){
  if(import.meta.env.DEV && sound.musicMode!=='temporary'){
    try{
      const response=await fetch(import.meta.env.BASE_URL+'local-audio/'+id)
      if(response.status===200)return await ctx.decodeAudioData(await response.arrayBuffer())
    }catch{ /* Missing or undecodable authorized file. */ }
  }
  if(sound.musicMode==='external')return null
  return decode(ctx,'audio/'+tracks[id].temporary).catch(()=>null)
}

function voice(ctx:AudioContext,bus:GainNode,id:Track,buffer:AudioBuffer){
  const source=ctx.createBufferSource()
  source.buffer=buffer
  source.loop=tracks[id].loop
  const volume=gain(ctx,bus,0)
  source.connect(volume)
  source.start(0,Math.max(0,tracks[id].offset)%buffer.duration)
  let at=0,duration=0
  let curve=(t:number)=>0
  let timer:number|undefined
  let ended=false
  function stop(){
    clearTimeout(timer)
    if(ended)return
    ended=true
    source.stop()
    source.disconnect()
    volume.disconnect()
  }
  source.onended=stop
  // Keep the curve in audio time so an interrupted fade can reverse at its exact level.
  function fade(seconds:number,shape:'in'|'out'|'rise'|'fall'){
    clearTimeout(timer)
    const now=ctx.currentTime
    const start=curve(duration?Math.min(1,(now-at)/duration):1)
    const level=tracks[id].level
    at=now
    duration=Math.max(.02,seconds)
    curve=t=>{
      if(shape==='rise')return start+(level-start)*Math.sin(t*Math.PI/2)
      if(shape==='fall')return start*Math.cos(t*Math.PI/2)
      if(shape==='out')return start*(1-t)
      return start+(level-start)*t
    }
    const param=volume.gain
    param.cancelScheduledValues(now)
    param.setValueAtTime(start,now)
    for(let n=1;n<=80;n++)param.linearRampToValueAtTime(curve(n/80),now+duration*n/80)
    if(shape==='fall'||shape==='out'){
      const retire=()=>{
        if(ctx.currentTime>=at+duration)stop()
        else timer=window.setTimeout(retire,250)
      }
      timer=window.setTimeout(retire,seconds*1000+20)
    }
  }
  return {stop,fade,get ended(){return ended}}
}

export function soundtrack(ctx:AudioContext,bus:GainNode){
  const buffers=new Map<Track,Promise<AudioBuffer|null>>()
  const voices=new Map<Track,ReturnType<typeof voice>>()
  let selected:Track='A'
  let playing=false
  let generation=0
  function prepare(id:Track){
    if(!buffers.has(id))buffers.set(id,load(ctx,id).catch(()=>null).then(buffer=>{
      if(!buffer)buffers.delete(id)
      return buffer
    }))
    return buffers.get(id)!
  }
  async function play(){
    const ticket=++generation
    const id=selected
    playing=true
    const buffer=await prepare(id)
    if(ticket!==generation)return
    if(!buffer){
      if(id==='B'){
        selected='A'
        if(!voices.get('A')||voices.get('A')?.ended)await play()
      }else playing=false
      return
    }
    const previous=voices.get('A')
    let current=voices.get(id)
    if(!current||current.ended){
      current=voice(ctx,bus,id,buffer)
      voices.set(id,current)
    }
    if(id==='B'&&previous&&!previous.ended){
      previous.fade(sound.crossfade,'fall')
      current.fade(sound.crossfade,'rise')
    }else current.fade(sound.fadeIn,'in')
    if(id==='A')void prepare('B')
  }
  function start(){if(!playing)void play().catch(()=>{})}
  return {
    prepare,start,
    arrive(){
      if(selected==='B')return
      selected='B'
      void play().catch(()=>{})
    },
    close(seconds:number=sound.fadeOut){
      generation++
      playing=false
      voices.forEach(v=>{if(!v.ended)v.fade(seconds,'out')})
    },
    reset(){
      generation++
      selected='A'
      playing=false
      voices.forEach(v=>v.stop())
      voices.clear()
    }
  }
}
