// One counter per invitation, shared by every client and instance. The short
// window starts its cooldown on the last failure, not on the first.
const limitScript = `
local short = tonumber(redis.call('GET',KEYS[1]) or '0')
local day = tonumber(redis.call('GET',KEYS[2]) or '0')
if short >= tonumber(ARGV[1]) or day >= tonumber(ARGV[2]) then return 0 end
if ARGV[3] == '0' then
  redis.call('INCR',KEYS[1])
  redis.call('EXPIRE',KEYS[1],900)
  if redis.call('INCR',KEYS[2]) == 1 then redis.call('EXPIRE',KEYS[2],86400) end
end
return 1`

export function redisStore(env){
  const url=new URL(env.UPSTASH_REDIS_REST_URL)
  const token=env.UPSTASH_REDIS_REST_TOKEN
  if(url.protocol!=='https:' || !url.hostname.endsWith('.upstash.io') || !token)throw Error('Storage unavailable')
  async function command(...args){
    const response=await fetch(url.origin,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(args.map(String))
    })
    if(!response.ok)throw Error('Storage unavailable')
    const reply=await response.json()
    if(reply.error||!Object.hasOwn(reply,'result'))throw Error('Storage unavailable')
    return reply.result
  }
  return {
    async allow(scope,correct,short,daily){
      const prefix='letter:{'+scope+'}'
      return await command('EVAL',limitScript,2,prefix+':short',prefix+':daily',short,daily,correct?1:0)===1
    },
    async put(key,value,ttl){
      if(await command('SET',key,value,'EX',ttl)!=='OK')throw Error('Storage unavailable')
    },
    // Use the write-capable script path for admission immediately after SET.
    get:key=>key.startsWith('invite:')
      ? command('EVAL',"return redis.call('GET',KEYS[1])",1,key)
      : command('GET',key),
    async publish(key,value){
      if(!key.startsWith('assets:')||await command('SET',key,value,'NX')!=='OK')
        throw Error('Cannot create asset')
    },
    take:key=>command('GETDEL',key)
  }
}
