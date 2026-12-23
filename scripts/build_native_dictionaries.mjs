// node --max-old-space-size=5400 scripts/build_native_dictionaries.mjs frFR source.jsonl
// Run once per edition. See assets/dictionary-SOURCES.md for input formats.
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {gzipSync, gunzipSync} from 'node:zlib'
const [id,input]=process.argv.slice(2)
const langs={frFR:'fr',deDE:'de',nbNO:'no',nnNO:'no'}
if(!Object.hasOwn(langs,id)||!input)throw Error('Expected frFR, deDE, nbNO or nnNO and an input file')
const dir='assets/lexicon/',map=new Map()
function add(row){
 const key=row[0].trim().toLowerCase().normalize('NFC').replaceAll('’',"'")
 if(!key||!row[2].length)return
 const json=JSON.stringify(row)
 const old=map.get(key)
 if(json!==old)map.set(key,old?old+','+json:json)
}
async function wiktionary(){
 for await(const line of createInterface({input:fs.createReadStream(input)})){
  if(!line)continue
  const d=JSON.parse(line)
  if(d.lang_code!==langs[id])continue
  const senses=(d.senses||[]).filter(s=>s.glosses?.length)
  const rel=t=>[...new Set([...(d[t]||[]),...senses.flatMap(s=>s[t]||[])].map(x=>x.word).filter(Boolean))].slice(0,36)
  const meanings=senses.map(s=>[s.glosses.join(' '),s.examples?.find(e=>!e.ref&&e.text?.length<180)?.text||'',(s.raw_tags||[]).join(', '),s.form_of?.[0]?.word||s.alt_of?.[0]?.word||''])
  const ipa=d.sounds?.find(a=>a.ipa)?.ipa||''
  add([d.word,d.pos_title||'',meanings,ipa.replaceAll('\\','/'),(d.etymology_texts||[]).join(' '),rel('synonyms'),rel('antonyms')])
 }
}
function norwegian(){
 const dict=JSON.parse(gunzipSync(fs.readFileSync(input)))
 const pos={NOUN:'substantiv',ADJ:'adjektiv',VERB:'verb',ADV:'adverb',PRON:'pronomen',ADP:'preposisjon',INTJ:'interjeksjon',DET:'determinativ',CCONJ:'konjunksjon',SCONJ:'subjunksjon'}
 const nn=id==='nnNO'
 function expand(item){
  if(!item)return ''
  if(item.type_==='fraction')return item.numerator+'/'+item.denominator
  const lemma=item.word_form||item.lemmas?.[0]?.lemma||item.text
  if(lemma)return lemma
  if(item.content){
   let i=0
   return item.content.replace(/\$/g,()=>expand(item.items?.[i++])).replace(/\s+/g,' ').trim()
  }
  if(item.type_==='relation')return ({jf:'jf.',se:'se',sjå:'sjå'})[item.id]||''
  if(item.type_==='entity')return ({fork:nn?'forkorting':'forkortelse',overf:'overført',norr:'norrønt','norr.':'norrønt',lat:'latin',fr:'fransk',eng:'engelsk',ty:'tysk'})[item.id]||''
  return ''
 }
 function parse(a,lemmas){
  const meanings=[],syn=new Set()
  function walk(nodes){
   let last=null
   for(const e of nodes||[]){
    if(e.type_==='definition')walk(e.elements)
    if(e.type_==='sub_article'&&e.article)parse(e.article,e.lemmas||[])
    if(e.type_==='explanation'){
     const gloss=expand(e)
     if(!gloss)continue
     const target=e.content==='$'&&e.items?.[0]?.type_==='article_ref'?e.items[0].lemmas?.[0]?.lemma:''
     if(target)syn.add(target)
     last=[gloss,'','',''];meanings.push(last)
    }
    if(e.type_==='example'&&last&&!last[1])last[1]=expand(e.quote)
   }
  }
  walk(a.body?.definitions)
  for(const l of lemmas){
   const word=typeof l==='string'?l:l.lemma
   if(!word)continue
   const tags=l.paradigm_info?.[0]?.tags||[]
   const gender=tags.includes('Neuter')?'n.':tags.includes('Masc')?'m.':tags.includes('Fem')?'f.':''
   const part=[pos[tags[0]],gender].filter(Boolean).join(' ')
   add([word,part,meanings,'','',[...syn].filter(x=>x!==word),[]])
  }
 }
 for(const a of Object.values(dict))parse(a,a.lemmas||[])
}
if(langs[id]==='no')norwegian()
else await wiktionary()
const keys=[...map.keys()].sort()
if(keys.length<40000)throw Error('Too few entries for '+id)
let parts=0,bytes=0,chunks=[],idx=[],size=0
function flush(){
 if(!chunks.length)return
 const data=Buffer.concat([Buffer.from(JSON.stringify(idx)+'\n'),...chunks])
 fs.writeFileSync(dir+id+parts+'.bin',data)
 parts++;bytes+=data.length;size=0;chunks=[];idx=[]
}
for(let i=0;i<keys.length;i+=240){
 const block=keys.slice(i,i+240).map(k=>'['+JSON.stringify(k)+',['+map.get(k)+']]')
 const compressed=gzipSync('['+block.join(',')+']',{level:7})
 if(size+compressed.length>1190000)flush()
 idx.push([keys[i],compressed.length]);chunks.push(compressed);size+=compressed.length
}
flush()
const info={parts,count:keys.length,bytes,lang:langs[id]}
console.log(id,info)
const path=dir+'catalog.json',cat=JSON.parse(fs.readFileSync(path))
cat[id]=info
fs.writeFileSync(path,JSON.stringify(cat))
