import {copyFile,mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
const root='cloud-output'
const target=root+'/thu-gui-em'
await mkdir(root,{recursive:true})
const allowed=new Set(['thu-gui-em','thu-gui-em/index.html'])
const files=[]
for(const dir of ['assets','audio','fonts']){
  allowed.add('thu-gui-em/'+dir)
  for(const name of await readdir('dist/'+dir)){
    const file=dir+'/'+name
    if(!/^(assets\/index-[\w-]+\.(js|css)|audio\/(effects\.wav|first-snow\.mp3|unspoken-words\.mp3)|fonts\/(GreatVibes\.ttf|OFL-GreatVibes\.txt))$/.test(file))
      throw Error('Unexpected build asset')
    allowed.add('thu-gui-em/'+file)
    files.push(file)
  }
}
for(const name of await readdir(root,{recursive:true})){
  if(!allowed.has(name.replaceAll('\\','/')))throw Error('Stale cloud output. Build from a clean checkout.')
}
for(const dir of ['assets','audio','fonts'])await mkdir(target+'/'+dir,{recursive:true})
for(const file of files)await copyFile('dist/'+file,target+'/'+file)
const html=await readFile('dist/index.html','utf8')
if(!html.includes('<head>'))throw Error('Missing shell')
await writeFile(target+'/index.html',html.replace('<head>','<head><meta name="letter-runtime" content="secure">'))
