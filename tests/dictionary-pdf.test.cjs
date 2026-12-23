const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join}=require('node:path')
const {gunzipSync}=require('node:zlib')
const vm=require('node:vm')
const read=file=>fs.readFileSync(join(__dirname,'..',file))
const layout=import('../assets/reader/pdf-layout.js')
const span=(text,x,y,w,bold=false)=>({text,x,y,w,h:12,bold})
async function entries(items,options={}){
 const {pageLines,entryReader}=await layout
 const result=[]
 const reader=entryReader(options,(key,definition)=>result.push([key,definition]))
 reader.consume(pageLines(items,600,800,options.columns))
 reader.flush()
 return result
}
test('PDF reading order preserves wrapped definitions in parallel columns',async()=>{
 const rows=[]
 for(const [x,word] of [[40,'alder'],[320,'birch']]){
  rows.push(span(word,x,80,36,true),span('A tree',x+42,80,44),span('with leaves.',x,94,82))
  rows.push(span(word+'wood',x,120,72,true),span('Timber.',x+77,120,48))
 }
 rows.push(span('123',295,780,20))
 assert.deepEqual(await entries(rows.reverse()),[
  ['alder','A tree with leaves.'],['alderwood','Timber.'],
  ['birch','A tree with leaves.'],['birchwood','Timber.']
 ])
})
test('PDF entry rules support accents, phrases and literal separators',async()=>{
 const lines=[span('éléphant : grand mammifère',40,60,130),span('blå — ein farge',40,80,120)]
 assert.deepEqual(await entries(lines),[['éléphant','grand mammifère'],['blå','ein farge']])
 assert.deepEqual(await entries([span('arbre de vie => symbole',40,80,135)],{mode:'custom',separator:'=>' }),[['arbre de vie','symbole']])
 assert.deepEqual(await entries([span('Haus Gebäude',40,80,135)],{mode:'first'}),[['Haus','Gebäude']])
 assert.deepEqual(await entries([span('red fox',40,80,56),span('A wild animal.',40,100,85)],{mode:'separate'}),[['red fox','A wild animal.']])
})
test('OCR word boxes and continuations across pages form complete entries',async()=>{
 const {pageLines,entryReader}=await layout
 const result=[]
 const reader=entryReader({},(...row)=>result.push(row))
 reader.consume(pageLines([span('birch:',20,100,33),span('A',58,100,8),span('decidu-',70,100,40)].map(t=>({...t,word:true})),600,800))
 reader.consume(pageLines([span('ous tree.',20,60,40)],600,800))
 reader.flush()
 assert.deepEqual(result,[['birch','A deciduous tree.']])
})
test('PDF import and OCR assets are bundled for offline use',()=>{
 const files=vm.runInNewContext(read('dictionary-sw.js')+'\nfiles',{self:{addEventListener(){}}})
 for(const f of files.filter(k=>k.includes('/reader/pdf')||k.includes('/reader/ocr')))assert.ok(read(f.split('?')[0]).length,f)
 for(const lang of ['eng','fra','deu','nor']){
  const path='/assets/reader/ocr-7/'+lang+'.traineddata.gz'
  assert.ok(files.includes(path))
  assert.ok(gunzipSync(read(path)).length>1000000)
 }
 assert.ok(files.includes('/assets/reader/pdf-5.6.205/pdf.worker.js'))
 assert.ok(files.includes('/assets/reader/ocr-7/tesseract-core-lstm.wasm'))
})
