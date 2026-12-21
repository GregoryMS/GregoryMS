import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {build} from 'esbuild'
import {Resvg} from '@resvg/resvg-js'
import {icon} from './pieces.js'
const read=f=>fs.readFileSync(f,'utf8')
const files={}
for(const f of ['index.html','app.css','manifest.webmanifest'])files[f]=read('public/'+f)
for(const width of [180,192,512])files[width+'.png']=new Resvg(icon,{fitTo:{mode:'width',value:width}}).render().asPng().toString('base64')
const out=await build({entryPoints:['app.js'],bundle:true,minify:true,target:'es2022',write:false})
files['app.js']=out.outputFiles[0].text
files['sf17.1.js']=read('node_modules/stockfish/src/stockfish-17.1-lite-single-03e3232.js')
files['credits.txt']='Gregle Chess\n\nStockfish.js 17.1 Lite, single-threaded, by Nathan Rugg, Chess.com and the Stockfish contributors. GPLv3. Corresponding source and build instructions:\nhttps://github.com/nmrugg/stockfish.js/tree/602fd7e1a571a2be71f242942db90483731f2a1f\nhttps://github.com/nmrugg/stockfish.js/archive/602fd7e1a571a2be71f242942db90483731f2a1f.zip\n\nchess.js 1.4.0\n'+read('node_modules/chess.js/LICENSE')+'\n'+read('node_modules/stockfish/Copying.txt')
const version=createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,12)
files['sw.js']=read('public/sw.js').replace('VERSION',version).replace('FILES',JSON.stringify(Object.keys(files)))
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('assets.js','export default '+JSON.stringify(files))
await build({entryPoints:['worker.js'],format:'esm',bundle:true,minify:true,target:'es2022',outfile:'dist/worker.js'})
