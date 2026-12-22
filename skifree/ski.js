const frames = [null,[40,34,16,32],[136,34,16,32],[228,38,24,28],[324,38,24,28],[424,34,16,32],[516,38,24,28],[612,38,24,28],[708,38,24,28],[804,38,24,28],[900,38,24,28],[36,112,24,28],[128,108,32,32],[224,116,32,24],[320,108,32,32],[418,109,28,31],[514,109,28,31],[610,106,28,34],[704,114,32,26],[800,108,32,32],[896,116,31,24],[35,183,25,31],[131,183,25,31],[234,190,12,24],[330,190,12,24],[426,190,12,24],[522,190,12,24],[592,182,64,32],[708,184,24,30],[805,185,22,29],[901,185,21,29],[36,264,24,24],[132,264,24,24],[229,273,21,15],[325,273,21,15],[422,269,19,19],[518,269,19,19],[611,258,26,30],[710,258,20,30],[803,257,25,31],[897,259,30,29],[32,330,32,32],[128,330,32,32],[227,333,25,29],[321,337,29,25],[420,351,23,11],[520,351,16,11],[616,358,16,4],[708,354,24,8],[802,330,28,32],[901,335,22,27],[32,372,32,64],[128,428,32,8],[193,379,93,57],[310,426,52,10],[386,406,92,30],[496,404,63,32],[603,409,42,27],[699,409,42,27],[791,407,50,29],[887,407,50,29],[28,474,40,36],[122,474,44,36],[220,475,40,35],[324,446,24,64],[419,478,26,32],[515,478,26,32],[611,478,26,32],[704,462,32,48],[800,462,32,48],[896,462,32,48],[32,536,32,48],[128,536,32,48],[224,536,32,48],[320,536,32,48],[416,536,32,48],[512,536,32,48],[608,536,32,48],[704,536,32,48],[800,536,32,48],[896,536,32,48],[32,610,32,48],[136,650,16,8],[229,631,22,27],[325,631,22,27],[421,631,22,27],[524,647,8,11],[610,626,28,32],[706,626,28,32],[802,626,28,32]];
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('slope'), ctx = canvas.getContext('2d'), sheet = new Image();
const modes = [
  ['Free ski','Dodge the trees. Outrun the yeti.'],
  ['Slalom','Race through the gates. Miss one, add 5 s.'],
  ['Tree slalom','Thread the gates through the forest.'],
  ['Freestyle','Hit the ramps and jump again to flip.']
];
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
const pick = a => a[Math.floor(Math.random()*a.length)];
const clock = s => Math.floor(s/60)+':'+(s%60).toFixed(1).padStart(4,'0');
const panel=$('panel');
let mode=0, phase='home', game, sound=true, audio, best=[0,0,0,0], width, height, scale;
try {
  best=JSON.parse(localStorage.getItem('ski.best')) || best;
  sound=localStorage.getItem('ski.audio')!=='off';
} catch {}
$('audio').setAttribute('aria-pressed',sound);
function tone(freq, duration=.09, end=freq, delay=0) {
  if (!audio || !sound) return;
  const start=audio.currentTime+delay, osc=audio.createOscillator(), gain=audio.createGain();
  osc.type='square';
  osc.frequency.setValueAtTime(freq,start);
  osc.frequency.exponentialRampToValueAtTime(end,start+duration);
  gain.gain.setValueAtTime(.035,start);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(start); osc.stop(start+duration);
}
function unlock() {
  if (!sound) return;
  try {audio ||= new AudioContext(); if(audio.state==='suspended') audio.resume().catch(()=>{});}catch{}
}
$('audio').onclick=()=>{
  sound=!sound; $('audio').setAttribute('aria-pressed',sound);
  try {localStorage.setItem('ski.audio',sound?'on':'off')}catch{}
  unlock(); tone(880);
};
function sprite(c,id,x,y,flip=false) {
  const [sx,sy,w,h]=frames[id];
  x=Math.round(x);y=Math.round(y);
  if(flip){c.save();c.translate(x,0);c.scale(-1,1);x=0}
  c.drawImage(sheet,sx,sy,w,h,x-Math.floor(w/2),y-h,w,h);
  if(flip)c.restore();
}
// Draw the slanted arcade lettering at its native pixel resolution.
function logo(){
  const c=$('logo').getContext('2d');
  const letters=[
    ['011111110','111111111','111000000','111111110','011111111','000000111','111111111','011111110'],
    ['11100000','11100000','11100111','11101110','11111100','11111110','11100111','11100011'],
    ['111','000','111','111','111','111','111','111'],
    ['111111111','111111111','111000000','111111110','111111110','111000000','111000000','111000000'],
    ['0000000','0000000','1101111','1111111','1110000','1110000','1110000','1110000'],
    ['00000000','00000000','01111110','11100111','11111111','11100000','11111111','01111111']
  ];
  letters.push(letters[5]);
  function draw(dx,dy,radius,colour){
    let left=14;
    letters.forEach((rows,i)=>{
      rows.forEach((row,y)=>[...row].forEach((p,x)=>{
        if(p==='0')return;
        c.fillStyle=colour || (i<3?['#ffffff','#c7efff','#7ddaff']:['#fff79c','#ffda22','#ff9814'])[y<4?0:y<7?1:2];
        c.fillRect(left+x+dx-Math.floor(y/2)-radius,4+y+dy-radius,1+2*radius,1+2*radius);
      }));
      left+=rows[0].length+(i===2?3:1);
    });
  }
  draw(0,2,3,'white');draw(0,0,3,'white');draw(0,2,2,'#071950');draw(0,0,2,'#071950');
  draw(0,1,1,'#1656cc');draw(0,0,1,'#091a5a');draw(0,0,0);
}
function preview(t) {
  const c=$('scene').getContext('2d');
  c.clearRect(0,0,164,52);c.imageSmoothingEnabled=false;
  c.fillStyle='#c0e3ff';
  const step=Math.floor(t/132), x=98+Math.round(4*Math.sin(t/320));
  for (const [a,b,w] of [[36,46,32],[x-14,47,26],[114,44,29],[13,43,18],[130,49,8]]) c.fillRect(a,b,w,2);
  sprite(c,[70,71,72,73][step%4],50,46);
  sprite(c,5,x,46-Math.round(2*Math.sin(t/100)));
  sprite(c,49,144,43);
  c.fillStyle='#6ab6ff';
  for(let i=0;i<9;i++)c.fillRect(x-9-(step+3*i)%21,42-(i*5)%11,2,2);
}
function select(n){
  mode=(n+4)%4;
  $('mode').textContent=modes[mode][0];$('desc').textContent=modes[mode][1];
  $('dots').innerHTML=modes.map((_,i)=>i===mode?'<i class="on"></i>':'<i></i>').join('');
}
$('prev').onclick=()=>select(mode-1);
$('next').onclick=()=>select(mode+1);
function row(name,value){return '<div>'+name+'<strong>'+value+'</strong></div>'}
function modal(title,body,buttons){
  $('heading').textContent=title;
  $('details').innerHTML=body;
  $('actions').replaceChildren();
  for(const [label,fn] of buttons){
    const b=document.createElement('button');b.textContent=label;
    if(!$('actions').children.length)b.className='primary';
    b.onclick=()=>{panel.close();fn()};$('actions').append(b);
  }
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
}
function home(){
  phase='home'; game=null; $('home').hidden=false; $('run').hidden=true;
  document.querySelector('meta[name=theme-color]').content='#0931ed';
}
function scoreText(i,n){return i===0?Math.floor(n)+' m':i===3?n+' pts':clock(n)}
function record(i,n){
  if(n<=0 || (best[i] && (i===1||i===2?n>=best[i]:n<=best[i])))return false;
  best[i]=n;
  try{localStorage.setItem('ski.best',JSON.stringify(best))}catch{}
  return true;
}
$('scores').onclick=()=>modal('Best runs',modes.map(([name],i)=>row(name,best[i]?scoreText(i,best[i]):'—')).join(''),[['Back',home]]);
let controls='classic';
try{if(localStorage.getItem('ski.controls')==='slider')controls='slider'}catch{}
const rail=$('rail');
function applyControls(){
  const slider=controls==='slider';
  $('pad').classList.toggle('slider',slider);
  $('arrows').hidden=slider;
  $('sliderPad').hidden=!slider;
  if(game)syncSteering();
}
function backToMenu(){
  if(phase==='paused')pauseMenu();
  else home();
}
function settings(){
  modal('Settings',
    '<fieldset style="border:0;padding:0;margin:0"><legend>Steering</legend>'+
    '<label class="choice"><input type="radio" name="controls" value="classic"><span><strong>Classic</strong>Move the mouse, touch the slope or tap the arrows to turn in steps.</span></label>'+
    '<label class="choice"><input type="radio" name="controls" value="slider"><span><strong>Mobile slider</strong>Slide your thumb to steer. Centre to ski straight or move to either end to stop.</span></label></fieldset>',
    [['Done',backToMenu]]);
  for(const option of document.querySelectorAll('input[name="controls"]')){
    option.checked=option.value===controls;
    option.onchange=()=>{
      controls=option.value;
      try{localStorage.setItem('ski.controls',controls)}catch{}
      applyControls();
    };
  }
}
$('settings').onclick=settings;
function help(){
  modal('How to play',
    '<p><b>Classic</b> · Tap ← or → once for a gentle turn, twice for a sharp turn and three times to stop. Move the mouse or touch the slope further to either side for tighter turns.</p>'+
    '<p><b>Mobile slider</b> · Tap or drag to a notch. The skier holds that direction until you change it. Tap an end again to step sideways.</p>'+
    '<p><b>Stopped?</b> Use either arrow to shuffle sideways. Press ↓ or tap Go to ski straight. Press ↑ or tap Stop to halt.</p>'+
    '<p>Hold <b>Fast</b> or F to tuck. Tap <b>Jump</b> or Space to jump and repeat early in the air to flip. F2 restarts and F3 pauses.</p>'+
    '<p><b>On iPhone</b> · In Safari, tap Share → Add to Home Screen. Open the app online once until you see “Ready offline”.</p>',
    [['Back',backToMenu]]);
}
$('help').onclick=help;
panel.oncancel=e=>{e.preventDefault();panel.close();if(phase==='paused')resume();else if(phase==='finish')continueRun();else home()};
function pauseMenu(){
  modal('Paused',row(modes[mode][0],distance()+' m')+row('Time',clock(game.time)),[['Resume',resume],['Settings',settings],['How to play',help],['Restart',start],['Main menu',home]]);
}
function pause(){
  if(phase!=='play')return;
  phase='paused'; clearInput();pauseMenu();
}
function resume(){phase='play';last=performance.now();unlock()}
$('pause').onclick=pause;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('blur',pause);
function fit(){
  const w=document.body.clientWidth,h=document.body.clientHeight;
  scale=Math.min(2.5,Math.max(1,Math.min(w/310,h/320)));
  width=Math.round(w/scale);height=Math.round(h/scale);
  canvas.width=width;canvas.height=height;
  canvas.style.width=w+'px';canvas.style.height=h+'px';
  ctx.imageSmoothingEnabled=false;
  if(game)render();
}
window.addEventListener('resize',fit);
const keys=new Set(), pointers=new Map();
// Signed heading steps. Both control schemes use the same positions and speed factors.
const downhill=[1,.85,.6,0], across=[0,.33,.5,0];
const headings=['Stop left','Sharp left','Gentle left','Straight','Gentle right','Sharp right','Stop right'];
let gesture=null;
const held=k=>keys.has(k)||[...pointers.values()].includes(k);
function syncSteering(){
  const step=game.turn, stopped=Math.abs(step)===3;
  $('brake').textContent=stopped?'Go':'Stop';
  $('brake').classList.toggle('go',stopped);
  $('steerLabel').textContent=headings[step+3];
  rail.setAttribute('aria-valuenow',step);
  rail.setAttribute('aria-valuetext',headings[step+3]);
  rail.style.setProperty('--pos',(step+3)*100/6+'%');
}
function point(step){
  if(phase!=='play'||game.crash)return;
  if(game.air)step=clamp(step,-2,2);
  if(step===game.turn)return;
  game.turn=step;game.steps=0;game.stepTime=0;
  if(Math.abs(step)===3)game.v=0;
  syncSteering();
}
function shuffle(dir){
  if(game.crash||game.air)return;
  point(3*dir);
  game.steps=clamp(game.steps+10*dir,-60,60);
}
function turn(dir){
  if(Math.abs(game.turn)===3)shuffle(dir);
  else point(game.turn+dir);
}
function command(key){
  if(key==='jump')jump();
  if(key==='left'||key==='right')turn(key==='left'?-1:1);
  if(key==='straight')point(0);
  if(key==='stop'&&!game.air)point(game.turn<0?-3:3);
  if(key==='brake')command(Math.abs(game.turn)===3?'straight':'stop');
}
function clearInput(){
  keys.clear();pointers.clear();gesture=null;
  document.querySelectorAll('.down').forEach(b=>b.classList.remove('down'));
}
for(const b of document.querySelectorAll('[data-key]')){
  const key=b.dataset.key;
  b.onpointerdown=e=>{
    if(phase!=='play')return;
    e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,key);b.classList.add('down');
    command(key);
  };
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=e=>{
    pointers.delete(e.pointerId);if(!held(key))b.classList.remove('down');
  };
  b.onclick=e=>{if(e.detail===0&&phase==='play')command(key)};
}
function aim(e){
  const rect=canvas.getBoundingClientRect();
  const dx=e.clientX-rect.left-rect.width/2;
  const skierY=rect.top+Math.max(96,height*.32)*rect.height/height;
  // Scale the mouse bands to the viewport so even a small touchscreen can reach every angle.
  const offset=Math.abs(dx)/(rect.width/2);
  const level=e.clientY<=skierY||offset>=.88?3:offset>=.53?2:offset>=.135?1:0;
  point((dx<0?-1:1)*level);
}
function slide(e,initial){
  const track=$('ticks').getBoundingClientRect();
  const step=clamp(Math.round((e.clientX-track.left)*6/track.width)-3,-3,3);
  if(initial&&Math.abs(step)===3&&game.turn===step)shuffle(Math.sign(step));
  else point(step);
}
for(const el of [canvas,rail]){
  const slider=el===rail;
  el.onpointerdown=e=>{
    if(phase!=='play'||gesture||slider!==(controls==='slider'))return;
    e.preventDefault();el.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,el};
    if(slider)slide(e,true);else aim(e);
  };
  el.onpointermove=e=>{
    if(phase!=='play'||slider!==(controls==='slider'))return;
    if(gesture&&gesture.id===e.pointerId&&gesture.el===el){
      if(slider)slide(e,false);else aim(e);
    }else if(!gesture&&!slider&&e.pointerType==='mouse')aim(e);
  };
  el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{
    if(gesture?.id===e.pointerId)gesture=null;
  };
}
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyW:'stop',ArrowUp:'stop',KeyF:'fast',ArrowDown:'straight',KeyS:'straight',Space:'jump',Numpad4:'left',Numpad6:'right',Numpad8:'stop',Numpad2:'straight'};
window.addEventListener('keydown',e=>{
  if(panel.open){
    if(phase==='paused' && (e.code==='F3'||e.code==='KeyP')){e.preventDefault();panel.close();resume()}
    return;
  }
  const k=mapping[e.code];
  if(phase==='home'){
    if(k==='left'||k==='right')select(mode+(k==='left'?-1:1));
    if(e.code==='Enter'&&document.activeElement.tagName!=='BUTTON')$('start').click();
    return;
  }
  if(phase!=='play')return;
  if(k||['Escape','KeyP','F2','F3'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(k){keys.add(k);command(k)}
  if(['Escape','KeyP','F3'].includes(e.code))pause();
  if(e.code==='F2')start();
});
window.addEventListener('keyup',e=>keys.delete(mapping[e.code]));
// World coordinates are sprite pixels. Use a fixed step for collisions on 60 and 120 Hz displays.
const metre=5, end=1000*metre;
// The reference advances five sprite pixels per 20 ms, independent of display refresh.
const cruiseSpeed=250, fastSpeed=2*cruiseSpeed;
const acceleration=cruiseSpeed/.4;
const distance=()=>Math.floor(game.y/metre);
const race=()=>mode===1||mode===2;
const racing=()=>race()&&!game.finished;
const lane=y=>Math.sin(y/285)*69+Math.sin(y/155)*19;
function start(){
  unlock();clearInput();$('home').hidden=true;$('run').hidden=false;$('notice').hidden=true;
  document.querySelector('meta[name=theme-color]').content='#ffffff';
  game={x:0,y:0,v:46,turn:0,steps:0,stepTime:0,time:0,points:0,miss:0,passed:0,crash:0,shield:0,
    air:0,z:0,flip:0,spin:0,finished:false,toast:0,yeti:null,objects:[],trail:[],particles:[],
    band:0,gate:175,lastRecord:0,lift:[],clock:0};
  phase='play';applyControls();fit();fill();render();last=performance.now();
  tone(490);tone(980,.2,980,.1);say(controls==='slider'?'Slide to steer · Centre to go straight':matchMedia('(pointer: coarse), (max-width: 940px)').matches?'Tap arrows to turn · Three taps stop':'Move mouse or tap ← → · ↑ Stop · ↓ Go',2.6);
}
$('start').onclick=start;
function say(message,seconds=.85){
  game.toast=seconds;$('notice').textContent=message;$('notice').hidden=false;
}
function finish(){
  const g=game;
  phase='finish';clearInput();g.finished=true;
  const score=race()?g.time+g.miss*5:g.points;
  const high=record(mode,score);
  let body=race()?row('Run time',clock(g.time))+row('Gates',g.passed+' / '+(g.passed+g.miss))+row('Penalties','+'+g.miss*5+' s'):row('Distance','1,000 m');
  body+=row(high?'New best':'Result',scoreText(mode,score));
  modal('Finish!',body,[['Keep skiing',continueRun],['Try again',start],['Main menu',home]]);
  tone(530);tone(660,.1,660,.1);tone(790,.3,790,.2);
}
function continueRun(){resume();say('Free ski  ·  Watch for the yeti!',2)}
function caught(){
  phase='over';
  modal('Caught by the yeti!',row('Distance',distance()+' m')+row('Time',clock(game.time))+row('Best distance',scoreText(0,best[0])),[['Ski again',start],['Main menu',home]]);
}
function item(id,x,y,extra={}){
  game.objects.push({id,x,y,...extra});
}
function fill(){
  const g=game, bottom=g.y+height+160;
  if(g.band===0){
    item(57,-62,12);item(58,62,12);
    item(51,-114,74);item(49,116,126);item(52,0,105);
    if(mode){item(59,-88,end);item(60,88,end)}
  }
  if(race())while(g.gate<Math.min(end-75,bottom)){
    item(23,lane(g.gate),g.gate,{gate:true});g.gate+=mode===1?177:193;
  }
  // Generate complete bands ahead, with a clear racing line through each gate.
  while(g.band<bottom){
    const y=g.band;g.band+=82;
    if(y<164)continue;
    const isRace=race()&&y<end;
    const cx=isRace?0:g.x;
    const extent=Math.max(480,width*.7+190);
    for(let x=cx-extent+Math.random()*80;x<cx+extent;x+=70+Math.random()*80){
      const py=y+Math.random()*72,offset=Math.abs(x-lane(py));
      if(isRace&&offset<(mode===1?88:43))continue;
      if(y<370&&Math.abs(x)<36)continue;
      if(Math.random()<(mode===2?.11:.34))continue;
      let id=pick([49,51,49,50,51,45,46,47,48,49,51,45,52,27,49]);
      if(mode===3&&Math.random()<.23)id=52;
      item(id,x,py);
    }
    if(mode===3&&y%246===0)item(52,cx+Math.sin(y)*38,y);
    if(y%574===0){
      const dir=Math.random()<.5?1:-1;
      const id=pick([28,37,33,37]);
      item(id,cx-dir*105,y,{vx:dir*(id===33?34:53),vy:id===33?0:44});
    }
  }
  g.objects=g.objects.filter(o=>o.y>g.y-height*.55-100&&Math.abs(o.x-g.x)<width+1000);
}
function jump(power=.76){
  const g=game;
  if(g.crash||g.v<15||phase!=='play')return;
  if(g.air>0){
    if(!g.flip&&g.air>.38){g.flip=1;g.spin=0;tone(600,.18,1220)}
    return;
  }
  g.air=g.duration=power;g.flip=0;g.spin=0;
  tone(310,.13,680);
}
function style(points,label){
  game.points+=points;
  if(!racing())say(label+'  +'+points);
}
function snow(n){
  const g=game;
  for(let i=0;i<n;i++)g.particles.push({x:g.x,y:g.y,vx:Math.random()*100-50,vy:-Math.random()*65,life:.15+Math.random()*.25});
}
function crash(o){
  const g=game;
  g.crash=.81;g.shield=1.52;g.turn=0;g.steps=0;g.stepTime=0;g.v=0;syncSteering();g.points=Math.max(0,g.points-25);
  if(o.id===33){o.id=35;o.vx=0}
  if(o.id===28){o.id=32;o.vx=o.vy=0}
  if(o.id===37){o.id=44;o.vx=o.vy=0}
  snow(14);tone(145,.25,40);
}
function interact(dt){
  const g=game;
  for(const o of g.objects){
    if(o.vx){o.x+=o.vx*dt;o.y+=o.vy*dt}
    const dx=Math.abs(o.x-g.x),dy=o.y-g.y;
    if(o.gate){
      if(!o.done&&dy<=0){
        o.done=true;
        if(dx<=34){g.passed++;tone(920);o.result=25}
        else{g.miss++;say('Missed gate  +5 s');tone(180);o.result=26}
      }
      continue;
    }
    if(o.used||Math.abs(dy)>7||dx>35||g.crash||g.shield>0||o.id>=57)continue;
    if(g.z>8){
      if(dx<10&&Math.abs(dy)<4&&o.id>=45&&o.id<=51){
        o.used=true;style(50,'Cleared');
        if(o.id===50)o.burn=true;
      }
      continue;
    }
    if(g.air)continue;
    if(o.id===52||o.id===47||o.id===48){
      if(dx<frames[o.id][2]/2+3){o.used=true;jump(o.id===52?1.18:.65)}
    }else if(o.id===27){
      if(dx<29){g.v*=.53;o.used=true;snow(7)}
    }else if(dx<(o.id===45?13:o.id===37?12:9)){
      o.used=true;crash(o);
    }
  }
}
function hunt(dt){
  const g=game;
  if(!g.yeti){
    g.yeti={x:g.x+58,y:g.y-96};say('Yeti!  Hold Fast to escape',2.3);
    tone(107,.65,47);return;
  }
  const m=g.yeti, dx=g.x-m.x, dy=g.y-m.y, d=Math.hypot(dx,dy);
  if(d<15){
    phase='eaten';g.eaten=0;clearInput();record(0,distance());$('notice').hidden=true;
    tone(90,.42,25);return;
  }
  const step=Math.min(cruiseSpeed*1.2+Math.floor((distance()-2000)/300)*12,fastSpeed*1.1)*dt;
  m.x+=dx*step/d;m.y+=dy*step/d;
}
function tick(dt){
  const g=game;
  g.clock+=dt;
  if(phase==='eaten'){
    g.eaten+=dt;if(g.eaten>1.75)caught();return;
  }
  g.time+=dt;
  if((g.toast-=dt)<=0)$('notice').hidden=true;
  g.shield-=dt;
  if(g.crash>0)g.crash=Math.max(0,g.crash-dt);
  else{
    const level=Math.abs(g.turn);
    if(level===3&&!g.air){
      g.v=0;
      if(g.steps!==0){
        const dx=clamp(g.steps,-95*dt,95*dt);
        g.x+=dx;g.steps-=dx;g.stepTime+=dt;
      }
    }else{
      const target=held('fast')?fastSpeed:cruiseSpeed;
      g.v+=clamp(target-g.v,-acceleration*dt,acceleration*dt);
      const angle=Math.min(level,2);
      g.x+=Math.sign(g.turn)*across[angle]*g.v*dt;
      g.y+=downhill[angle]*g.v*dt;
    }
    if(racing())g.x=clamp(g.x,-150,150);
    if(g.air){
      g.air=Math.max(0,g.air-dt);
      g.z=Math.sin(Math.PI*g.air/g.duration)*g.duration*43;
      if(g.flip)g.spin=Math.min(1,g.spin+dt/.54);
      if(!g.air){
        snow(7);
        if(g.flip&&g.spin<.98)crash({});
        else style(g.flip?150:g.duration>1?60:10,g.flip?'Flip':'Jump');
        g.flip=0;
      }
    }else if(g.v>3){
      const p=g.trail.at(-1);
      if(!p||Math.hypot(p.x-g.x,p.y-g.y)>3)g.trail.push({x:g.x,y:g.y,cut:!p||g.y-p.y>12});
      if(Math.abs(g.turn)===2&&Math.random()<.24)snow(1);
    }
  }
  g.trail=g.trail.filter(p=>p.y>g.y-height*.55);
  for(const p of g.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt}
  g.particles=g.particles.filter(p=>p.life>0);
  fill();interact(dt);
  if(mode&&!g.finished&&g.y>=end){finish();return}
  if(distance()>=2000)hunt(dt);
  if(distance()-g.lastRecord>=25){g.lastRecord=distance();record(0,distance())}
}
function skierFrame(g){
  if(g.crash)return g.crash>.44?12:13;
  if(g.air){
    if(g.flip)return [14,15,17,18,19,20,16,14][Math.floor(g.spin*7)];
    return g.duration>1?14:15;
  }
  if(g.steps&&Math.floor(g.stepTime*18)%2)return g.turn<0?8:9;
  return [4,3,2,1,5,6,7][g.turn+3];
}
function drawLift(g,ox,oy){
  for(let x=220+Math.floor((g.x-width/2-220)/870)*870;x<g.x+width/2+20;x+=870){
    const sx=x+ox;
    ctx.fillStyle='#454a57';
    for(const delta of [-7,7])ctx.fillRect(sx+delta,0,1,height);
    for(let y=oy%350-350;y<height+64;y+=350)sprite(ctx,64,sx,y);
    for(let y=(oy+g.clock*36)%180-180;y<height+32;y+=180)sprite(ctx,67,sx+7,y);
    for(let y=(oy-g.clock*36)%180-180;y<height+32;y+=180)sprite(ctx,65,sx-7,y);
  }
}
function render(){
  const g=game,ox=Math.round(width/2-g.x),oy=Math.round(Math.max(96,height*.32)-g.y);
  ctx.fillStyle='white';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.translate(ox,oy);
  ctx.strokeStyle='#c6daed';ctx.lineWidth=1;
  for(const offset of [-3,3]){
    ctx.beginPath();
    for(const p of g.trail){
      if(p.cut)ctx.moveTo(p.x+offset,p.y);
      else ctx.lineTo(p.x+offset,p.y);
    }
    ctx.stroke();
  }
  if(mode&&Math.abs(end-g.y)<height){ctx.fillStyle='#ed5757';ctx.fillRect(g.x-width/2,end,width,2)}
  const visible=g.objects.filter(o=>o.y+oy>=0&&o.y+oy<height+70&&Math.abs(o.x-g.x)<width/2+45);
  visible.sort((a,b)=>a.y-b.y);
  let drawn=false;
  function skier(){
    drawn=true;
    if(phase==='eaten'||phase==='over')return;
    if(g.z){ctx.fillStyle='#b7c9df';ctx.fillRect(g.x-9,g.y-2,18,4)}
    if(g.shield>0&&!g.crash&&Math.floor(g.clock*10)%2)ctx.globalAlpha=.48;
    sprite(ctx,skierFrame(g),g.x,g.y-g.z);ctx.globalAlpha=1;
  }
  for(const o of visible){
    if(!drawn&&o.y>g.y&&!g.z)skier();
    if(o.gate){
      sprite(ctx,24,o.x-34,o.y);sprite(ctx,23,o.x+34,o.y);
      if(o.done)sprite(ctx,o.result,o.x,o.y);
      else{ctx.fillStyle='#b4cdf5';for(let i=-28;i<=28;i+=8)ctx.fillRect(o.x+i,o.y-1,4,1)}
      continue;
    }
    let id=o.id;
    if(id===33)id+=Math.floor(g.clock*7)%2;
    if(o.burn)id=83+Math.floor(g.clock*8)%3;
    if(id===28)id+=Math.floor(g.clock*4)%3;
    if(id===37&&o.vx<0)id=39;
    sprite(ctx,id,o.x,o.y,id===33||id===34?o.vx<0:false);
  }
  if(!drawn)skier();
  ctx.fillStyle='#8dc2ef';
  for(const p of g.particles)ctx.fillRect(Math.round(p.x),Math.round(p.y),2,2);
  if(g.yeti){
    const m=g.yeti,id=g.eaten!=null?Math.min(81,76+Math.floor(g.eaten*4)):70+Math.floor(g.clock*11)%4;
    sprite(ctx,id,m.x,m.y,m.x>g.x);
  }
  ctx.restore();
  ctx.globalAlpha=.75; drawLift(g,ox,oy);ctx.globalAlpha=1;
  $('dist').textContent=distance()+' m';
  $('speed').textContent=Math.round(g.v*downhill[Math.abs(g.turn)]/metre)+' m/s';
  $('stat').textContent=racing()?'Race time':mode===3&&!g.finished?'Style':'Time';
  $('value').textContent=racing()?clock(g.time+g.miss*5):mode===3&&!g.finished?g.points:clock(g.time);
}
let last=0,accum=0,previewTime=-1;
function loop(t){
  const dt=clamp((t-last)/1000,0,.09);last=t;
  if(phase==='home'&&t-previewTime>95&&!panel.open){
    preview(t);previewTime=t;
  }
  if(phase==='play'||phase==='eaten'){
    accum+=dt;
    while(accum>=1/120&&(phase==='play'||phase==='eaten')){tick(1/120);accum-=1/120}
    render();
  }
  requestAnimationFrame(loop);
}
select(0);logo();fit();
sheet.onload=()=>{
  $('start').disabled=false;$('start').textContent='Start run';
  requestAnimationFrame(loop);
};
sheet.onerror=()=>{$('start').textContent='Reload';$('start').disabled=false;$('start').onclick=()=>location.reload()};
sheet.src='sprites.png';
async function install(){
  const badge=$('offline');
  try{
    if(!('serviceWorker' in navigator))throw Error();
    await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,15000))]);
    badge.className='ready';badge.textContent='Ready offline';
  }catch{badge.textContent='Offline play unavailable'}
}
install();
