// Both text runs and recognised words use page coordinates, measured from the top left.
const clean=s=>s.replace(/\s+/gu,' ').trim()
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]||1
const term=s=>s.length<=90&&/^[\p{L}\p{M}][\p{L}\p{M}\p{N}'’ .()·‐‑-]*$/u.test(s)&&s.split(' ').length<=7
const strip=s=>clean(s).replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+$/u,'').trim()
function rowsOf(items){
 const rows=[]
 for(const item of items.sort((a,b)=>a.y-b.y||a.x-b.x)){
  const last=rows.at(-1)
  if(!last||item.y-last.y>Math.max(item.h,last.h)*0.42)rows.push({y:item.y,h:item.h,items:[item]})
  else last.items.push(item)
 }
 for(const row of rows)row.items.sort((a,b)=>a.x-b.x)
 return rows
}
// A gutter needs whitespace on many baselines, with substantial text on both sides.
function gutter(rows,width,ratio,size){
 const centre=width*ratio
 const gaps=[]
 for(const {items} of rows){
  const right=items.findIndex(t=>t.x>centre-width*0.09&&t.x<centre+width*0.13)
  if(right<1)continue
  const end=items[right-1].x+items[right-1].w
  if(items[right].x-end>=size*0.85)gaps.push([end,items[right].x])
 }
 if(gaps.length<Math.max(2,rows.length*0.25))return null
 const x=median(gaps.map(g=>g[1]))-size*0.45
 if(gaps.filter(([l,r])=>l<=x&&r>x).length<gaps.length*0.7)return null
 const crosses=rows.filter(r=>r.items.some(t=>t.x<x&&t.x+t.w>x)).length
 return crosses<=rows.length*0.12?x:null
}
function combine(tokens,size){
 let text='',prefix='',gapAt=-1
 const first=tokens[0]
 let heading=first.bold||first.h>size*1.13
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i],prev=tokens[i-1]
  const gap=prev?t.x-prev.x-prev.w:0
  if(heading&&!t.bold&&t.h<=size*1.13)heading=false
  if(prev&&gap>size*1.15&&gapAt<0)gapAt=text.length
  if(prev&&(t.word||gap>size*0.12||prev.spaceAfter||t.spaceBefore)&&!/^[:;,.!?]/.test(t.text))text+=' '
  text+=t.text
  if(heading)prefix=text
 }
 return {text:clean(text),prefix:clean(prefix),gapAt}
}
export function pageLines(items,width,height,columns='auto'){
 const runs=items.filter(t=>t.text&&t.h>0&&t.w>0&&!(t.y<height*.09||t.y>height*.91? /^[-–— ]*\d+[-–— ]*$/.test(t.text):false))
 if(!runs.length)return []
 const size=median(runs.map(t=>t.h)),rows=rowsOf(runs)
 let cuts=[]
 if(columns==='auto'){
  const thirds=[1/3,2/3].map(p=>gutter(rows,width,p,size))
  if(thirds.every(Boolean))cuts=thirds
  else{
   const half=gutter(rows,width,.5,size)
   if(half)cuts=[half]
  }
 }else for(let i=1;i<Number(columns);i++)cuts.push(width*i/Number(columns))
 const lines=[]
 let left=-Infinity
 for(const right of [...cuts,Infinity]){
  for(const row of rows){
   const tokens=row.items.filter(t=>t.x>=left&&t.x<right)
   if(!tokens.length)continue
   const line=combine(tokens,size)
   if((row.y<height*.045||row.y>height*.96)&&line.text.length<80&&!/[:–—]/.test(line.text))continue
   lines.push(line)
  }
  left=right
 }
 return lines
}
function split(line,mode,separator){
 const {text,prefix,gapAt}=line
 function at(n,skip=0){
  const head=strip(text.slice(0,n))
  if(term(head))return [head,text.slice(n+skip).replace(/^[\s:–—|]+/u,'')]
 }
 if(mode==='custom'){
  const pos=text.indexOf(separator)
  return pos>0?at(pos,separator.length):null
 }
 if(mode==='first'){
  const word=text.match(/^[\p{L}\p{M}'’‐‑-]+/u)
  return word&&at(word[0].length)
 }
 if(mode==='separate')return !/[.!?,;]$/.test(text)&&text.split(' ').length<=4?at(text.length):null
 if(mode!=='markers'&&prefix){
  const hit=at(prefix.replace(/[:–—|]+$/u,'').length)
  if(hit)return hit
 }
 if(mode==='bold')return null
 const marker=text.match(/\s*(?::|[–—|]|\s-\s)\s*/u)
 if(marker&&marker.index>0){
  const hit=at(marker.index,marker[0].length)
  if(hit)return hit
 }
 if(mode==='markers')return null
 const pos=text.match(/\s+(?=(?:\(?(?:n|v|adj|adv|prep|pron|conj|interj|subst|vt|vi)\.|noun\b|verb\b|adjective\b|adverb\b|\/[^/]+\/|\[[^\]]+\]))/iu)
 if(pos)return at(pos.index)
 if(gapAt>0)return at(gapAt)
 if(/^[\p{Lu}][\p{Lu}'’‐‑-]{1,}\s/u.test(text))return at(text.indexOf(' '))
 if(/^[\p{L}\p{M}'’‐‑-]{2,}$/u.test(text))return at(text.length)
 return null
}
export function entryReader({mode='auto',separator=''},add){
 let head='',body=''
 function flush(){
  if(head&&body)add(head,body)
  head='';body=''
 }
 return {
  consume(lines){
   for(const line of lines){
    const start=split(line,mode,separator)
    if(start){flush();[head,body]=start}
    else if(head&&body.length<100000){
     if(/\p{L}[-\u00ad]$/u.test(body)&&/^\p{Ll}/u.test(line.text))body=body.slice(0,-1)+line.text
     else body+=(body?' ':'')+line.text
    }
   }
  },
  flush
 }
}
