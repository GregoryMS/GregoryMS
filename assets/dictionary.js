import * as store from './reader/storage.js?v=reading7'
import {normal} from './reader/storage.js?v=reading7'
import {parse,isPDF} from './reader/import.js?v=reading11'
import {icon,plate} from './reader/art.js'
const $=id=>document.getElementById(id)
const html=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const actions=new Map()
let seq=0
function button(label,fn,cls='',title='',disabled=false){
 const id=++seq;actions.set(id,fn)
 return '<button type="button" data-action="'+id+'" class="'+cls+'" '+(disabled?'disabled ':'')+(title?'aria-label="'+html(title)+'" title="'+html(title)+'"':'')+'>'+label+'</button>'
}
function tidy(){
 const active=new Set([...document.querySelectorAll('[data-action]')].map(b=>+b.dataset.action))
 for(const id of actions.keys())if(!active.has(id))actions.delete(id)
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')
 if(b)Promise.resolve().then(()=>actions.get(+b.dataset.action)?.()).catch(report)
})
let timer
function toast(s){$('notice').textContent=s;$('notice').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('notice').hidden=true,3800)}
function report(e){console.error(e);if($('error'))$('error').textContent=e.message;else toast(e.message)}
const params=new URLSearchParams(location.search)
const names={en:'English',fr:'French',no:'Norwegian',de:'German'}
const voices={en:'en-GB',fr:'fr-FR',no:'nb-NO',de:'de-DE'}
const titles={
 starter:'English Wiktionary',en:'English Wiktionary',
 frFR:'Français · Wiktionnaire',deDE:'Deutsch · Wiktionary',nbNO:'Bokmålsordboka',nnNO:'Nynorskordboka',
 fr:'French → English',de:'German → English',no:'Norwegian → English'
}
const editions={
 en:{label:'English',origin:'Origin',syn:'Synonyms',ant:'Antonyms',more:n=>'Show '+n+' more '+(n===1?'sense':'senses'),empty:'No word relations listed for this entry.',read:'Read definitions'},
 frFR:{label:'French',lang:'fr',origin:'Étymologie',syn:'Synonymes',ant:'Antonymes',more:n=>'Autres sens ('+n+')',empty:'Aucun synonyme ni antonyme indiqué.',read:'Voir les définitions'},
 deDE:{label:'German',lang:'de',origin:'Herkunft',syn:'Synonyme',ant:'Gegenwörter',more:n=>'Weitere Bedeutungen ('+n+')',empty:'Keine Synonyme oder Gegenwörter angegeben.',read:'Definitionen lesen'},
 nbNO:{label:'Norwegian Bokmål',lang:'nb',origin:'Opphav',syn:'Synonymer',ant:'Antonymer',more:n=>'Flere betydninger ('+n+')',empty:'Ingen synonymer eller antonymer oppført.',read:'Les definisjonene'},
 nnNO:{label:'Norwegian Nynorsk',lang:'nn',origin:'Opphav',syn:'Synonym',ant:'Antonym',more:n=>'Fleire tydingar ('+n+')',empty:'Ingen synonym eller antonym oppførte.',read:'Les definisjonane'}
}
const norwegianCredit='Universitetet i Bergen og Språkrådet, <a href="https://ordbokene.no/">ordbøkene.no</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'
const oxford={id:'oxford',title:'Oxford · British English',lang:'en',count:0,online:true}
const settings='reader-v1'
const themeIcons=window.GregleDictionaryIcons
let pref={oxford:false,theme:themeIcons.initial,size:21,art:true,grain:true,favs:[],history:[],order:[],off:[],lang:'en',source:'',...JSON.parse(localStorage.getItem(settings)||'{}')}
const lang=(params.get('lang')||(!localStorage.getItem(settings)&&localStorage.getItem('gregle-dictionary-language'))||'').split('-')[0]
if(Object.hasOwn(names,lang)){pref.lang=lang;pref.source=''}
let current=params.get('q')?.slice(0,180)?.trim()||'',tab='Search',thes=params.get('mode')==='thesaurus'
let catalog,books=[],stack=[],epoch=0,task,preview,files,typing,ready=false
const word=$('word'),main=document.querySelector('main'),dialog=document.querySelector('dialog'),content=$('content')
const dark=matchMedia('(prefers-color-scheme: dark)')
function save(){localStorage.setItem(settings,JSON.stringify(pref))}
const shared=window.GreglePreferences
let siteMode=shared?.getTheme()
function isDark(){
 if(pref.theme==='auto')return dark.matches
 if(pref.theme==='gregle')return siteMode?siteMode==='dark':dark.matches
 return pref.night??(pref.theme==='midnight')
}
function paint(){
 const doc=document.documentElement,night=isDark()
 let theme=pref.theme
 if(theme==='auto'||theme==='midnight')theme=night?'midnight':'reading'
 themeIcons.apply(theme)
 const automatic=$('automaticIcon')
 if(automatic)automatic.src=themeIcons.touch('auto')
 doc.dataset.theme=theme;doc.dataset.art=pref.art?'on':'off';doc.dataset.grain=pref.grain?'on':'off'
 doc.classList.toggle('dark-mode',night)
 document.body.classList.toggle('dark-mode',night)
 $('themeToggle').setAttribute('aria-checked',String(night))
 if($('nightMode'))$('nightMode').checked=night
 doc.style.setProperty('--size',pref.size+'px')
 document.querySelector('[name=theme-color]').content=getComputedStyle(doc).getPropertyValue('--top').trim()
}
function toggleMode(){
 const night=!isDark()
 if(pref.theme==='auto')pref.theme=night?'midnight':'reading'
 if(pref.theme==='midnight'&&!night)pref.theme='reading'
 else if(pref.theme==='reading'&&night)pref.theme='midnight'
 pref.night=night
 shared?.setTheme(night?'dark':'light')
 save();paint()
 if(dialog.open&&$('nightMode'))appearance()
}
shared?.subscribe(()=>{
 const changed=siteMode!==shared.getTheme()
 siteMode=shared.getTheme()
 if(changed&&pref.theme!=='auto'&&pref.theme!=='gregle'){
  pref.night=siteMode==='dark'
  if(['midnight','reading'].includes(pref.theme))pref.theme=pref.night?'midnight':'reading'
  save()
 }
 paint()
})
dark.addEventListener('change',paint)
document.addEventListener('visibilitychange',paint)
document.addEventListener('DOMContentLoaded',paint)
window.addEventListener('pageshow',paint)
$('themeToggle').addEventListener('click',toggleMode)
paint()
function sheet(title,body){
 $('sheetTitle').textContent=title;$('sheet').innerHTML=body
 if(!dialog.open)dialog.showModal()
 tidy()
}
$('done').onclick=()=>dialog.close()
dialog.onclose=()=>{readerJob?.abort();preview=null;files=null;$('sheet').replaceChildren();tidy()}
function appearance(){
 const styles=[
  ['auto','Automatic','Follows your device’s light and dark modes'],
  ['clarendon','Clarendon','White paper and burgundy ink'],
  ['reading','Reading Room','Cream paper and forest green'],
  ['burgundy','Burgundy','Cream paper and deep red'],
  ['midnight','Midnight','Deep navy and antique gold'],
  ['gregle','Gregle','Gregle purple and sky blue']
 ]
 sheet('Appearance',styles.map(([id,name,desc])=>button(
  '<img class="swatch" '+(id==='auto'?'id="automaticIcon" ':'')+'src="'+themeIcons.touch(id)+'" alt="" width="46" height="46">'+
  '<span style="flex:1"><strong>'+name+'</strong><span class="sub">'+desc+'</span></span>'+(pref.theme===id?icon('check'):''),
  ()=>{pref.theme=id;delete pref.night;save();paint();appearance()},'row')).join('')+
 '<p class="tool">For a matching iPhone or iPad icon, choose a theme in Safari before using Add to Home Screen.</p>'+
 '<label class="row">Dark mode<input id="nightMode" type="checkbox" '+(isDark()?'checked':'')+'></label>'+
 '<label class="row">Text size<input type="range" id="size" min="17" max="30" value="'+pref.size+'"></label>'+
 ['grain','art'].map((k,i)=>'<label class="row">'+(i?'Entry illustrations':'Paper texture')+'<input type="checkbox" id="'+k+'" '+(pref[k]?'checked':'')+'></label>').join('')+'<p class="tool">Illustrations appear on selected entries in Reading Room, Burgundy, Midnight and Gregle.</p>')
 $('nightMode').onchange=toggleMode
 for(const k of ['size','grain','art'])$(k).oninput=e=>{pref[k]=k==='size'?+e.target.value:e.target.checked;save();paint()}
}
$('aa').onclick=appearance
$('lens').innerHTML=icon('search',20);$('clear').innerHTML=icon('clear',19);$('back').innerHTML=icon('back',26)
$('clear').onclick=()=>{word.value='';word.focus();suggest()}
$('back').onclick=()=>{
 if(tab!=='Search'||word.value!==current)return show('Search',current,false)
 const prev=stack.pop()
 if(prev){pref.lang=prev.lang;pref.source=prev.source;show('Search',prev.q,false)}
 else show('Search','',false)
}
$('mode').onclick=()=>{thes=!thes;show('Search',current,false)}
const sorted=()=>[...books,oxford].sort((a,b)=>pref.order.indexOf(a.id)-pref.order.indexOf(b.id))
const enabled=b=>b.online?pref.oxford===true:!pref.off.includes(b.id)
function available(){return sorted().filter(b=>enabled(b)&&b.lang===pref.lang&&!(b.id==='starter'&&books.some(x=>x.id==='en'&&enabled(x))))}
function selected(){return available().filter(b=>!pref.source||pref.source===b.id)}
function choose(lang,id=''){
 pref.lang=lang;pref.source=id;save();dialog.close()
 show('Search',word.value.trim(),false)
}
$('source').onclick=()=>sheet('Dictionaries',Object.entries(names).map(([k,name])=>{
 const group=sorted().filter(b=>b.lang===k&&enabled(b)&&!(b.id==='starter'&&books.some(x=>x.id==='en'&&enabled(x))))
 return '<div class="section">'+name+'</div>'+(group.length?(group.length>1?button('All '+name+' dictionaries'+(k===pref.lang&&!pref.source?icon('check'):''),()=>choose(k),'row'):'')+group.map(b=>button(html(b.title)+(k===pref.lang&&(pref.source===b.id||(!pref.source&&group.length===1))?icon('check'):''),()=>choose(k,b.id),'row')).join(''):button('Manage '+name+' in Library',()=>{dialog.close();show('Library')},'row'))
}).join('')+button('Manage dictionaries',()=>{dialog.close();show('Library')},'primary'))
function header(){
 document.querySelector('h1').textContent=tab==='Search'?(thes?'Thesaurus':'Dictionary'):tab
 $('searchArea').hidden=tab!=='Search'
 const list=selected()
 $('source').innerHTML=icon('book',21)+'<span>'+html(list.length===1?list[0].title:list.length?'All '+names[pref.lang]+' dictionaries':names[pref.lang])+'</span>'+icon('down',16)
 $('mode').textContent=thes?'Dictionary':'Thesaurus'
 document.querySelector('#tabs .wrap').innerHTML=['Search','Favourites','History','Library'].map(t=>button(icon(t.toLowerCase(),25)+t,()=>{if(t==='Search'&&tab===t){word.focus();word.select()}else show(t)},'',t).replace('<button',t===tab?'<button aria-current="page"':'<button')).join('')
}
function render(body){content.innerHTML=body;main.scrollTop=0;tidy()}
function remember(list,item,max=Infinity){return [item,...list.filter(i=>i.q!==item.q||i.lang!==item.lang)].slice(0,max)}
function openItem(i){if(i.lang!==pref.lang){pref.source='';pref.lang=i.lang}if(!i.source||available().some(b=>b.id===i.source))pref.source=i.source||'';show('Search',i.q)}
function itemList(items,del=false){
 return items.map((i,n)=>'<div class="row">'+button(html(i.q)+' <small class="sub">'+names[i.lang]+'</small>',()=>openItem(i),'leading')+(del?button(icon('trash',19),()=>{items.splice(n,1);save();show(tab)},'','Remove '+i.q):icon('next',17))+'</div>').join('')
}
function toggleSource(b){
 if(b.online)pref.oxford=!enabled(b)
 else pref.off=enabled(b)?[...pref.off,b.id]:pref.off.filter(id=>id!==b.id)
 if(!enabled(b)&&pref.source===b.id)pref.source=''
 if(b.online&&enabled(b)&&pref.lang==='en'&&pref.source&&!books.some(x=>x.id===pref.source&&x.personal))pref.source=''
 save();library()
}
function connectivityChanged(){
 if(!ready||!enabled(oxford))return
 if(tab==='Library')library()
 else if(tab==='Search'&&pref.lang==='en'&&word.value===current)show('Search',current,false)
}
window.addEventListener('online',connectivityChanged)
window.addEventListener('offline',connectivityChanged)
async function show(t,q=current,record=true){
 const stamp=++epoch;clearTimeout(typing)
 if(!ready)return
 if(t==='Search'&&current&&q!==current&&record)stack.push({q:current,lang:pref.history[0]?.lang||pref.lang,source:pref.history[0]?.source||''})
 tab=t
 $('back').hidden=false
 if(pref.source&&!available().some(b=>b.id===pref.source))pref.source=''
 header()
 if(t==='Library')return library()
 if(t!=='Search'){
  const items=t==='History'?pref.history:pref.favs
  return render(items.length?(t==='History'?button('Clear history',()=>{if(confirm('Clear all recent searches?')){pref.history=[];save();show(t)}}):'')+itemList(items,true):'<h2>'+(t==='History'?'No recent searches':'Save words as you read')+'</h2><p class="tool">'+(t==='History'?'Words you look up will appear here.':'Tap the bookmark beside a word to find it here.')+'</p>')
 }
 current=q.trim();word.value=current;$('clear').hidden=!current
 if(!current)return landing()
 const k=normal(current),list=selected()
 const local=list.filter(b=>!b.online)
 const online=list.includes(oxford)
 const found=await Promise.all(local.map(async b=>[b,(await store.lookup(b.id,k))[0]?.[1]]))
 if(stamp!==epoch)return
 const entries=new Map(found.filter(([,rows])=>rows))
 if(entries.size||(online&&navigator.onLine)){
  const item={q:current,lang:pref.lang,source:pref.source}
  if(record)pref.history=remember(pref.history,item,150)
  save()
 }
 if(!entries.size){
  const near=local.length?await suggestions(k,true):[]
  if(stamp!==epoch)return
  const title='<div class="headword"><div><h2>'+html(current)+'</h2></div>'+(online?bookmark():'')+'</div>'
  const missing=local.length?'<p class="tool">No entry in the selected offline dictionaries.</p>':''
  const related=near.length?'<div class="section">Did you mean</div>'+near.map(linkRow).join(''):''
  return render(title+(online?oxfordLookup():'')+missing+related+(local.length?packOffer()+references():''))
 }
 const body=list.map((b,n)=>{
  if(b.online)return navigator.onLine?oxfordLookup():''
  return entries.has(b)?article(b,entries.get(b),n,list.length>1):''
 }).join('')
 render(body+packOffer())
}
function oxfordLookup(){
 const label='<h3 class="section">Oxford · British English</h3>'
 if(!navigator.onLine)return '<section class="oxford">'+label+'<p class="sub">Oxford needs an internet connection.</p>'+
  (available().some(b=>!b.online)?button('Search offline dictionaries',()=>choose('en'),'small'):'')+'</section>'
 const url='https://www.oxfordlearnersdictionaries.com/search/english/?q='+encodeURIComponent(current)
 const link=(href,text)=>'<a href="'+html(href)+'" target="_blank" rel="noopener noreferrer">'+text+' ↗</a>'
 const definition=link(url,'Definition')
 const synonyms=link(url+'#:~:text=Synonyms','Synonyms')
 const note=thes?'Expand Synonyms on Oxford’s site where available.':'Opens Oxford Advanced Learner’s Dictionary.'
 return '<section class="oxford">'+label+'<p class="oxford-word">'+html(current)+'</p><div class="oxford-links">'+
  (thes?synonyms+definition:definition+synonyms)+'</div><p class="sub">'+note+'</p>'+
  (thes?'<p class="tool">'+link('https://premium.oxforddictionaries.com/english','Oxford Thesaurus of English')+' · Sign-in required</p>':'')+'</section>'
}
function landing(){
 current='';stack=[];word.value='';$('clear').hidden=true;$('back').hidden=true
 const sources=selected(),recent=pref.history.slice(0,3)
 const total=sources.reduce((n,b)=>n+b.count,0)
 const stats=total?count(total)+' word forms available offline':sources.includes(oxford)?
  (navigator.onLine?'Search British English definitions and synonym notes on Oxford’s site.':'Oxford needs an internet connection.'):'Choose a dictionary in Library'
 const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ'+({no:'ÆØÅ',de:'ÄÖÜ'}[pref.lang]||'')
 const browse=[...letters].map(letter=>button(letter,()=>{
  word.value=letter.toLowerCase();word.focus();word.setSelectionRange(1,1);suggest()
 },'initial','Browse '+letter)).join('')
 const title=thes?'Thesaurus':'Dictionary'
 const intro='<div class="frontispiece"><div class="emblem" aria-hidden="true">'+plate('book','home').replace('class="plate"','class="bookplate"')+'</div>'+
  '<h2><span>Gregle</span> '+title+'</h2><p class="sub">'+stats+'</p></div>'
 const sections=total?'<section><h3 class="section">Browse by letter</h3><div class="alphabet">'+browse+'</div></section>':''
 const history=recent.length?'<section><div class="heading"><h3 class="section">Recent searches</h3>'+button('See all',()=>show('History'),'small')+'</div>'+itemList(recent)+'</section>':''
 const starter=sources.some(b=>b.id==='starter')&&!books.some(b=>b.id==='en')
 const manage=button(icon('library',19)+(starter?'Get full English · '+mb(catalog.en.bytes):'Manage dictionaries')+icon('next',15),()=>show('Library'),'manage')
 render('<div class="landing">'+intro+sections+history+manage+'</div>')
}
function packOffer(){
 const id='en'
 if(!selected().some(b=>b.id==='starter')||books.some(b=>b.id===id))return ''
 return '<div class="tool">The starter edition contains 3,510 words. '+button('Get full '+names[id]+' · '+mb(catalog[id].bytes),()=>{show('Library');install(id)},'primary')+'</div>'
}
function linkRow(s){return button(html(s)+icon('next',16),()=>show('Search',s),'row')}
function distance(a,b){
 let prev=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=1;i<=a.length;i++){
  const row=[i]
  for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+Number(a[i-1]!==b[j-1]))
  prev=row
 }
 return prev[b.length]
}
async function suggestions(q,fuzzy=false){
 const unique=new Set()
 for(const b of selected()){
  if(b.online)continue
  for(const [,rows] of await store.lookup(b.id,q,true))unique.add(rows[0][0])
  if(fuzzy&&q.length<=32)for(const s of await store.similar(b.id,q,distance))unique.add(s)
 }
 return [...unique].sort((a,b)=>Number(normal(b).startsWith(q))-Number(normal(a).startsWith(q))||a.length-b.length).slice(0,12)
}
async function suggest(){
 const stamp=++epoch,k=normal(word.value)
 $('clear').hidden=!k
 $('back').hidden=false
 if(!k)return landing()
 const list=await suggestions(k)
 if(stamp===epoch)render(list.length?list.map(linkRow).join(''):button('Look up “'+html(word.value)+'”',submit,'row'))
}
word.onfocus=()=>word.select()
word.oninput=()=>{epoch++;clearTimeout(typing);typing=setTimeout(suggest,90)}
function submit(e){e?.preventDefault();word.blur();if(word.value.trim())show('Search',word.value)}
word.form.onsubmit=submit
word.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();word.blur();show('Search',current,false)}}
function speak(id){
 if(!window.speechSynthesis)return toast('Speech is unavailable on this device.')
 const u=new SpeechSynthesisUtterance(current);u.lang=id==='nnNO'?'nn-NO':voices[pref.lang]
 const voicesLocal=speechSynthesis.getVoices().filter(v=>v.localService)
 const v=voicesLocal.find(v=>v.lang===u.lang)||voicesLocal.find(v=>v.lang.startsWith(u.lang.slice(0,2)))
 if(!v)return toast('Install a local '+names[pref.lang]+' voice to hear this word.')
 u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u)
}
function links(list){return list.map(s=>button(html(s),()=>show('Search',s),'linked')).join(' · ')}
function references(){
 const q=encodeURIComponent(current)
 if(!navigator.onLine)return ''
 const refs={en:[['Collins Thesaurus','https://www.collinsdictionary.com/dictionary/english-thesaurus/']],no:[['Ordbøkene','https://ordbokene.no/bm,nn/'],['Synonymordboka','https://www.synonymordboka.no/']],de:[['DWDS','https://www.dwds.de/wb/'],['OpenThesaurus','https://www.openthesaurus.de/synonyme/']],fr:[['Larousse','https://www.larousse.fr/dictionnaires/francais/'],['CNRTL','https://www.cnrtl.fr/synonymie/']]}
 return '<footer>Online references<br>'+refs[pref.lang].map(([s,url])=>'<a target="_blank" rel="noreferrer" href="'+url+q+'">'+s+' ↗</a>').join('')+'<a href="https://translate.gregle.uk/">Translate ↗</a></footer>'
}
function originText(text){
 if(!text.startsWith('Etymology tree'))return text
 const lines=text.split('\n')
 const start=lines.findIndex(s=>/^(From |Borrowed |Inherited |Derived |Compound |Uncertain |Of |Originally |Probably |Possibly |First |Blend |A |Clipping |Back-formation |Onomatopoe)/.test(s))
 return start>=0?lines.slice(start).join(' '):lines.at(-1).replace(/^(English|French|German|Norwegian).*$/,'')
}
function bookmark(){
 const saved=pref.favs.some(i=>i.q===current&&i.lang===pref.lang)
 return button(icon('mark',28,saved),()=>{
  const item={q:current,lang:pref.lang,source:pref.source}
  pref.favs=saved?pref.favs.filter(i=>i.q!==current||i.lang!==pref.lang):remember(pref.favs,item)
  save();show('Search',current,false);toast(saved?'Removed from Favourites':'Saved to Favourites')
 },'',saved?'Remove favourite':'Save favourite')
}
function credit(id,head){
 const q=encodeURIComponent(head)
 const link=(url,label)=>'<a href="'+url+q+'" target="_blank" rel="noreferrer">'+label+' ↗</a>'
 if(id==='nbNO'||id==='nnNO'){
  const source=link('https://ordbokene.no/'+(id==='nbNO'?'bm':'nn')+'/',titles[id])
  return '<footer>'+(id==='nbNO'?'Forkortet og tilpasset fra ':'Forkorta og tilpassa frå ')+source+' · '+norwegianCredit+'</footer>'
 }
 const lang=editions[id]?.lang||'en'
 const from={fr:'Adapté du ',de:'Bearbeitet nach ',en:'Adapted from '}
 return '<footer>'+from[lang]+link('https://'+lang+'.wiktionary.org/wiki/',lang==='fr'?'Wiktionnaire':'Wiktionary')+'<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></footer>'
}
function article(b,rows,n,multi){
 const labels=editions[b.id]||editions.en
 const head=rows.find(r=>r[0]===current)?.[0]||rows[0][0]
 const fav=bookmark()
 const ipa=rows.find(r=>r[3])?.[3]
 let body=(multi?'<div class="section">'+html(b.title)+'</div>':'')+'<div class="headword"><div><h2>'+html(head)+'</h2><div class="phonetic">'+html(ipa)+button(icon('sound',21),()=>speak(b.id),'','Pronounce word')+'</div></div>'+(head.length<9?plate(head,n):'')+fav+'</div>'
 const groups=new Map(),syn=new Set(),ant=new Set(),origins=new Set()
 for(const [,pos,meanings,,origin,s,a] of rows){
  if(!groups.has(pos))groups.set(pos,[])
  const senses=groups.get(pos)
  for(const [text,example,label,lemma] of meanings){
   let gloss=text
   for(const prior of senses)if(gloss.startsWith(prior.full+' '))gloss=gloss.slice(prior.full.length).trim()
   if(!senses.some(r=>r.full===text))senses.push({full:text,gloss,example,label,lemma})
  }
  if(origin&&originText(origin))origins.add(originText(origin))
  s.forEach(w=>syn.add(w));a.forEach(w=>ant.add(w))
 }
 // A short illustrated introduction precedes the unabridged Wiktionary senses.
 const orbit=b.lang==='en'&&!b.personal&&normal(head)==='orbit'
 function sense({gloss,example,label,lemma}){
  return '<li>'+(label?'<span class="label">('+html(label)+') </span>':'')+html(gloss)+(lemma?' '+button(html(lemma)+' ›',()=>show('Search',lemma),'linked'):'')+(example?'<em>“'+html(example)+'”</em>':'')+'</li>'
 }
 if(!thes||b.personal){
  if(orbit)body+='<h3>noun</h3><ol><li>The curved path of one body around another in space.<em>“The Moon is in orbit around Earth.”</em></li><li>The bony socket that holds the eye.</li></ol><h3>verb</h3>To move around a body in a curved path.'
  let full=''
  for(const [pos,senses] of groups){
   const limit=b.personal||orbit?senses.length:4
   full+=(pos?'<h3>'+html(pos)+'</h3>':'')+'<ol>'+senses.slice(0,limit).map(sense).join('')+'</ol>'
   if(senses.length>limit)full+='<details><summary>'+labels.more(senses.length-limit)+'</summary><ol start="5">'+senses.slice(limit).map(sense).join('')+'</ol></details>'
  }
  if(!orbit)body+=full
  if(origins.size||orbit){
   body+='<div class="divider"><span>⚜</span>'+'</div><h4>' +labels.origin+'</h4><div class="origin">'+(orbit?'From Latin <i>orbita</i>, ‘track, rut’.':[...origins].map(html).join('<br><br>'))+'</div>'
  }
  if(orbit)body+='<details><summary>All Wiktionary senses and etymology</summary>'+full+[...origins].map(html).join('<br>')+'</details>'
 }
 if(syn.size)body+='<h3>' +labels.syn+'</h3>'+links([...syn])
 if(ant.size)body+='<h3>' +labels.ant+'</h3>'+links([...ant])
 if(thes&&!syn.size&&!ant.size&&!b.personal)body+='<p>'+labels.empty+'</p>'+button(labels.read,()=>{thes=false;show('Search',current,false)},'tool')
 if(!b.personal)body+=credit(b.id,head)+references()
 return '<article lang="'+(labels.lang||(b.personal?html(b.lang):'en'))+'">'+body+'</article>'
}
const mb=n=>(n/1e6).toFixed(1)+' MB'
const count=n=>n.toLocaleString('en-CA')
function move(id,step){
 const ids=sorted().filter(b=>b.id!=='starter'||!books.some(x=>x.id==='en'&&enabled(x))).map(b=>b.id),i=ids.indexOf(id)
 ids.splice(i,1);ids.splice(i+step,0,id);pref.order=ids.concat([...books,oxford].map(b=>b.id).filter(k=>!ids.includes(k)));save();library()
}
function downloads(title,description,ids){
 const remaining=ids.filter(id=>!books.some(b=>b.id===id))
 if(!remaining.length)return ''
 return '<div class="section">'+title+'</div><p class="sub">'+description+'</p>'+remaining.map(id=>{
  const label=editions[id]?.label||titles[id]
  const subtitle=editions[id]?label+' · ':''
  const action=task?.id===id?'<span id="progress">'+task.percent+'%</span>'+button('Cancel',()=>task?.controller.abort()):button('Download',()=>install(id),'','Download '+label,!!task)
  return '<div class="row"><div>'+titles[id]+'<span class="sub">'+subtitle+count(catalog[id].count)+' forms · '+mb(catalog[id].bytes)+'</span></div>'+action+'</div>'
 }).join('')
}
function library(){
 const list=sorted().filter(b=>b.id!=='starter'||!books.some(x=>x.id==='en'&&enabled(x)))
 render('<div class="heading"><h2>My dictionaries</h2>'+button(icon('plus',19)+' Import',importSheet,'','Import dictionary',!!task)+'</div><p class="sub">Search enabled dictionaries in the order below. Online links open only when you tap them.</p>'+
 list.map((b,i)=>'<div class="row"><div><strong>'+html(b.title)+'</strong><span class="sub">'+
 (b.online?(navigator.onLine?'Online':'Currently offline')+' · Definitions and synonym notes on Oxford’s site':
 (b.id==='starter'?'Starter · ':b.personal?'Private · '+names[b.lang]+' · ':'')+count(b.count)+' forms · '+mb(b.bytes))+'</span><div class="actions">'+
 button(enabled(b)?'Enabled':'Disabled',()=>toggleSource(b),'small', (enabled(b)?'Disable ':'Enable ')+b.title)+
 (enabled(b)?button('Search',()=>{word.value='';choose(b.lang,b.id);word.focus();word.select()},'small'):'')+
 (!b.online&&b.id!=='starter'?button('Remove',async()=>{
 if(!confirm('Remove '+b.title+' from this device?'))return
 await store.remove(b.id);books=books.filter(x=>x.id!==b.id);if(pref.source===b.id)pref.source=''
 pref.off=pref.off.filter(x=>x!==b.id);save();library()
 },'small warn','Remove '+b.title,!!task):'')+'</div></div><div style="display:flex">'+button(icon('up',18),()=>move(b.id,-1),'','Move up',!i)+button(icon('down',18),()=>move(b.id,1),'','Move down',i===list.length-1)+'</div></div>').join('')+
 downloads('Monolingual dictionaries','Offline definitions in the language you’re looking up. Full English replaces the starter in search.',Object.keys(editions))+
 downloads('Bilingual dictionaries','Offline definitions in English. Choose “All” in the dictionary menu to see both editions together.',['fr','de','no'])+
 '<div class="section">Backup & restore</div><p class="sub">Keep a copy in Files in case this device clears website data. Includes imported entries, favourites, history and preferences. Public packs can be downloaded again.</p><div class="actions">'+button('Save backup',backup,'','',!!task)+button('Restore backup',()=>$('restore').click(),'', '',!!task)+'</div><input hidden type="file" id="restore">'+
 '<div class="section">About</div><p class="sub" id="offline">Checking offline access…</p><p class="tool">English, French and German Wiktionary entries adapted via <a href="https://kaikki.org/dictionary/">Kaikki</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p><p class="tool">Bokmålsordboka and Nynorskordboka, abridged and reformatted from '+norwegianCredit+'.</p><p class="tool">Personal imports stay on this device. Online reference links open the selected word on another site.</p><p class="tool"><a href="/assets/dictionary-SOURCES.md">Sources</a> · <a href="/assets/reader/LICENCES.txt">Software licences</a> · <a href="https://links.gregle.uk/">Gregle apps</a></p>')
 $('restore').onchange=e=>restore(e.target.files[0]).catch(report)
 offlineStatus()
}
async function offlineStatus(){
 const available=await window.caches?.has('gregle-reader-11').catch(()=>false)
 if($('offline'))$('offline').textContent=available&&navigator.serviceWorker.controller?'Ready offline on this device.':'Connect to finish setting up offline access.'
}
async function install(id){
 if(task)return
 task={id,controller:new AbortController(),percent:0}
 library()
 try{
  const book=await store.download(id,titles[id],catalog[id],fraction=>{
   task.percent=Math.round(fraction*100);if($('progress'))$('progress').textContent=task.percent+'%'
  },task.controller.signal)
  books.push(book)
  if(!pref.order.includes(id))pref.order.push(id)
  pref.off=pref.off.filter(x=>x!==id)
  if(tab==='Library'){if(pref.lang!==book.lang)current='';pref.lang=book.lang;pref.source=id==='en'?'':id}
  else if(id==='en'&&pref.source==='starter')pref.source=''
  save();toast(titles[id]+' ready offline')
 }catch(e){if(e.name!=='AbortError')report(e)}
 finally{task=null;if(tab==='Library')library();else if(tab==='Search')show('Search',current,false)}
}
async function backup(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(await store.backup(books,pref));a.download='Gregle-Dictionary.gdict'
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function restore(file){
 if(!file||!confirm('Add the dictionaries in this backup and merge history and favourites? Matching books will be kept as separate copies.'))return
 const {added,prefs,volumes,ids}=await store.restore(file)
 books.push(...added)
 const fix=v=>ids.get(v)||v
 for(const k of ['history','favs'])for(const i of prefs[k].slice().reverse()){
  if(typeof i?.q==='string'&&Object.hasOwn(names,i.lang))pref[k]=remember(pref[k],{q:i.q,lang:i.lang,source:fix(i.source)})
 }
 for(const k of ['theme','size','art','grain','lang','oxford'])if(typeof prefs[k]===typeof pref[k])pref[k]=prefs[k]
 if(typeof prefs.night==='boolean')pref.night=prefs.night;else delete pref.night
 if(!Object.hasOwn(names,pref.lang))pref.lang='en'
 pref.source=fix(prefs.source)||''
 pref.order=[...new Set([...(prefs.order||[]).map(fix),...books.map(b=>b.id),oxford.id])]
 pref.off=(prefs.off||[]).map(fix);save();paint();library()
 const missing=volumes.filter(id=>Object.hasOwn(titles,id)&&!books.some(b=>b.id===id))
 toast(missing.length?'Restored. Download '+missing.map(id=>titles[id]).join(', ')+' again below.':'Backup restored')
}
let readerJob
const languageOptions=()=>Object.entries(names).map(([k,v])=>'<option value="'+k+'" '+(pref.lang===k?'selected':'')+'>'+v+'</option>').join('')
function importSheet(){
 sheet('Import dictionary',`
  <p class="small">Choose a PDF, DRM-free EPUB, JSON, CSV, StarDict (.ifo, .idx and .dict together) or unencrypted UTF-8 MDX v2. Your files stay on this device.</p>
  <input class="field" id="pick" type="file" aria-label="Dictionary files" multiple>
  <details id="manual" hidden><summary>EPUB entry detection</summary>
   <label>Headword CSS selector<input class="field" id="selector" placeholder="Automatic, or e.g. .headword"></label>
   ${button('Refresh preview',previewFile)}</details>
  <fieldset id="pdfOptions" hidden>
   <legend>PDF settings</legend>
   <div class="pdf-pair">
    <label>First page<input class="field" inputmode="numeric" type="number" min="1" id="pdfFrom" value="1"></label>
    <label>Last page<input class="field" inputmode="numeric" type="number" min="1" id="pdfTo" placeholder="End"></label>
   </div>
   <label>Headword language<select class="field" id="pdfLanguage">${languageOptions()}</select></label>
   <details id="pdfManual"><summary>Columns, headwords and scans</summary>
    <label>Columns<select class="field" id="pdfColumns"><option value="auto">Automatic</option><option value="1">One</option><option value="2">Two</option><option value="3">Three</option></select></label>
    <label>Headword detection<select class="field" id="pdfMode"><option value="auto">Automatic</option><option value="bold">Bold or larger type</option><option value="markers">Before a colon, dash or |</option><option value="separate">On a separate line</option><option value="first">First word of each line</option><option value="custom">Custom separator</option></select></label>
    <label id="pdfCustom" hidden>Separator<input class="field" id="pdfSeparator" maxlength="20" placeholder="e.g. ="></label>
    <label>Text recognition (OCR)<select class="field" id="pdfOCR"><option value="auto">Only pages without text</option><option value="always">All pages</option><option value="never">Off · selectable text only</option></select></label>
    <p class="tool">OCR uses the headword language. Scans take longer and may contain errors. Try a short page range first.</p>
   </details>
   ${button('Refresh preview',previewFile,'small')}
  </fieldset>
  <p class="tool" id="error" role="alert"></p><div id="preview"></div>`)
 $('pick').onchange=e=>{
  files=[...e.target.files]
  const file=files[0]
  $('manual').hidden=!/\.epub$/i.test(file?.name)
  $('pdfOptions').hidden=!isPDF(file)
  $('pdfFrom').value=1;$('pdfTo').value='';$('pdfTo').placeholder='End'
  previewFile().catch(report)
 }
 function invalidate(){
  readerJob?.abort()
  preview=null
  $('error').textContent=''
  $('preview').textContent='Refresh the preview to use these settings.'
  $('pdfCustom').hidden=$('pdfMode').value!=='custom'
 }
 $('pdfOptions').oninput=invalidate
 $('selector').oninput=invalidate
}
function pdfSettings(){
 return {from:Number($('pdfFrom').value),to:$('pdfTo').value?Number($('pdfTo').value):undefined,
  lang:$('pdfLanguage').value,columns:$('pdfColumns').value,mode:$('pdfMode').value,
  separator:$('pdfSeparator').value.trim(),ocr:$('pdfOCR').value}
}
async function readBook(sample){
 readerJob?.abort()
 const job=readerJob=new AbortController(),box=$('preview')
 box.innerHTML='<span role="status">Reading…</span>'+button('Cancel',()=>{
  job.abort();box.innerHTML=button('Try again',previewFile,'small')
 },'small warn')
 const status=box.querySelector('[role=status]')
 try{
  const result=await parse(files,$('selector').value.trim(),(n,label)=>{
   status.textContent=label||'Reading '+Math.round(n*100)+'%'
  },{...pdfSettings(),sample,signal:job.signal})
  if(!job.signal.aborted&&box.isConnected)return result
 }catch(e){
  if(!job.signal.aborted&&box.isConnected){box.textContent='';report(e)}
 }finally{if(readerJob===job)readerJob=null}
}
async function previewFile(){
 if(task)return
 preview=null
 $('error').textContent=''
 if(!files?.length){readerJob?.abort();$('preview').textContent='';return}
 const box=$('preview'),result=await readBook(true)
 if(!result)return
 const {pdf,map}=result
 if(pdf)$('pdfTo').placeholder=String(pdf.pages)
 const partial=pdf&&pdf.last<pdf.end
 const range=pdf?'<p class="tool">Previewing '+(pdf.last===pdf.from?'page '+pdf.from:'pages '+pdf.from+'–'+pdf.last)+' of '+pdf.pages+(pdf.scans?' · OCR on '+pdf.scans+' '+(pdf.scans===1?'page':'pages'):'')+'</p>':''
 if(!map.size){
  if(pdf)$('pdfManual').open=true
  else if(!$('manual').hidden)$('manual').open=true
  box.innerHTML=range+(pdf?.examples.length?'<p class="tool">Text found</p>'+pdf.examples.map(s=>'<p class="tool">'+html(s)+'</p>').join(''):'')
  $('error').textContent=pdf?'No entries detected. Start at the first dictionary page, adjust headword detection or try OCR on all pages.':'No entries detected. Check the file format or adjust EPUB entry detection.'
  return
 }
 preview=result
 const examples=[]
 for(const [row] of map.values()){
  examples.push('<p class="tool"><b>'+html(row[0])+'</b> '+html(row[2][0][0].slice(0,170))+'</p>')
  if(examples.length===3)break
 }
 const action=partial?'Import pages '+pdf.from+'–'+pdf.end:'Add to Library'
 box.innerHTML='<h3>Preview · '+count(map.size)+(map.size===1?' word':' words')+'</h3>'+range+examples.join('')+
  '<label>Dictionary name<input class="field" id="title" maxlength="120" value="'+html(result.title)+'"></label>'+
  (pdf?'':'<label>Headword language<select class="field" id="language">'+languageOptions()+'</select></label>')+button(action,commitBook,'primary')
 tidy()
}
async function commitBook(){
 if(!preview||task)return
 const box=$('preview'),name=$('title').value.trim()||preview.title
 const {pdf}=preview,lang=pdf?$('pdfLanguage').value:$('language').value
 let map=preview.map
 preview=null
 const pick=$('pick'),options=$('pdfOptions')
 pick.disabled=options.disabled=true
 task={id:'import'}
 try{
  if(pdf&&pdf.last<pdf.end){
   const full=await readBook(false)
   if(!full)return
   map=full.map
  }
  if(!map.size)throw Error('No entries detected in the selected pages.')
  box.textContent='Indexing…'
  const book=await store.addBook(name,lang,map,n=>box.textContent='Indexing '+Math.round(n*100)+'%')
  books.unshift(book);pref.order.unshift(book.id);pref.lang=lang;pref.source='';current='';save()
  if(box.isConnected)dialog.close()
  toast(count(book.count)+' words added')
 }finally{
  pick.disabled=options.disabled=false
  task=null
  if(tab==='Library')library()
 }
}
async function init(){
 if('serviceWorker'in navigator&&['dictionary.gregle.uk','127.0.0.1','localhost'].includes(location.hostname)){
  navigator.serviceWorker.register('/dictionary-sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(offlineStatus).catch(console.error)
  navigator.serviceWorker.oncontrollerchange=offlineStatus
 }
 window.speechSynthesis?.getVoices()
 ;[books,catalog]=await Promise.all([store.open(),fetch('/assets/lexicon/catalog.json?v=reading7').then(r=>r.json())])
 for(const b of books)if(!b.personal&&Object.hasOwn(titles,b.id))b.title=titles[b.id]
 if(!books.some(b=>b.id==='starter'))books.push(await store.download('starter',titles.starter,catalog.starter,()=>{}))
 for(const b of [...books,oxford])if(!pref.order.includes(b.id))pref.order.push(b.id)
 ready=true
 await show('Search',current,params.has('q'))
}
init().catch(e=>{console.error(e);render('<h2>Couldn’t open the dictionary</h2><p>'+html(e.message)+'</p>'+button('Try again',()=>location.reload(),'primary'))})
