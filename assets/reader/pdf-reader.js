import {pageLines,entryReader} from './pdf-layout.js?v=1'

const pdfDir=new URL('./pdf-5.6.205/',import.meta.url).href
const ocrDir=new URL('./ocr-7/',import.meta.url).href
const languages={en:'eng',fr:'fra',de:'deu',no:'nor'}

async function openOCR(lang,signal){
 const {default:Tesseract}=await import(ocrDir+'tesseract.esm.min.js')
 signal.throwIfAborted()
 const unavailable=()=>new Error('Could not start text recognition. Reconnect to finish downloading the offline tools, then try again.')
 let failure
 const failed=new Promise((_,reject)=>{failure=()=>reject(unavailable())})
 const loading=Tesseract.createWorker(languages[lang]||'eng',1,{
  workerPath:ocrDir+'worker.min.js',workerBlobURL:false,corePath:ocrDir+'tesseract-core-lstm.js',
  langPath:ocrDir,cacheMethod:'none',errorHandler:failure
 })
 loading.then(worker=>{if(signal.aborted)worker.terminate()},failure)
 return Promise.race([loading,failed])
}
async function recognise(page,worker,signal){
 const base=page.getViewport({scale:1})
 // Bound both the canvas and the OCR working set on phones.
 const scale=Math.min(3,2450/Math.max(base.width,base.height),Math.sqrt(3800000/(base.width*base.height)))
 const viewport=page.getViewport({scale})
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
 try{
  const render=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,background:'#fff'})
  const cancel=()=>render.cancel()
  signal.addEventListener('abort',cancel,{once:true})
  try{await render.promise}finally{signal.removeEventListener('abort',cancel)}
  signal.throwIfAborted()
  const {data}=await worker.recognize(canvas,{},{text:true,blocks:true})
  const runs=[]
  for(const block of data.blocks||[])for(const para of block.paragraphs)for(const line of para.lines){
   for(const word of line.words){
    const b=word.bbox
    runs.push({text:word.text.trim(),x:b.x0,y:line.bbox.y1,w:b.x1-b.x0,h:line.bbox.y1-line.bbox.y0,word:true})
   }
  }
  return {runs,width:viewport.width,height:viewport.height}
 }finally{canvas.width=canvas.height=0}
}
async function selectable(lib,page,content,signal){
 const view=page.getViewport({scale:1})
 // PDF.js exposes the actual font weights once it has built the operator list.
 const fonts=Object.keys(content.styles)
 if(fonts.some(key=>!page.commonObjs.has(key)))await page.getOperatorList()
 signal.throwIfAborted()
 const bold=new Set(fonts.filter(key=>{
  if(!page.commonObjs.has(key))return false
  const f=page.commonObjs.get(key)
  return f?.bold||/bold|heavy|black|demi/i.test(f?.name||'')
 }))
 const runs=[]
 for(const item of content.items){
  if(!item.str?.trim())continue
  const [,,a,b,x,y]=lib.Util.transform(view.transform,item.transform)
  runs.push({text:item.str.trim(),x,y,w:item.width,h:Math.hypot(a,b),bold:bold.has(item.fontName),
   spaceBefore:/^\s/.test(item.str),spaceAfter:/\s$/.test(item.str)})
 }
 return {runs,width:view.width,height:view.height}
}
async function source(lib,file,fail){
 const chunk=524288
 // Read large books by byte range so a short preview never needs the whole book in memory.
 const read=async (a,b)=>new Uint8Array(await file.slice(a,b).arrayBuffer())
 if(file.size<=chunk)return {data:await read(0,file.size)}
 class FileRange extends lib.PDFDataRangeTransport{
  requestDataRange(begin,end){
   read(begin,end).then(bytes=>{if(!this.stopped)this.onDataRange(begin,bytes)}).catch(fail)
  }
  abort(){this.stopped=true}
 }
 return {range:new FileRange(file.size,await read(0,chunk),true),rangeChunkSize:chunk,disableAutoFetch:true,disableStream:true}
}
export async function readPDF(file,options,add,update){
 const {signal=new AbortController().signal,from=1,to,columns='auto',ocr='auto',lang='en',sample=false}=options
 if(options.mode==='custom'&&!options.separator?.trim())throw Error('Enter the separator between each word and definition.')
 signal.throwIfAborted()
 const lib=await import(pdfDir+'pdf.js')
 lib.GlobalWorkerOptions.workerSrc=pdfDir+'pdf.worker.js'
 let worker,task,rejectReading
 const stopped=new Promise((_,reject)=>{rejectReading=reject})
 const cancel=()=>rejectReading(signal.reason)
 const reader=entryReader(options,add)
 const input=await source(lib,file,rejectReading)
 signal.throwIfAborted()
 signal.addEventListener('abort',cancel,{once:true})
 let pageNumber=0
 try{
  task=lib.getDocument({...input,wasmUrl:pdfDir,isEvalSupported:false,useSystemFonts:true,fontExtraProperties:true,
   maxImageSize:40000000,canvasMaxAreaInBytes:16000000})
  const doc=await Promise.race([task.promise,stopped])
  const end=to??doc.numPages
  if(!Number.isInteger(from)||!Number.isInteger(end)||from<1||end<from||end>doc.numPages)throw Error('Choose a valid range within pages 1–'+doc.numPages+'.')
  const last=sample?Math.min(end,from+4):end
  const metadata=await Promise.race([doc.getMetadata(),stopped])
  let scans=0
  const examples=[]
  for(let n=from;n<=last;n++){
   pageNumber=n
   signal.throwIfAborted()
   const progress=label=>update((n-from)/(last-from+1),label+' · page '+n+' of '+last)
   progress('Reading')
   const page=await Promise.race([doc.getPage(n),stopped])
   try{
    const content=ocr==='always'?null:await Promise.race([page.getTextContent(),stopped])
    const hasText=content?.items.some(t=>/\p{L}{2}/u.test(t.str||''))
    let result
    if(ocr==='always'||(!hasText&&ocr==='auto')){
     progress('Recognising text')
     worker??=await Promise.race([openOCR(lang,signal),stopped])
     result=await Promise.race([recognise(page,worker,signal),stopped])
     scans++
    }else result=await Promise.race([selectable(lib,page,content,signal),stopped])
    const lines=pageLines(result.runs,result.width,result.height,columns)
    if(examples.length<3)examples.push(...lines.slice(0,3-examples.length).map(l=>l.text.slice(0,110)))
    reader.consume(lines)
   }finally{page.cleanup()}
   if(n%25===0)await doc.cleanup()
   await new Promise(ok=>setTimeout(ok,0))
  }
  reader.flush()
  return {title:metadata.info?.Title,pages:doc.numPages,from,last,end,scans,examples}
 }catch(e){
  signal.throwIfAborted()
  if(e?.name==='PasswordException')throw Error('This PDF needs a password. Choose an unlocked PDF.')
  if(e?.name==='InvalidPDFException')throw Error('This PDF could not be opened. Check that the file is complete.')
  if(pageNumber)throw Error('Page '+pageNumber+' — '+(e?.message||String(e))+' Try a shorter page range or change the text recognition setting.')
  throw e
 }finally{
  signal.removeEventListener('abort',cancel)
  await worker?.terminate()
  await task?.destroy()
 }
}
