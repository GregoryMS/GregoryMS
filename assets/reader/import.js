import {normal,decode} from './storage.js?v=reading7'
const clean=s=>String(s??'').replace(/\s+/g,' ').trim()
const pause=()=>new Promise(ok=>setTimeout(ok,0))
// Template content in a detached document stays inert. Only text leaves this parser.
function fragment(html){
 const t=document.implementation.createHTMLDocument('').createElement('template')
 t.innerHTML=html
 const root=t.content
 for(const el of root.querySelectorAll('script,style,svg,iframe,object,link,meta,head,noscript'))el.remove()
 for(const el of root.querySelectorAll('br,p,dd,div,li'))el.after(' ')
 return root
}
const plain=s=>clean(fragment(s).textContent)
function xml(s){
 const doc=new DOMParser().parseFromString(s,'application/xml')
 if(doc.querySelector('parsererror'))throw Error('Could not read the EPUB contents list.')
 return doc
}
function extract(root,selector,add){
 const candidates=selector?[selector]:['[epub\\:type~="term"],[epub\\:type~="headword"],dfn,dt','.headword,.hw,.hwd,.entryword,.lemma,.orth,.headWord','[class*="headword" i],[class^="hw-"],[class*="lemma" i]','p > b:first-child,p > strong:first-child,p > span:first-child > b:first-child','h2,h3,h4','b,strong']
 let heads=[]
 for(const rule of candidates){
  heads=[...root.querySelectorAll(rule)].filter(h=>clean(h.textContent)&&clean(h.textContent).length<=160)
  if(heads.length)break
 }
 for(let i=0;i<heads.length;i++){
  const el=heads[i],range=el.ownerDocument.createRange()
  range.setStartAfter(el)
  if(heads[i+1])range.setEndBefore(heads[i+1]);else range.setEnd(root,root.childNodes.length)
  add(clean(el.textContent).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+$/,''),range.toString().replace(/^[\s:–—]+/,''))
 }
}
async function epub(file,selector,add,update){
 let size=0
 const entries=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
  if(!/\.(x?html?|opf|xml)$/i.test(f.name))return false
  size+=f.originalSize
  if(size>500000000)throw Error('This book is too large to unpack safely.')
  return true
 }})
 const enc=entries['META-INF/encryption.xml']
 if(enc&&/\.(x?html?|opf)["']/i.test(decode(enc)))throw Error('Encrypted EPUB text is unsupported. Choose a DRM-free book.')
 const container=entries['META-INF/container.xml']
 const path=container&&xml(decode(container)).querySelector('rootfile')?.getAttribute('full-path')
 if(!path||!entries[path])throw Error('Invalid EPUB package.')
 const opf=xml(decode(entries[path]))
 const title=opf.getElementsByTagNameNS('*','title')[0]?.textContent
 const spine=[...opf.querySelectorAll('itemref')].map(ref=>opf.getElementById(ref.getAttribute('id'))?.getAttribute('href')).filter(Boolean)
 const files=spine.map(src=>decodeURIComponent(new URL(src,'https://book.invalid/'+path).pathname.slice(1))).filter(p=>entries[p])
 if(!files.length)files.push(...Object.keys(entries).filter(k=>/\.x?html?$/i.test(k)))
 for(let i=0;i<files.length;i++){
  if(/(^|\/)(nav|cover|toc|copyright|titlepage)\./i.test(files[i]))continue
  extract(fragment(decode(entries[files[i]])),selector,add)
  if(i%5===0){update(i/files.length);await pause()}
 }
 return title
}
async function star(files,add){
 const get=async re=>{
  const file=files.find(f=>re.test(f.name))
  if(!file)throw Error('Select the .ifo, .idx and .dict or .dict.dz files together.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  return /\.(gz|dz)$/i.test(file.name)?fflate.gunzipSync(bytes):bytes
 }
 const info=decode(await get(/\.ifo$/i)),idx=await get(/\.idx(\.gz)?$/i),data=await get(/\.dict(\.dz)?$/i)
 const view=new DataView(idx.buffer,idx.byteOffset,idx.byteLength)
 const wide=/idxoffsetbits=64/.test(info)
 if(/sametypesequence=[A-Z]/.test(info))throw Error('Binary StarDict records are unsupported.')
 for(let i=0;i<idx.length;){
  const end=idx.indexOf(0,i)
  if(end<0)throw Error('Invalid StarDict index')
  const word=decode(idx.subarray(i,end))
  i=end+1
  const start=wide?Number(view.getBigUint64(i)):view.getUint32(i)
  i+=wide?8:4
  const n=view.getUint32(i);i+=4
  if(start+n>data.length)throw Error('StarDict files do not match.')
  let raw=decode(data.subarray(start,start+n))
  if(!/sametypesequence=/.test(info))raw=raw.slice(1)
  add(word,raw.includes('<')?plain(raw):raw.replaceAll('\0',' '))
 }
 return info.match(/bookname=(.*)/)?.[1]
}
// MDict v2 plain key and record blocks, raw or zlib.
async function mdx(file,add){
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer)
 let p=0
 function number(n=8){const a=n===8?Number(v.getBigUint64(p)):v.getUint32(p);p+=n;if(!Number.isSafeInteger(a))throw Error('Invalid MDX size');return a}
 function take(n){if(p+n>b.length)throw Error('Truncated MDX');return b.subarray(p,p+=n)}
 const header=new TextDecoder('utf-16le').decode(take(number(4)))
 if(!/GeneratedByEngineVersion="2\./i.test(header)||/Encrypted="(?!0"|No")/i.test(header)||/Encoding="(?!UTF-8"|")/i.test(header))throw Error('Choose an unencrypted UTF-8 MDX version 2 dictionary.')
 function unpack(a){
  if(a[0]===0)return a.subarray(8)
  if(a[0]===2)return fflate.unzlibSync(a.subarray(8))
  throw Error('Unsupported MDX compression. Use raw or zlib blocks.')
 }
 p+=4
 const count=number(),total=number()
 number();const infoSize=number();number();p+=4
 const info=unpack(take(infoSize)),iv=new DataView(info.buffer,info.byteOffset,info.byteLength)
 let t=0,items=[]
 for(let i=0;i<count;i++){
  t+=8
  for(let j=0;j<2;j++)t+=3+iv.getUint16(t)
  const size=Number(iv.getBigUint64(t));t+=16
  const block=unpack(take(size)),kv=new DataView(block.buffer,block.byteOffset,block.byteLength)
  for(let a=0;a<block.length;){
   const stop=block.indexOf(0,a+8)
   if(stop<0)throw Error('Invalid MDX keys')
   items.push([Number(kv.getBigUint64(a)),decode(block.subarray(a+8,stop))]);a=stop+1
  }
 }
 const blocks=number()
 if(total!==items.length||number()!==total)throw Error('Invalid MDX index')
 number();number()
 let length=0
 const sizes=Array.from({length:blocks},()=>{const size=number();length+=number();return size})
 if(length>400000000)throw Error('This MDX is too large.')
 const data=new Uint8Array(length)
 let offset=0
 for(const size of sizes){const bytes=unpack(take(size));data.set(bytes,offset);offset+=bytes.length}
 for(let i=0;i<total;i++)add(items[i][1],plain(decode(data.subarray(items[i][0],items[i+1]?.[0]??length)).replaceAll('\0','')))
 return header.match(/Title="([^"]+)"/)?.[1]
}
export const isPDF=file=>file?.type==='application/pdf'||/\.pdf$/i.test(file?.name)
export async function parse(files,selector,update,options={}){
 const file=files[0],map=new Map()
 function add(key,value){
  const word=clean(key),text=clean(value)
  if(!word||!text||word.length>180||text.length>100000)return
  const k=normal(word)
  if(!map.has(k))map.set(k,[[word,'',[],'','',[],[]]])
  map.get(k)[0][2].push([text,'','',''])
 }
 let title,pdf
 if(isPDF(file)){
  if(files.length!==1)throw Error('Choose one PDF at a time.')
  const {readPDF}=await import('./pdf-reader.js?v=1')
  pdf=await readPDF(file,options,add,update)
  title=pdf.title&&pdf.title.toLowerCase()!=='untitled'?pdf.title:''
 }
 else if(/\.epub$/i.test(file.name))title=await epub(file,selector,add,update)
 else if(/\.mdx$/i.test(file.name))title=await mdx(file,add)
 else if(/\.(ifo|idx|dict|dz|gz)$/i.test(file.name))title=await star(files,add)
 else if(/\.(csv|tsv)$/i.test(file.name)){
  const rows=Papa.parse(await file.text(),{skipEmptyLines:true}).data
  if(/^(word|term|headword)$/i.test(rows[0]?.[0]))rows.shift()
  for(const [word,text] of rows)add(word,text)
 }else if(/\.json$/i.test(file.name)){
  const data=JSON.parse(await file.text())
  const rows=data.entries instanceof Array?data.entries:Array.isArray(data)?data:Object.entries(data)
  for(const r of rows){
   const value=r.definition??r.meaning??r.definitions??r[1]
   for(const d of Array.isArray(value)?value:[value])add(r.word??r.term??r[0],typeof d==='string'?d:d?.definition)
  }
 }else throw Error('Choose a PDF, DRM-free EPUB, StarDict, MDX, JSON or CSV dictionary.')
 return {title:clean(title)||file.name.replace(/\.[^.]+$/,''),map,pdf}
}
