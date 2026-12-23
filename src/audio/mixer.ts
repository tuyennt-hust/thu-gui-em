import { sound } from './config'

export function gain(context:AudioContext,output:AudioNode,value:number){
  const node=context.createGain()
  node.gain.value=value
  node.connect(output)
  return node
}

export function smooth(node:GainNode,volume:number,time=.035){
  const now=node.context.currentTime
  node.gain.cancelScheduledValues(now)
  node.gain.setTargetAtTime(volume,now,time/4)
}

export function mixer(context:AudioContext,muted:boolean){
  const limiter=context.createDynamicsCompressor()
  limiter.threshold.value=-6
  limiter.knee.value=4
  limiter.ratio.value=18
  limiter.attack.value=.003
  limiter.release.value=.18
  limiter.connect(context.destination)
  const master=gain(context,limiter,muted?0:sound.master)
  return {
    master,
    music:gain(context,master,sound.music),
    effects:gain(context,master,sound.effects)
  }
}

export async function decode(context:AudioContext,path:string){
  const response=await fetch(import.meta.env.BASE_URL+path)
  if(!response.ok)throw Error('Audio unavailable')
  return context.decodeAudioData(await response.arrayBuffer())
}
