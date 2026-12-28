import fs from 'node:fs'
const types={'index.html':'text/html;charset=UTF-8','app.js':'text/javascript','style.css':'text/css','sw.js':'text/javascript','app.webmanifest':'application/manifest+json','food.webp':'image/webp','icon.svg':'image/svg+xml','icon.png':'image/png','icon-180.png':'image/png','icon-192.png':'image/png','icon-32.png':'image/png','logo.woff':'font/woff'}
const assets={}
for(const [file,mime] of Object.entries(types))assets[file==='index.html'?'/':'/'+file]=[mime,fs.readFileSync(new URL(file,import.meta.url)).toString('base64')]
// Include the generated launcher's assets on the independent Recipes origin.
const html = fs.readFileSync(new URL('index.html',import.meta.url),'utf8')
const shared = new Set(['/assets/preferences.js','/assets/theme.js','/assets/site-menu.js','/assets/site-menu.css'])
for (const [,src] of html.matchAll(/<img src="(\/[^"?]+)/g)) shared.add(src)
const mime = {js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png'}
for (const path of shared) {
  const file = new URL('..'+path,import.meta.url)
  assets[path] = [mime[path.split('.').pop()],fs.readFileSync(file).toString('base64')]
}
const sw=fs.readFileSync(new URL('sw.js',import.meta.url),'utf8')
assets['/sw.js'][1]=Buffer.from(sw.replace('/*MENU_FILES*/[]', JSON.stringify([...shared]))).toString('base64')
process.stdout.write(fs.readFileSync(new URL('worker.mjs',import.meta.url),'utf8').replace('/*ASSETS*/{}',JSON.stringify(assets)))
