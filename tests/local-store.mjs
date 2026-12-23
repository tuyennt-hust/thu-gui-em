// Test-only persistent adapter. Real deployments require the shared Redis store.
import {DatabaseSync} from 'node:sqlite'

export function localStore(path=':memory:',clock=Date.now){
  const db=new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS entry (k TEXT PRIMARY KEY, v TEXT, expires INTEGER)')
  const get=db.prepare('SELECT v,expires FROM entry WHERE k=? AND expires>?')
  const write=db.prepare('INSERT OR REPLACE INTO entry VALUES (?,?,?)')
  const take=db.prepare('DELETE FROM entry WHERE k=? AND expires>? RETURNING v')
  return {
    close:()=>db.close(),
    put:(k,v,ttl)=>write.run(k,v,clock()+1000*ttl),
    get:k=>get.get(k,clock())?.v,
    take:k=>take.get(k,clock())?.v,
    allow(scope,correct,shortLimit,dailyLimit){
      db.exec('BEGIN IMMEDIATE')
      try{
        const now=clock()
        const first=get.get(scope+'s',now)
        const day=get.get(scope+'d',now)
        const used=Number(first?.v||0),daily=Number(day?.v||0)
        if(used>=shortLimit||daily>=dailyLimit)return false
        if(!correct){
          write.run(scope+'s',used+1,now+900000)
          write.run(scope+'d',daily+1,day?.expires??now+86400000)
        }
        return true
      }finally{db.exec('COMMIT')}
    }
  }
}
