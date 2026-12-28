import fs from 'node:fs'
const types={'index.html':'text/html;charset=UTF-8','app.js':'text/javascript','style.css':'text/css','sw.js':'text/javascript','app.webmanifest':'application/manifest+json','food.webp':'image/webp','icon.svg':'image/svg+xml','icon.png':'image/png','icon-180.png':'image/png','icon-192.png':'image/png','icon-32.png':'image/png','logo.woff':'font/woff'}
const assets={}
for(const [file,mime] of Object.entries(types))assets[file==='index.html'?'/':'/'+file]=[mime,fs.readFileSync(new URL(file,import.meta.url)).toString('base64')]
process.stdout.write(fs.readFileSync(new URL('worker.mjs',import.meta.url),'utf8').replace('/*ASSETS*/{}',JSON.stringify(assets)))
