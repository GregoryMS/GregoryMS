import {piece,names} from './pieces.js'
import {replay,play,result,opposite,colour} from './rules.js'
const $=s=>document.querySelector(s), board=$('#board'), dialog=$('dialog'), sheet=$('#sheet')
const paths={
 local:'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 4a3.5 3.5 0 1 0 .01 0M16 4a3.5 3.5 0 0 1 0 7m2 3q4 1 4 6',
 online:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
 cpu:'M4 4h16v12H4zM12 16v4m-5 0h10',
 settings:'M3 6h3m4 0h11M3 18h11m4 0h3M3 12h9m4 0h5M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m2 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 down:'m6 9 6 6 6-6',undo:'m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12h-4',
 flip:'M3 10a9 9 0 0 1 15-5l3 3m0-6v6h-6M21 14a9 9 0 0 1-15 5l-3-3m0 6v-6h6',
 new:'M12 4v16M4 12h16',close:'M5 5l14 14M19 5 5 19',
 history:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 flag:'M5 21V4q4-3 8 0t7 0v10q-4 3-8 0t-7 0'
}
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'
const labels={local:'Two players',cpu:'Computer',online:'Online'}
const levels=['Easy','Medium','Hard','Expert']
const get=k=>{try{return JSON.parse(localStorage.getItem('chess-'+k))}catch{return null}}
function save(k,v){try{localStorage.setItem('chess-'+k,JSON.stringify(v))}catch{toast('Device storage is unavailable. Keep this tab open.')}}
const blank=()=>({mode:'local',moves:[],me:'w',level:1,flip:false,end:''})
let state=get('current')||blank(), game=replay(state.moves)
let prefs={coords:true,hints:true,sound:true,orientation:'fixed',theme:'sage',...get('prefs')}
let selected,targets=[],drag,worker,engineTimer,loading=false,engineFailed=false
let refresh=false,reading=false,busy=false,lost=false,socket,poll,timer,epoch=0,toastTimer,audio
const online=()=>state.mode==='online',cpu=()=>state.mode==='cpu',local=()=>state.mode==='local'
const ownTurn=()=>local()||game.turn()===state.me
const canPlay=()=>!state.end&&ownTurn()&&(!online()||state.ready&&!busy&&!lost)
const reversed=()=>local()&&prefs.orientation==='auto'?game.turn()==='b':state.flip
const saveGame=()=>save('current',state)
function toast(msg){
  const el=dialog.open?$('#feedback'):$('#toast')
  el.hidden=false;el.textContent=msg
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true},3200)
}
document.addEventListener('pointerdown',()=>{
  if(!prefs.sound)return
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume()}catch{}
},{passive:true})
function sound(){
  if(!audio||!prefs.sound)return
  const o=audio.createOscillator(), g=audio.createGain(),t=audio.currentTime
  o.frequency.value=game.inCheck()?790:480
  o.frequency.exponentialRampToValueAtTime(130,t+.08)
  g.gain.value=.13;g.gain.exponentialRampToValueAtTime(.0001,t+.11)
  o.connect(g);g.connect(audio.destination);o.start();o.stop(t+.12)
}
function show(title,html){
  $('#toast').hidden=true
  sheet.innerHTML='<div class="head"><h2 id="heading">'+title+'</h2><button id="close" aria-label="Close">'+icon('close')+'</button></div>'+html+'<p id="feedback" role="status" hidden></p>'
  $('#close').onclick=()=>dialog.close()
  dialog.setAttribute('aria-labelledby','heading')
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
dialog.onpointerdown=e=>{if(e.target===dialog)dialog.close()}
const button=(id,text,cl='')=>'<button id="'+id+'" class="'+cl+'">'+text+'</button>'
function selectRow(id,title,items,v){
  return '<label class="row">'+title+'<select id="'+id+'">'+Object.entries(items).map(([k,t])=>'<option value="'+k+'" '+(k==v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
}
const orient=()=>selectRow('orientation','Board', {fixed:'Fixed',auto:'Flip each turn',across:'Face each other'},prefs.orientation)
const colours=()=>selectRow('side','Your pieces',{w:'White',b:'Black',random:'Random'},'w')
const side=()=>$('#side').value==='random'?(Math.random()<.5?'w':'b'):$('#side').value
function choose(){
  const card=(id,label,info)=>button('pick-'+id,icon(id)+'<span>'+label+'<small>'+info+'</small></span>','choice')
  show('New game',card('local','Two players','Share this phone or tablet')+card('online','Play online','Invite a friend or enter a room code')+card('cpu','Play Stockfish','Four levels of difficulty')+
    (state.moves.length&&!state.end&&!online()?'<p>Starting a game replaces your current game.</p>':''))
  $('#pick-local').onclick=()=>{
    show('Two players',orient()+'<p>White moves first. Tap a piece, then its destination, or drag it into place.</p>'+button('start','Start game','primary'))
    $('#start').onclick=()=>{prefs.orientation=$('#orientation').value;save('prefs',prefs);start(blank())}
  }
  $('#pick-cpu').onclick=()=>{
    show('Play Stockfish',colours()+selectRow('level','Difficulty',levels,state.level)+'<p>Stockfish 17.1 Lite runs on your device. The first download is about 7 MB.</p>'+button('start','Start game','primary'))
    $('#start').onclick=()=>{const me=side();start({...blank(),mode:'cpu',me,flip:me==='b',level:Number($('#level').value)})}
  }
  $('#pick-online').onclick=()=>onlineMenu('')
}
function start(next){
  disconnect();stopEngine();dialog.close()
  state=next;game=replay(state.moves);clearSelection();saveGame();render()
  if(online()){connect();if(!state.ready)invite()}
  if(cpu())runEngine()
}
function showSettings(){
  const toggle=(id,label)=>'<label class="row">'+label+'<input type="checkbox" id="'+id+'" '+(prefs[id]?'checked':'')+'></label>'
  show('Settings',selectRow('theme','Board colour',{sage:'Sage',blue:'Ocean',wood:'Walnut'},prefs.theme)+(local()?orient():'')+
    toggle('coords','Coordinates')+toggle('hints','Show legal moves')+toggle('sound','Move sounds')+
    '<p id="offline">Checking offline availability…</p><p>On iPhone or iPad, use Share → Add to Home Screen in Safari.</p><p><a href="./credits.txt" target="_blank" rel="noopener">About &amp; licences</a> · <a href="https://links.gregle.uk/">Gregle Links</a></p>')
  for(const el of sheet.querySelectorAll('input,select'))el.onchange=()=>{
    prefs[el.id]=el.type==='checkbox'?el.checked:el.value
    if(el.id==='orientation')state.flip=false
    save('prefs',prefs);saveGame();render()
  }
  offlineStatus()
}
async function offlineStatus(){
  let status='Connect to the internet to set up offline play.'
  try{
    if(await caches.match('./index.html'))status=await caches.match('./sf17.1.wasm')?'Ready offline · Two players and Stockfish':'Ready offline · Two players. Start a computer game to save Stockfish.'
  }catch{}
  if($('#offline'))$('#offline').textContent=status
}
function player(c,moveList){
  const mine=c===state.me,active=game.turn()===c&&!state.end&&(!online()||state.ready)
  let name=local()?colour(c):mine?'You':cpu()?'Stockfish':state.ready?'Opponent':'Waiting…'
  const note=local()?'':cpu()&&!mine?levels[state.level]:colour(c)
  let info=active?(game.inCheck()?'Check':cpu()&&!mine?engineFailed?'Paused':'Thinking…':local()?'To move':mine?'Your move':'To move'):''
  const captured=moveList.filter(m=>m.color===c&&m.captured).map(m=>piece(opposite(c),m.captured)).join('')
  return '<div class="avatar '+(active?'active':'')+'">'+piece(c,'p')+'</div><div><strong>'+name+'</strong><small>'+note+'</small><div class="caps">'+captured+'</div></div><em class="'+(game.inCheck()?'check':'')+'">'+info+'</em>'
}
function notation(){
  const history=game.history()
  return history.map((m,i)=>(i%2?'':'<span>'+(1+i/2)+'.</span>')+(i===history.length-1?'<b>'+m+'</b>':'<div>'+m+'</div>')).join('')
}
function history(){
  show('Move history','<div class="log">'+(notation()||'No moves yet')+'</div>'+button('copyPgn','Copy PGN','primary'))
  $('.log').scrollTop=$('.log').scrollHeight
  $('#copyPgn').onclick=async()=>{
    const pgn=replay(state.moves)
    if(state.end)pgn.setHeader('Result',state.end.startsWith('White')?'1-0':state.end.startsWith('Black')?'0-1':'1/2-1/2')
    try{await navigator.clipboard.writeText(pgn.pgn());toast('PGN copied')}catch{toast('Copy unavailable')}
  }
}
function draw(){
  const reverse=reversed(), last=state.moves.at(-1)||'', check=game.inCheck()
  board.classList.toggle('opposed',local()&&prefs.orientation==='across')
  $('#top').classList.toggle('opposed',local()&&prefs.orientation==='across')
  const focus=document.activeElement?.dataset.square
  let html=''
  for(let n=0;n<64;n++){
    const i=reverse?63-n:n, file='abcdefgh'[i%8],rank=8-Math.floor(i/8),s=file+rank,p=game.get(s)
    const mark=prefs.hints&&targets.some(m=>m.to===s)
    const classes=['sq',(i%8+rank)%2?'dark':'',last.includes(s)?'last':'',selected===s?'selected':'',mark?'target':'',mark&&p?'capture':'',check&&p?.type==='k'&&p.color===game.turn()?'incheck':''].join(' ')
    const label=s+(p?' '+colour(p.color)+' '+names[p.type]:'')
    html+='<button class="'+classes+'" data-square="'+s+'" aria-label="'+label+'" aria-pressed="'+(selected===s)+'">'+(prefs.coords&&n%8===0?'<i>'+rank+'</i>':'')+(prefs.coords&&n>=56?'<b>'+file+'</b>':'')+(p?piece(p.color,p.type):'')+'</button>'
  }
  board.innerHTML=html
  if(focus)board.querySelector('[data-square="'+focus+'"]')?.focus({preventScroll:true})
}
function render(){
  const palette={sage:['#679889','#e8ebd6'],blue:['#6386a6','#dce5e7'],wood:['#ab7654','#f6deb7']}[prefs.theme]
  board.style.setProperty('--dark',palette[0]);board.style.setProperty('--light',palette[1])
  draw()
  $('#mode').innerHTML=icon(state.mode)+labels[state.mode]+icon('down')
  const list=game.history({verbose:true})
  $('#top').innerHTML=player(reversed()?'w':'b',list);$('#bottom').innerHTML=player(reversed()?'b':'w',list)
  const moves=$('#moves')
  moves.innerHTML=notation()||'<div class="muted">Tap or drag a piece to move</div>'
  moves.scrollTop=moves.scrollHeight;moves.scrollLeft=moves.scrollWidth
  const action=$('#action')
  action.innerHTML=online()?icon('flag')+'Resign':icon('undo')+'Undo'
  action.disabled=online()?!!state.end||!state.ready||lost:state.moves.length<=(cpu()&&state.me==='b'?1:0)
  const notice=$('#notice')
  let message=state.end||colour(game.turn())+' to move'+(game.inCheck()?' · Check':'')
  $('#announce').textContent=message
  notice.innerHTML=state.end?message:online()&&lost?button('retry','Connection lost · Retry'):online()&&!state.ready?button('invite','Invite a friend · '+state.room):engineFailed?button('engineRetry','Stockfish unavailable · Retry'):'<span class="compact">'+message+'</span>'
  if($('#invite'))$('#invite').onclick=invite
  if($('#retry'))$('#retry').onclick=()=>sync()
  if($('#engineRetry'))$('#engineRetry').onclick=runEngine
}
function clearSelection(){selected=null;targets=[];removeGhost()}
function tap(s){
  if(!canPlay())return
  if(targets.some(m=>m.to===s)){
    const uci=selected+s, promote=targets.some(m=>m.to===s&&m.promotion)
    clearSelection()
    if(promote){
      draw()
      show('Promote pawn','<div class="row promote">'+['q','r','b','n'].map(t=>'<button aria-label="'+names[t]+'" id="prom-'+t+'">'+piece(game.turn(),t)+'</button>').join('')+'</div>')
      for(const t of ['q','r','b','n'])$('#prom-'+t).onclick=()=>{dialog.close();move(uci+t)}
    }else move(uci)
    return
  }
  selected=game.get(s)?.color===game.turn()&&selected!==s?s:null
  targets=selected?game.moves({square:s,verbose:true}):[]
  draw()
}
function move(uci){
  if(online()){sync('move',uci);return}
  play(game,uci);state.moves.push(uci);state.end=result(game)
  saveGame();sound();render()
  if(cpu()&&!state.end&&!ownTurn())runEngine()
}
function removeGhost(){
  $('#ghost')?.remove()
  if(drag?.el)drag.el.style.visibility=''
  drag=null
}
board.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!canPlay())return
  const el=e.target.closest('.sq'),s=el?.dataset.square
  if(!s)return
  board.setPointerCapture(e.pointerId)
  drag={s,x:e.clientX,y:e.clientY,id:e.pointerId,el:game.get(s)?.color===game.turn()?el.querySelector('svg'):null}
}
board.onpointermove=e=>{
  if(!drag?.el||e.pointerId!==drag.id)return
  let ghost=$('#ghost')
  if(!ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6){
    ghost=drag.el.cloneNode(true);ghost.id='ghost'
    ghost.style.width=ghost.style.height=board.clientWidth/7+'px'
    if(local()&&prefs.orientation==='across'&&game.turn()==='b')ghost.style.transform='translate(-50%,-62%) rotate(180deg)'
    document.body.append(ghost)
    selected=drag.s;targets=game.moves({square:selected,verbose:true});draw()
    drag.el=board.querySelector('[data-square="'+selected+'"] svg');drag.el.style.visibility='hidden'
  }
  if(ghost){ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px'}
}
board.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const s=document.elementFromPoint(e.clientX,e.clientY)?.closest('.sq')?.dataset.square
  const go=$('#ghost')?s!==drag.s:s===drag.s
  removeGhost();if(go&&s)tap(s)
}
board.onpointercancel=removeGhost
board.onclick=e=>{if(e.detail===0)tap(e.target.closest('.sq')?.dataset.square)}
$('#action').onclick=()=>{
  if(online()){
    show('Resign game?', '<p>Your opponent will win this game.</p>'+button('resign','Resign','danger'))
    $('#resign').onclick=()=>{dialog.close();sync('resign')}
    return
  }
  stopEngine();clearSelection()
  do{game.undo();state.moves.pop()}while(cpu()&&!ownTurn()&&state.moves.length)
  state.end='';saveGame();render()
}
$('#flip').onclick=()=>{
  if(local()&&prefs.orientation!=='fixed'){
    state.flip=reversed();prefs.orientation='fixed';save('prefs',prefs);toast('Board set to fixed orientation')
  }
  state.flip=!state.flip;clearSelection();saveGame();render()
}
$('#settings').innerHTML=icon('settings');$('#settings').onclick=showSettings
$('#history').innerHTML=icon('history');$('#history').onclick=history
$('#new').innerHTML=icon('new')+'New game';$('#new').onclick=$('#mode').onclick=choose
$('#flip').innerHTML=icon('flip')+'Flip'

function stopEngine(){
  clearTimeout(engineTimer);worker?.terminate();worker=null;engineFailed=false;loading=false
}
function runEngine(){
  if(!cpu()||state.end)return
  if(!worker&&!navigator.serviceWorker?.controller&&'serviceWorker' in navigator){
    navigator.serviceWorker.ready.then(async()=>{
      if(!await caches.match('./sf17.1.wasm'))await fetch('./sf17.1.wasm')
    }).catch(()=>{})
  }
  engineFailed=false
  const fail=()=>{stopEngine();engineFailed=true;render()}
  function search(){
    if(ownTurn())return
    worker.postMessage('setoption name Skill Level value '+[0,5,12,20][state.level])
    worker.postMessage('position startpos'+(state.moves.length?' moves '+state.moves.join(' '):''))
    worker.postMessage('go depth '+[2,6,11,20][state.level]+' movetime '+[200,400,900,2000][state.level])
    engineTimer=setTimeout(fail,15000)
  }
  render()
  if(worker){if(!loading)search();return}
  try{worker=new Worker('./sf17.1.js')}catch{return fail()}
  const session=worker
  loading=true
  worker.onerror=()=>{if(worker===session)fail()}
  worker.onmessage=({data})=>{
    if(session!==worker)return
    if(data==='uciok')worker.postMessage('isready')
    if(data==='readyok'){clearTimeout(engineTimer);loading=false;search()}
    if(data.startsWith('bestmove ')&&!ownTurn()){
      clearTimeout(engineTimer)
      try{move(data.split(' ')[1])}catch{fail()}
    }
  }
  engineTimer=setTimeout(fail,90000);worker.postMessage('uci')
}
const codePattern=/^[A-HJ-NP-Z2-9]{12}$/
const clean=s=>s.trim().split('#').pop().toUpperCase().replace(/[\s-]/g,'')
function playerKey(room){
  let key=get('seat-'+room)
  if(!key){key=crypto.randomUUID();save('seat-'+room,key)}
  return key
}
async function api(room,body){
  const res=await fetch('./api/'+room,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
  const data=await res.json()
  if(!res.ok)throw Object.assign(Error(data.error||'Unable to connect'),{status:res.status})
  return data
}
function onlineMenu(code){
  const last=get('last-room')
  show('Play online',(code?'':colours()+button('create','Create private game','primary'))+
    '<input id="code" aria-label="Room code" autocapitalize="characters" autocomplete="off" placeholder="Enter room code or invite link">'+button('join','Join game',code?'primary':'')+
    (last&&last!==code?button('resume','Reopen '+last):'')+
    '<p>Share the code only with your opponent. Use the same browser to return to your seat. Games expire after seven days of inactivity.</p>')
  $('#code').value=code
  async function enter(room,action){
    if(room!=='new'&&!codePattern.test(room))return toast('Enter the 12-character room code')
    const key=room==='new'?crypto.randomUUID():playerKey(room)
    const form=$('#code')
    const buttons=[...sheet.querySelectorAll('button:not(#close)')]
    buttons.forEach(b=>b.disabled=true)
    try{
      const data=await api(room,{key,action,side:$('#side')?side():'w'})
      save('seat-'+data.room,key);save('last-room',data.room)
      if(dialog.open&&form===$('#code'))start({...blank(),...data,mode:'online',flip:data.me==='b'})
    }catch(e){toast(e.status?e.message:'Could not connect. Check your internet connection.')}
    finally{buttons.forEach(b=>b.disabled=false)}
  }
  if($('#create'))$('#create').onclick=()=>enter('new','create')
  $('#join').onclick=()=>enter(clean($('#code').value),'join')
  if($('#resume'))$('#resume').onclick=()=>enter(last,'join')
}
function invite(){
  const url=new URL('./',location.href);url.hash=state.room
  show('Invite a friend','<p>Send your opponent this link or room code.</p><p class="code">'+state.room+'</p><input readonly aria-label="Invite link" id="link">'+button('copy','Copy link','primary')+(navigator.share?button('share','Share invite'):'')+'<p>Waiting for your opponent to join…</p>')
  $('#link').value=url.href;$('#link').onclick=e=>e.target.select()
  $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(url.href);toast('Invite link copied')}catch{$('#link').select();toast('Select and copy the link')}}
  if($('#share'))$('#share').onclick=()=>navigator.share({title:'Play Gregle Chess',url:url.href}).catch(()=>{})
}
function disconnect(){
  epoch++;clearTimeout(timer);clearInterval(poll);socket?.close();socket=null;busy=lost=refresh=reading=false
}
function connect(){
  const gen=epoch
  function open(){
    if(gen!==epoch||state.end)return
    const url=new URL('./api/'+state.room,location.href)
    url.protocol=url.protocol==='https:'?'wss:':'ws:'
    try{socket=new WebSocket(url)}catch{return}
    socket.onopen=socket.onmessage=()=>{if(gen===epoch)sync()}
    socket.onclose=()=>{if(gen===epoch&&!state.end)timer=setTimeout(open,12000)}
  }
  open();sync()
  let last=Date.now()
  poll=setInterval(()=>{
    if(!document.hidden&&!state.end&&(socket?.readyState!==1||Date.now()-last>30000)){sync();last=Date.now()}
  },3500)
}
async function sync(action='read',move){
  if(!online()||state.end)return
  const read=action==='read'
  if(busy||read&&reading){if(read)refresh=true;return}
  const gen=epoch
  if(read)reading=true
  else busy=true
  try{
    const data=await api(state.room,{key:playerKey(state.room),action,move,ply:state.moves.length})
    if(gen!==epoch||read&&(busy||data.moves.length<state.moves.length||state.ready&&!data.ready))return
    if(lost||data.ready!==state.ready||data.end!==state.end||data.moves.length!==state.moves.length||action!=='read'){
      if(data.ready&&$('#link')&&dialog.open)dialog.close()
      if(data.moves.length!==state.moves.length)sound()
      lost=false;busy=false;Object.assign(state,data);game=replay(state.moves)
      clearSelection();saveGame();render()
      if(state.end)disconnect()
    }
  }catch(e){
    if(gen!==epoch||read&&busy)return
    lost=true;busy=false;clearSelection();render()
    if(e.status)toast(e.message)
    if(e.status===409)setTimeout(()=>sync(),100)
    if([403,404].includes(e.status)){disconnect();lost=true;$('#notice').textContent=e.message}
  }finally{
    if(gen===epoch){
      if(read)reading=false
      else busy=false
      if(refresh&&!reading&&!busy){refresh=false;sync()}
    }
  }
}
function handleInvite(){
  const code=clean(location.hash)
  if(codePattern.test(code)){
    window.history.replaceState(null,'',location.pathname)
    if(!online()||state.room!==code)onlineMenu(code)
  }
}
window.addEventListener('hashchange',handleInvite)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&online()&&!state.end)sync()})
window.addEventListener('online',()=>sync())
render()
if(online()&&!state.end)connect()
if(cpu()&&!state.end)runEngine()
handleInvite()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline setup unavailable'))
