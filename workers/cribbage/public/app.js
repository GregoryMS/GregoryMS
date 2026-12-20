import {suits,ranks,rank,suit,label,value,total,start,move,computer,view,count} from './game.js'
const $=s=>document.querySelector(s), app=$('#app'), dialog=$('dialog')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function read(k){try{return JSON.parse(localStorage.getItem('crib1-'+k))}catch{return null}}
function save(k,v){try{localStorage.setItem('crib1-'+k,JSON.stringify(v))}catch{toast('Device storage unavailable. Keep the app open.')}}
let screen='home',solo=read('solo'),real=read('real'),room=read('room'),online=null
let picked=[],choice=0,calc=[],isCrib=false,botTimer,toastTimer,pollTimer,busy=false,epoch=0
const paths={
  home:'M3 11l9-8 9 8M5 10v11h5v-7h4v7h5V10',
  back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',
  help:'M9 9a3 3 0 1 1 4 2.83q-1 .4-1 2.2M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  history:'M3 4v6h6M3 10a9.2 9.2 0 1 1 .5 6M12 7v5l3 2',
  solo:'M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2ZM12 8l3 4-3 4-3-4ZM7 6h.1M17 18h.1',
  online:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7M17 14q5 1 5 6',
  real:'M4 21h16a2 2 0 0 0 0-4H4a2 2 0 0 0 0 4ZM8 17v-7M16 17v-5M11 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M19 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  undo:'M8 5l-5 5 5 5M3 10h11a6 6 0 0 1 6 6v3',share:'M12 15V2M7 7l5-5 5 5M5 10H3v11h18V10h-2',
  cards:'M10 5h11v16H10zM7 17 3 4l10-3M15.5 10l2 3-2 3-2-3Z'
}
const icon=k=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${paths[k]}"/></svg>`
const button=(id,title,cls='',disabled=false)=>`<button type="button" data-do="${id}" class="${cls}" ${disabled?'disabled':''}>${title}</button>`
const ib=(id,title)=>`<button type="button" class="round" aria-label="${title}" data-do="${id}">${icon(id)}</button>`
const banner=(title,history=false)=>`<header>${ib('home','Home')}<h2>${title}</h2><div>${history?ib('history','Score history'):''}${ib('help','How to play')}</div></header>`
const action=(id,k,title,desc,primary=false)=>button(id,`${icon(k)}<span><b>${title}</b><small>${desc}</small></span>${icon('next')}`,'action '+(primary?'gold':''))
function toast(s){
  if(dialog.open){
    let note=dialog.querySelector('.note')
    if(!note){note=document.createElement('p');note.className='note';note.setAttribute('role','alert');dialog.append(note)}
    note.textContent=s
    return
  }
  clearTimeout(toastTimer);$('#toast').textContent=s
  toastTimer=setTimeout(()=>$('#toast').textContent='',3600)
}
function modal(title,html){
  dialog.innerHTML=`<header><h2>${title}</h2>${ib('close','Close')}</header>${html}`
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
}
function help(){
  modal('How to play',`<p>Race to 121 points, or 61 in a short game. Aces are low and worth 1. Face cards are worth 10.</p>
    <h3>Deal &amp; discard</h3><p>Each player gets six cards. Send two to the dealer’s extra hand, the crib. Cut a starter from the deck. A jack gives the dealer 2 points for heels.</p>
    <h3>Pegging</h3><p>The non-dealer leads. Alternate playing one card without taking the total over 31. Score 2 for 15 or 31, and 2, 6 or 12 for consecutive matching ranks. A run of three or more consecutive ranks in any order scores its length.</p>
    <p>If you can’t play, say “Go”. The other player keeps playing until neither can. The last card scores 1 unless it made 31. Reset to zero and let the other player lead. Digital games handle Go automatically.</p>
    <h3>Counting</h3><p>Count the non-dealer’s hand, dealer’s hand, then crib, each with the starter. Score 2 per fifteen, 2 per pair and the length of each longest run. Duplicate ranks can give multiple runs.</p>
    <p>A four-card flush scores 4, or 5 if the starter matches too. A crib flush needs all five. A jack matching the starter’s suit scores 1 for nobs. Rotate the deal after each round. The first player to reach the target wins immediately.</p>
    <h3>With real cards</h3><p>Select a player and tap a number to add points. Use Count hand for automatic scoring. Tap Next deal after the crib. For three, deal five each and one into the crib, then discard one each. For four, partners sit opposite and share a track. Deal five each and discard one each.</p>
    <h3>On iPhone</h3><p>In Safari, tap Share → Add to Home Screen. Open the app once while connected for offline play.</p>`)
}
function home(){
  app.innerHTML=`<div class="landing"><div class="brand"><span>Gregle</span></div>
    <h1>Cribbage</h1><img class="fan" src="./fan.svg" alt="">
    <div class="stack">
    ${action('solo','solo',solo&&solo.phase!=='over'?'Resume solo':'Play solo',solo&&solo.phase!=='over'?solo.scores.join(' – ')+' · Deal '+solo.round:'Against the computer',true)}
    ${action('online','online','Play online',room?'Return to your table or join a friend':'Invite a friend or join a table')}
    ${action('real','real',real&&!won(real)?'Resume scoreboard':'Use real cards',real&&!won(real)?real.scores.join(' – ')+' · Deal '+real.round:'Keep score with your own deck')}
    </div><div class="foot">${button('help',icon('help')+' How to play','plain')}<a href="https://links.gregle.uk/">Gregle links</a></div></div>`
}
const goalField=`<fieldset><legend>Play to</legend><div class="seg"><label><input type="radio" name="goal" value="121" checked>121 points</label><label><input type="radio" name="goal" value="61">61 points</label></div></fieldset>`
function setup(mode){
  const physical=mode==='real', remote=mode==='online'
  modal(physical?'Real cards':remote?'New online table':'Play solo',`<form id="${mode}">
    ${physical?`<fieldset><legend>Players</legend><div class="seg">${['Two','Three','Four · teams'].map((s,i)=>`<label><input type="radio" name="size" value="${i+2}" ${i?'':'checked'}>${s}</label>`).join('')}</div></fieldset><div id="names"></div>`:''}
    ${goalField}
    <p>${physical?'The first player or team deals first.':remote?'Share a private code or link. Rooms expire after 48 hours without a move.':'The first dealer is chosen at random.'}</p>
    <button class="gold wide">${remote?'Create table':physical?'Start scoring':'Deal cards'}</button></form>`)
  if(physical) namesField(2)
}
function namesField(n){
  $('#names').innerHTML=Array.from({length:n===3?3:2},(_,i)=>{
    const s=(n===4?'Team ':'Player ')+(i+1)
    return `<input name="name" aria-label="${s}" placeholder="${s}" maxlength="16" autocomplete="off">`
  }).join('')
}
function lobby(code=''){
  modal('Play online',`${room?action('return','online','Return to table',room.code):''}
    ${action('create','cards','Create a table','Get a private invitation link',!room)}
    <form id="join"><label for="code">Join with a code</label><input id="code" name="code" placeholder="8-character code" value="${esc(code)}" autocapitalize="characters" autocomplete="off" maxlength="9" required>
    <button class="wide">Join table</button></form><p id="error" role="alert"></p>`)
}
const won=g=>g.scores.includes(g.goal)
const colours=['#ff806f','#70c3ff','#ffd16a']
function board(g,names,select=false){
  const n=names.length, short=g.goal===61, cols=short?20:40
  const px=short?16:7.65, gap=short?14:7, height=n*11+11
  function pos(i,p){
    const k=Math.max(0,i-1), row=Math.min(2,Math.floor(k/cols))
    let col=k%cols
    if(row===1) col=cols-1-col
    return [i===0?10:i===g.goal?390:26+px*col+gap*Math.floor(col/5),12+height*row+p*11]
  }
  let holes='',pegs=''
  for(let p=0;p<n;p++) for(let i=0;i<=g.goal;i++){
    const [x,y]=pos(i,p)
    holes+=`<circle cx="${x}" cy="${y}" r="${short?3.3:2.55}"/>`
    if(i===g.scores[p]||i===g.back[p]) pegs+=`<g transform="translate(${x} ${y})"><circle r="5" fill="${colours[p]}" stroke="#381e11" stroke-width="1.4"/><circle r="2" fill="${i===g.scores[p]?'#fff':'#572c1d'}"/></g>`
  }
  return `<div class="scores">${names.map((name,i)=>{
    const body=`<span><i style="background:${colours[i]}"></i>${esc(name)}${g.dealer===i?' <em>♣ Crib</em>':''}</span><strong>${g.scores[i]}</strong>`
    return select?button('seat-'+i,body,'score '+(choice===i?'chosen':'')):`<div class="score">${body}</div>`
  }).join('')}</div>
  <div class="wood"><svg role="img" aria-label="Peg board to ${g.goal}" viewBox="0 0 400 ${height*3-8}"><g fill="#452311" stroke="#e1ab70" stroke-width=".55">${holes}</g>
    <path stroke="#754423" fill="none" stroke-width="1.6" d="M380 ${height/2}q19 ${height/2} 0 ${height}M17 ${height*1.5}q-19 ${height/2} 0 ${height}"/>${pegs}</svg></div>
  <div class="meta"><span>Deal ${g.round}</span><span>First to ${g.goal}</span></div>`
}
const namesFor=g=>g.names||[0,1].map(i=>i===g.me?'You':screen==='solo'?'Computer':'Friend')
const game=()=>screen==='solo'?view(solo,0):screen==='real'?real:online
function historyRows(g,n=Infinity){
  const names=namesFor(g)
  return g.log.slice(0,n).map(l=>`<div class="row"><span><i style="background:${colours[l.p]}"></i>${esc(names[l.p])} · ${esc(l.text)}</span><b>${l.points?'+'+l.points:''}</b></div>`).join('')||'<p>No scores yet</p>'
}
const breakdown=s=>`<div class="detail">${s.lines.map(([k,n])=>`<div class="row"><span>${k}</span><b>+${n}</b></div>`).join('')||'No combinations'}</div>`
function card(c,active=false,disabled=false){
  const face=`<span>${ranks[rank(c)]}</span><b>${suits[suit(c)]}</b>`
  const cls='card '+(suit(c)%2?'red ':'')+(picked.includes(c)?'up':'')
  return active?button('card-'+c,face,cls,disabled):`<span class="${cls}">${face}</span>`
}
const resetButton=()=>button('new','New game','plain subtle')
function win(g){
  const i=g.scores.indexOf(g.goal),name=namesFor(g)[i]
  return `<div class="finish"><div class="suit">♛</div><h2>${!g.names&&i===g.me?'You win!':esc(name)+' wins!'}</h2>
    <p>${g.scores.join(' – ')}</p>${button('new','Play again','wide gold')}</div>`
}
function digital(g){
  const {phase,me,hand,dealer,turn,pile,shown:s}=g,discard=phase==='discard',canDiscard=discard&&hand.length===6
  const mine=turn===me, their=namesFor(g)[1-me]
  let table=''
  if(s){
    const title=(s.p===me?'Your':their+'’s')+(s.crib?' crib':' hand')
    table=`<section class="count"><h2>${title} · ${s.points} ${s.points===1?'point':'points'}</h2>
      <div class="hand">${s.cards.map(c=>card(c)).join('')}<div class="cut">${card(g.cut)}<small>Starter</small></div></div>
      ${breakdown(s)}
      ${phase==='over'?'':button('next',g.ready[me]?'Waiting for friend…':['Count dealer’s hand','Count crib','Next deal'][g.show],'wide gold',g.ready[me])}</section>`
  }else if(phase!=='over'){
    const text=discard?(canDiscard?'Choose two for '+(dealer===me?'your':'their')+' crib':'Waiting for '+their.toLowerCase()+'…'):(mine?'Your turn':their+'’s turn')
    table=`<div class="mat"><div class="opponent"><span>${their}</span><div>${'<u></u>'.repeat(g.theirCount)}</div></div>
      <div class="centre"><div class="starter">${discard?'<u></u>':card(g.cut)}<small>Starter</small></div>
      <div class="pile">${discard?'<div class="outline">'+icon('cards')+'<small>Crib</small></div>':`<div class="spread">${pile.map(c=>card(c)).join('')}</div><div class="total">Count <b>${total(pile)}</b> / 31</div>`}</div></div></div>
      <h3 class="prompt" aria-live="polite">${text}</h3>
      <div class="hand">${hand.map(c=>card(c,true,discard?!canDiscard:!mine||total(pile)+value(c)>31)).join('')}</div>
      ${canDiscard?button('discard','Send to crib · '+picked.length+'/2','gold wide',picked.length!==2):''}`
  }
  app.innerHTML=banner(screen==='solo'?'Cribbage':'Online · '+room.code,true)+board(g,namesFor(g))+table+
    (phase==='over'?win(g):'')+'<div class="recent">'+historyRows(g,3)+'</div>'+(phase!=='over'?resetButton():'')
  if(screen==='solo'&&(canBot(g))) botTimer=setTimeout(()=>applySolo(1,computer(solo)),discard?350:650)
}
function canBot(g){
  return (g.phase==='discard'&&g.theirCount===6)||(g.phase==='peg'&&g.turn===1)
}
function applySolo(p,a){
  if(!move(solo,p,a))return
  if(solo.phase==='count'&&!solo.ready[1]) move(solo,1,{type:'next'})
  save('solo',solo);render()
}
function realBoard(g){
  app.innerHTML=banner('Scoreboard',true)+board(g,g.names,!won(g))+(won(g)?win(g):`
    <h3 class="prompt">Add points for ${esc(g.names[choice])}</h3>
    <div class="pad">${Array.from({length:12},(_,i)=>button('add-'+(i+1),'+'+(i+1))).join('')}</div>
    <div class="tools">${button('more','+ Other')}${button('calc',icon('cards')+' Count hand','gold')}</div>`)+
    `<div class="tools">${button('undo',icon('undo')+' Undo','',!g.log.length)}${won(g)?'':button('deal','Next deal '+icon('next'))}</div>
    <div class="recent" aria-live="polite">${historyRows(g,3)}</div>`+(won(g)?'':resetButton())
}
function record(points,text){
  if(won(real))return
  const {scores,back,dealer,round}=real
  real.log.unshift({points,text,p:points?choice:1+dealer===scores.length?0:dealer+1,before:{scores:[...scores],back:[...back],dealer,round,choice}})
  if(points){
    back[choice]=scores[choice]
    scores[choice]=Math.min(real.goal,scores[choice]+points)
  }else{
    real.dealer=(dealer+1)%scores.length
    real.round++
    choice=(real.dealer+1)%scores.length
  }
  save('real',real);render()
}
function handCounter(){
  const s=calc.length===5?count(calc.slice(0,4),calc[4],isCrib):null
  modal('Count hand',`<div class="tools">${button('hand','Hand',isCrib?'':'gold')}${button('crib','Crib',isCrib?'gold':'')}</div>
    <p>${calc.length<4?'Choose four cards, then the starter.':calc.length===4?'Now choose the starter.':'Tap a card to remove it.'}</p>
    <div class="slots">${Array.from({length:5},(_,i)=>button('drop-'+i,calc[i]==null?(i===4?'Cut':'·'):label(calc[i]),calc[i]==null?'empty':suit(calc[i])%2?'face red':'face',calc[i]==null)).join('')}</div>
    ${s?breakdown(s)+button('credit','Add '+s.points+' to '+esc(real.names[choice]),'gold wide',!s.points):suits.map((symbol,i)=>`<div class="picker ${i%2?'red':''}"><b>${symbol}</b>${ranks.map((r,j)=>button('take-'+(13*i+j),r,'',calc.includes(13*i+j))).join('')}</div>`).join('')}
    ${button('clear','Clear cards','plain subtle')}`)
}
function waiting(){
  const link=new URL('./',location.href).href+'#'+room.code
  app.innerHTML=banner('Online game')+`<section class="waiting"><h2>Invite a friend</h2><p>Send this code or the invitation link to the other player.</p>
    <strong>${room.code}</strong>${button('share',icon('share')+' Share invite','wide gold')}${button('copy','Copy link','wide')}<input aria-label="Invitation link" readonly value="${link}">
    <p role="status">Waiting for your friend…</p><small>First to ${online.goal} · Keep this device to return</small></section>`
}
function render(){
  clearTimeout(botTimer)
  if(screen==='home')home()
  else if(screen==='real')realBoard(real)
  else if(screen==='online'&&online.waiting)waiting()
  else digital(game())
}
function go(s){
  epoch++;clearTimeout(pollTimer);busy=false;screen=s;picked=[];dialog.close();render();scrollTo(0,0)
}
function play(a){
  if(screen==='solo'){picked=[];applySolo(0,a)}
  else if(!busy) sync('move',room,a)
}
function connect(action,code,goal){
  if(busy)return
  if(action==='create'){
    const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    code=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>chars[b%32]).join('')
  }
  const key=read('key-'+code)||crypto.randomUUID()
  save('key-'+code,key)
  sync(action,{code,key},null,goal)
}
async function sync(action,target,attempt,goal){
  const token=epoch, initial=!['read','move'].includes(action), polling=action==='read'
  if(!polling)busy=true
  clearTimeout(pollTimer)
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000)
  try{
    const r=await fetch('./table',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...target,action,goal,move:attempt,rev:online?.rev}),signal:controller.signal})
    const g=await r.json()
    if(token!==epoch)return
    if(!r.ok){
      if(r.status===404&&room?.code===target.code){room=null;save('room',null);go('home')}
      if($('#error'))$('#error').textContent=g.error
      else toast(g.error||'Unable to join this table.')
      return
    }
    if(initial){
      room=target;save('room',room);online=g;go('online')
    }else if(online.waiting&&!g.waiting||g.rev>online.rev){
      if(g.phase!==online.phase||g.hand?.length!==6)picked=[]
      online=g;render()
    }
  }catch{
    if(token!==epoch)return
    const msg=initial?'Check your connection and try again.':'Connection lost. Reconnecting…'
    if($('#error'))$('#error').textContent=msg
    else toast(msg)
  }finally{
    clearTimeout(timeout)
    if(epoch===token&&!polling)busy=false
    if(screen==='online'&&room?.code===target.code&&online.phase!=='over'){
      clearTimeout(pollTimer)
      pollTimer=setTimeout(refresh,online.waiting?2400:1600)
    }
  }
}
function refresh(){
  if(screen==='online'&&!document.hidden&&!busy&&online.phase!=='over')sync('read',room)
}
document.addEventListener('visibilitychange',refresh)
window.addEventListener('online',refresh)
document.addEventListener('change',e=>{if(e.target.name==='size')namesField(+e.target.value)})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target, data=new FormData(form),goal=+data.get('goal')
  if(form.id==='solo'){
    solo=start(goal);save('solo',solo);go('solo')
  }else if(form.id==='real'){
    const names=data.getAll('name').map((s,i)=>s.trim()||((data.get('size')==='4'?'Team ':'Player ')+(i+1)))
    real={names,goal,round:1,dealer:0,scores:names.map(()=>0),back:names.map(()=>0),log:[]}
    choice=1;save('real',real);go('real')
  }else if(form.id==='more'){
    dialog.close();record(+data.get('points'),'Points')
  }else if(form.id==='join')connect('join',data.get('code').toUpperCase().replace(/[-\s]/g,''))
  else connect('create',null,goal)
})
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-do]')
  if(!b||b.disabled)return
  const [k,id]=b.dataset.do.split('-'),n=Number(id)
  switch(k){
    case 'home':go('home');break
    case 'close':dialog.close();break
    case 'help':help();break
    case 'history':modal('History',historyRows(game()));break
    case 'new':
      if(!won(game()))modal('Start over?',`<p>${screen==='online'?'This will open a new table. Keep the old code to return to this one.':'Starting a new game will replace this saved game.'}</p>${button('replace','New game','gold wide')}${button('close','Keep playing','wide')}`)
      else setup(screen)
      break
    case 'replace':setup(screen);break
    case 'solo':if(solo&&!won(solo))go(k);else setup(k);break
    case 'real':if(real&&!won(real)){choice=real.log[0]?.p??1;go(k)}else setup(k);break
    case 'online':lobby();break
    case 'create':setup('online');break
    case 'return':connect('join',room.code);break
    case 'copy':case 'share':{
      const url=new URL('./',location.href).href+'#'+room.code
      try{
        if(k==='share'&&navigator.share)await navigator.share({title:'Gregle Cribbage',text:'Join my cribbage table',url})
        else{await navigator.clipboard.writeText(url);toast('Invite copied')}
      }catch(err){if(err.name!=='AbortError')$('.waiting input')?.select()}
      break
    }
    case 'card':
      if(game().phase==='discard'){
        if(picked.includes(n))picked=picked.filter(x=>x!==n)
        else if(picked.length<2)picked.push(n)
        else return toast('Deselect a card to change your choice.')
        render()
      }else play({type:'play',card:n})
      break
    case 'discard':play({type:'discard',cards:picked});break
    case 'next':play({type:'next'});break
    case 'seat':choice=n;render();break
    case 'add':record(n,'Points');break
    case 'more':modal('Add points',`<form id="more"><input name="points" aria-label="Points" required autofocus type="number" min="1" max="29" inputmode="numeric" placeholder="1–29"><button class="wide gold">Add to ${esc(real.names[choice])}</button></form>`);break
    case 'deal':record(0,'Deal '+(real.round+1));break
    case 'undo':{
      const last=real.log.shift()
      if(last){choice=last.before.choice;const {scores,back,dealer,round}=last.before;Object.assign(real,{scores,back,dealer,round});save('real',real);render()}
      break
    }
    case 'calc':calc=[];isCrib=false;handCounter();break
    case 'hand':case 'crib':isCrib=k==='crib';handCounter();break
    case 'take':calc.push(n);handCounter();break
    case 'drop':calc.splice(n,1);handCounter();break
    case 'clear':calc=[];handCounter();break
    case 'credit':dialog.close();record(count(calc.slice(0,4),calc[4],isCrib).points,isCrib?'Crib':'Hand');break
  }
})
function invite(){
  const code=location.hash.slice(1).toUpperCase()
  if(/^[A-Z2-9]{8}$/.test(code)){go('home');history.replaceState(null,'','./');lobby(code)}
}
render();invite();window.addEventListener('hashchange',invite)
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>toast('Connect once to enable offline play.'))
