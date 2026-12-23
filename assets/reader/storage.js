export const normal=s=>s.trim().toLowerCase().normalize('NFC').replaceAll('’',"'")
const decoder=new TextDecoder(),encoder=new TextEncoder()
export const decode=b=>decoder.decode(b)
let db
const indices=new Map(),cache=new Map()
export async function open(){
 db=await new Promise((ok,no)=>{
  const req=indexedDB.open('GregleDictionary',1)
  req.onupgradeneeded=()=>{for(const s of ['books','blocks'])req.result.createObjectStore(s)}
  req.onsuccess=()=>ok(req.result)
  req.onerror=()=>no(req.error)
 })
 return transact('books',s=>s.getAll())
}
function transact(name,fn,write=false){
 return new Promise((ok,no)=>{
  const tx=db.transaction(name,write?'readwrite':'readonly')
  tx.onabort=()=>no(tx.error||Error('Storage interrupted'))
  const req=fn(tx.objectStore(name))
  tx.oncomplete=()=>ok(req?.result)
 })
}
const range=id=>IDBKeyRange.bound([id],[id,[]])
async function keys(id){
 if(!indices.has(id))indices.set(id,transact('blocks',s=>s.getAllKeys(range(id))).then(list=>list.map(r=>r[1])))
 return indices.get(id)
}
export async function remove(id){
 indices.delete(id);cache.clear()
 await transact('books',s=>s.delete(id),true)
 await transact('blocks',s=>s.delete(range(id)),true)
}
async function save(book){
 await transact('books',s=>s.put(book,book.id),true)
 return book
}
export async function download(id,title,meta,update,signal){
 await remove(id)
 try{
  for(let i=0;i<meta.parts;i++){
   const url='/assets/lexicon/'+id+i+'.bin'
   const res=await fetch(url,{signal})
   if(!res.ok)throw Error('Could not download this volume. Check your connection and try again.')
   const data=new Uint8Array(await res.arrayBuffer()), p=data.indexOf(10)
   let start=p+1
   const rows=JSON.parse(decode(data.subarray(0,p))).map(([key,n])=>[key,data.slice(start,(start+=n))])
   if(start!==data.length)throw Error('Incomplete volume')
   await transact('blocks',s=>{for(const [k,b] of rows)s.put(b,[id,k])},true)
   update((i+1)/meta.parts)
  }
  return await save({id,title,lang:meta.lang||(id==='starter'?'en':id),count:meta.count,bytes:meta.bytes})
 }catch(e){await remove(id);throw e}
}
export async function addBook(title,lang,map,update){
 const id=crypto.randomUUID(),list=[...map.keys()].sort()
 let bytes=0
 try{
  for(let i=0;i<list.length;i+=250){
   const rows=list.slice(i,i+250).map(k=>[k,map.get(k)])
   const data=fflate.gzipSync(encoder.encode(JSON.stringify(rows)),{level:2})
   bytes+=data.length
   await transact('blocks',s=>s.put(data,[id,list[i]]),true)
   update((i+rows.length)/list.length)
  }
  return await save({id,title,lang,count:list.length,bytes,personal:true,first:map.get(list[0])[0][0]})
 }catch(e){await remove(id);throw e}
}
async function read(id,key){
 const tag=id+'|'+key
 if(!cache.has(tag)){
  const bytes=await transact('blocks',s=>s.get([id,key]))
  if(!bytes)return []
  if(cache.size>=12)cache.delete(cache.keys().next().value)
  cache.set(tag,JSON.parse(decode(fflate.gunzipSync(bytes))))
 }
 return cache.get(tag)
}
export async function lookup(id,q,prefix=false){
 const list=await keys(id)
 let a=0,b=list.length
 while(a+1<b){const m=(a+b)>>1;if(list[m]<=q)a=m;else b=m}
 let result=[]
 if(!list.length)return result
 do{
  for(const [k,rows] of await read(id,list[a])){
   if(prefix?k.startsWith(q):k===q)result.push([k,rows])
   if(result.length>=12)return result
  }
 }while(prefix&&list[++a]?.startsWith(q))
 return result
}
// Backups use a small JSON header followed by the compressed private blocks.
// Public volumes are listed in the header and can be downloaded again.
export async function backup(books,prefs){
 const files=[],meta=[]
 for(const book of books.filter(b=>b.personal)){
  const blocks=[]
  for(const k of await keys(book.id)){
   const bytes=await transact('blocks',s=>s.get([book.id,k]))
   files.push(bytes);blocks.push([k,bytes.length])
  }
  meta.push({book,blocks})
 }
 return new Blob([JSON.stringify({v:1,meta,prefs,public:books.filter(b=>!b.personal).map(b=>b.id)})+'\n',...files],{type:'application/octet-stream'})
}
export async function restore(file){
 const h=new Uint8Array(await file.slice(0,8000000).arrayBuffer())
 let offset=h.indexOf(10)+1
 if(!offset)throw Error('Invalid backup header')
 const {meta,prefs,v,public:volumes}=JSON.parse(decode(h.slice(0,offset)))
 if(v!==1||!Array.isArray(meta)||!Array.isArray(volumes)||!Array.isArray(prefs?.history)||!Array.isArray(prefs.favs))throw Error('Invalid backup')
 const added=[],ids=new Map()
 try{
  for(const {book,blocks} of meta){
   const id=crypto.randomUUID()
   ids.set(book.id,id)
   for(const [key,n] of blocks){
    if(typeof key!=='string'||!Number.isSafeInteger(n)||n<1||n>32000000)throw Error('Invalid block')
    const bytes=new Uint8Array(await file.slice(offset,offset+n).arrayBuffer())
    offset+=n
    if(bytes.length!==n||!Array.isArray(JSON.parse(decode(fflate.gunzipSync(bytes)))))throw Error('Damaged backup')
    await transact('blocks',s=>s.put(bytes,[id,key]),true)
   }
   added.push(await save({id,personal:true,first:String(book.first||blocks[0][0]),title:String(book.title),lang:String(book.lang),bytes:Number(book.bytes),count:Number(book.count)}))
  }
  if(offset!==file.size)throw Error('Damaged backup')
  return {added,prefs,volumes,ids}
 }catch(e){for(const id of ids.values())await remove(id);throw e}
}
export async function similar(id,q,distance){
 const list=await keys(id),result=[]
 let i=list.findIndex(s=>s>q)
 if(i<0)i=list.length
 const blocks=new Set([i-2,i-1,i])
 for(let j=0;j<q.length-1;j++){
  const k=q.slice(0,j)+q[j+1]+q[j]+q.slice(j+2)
  const pos=list.findIndex(s=>s>k)
  blocks.add((pos<0?list.length:pos)-1)
 }
 for(const n of blocks)if(list[n])for(const [key,rows] of await read(id,list[n])){
  if(Math.abs(q.length-key.length)>2)continue
  const score=distance(q,key)
  if(score<=(q.length<4?1:2))result.push([score,rows[0][0]])
 }
 return result.sort((a,b)=>a[0]-b[0]).slice(0,6).map(r=>r[1])
}
