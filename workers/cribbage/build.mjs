import fs from 'node:fs'
import {createHash} from 'node:crypto'
const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webmanifest:'application/manifest+json',png:'image/png'}
const assets={}
for(const file of fs.readdirSync('public')){
  const ext=file.split('.').pop()
  if(!types[ext]) throw Error(file)
  assets['/'+file]=[types[ext]+(ext==='png'?'':'; charset=utf-8'),fs.readFileSync('public/'+file,ext==='png'?'base64':'utf8')]
}
// Deliver the game logic and styling in the initial HTML, including on slow networks.
const code=assets['/game.js'][1].replace(/^export /gm,'')+'\n'+assets['/app.js'][1].replace(/^import .*$/m,'')
new Function(code) // Catch identifier collisions when combining modules.
assets.scriptHash=createHash('sha256').update(code).digest('base64')
assets['/index.html'][1]=assets['/index.html'][1]
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+assets['/style.css'][1]+'</style>')
  .replace('<script type="module" src="./app.js"></script>',()=>'<script type="module">'+code+'</script>')
const version=createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0,12)
assets['/sw.js'][1]=assets['/sw.js'][1].replace('BUILD_VERSION',version)
fs.writeFileSync('assets.js','export default '+JSON.stringify(assets))
