// Bundled assets are injected by build.mjs.
const assets = /*ASSETS*/{}
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self' https: http://localhost:11434 http://127.0.0.1:11434; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'"}
function publicPage(link){
 const u=new URL(link)
 if(u.protocol!=='https:'||u.port||u.username||u.password||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/(^|\.)(local|internal|localhost|gregle\.uk)$/.test(u.hostname)||u.href.length>4096)throw Error()
 return u
}
function findRecipe(x,depth=0){
 if(!x||typeof x!=='object'||depth>12)return
 if(x.recipeIngredient&&x.recipeInstructions)return x
 for(const y of Object.values(x)){const r=findRecipe(y,depth+1);if(r)return r}
}
function tidy(s){
 return String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').trim().slice(0,12000)
}
function steps(x,depth=0){
 if(!x||depth>10)return []
 if(Array.isArray(x))return x.flatMap(y=>steps(y,depth+1))
 if(x.itemListElement)return steps(x.itemListElement,depth+1)
 return [tidy(x.text||x.name||x)]
}
async function extract(url){
 let u=publicPage(url),res
 for(let i=0;i<4;i++){
 res=await fetch(u.href,{redirect:'manual',headers:{Accept:'text/html'},signal:AbortSignal.timeout(10000)})
 if(res.status<300||res.status>=400)break
 const loc=res.headers.get('location');if(!loc)throw Error()
 u=publicPage(new URL(loc,u))
 }
 if(!res.ok)throw Error('Publisher returned '+res.status)
 if(!res.headers.get('content-type')?.includes('text/html'))throw Error()
 let size=0,r,title='',desc=''
 const limited=res.body.pipeThrough(new TransformStream({transform(chunk,ctrl){if((size+=chunk.byteLength)>4000000)throw Error();ctrl.enqueue(chunk)}}))
 const html=await new Response(limited).text()
 for(const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json[^"']*["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
 try{r=findRecipe(JSON.parse(match[1].trim()));if(r)break}catch{}
 }
 if(!r){
 // Some publishers store their structured recipe inside a larger hydration script.
 const extractArray=key=>{
 const index=html.indexOf('"'+key+'":')
 if(index<0)return
 const start=html.indexOf('[',index)
 if(start<0||start-index>60)return
 let depth=0,quoted=false
 for(let i=start;i<Math.min(start+100000,html.length);i++){
 const c=html[i]
 if(quoted&&c==='\\'){i++;continue}
 if(c==='"')quoted=!quoted
 if(!quoted&&c==='[')depth++
 if(!quoted&&c===']'&&!--depth){try{return JSON.parse(html.slice(start,i+1))}catch{return}}
 }
 }
 let recipeIngredient=extractArray('recipeIngredient'),recipeInstructions=extractArray('recipeInstructions')
 if(recipeIngredient&&recipeInstructions)r={recipeIngredient,recipeInstructions}
 }
 let part='',heading='',ingredients=[],method=[],name='',explicitIngredients=[],explicitSteps=[]
 const collect=arr=>({element(el){let i=arr.length;arr.push('');el.onEndTag(()=>arr[i]=tidy(arr[i].replace(/\s+/g,' ')))},text(t){if(arr.length)arr[arr.length-1]+=t.text}})
 if(!r){
 const parser=new HTMLRewriter()
 .on('h1',{text(t){name+=t.text}})
 .on('h2',{element(el){heading='';el.onEndTag(()=>{const h=heading.trim().toLowerCase();if(/^ingredients\b/.test(h))part='ingredients';else if(/^(method|directions|instructions|preparation)\b/.test(h))part='method';else if(el.tagName==='h2')part=''})},text(t){heading+=t.text}})
 .on('h3',{element(el){heading='';el.onEndTag(()=>{const h=heading.trim().toLowerCase();if(/^ingredients\b/.test(h))part='ingredients';else if(/^(method|directions|instructions|preparation)\b/.test(h))part='method';else if(el.tagName==='h2')part=''})},text(t){heading+=t.text}})
 .on('li',{element(el){if(part==='ingredients')ingredients.push('');if(part==='method')method.push('')},text(t){let a=part==='ingredients'?ingredients:part==='method'?method:null;if(a?.length)a[a.length-1]+=t.text}})
 .on('[itemprop="recipeIngredient"]',collect(explicitIngredients))
 .on('.wprm-recipe-ingredient',collect(explicitIngredients))
 .on('.ingredients-list__item',collect(explicitIngredients))
 .on('.recipe__ingredients li',collect(explicitIngredients))
 .on('.recipe-ingredients li',collect(explicitIngredients))
 .on('.recipe-ingredients__list-item',collect(explicitIngredients))
 .on('.ingredients-list li',collect(explicitIngredients))
 .on('.ingredients-section li',collect(explicitIngredients))
 .on('[itemprop="recipeInstructions"]',collect(explicitSteps))
 .on('.wprm-recipe-instruction-text',collect(explicitSteps))
 .on('.method-steps__list-item',collect(explicitSteps))
 .on('.recipe__method-steps li',collect(explicitSteps))
 .on('.recipe-method li',collect(explicitSteps))
 .on('.method-steps li',collect(explicitSteps))
 .on('.method-section li',collect(explicitSteps))
 .on('meta',{element(el){
 const k=el.getAttribute('property')||el.getAttribute('name'),v=el.getAttribute('content')
 if(k==='og:title')title=v
 if(k==='og:description'||(k==='description'&&!desc))desc=v
 }})
 await parser.transform(new Response(html, {headers:{'content-type':'text/html;charset=utf-8'}})).body.pipeTo(new WritableStream({write(){}}))
 }
 const time=String(r?.totalTime||'')
 if(explicitIngredients.length)ingredients=explicitIngredients
 if(explicitSteps.length)method=explicitSteps
 const unique=a=>[...new Set(a.map(x=>tidy(x.replace(/\s+/g,' '))).filter(Boolean))].slice(0,90)
 const ing=r?.recipeIngredient||r?.ingredients||(ingredients.length?unique(ingredients):null)
 return {name:tidy(r?.name||name||title).slice(0,200),source:u.href,ing:ing?[ing].flat().map(tidy).join('\n'):tidy(desc),steps:steps(r?.recipeInstructions||unique(method)).join('\n'),n:parseInt(String(r?.recipeYield).match(/\d+/)?.[0])||2,min:(+time.match(/(\d+)H/)?.[1]||0)*60+(+time.match(/(\d+)M/)?.[1]||0),tag:[r?.recipeCategory,r?.recipeCuisine].flat().filter(Boolean).map(tidy).join(', ')}
}
export default {async fetch(request){
 const u=new URL(request.url),path=u.pathname
 if(path==='/import'){
 if(request.method!=='POST'||request.headers.get('origin')!==u.origin||request.headers.get('content-type')!=='application/json'||+request.headers.get('content-length')>8192)return new Response(null,{status:403})
 try{const body=await request.text();if(body.length>8192)throw Error()
 return Response.json(await extract(JSON.parse(body).url),{headers:{...headers,'Cache-Control':'no-store'}})}
 catch(e){return Response.json({error:e.message.startsWith('Publisher returned')?e.message:'This page did not supply readable recipe data.'},{status:422})}
 }
 const asset=Object.hasOwn(assets,path)&&assets[path]
 if(!asset||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404})
 const [mime,b64]=asset
 return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),{headers:{...headers,'Content-Type':mime}})
}}
