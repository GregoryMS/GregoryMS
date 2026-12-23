// From a directory containing Kaikki JSONL dumps and FrequencyWords en_50k.txt (freq):
// node --max-old-space-size=5500 build_lexicon.mjs OUTPUT_DIRECTORY
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {gzipSync} from 'node:zlib'
const out=process.argv[2]+'/'
fs.mkdirSync(out,{recursive:true})
const common=new Set(fs.readFileSync('freq','utf8').split('\n').slice(0,3500).map(l=>l.split(' ')[0]).concat('orbit physics astronomy colour metre favourite harbour neighbour theatre honour centre analyse aluminium realise dictionary thesaurus gravity library serendipity mathematics quantum atom light calculus space science bicycle galaxy telescope planet saturn nebula ocean rain forest fern orca whale moon universe eclipse archive brilliant aardvark aurora photosynthesis'.split(' ')))
const normal=s=>s.trim().toLowerCase().normalize('NFC').replaceAll('’',"'")
const pos={adj:'adjective',adv:'adverb',prep:'preposition',conj:'conjunction',pron:'pronoun',intj:'interjection',name:'proper noun',det:'determiner',num:'numeral'}
const catalog={}
function save(lang,rows){
 let group=[],chunks=[],index=[],size=0,total=0,num=0
 function flush(){
  if(!chunks.length)return
  const header=Buffer.from(JSON.stringify(index)+'\n')
  const data=Buffer.concat([header,...chunks])
  fs.writeFileSync(out+lang+num+++'.bin',data)
  total+=data.length; size=0; chunks=[]; index=[]
 }
 function block(){
  if(!group.length)return
  const b=gzipSync(JSON.stringify(group),{level:7})
  index.push([group[0][0],b.length]); chunks.push(b);size+=b.length;group=[]
  if(size>1150000)flush()
 }
 for(const row of rows){group.push(row); if(group.length===240)block()}
 block();flush()
 catalog[lang]={parts:num,count:rows.length,bytes:total}
 console.log(lang,catalog[lang])
 fs.writeFileSync(out+'catalog.json',JSON.stringify(catalog))
}
for(const lang of ['en','no','fr','de']){
 const map=new Map()
 for(const file of fs.readdirSync('.').filter(f=>f.endsWith('.jsonl')&&f.slice(0,2).toLowerCase()===(lang==='de'?'ge':lang))){
 for await(const line of createInterface({input:fs.createReadStream(file)})){
  const d=JSON.parse(line),k=normal(d.word)
  const uk=s=>/^(UK|Britain|British|Received-Pronunciation)$/.test(s)
  const ipa=d.sounds?.filter(s=>s.ipa).sort((a,b)=>Number(!!b.tags?.some(uk))-Number(!!a.tags?.some(uk)))[0]?.ipa
  const senses=d.senses.filter(s=>s.glosses?.length).sort((a,b)=>Number(!!b.tags?.some(uk))-Number(!!a.tags?.some(uk)))
  if(!senses.length||!k)continue
  const rel=t=>[...new Set([...(d[t]||[]),...senses.flatMap(s=>s[t]||[])].map(x=>x.word).filter(Boolean))].slice(0,36)
  const meanings=senses.map(s=>[s.glosses.join(' '),s.examples?.find(e=>e.type==='example'&&e.text?.length<200)?.text||'',(s.tags||[]).filter(t=>!['countable','uncountable','form-of'].includes(t)).join(', '),s.form_of?.[0]?.word||s.alt_of?.[0]?.word||''])
  const row=[d.word,pos[d.pos]||d.pos,meanings,ipa||'',d.etymology_text||'',rel('synonyms'),rel('antonyms')]
  if(!map.has(k))map.set(k,[])
  map.get(k).push(row)
 }}
 const rows=Array.from(map.keys()).sort().map(k=>[k,map.get(k)])
 if(lang==='en')save('starter',rows.filter(([k])=>common.has(k)))
 save(lang,rows)
}
