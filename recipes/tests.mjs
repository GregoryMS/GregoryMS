import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const elements={}
const context=vm.createContext({assert,structuredClone,crypto:webcrypto,localStorage:{},document:{querySelector(s){return elements[s]??={scrollIntoView(){}}}}})
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')
vm.runInContext(read('app.js').replace(/\nstart\(\)\s*$/,'')+
`
S=fresh()
assert.equal(scale('200g spaghetti',1.5),'300 g spaghetti')
assert.equal(scale('1 1/2 cups milk'),'354.89 ml milk')
assert.equal(scale('½ lemon',2),'1 lemon')
assert.equal(scale('1 kg flour',1,true),'2.2 lb flour')
assert.equal(macros(starters[0]).missing,0)
assert.equal(plain('Test\\nIngredients\\n1 lemon\\nMethod\\nSlice.').steps,'Slice.')
assert.equal(plain(markdown(starters[1])).ing,starters[1].ing)
assert.equal(validate(S),S)
assert.throws(()=>validate({}))
for(const t of ['Recipes','Plan','Shopping','Pantry','History']){
 tab=t;render();assert.ok(main.innerHTML.length)
}
S.plan.push({date:day(),recipe:'dish0',count:3,meal:'Dinner',id:'test'})
assert.equal(planned().length,1)
assert.equal(basket(starters[0],3)[0].text,'300 g spaghetti')
planner()
assert.match(main.innerHTML,/Dinner × 3/)
S.pantry.push({name:'lemon',exp:day(1),qty:'1'})
pantry()
assert.match(main.innerHTML,/Lemon parmesan/)
assert.ok(!esc('<img src=x>').includes('<'))
`,context)
const bundled=execFileSync(process.execPath,[new URL('build.mjs',import.meta.url).pathname],{encoding:'utf8'})
const worker=(await import('data:text/javascript;base64,'+Buffer.from(bundled).toString('base64'))).default
const origin='https://recipes.gregle.uk'
for(const url of read('sw.js').split('self.onactivate')[0].match(/'\/[^']*'/g).map(x=>x.slice(1,-1))){
 let response=await worker.fetch(new Request(origin+url))
 assert.equal(response.status,200)
 assert.ok((await response.arrayBuffer()).byteLength)
}
const request=()=>new Request(origin+'/import',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({url:'https://example.org/recipe'})})
globalThis.fetch=async()=>new Response('<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Recipe',name:'Tea',recipeIngredient:['1 tea bag'],recipeInstructions:[{text:'Steep'}]}]})+'</script>',{headers:{'Content-Type':'text/html'}})
const imported=await (await worker.fetch(request())).json()
assert.equal(imported.steps,'Steep')
assert.equal(imported.ing,'1 tea bag')
console.log('Library, scaling, imports, meal plan, pantry and all offline assets passed.')
const html=read('index.html')
const menu=html.split('<!-- Gregle app menu -->')[1].split('<!-- /Gregle app menu -->')[0]
assert.equal((menu.match(/aria-current="page"/g)||[]).length,1)
assert.match(menu,/href="https:\/\/recipes\.gregle\.uk\/" aria-current="page"/)
const sw=await (await worker.fetch(new Request(origin+'/sw.js'))).text()
for(const [,path] of html.matchAll(/(?:src|href)="(\/[^"?]+)/g)){
 const response=await worker.fetch(new Request(origin+path))
 assert.equal(response.status,200,path)
 if(path.startsWith('/assets/')||menu.includes('src="'+path))assert.ok(sw.includes(path),path)
}
console.log('Shared launcher, active page and offline menu assets passed.')
