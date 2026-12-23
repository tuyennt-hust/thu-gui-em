import { defineConfig, type Connect } from 'vite'
import { readFileSync, existsSync } from 'node:fs'
import { pinLength, validPin } from './src/pin-rule.ts'
import { tracks, sound } from './src/audio/config.ts'
import { readFile } from 'node:fs/promises'

const base = '/thu-gui-em/'
const desk = '.reference/desk.webp'
const artwork: Connect.NextHandleFunction = (req, res, next) => {
  if (req.url !== base + 'desk.webp') return next()
  if (!existsSync(desk)) { res.writeHead(404).end(); return }
  res.writeHead(200, {'Content-Type':'image/webp'}).end(readFileSync(desk))
}

export default defineConfig({
  base,
  server: {watch:{ignored:['**/.handover/**','**/test-results/**','**/private/**']},
    fs:{deny:['.env*','*.{crt,pem}','**/.git/**','**/private/**','**/.reference/**','**/.handover/**','**/test-results/**']}},
  plugins: [{
    name: 'local-preview',
    configurePreviewServer(server) { server.middlewares.use(artwork) },
    configureServer(server) {
      const fixture = process.env.TEST_FIXTURE
      const allowLetter = fixture===undefined || process.env.LOCAL_LETTER_PREVIEW==='1'
      server.middlewares.use(artwork)
      server.middlewares.use((req,res,next) => {
        const id = req.url===base+'local-audio/A'?'A':req.url===base+'local-audio/B'?'B':null
        if(id && req.method==='GET'){
          res.setHeader('Cache-Control','no-store')
          const file=tracks[id].file
          if(sound.musicMode==='temporary'||!/^[-\w ]+\.mp3$/i.test(file)){
            res.writeHead(204).end()
            return
          }
          void readFile('private/audio/'+file).then(
            data=>res.writeHead(200,{'Content-Type':'audio/mpeg'}).end(data),
            ()=>res.writeHead(204).end()
          )
          return
        }
        if(req.url===base+'letterforms'){
          const file='private/letterforms.json'
          res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(existsSync(file)?readFileSync(file):'null')
          return
        }
        if (req.url !== base + 'check' || req.method !== 'POST') return next()
        let body = ''
        req.on('data', part => { if (body.length <= pinLength) body += part })
        req.on('end', () => {
          const file = 'private/test.pin'
          const pin = fixture ?? (existsSync(file) ? readFileSync(file,'utf8') : '')
          res.setHeader('Cache-Control','no-store')
          if(!validPin(pin)||body!==pin){
            res.writeHead(validPin(pin)?403:503).end()
            return
          }
          // The development-only response is the sole route to local copy.
          const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress??'')
          if(!allowLetter||!local||req.headers['sec-fetch-site']!=='same-origin'){
            res.writeHead(204).end()
            return
          }
          void readFile('private/letter.json').then(
            data=>res.writeHead(200,{'Content-Type':'application/json'}).end(data),
            ()=>res.writeHead(204).end()
          )
        })
      })
    }
  }]
})
