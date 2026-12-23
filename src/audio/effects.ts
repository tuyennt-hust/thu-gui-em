import {cues,sound,type Cue} from './config'
import {gain, smooth} from './mixer'

// Only the first gesture needs a sound before the effects bank is decoded.
// A short damped vibration under a soft grain of wax, about 2,560 samples.
function contact(ctx:AudioContext){
  const buffer=ctx.createBuffer(1,2560,16000)
  const data=buffer.getChannelData(0)
  let grain=0
  for(let i=0;i<data.length;i++){
    const t=i/16000
    grain=.72*grain+.28*(Math.random()-.5)
    const envelope=Math.min(1,t*240)*Math.exp(-48*t)
    data[i]=envelope*(.48*Math.sin(2*Math.PI*184*t)+grain)
  }
  return buffer
}

export function foley(ctx:AudioContext,bus:GainNode,bank:Promise<AudioBuffer|null>){
  const live=new Set<AudioBufferSourceNode>()
  let ready:AudioBuffer|null=null
  void bank.then(buffer=>{ready=buffer})
  let generation=0,penId=0
  let pen:GainNode|undefined
  function lift(){
    penId++
    if(pen)smooth(pen,0,.018)
    pen=undefined
  }
  function play(name:Cue){
    if(name==='pen'){
      lift()
      if(!sound.penEnabled)return
    }
    const ticket=generation,line=penId,when=performance.now()
    function fire(buffer:AudioBuffer|null){
      if(!buffer||ticket!==generation||performance.now()-when>280||ctx.state!=='running')return
      if(name==='pen'&&line!==penId)return
      const [slot,length,group,trim]=cues[name]
      if(!trim)return
      const node=ctx.createBufferSource()
      node.buffer=buffer
      node.playbackRate.value=.96+.08*Math.random()
      const volume=gain(ctx,bus,sound[group]*trim)
      if(name==='pen')pen=volume
      node.connect(volume)
      live.add(node)
      node.onended=()=>{
        live.delete(node)
        node.disconnect()
        volume.disconnect()
        if(pen===volume)pen=undefined
      }
      node.start(0,3*slot,length)
    }
    if(!ready&&name==='touch'&&ctx.state==='running')fire(contact(ctx))
    else if(ready)fire(ready)
    else void bank.then(fire).catch(()=>{})
  }
  return {play,lift,reset(){
    generation++
    lift()
    live.forEach(node=>node.stop())
    live.clear()
  }}
}
