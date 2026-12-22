'use strict';
const $=id=>document.getElementById(id);
const table=$('table'), ctx=table.getContext('2d',{alpha:false}), field=$('field'), machine=$('machine'), menu=$('menu');
const store={
 get(k,d){try{return localStorage.getItem('cadet.'+k)??d}catch{return d}},
 set(k,v){try{localStorage.setItem('cadet.'+k,v)}catch{}}
};
const raw=[null],sounds=[],held=new Map(),pads=Array.from({length:3},(_,i)=>document.querySelector('[data-key="'+i+'"]'));
let game,portrait,frame,boardWidth=365,last=0,elapsed=0,over=false,record=Number(store.get('best',0)),audio,synth,muted=store.get('mute','0')==='1',track='';
$('effects').checked=store.get('effects','1')==='1';
$('classic').checked=store.get('classic','0')==='1';
$('music').value=store.get('music','0');
function resize(){
 const w=machine.clientWidth,h=machine.clientHeight;
 const side=matchMedia('(orientation:landscape) and (max-height:550px)').matches;
 portrait=!side && w/h<1.04 && !$('classic').checked;
 $('telemetry').hidden=!portrait;
 let gap=parseFloat(getComputedStyle(machine).gap)||0;
 const avail=side?h:h-document.querySelector('header').offsetHeight-$('pad').offsetHeight-8-$('telemetry').offsetHeight-gap*(portrait?3:2);
 const original=portrait?boardWidth:600;
 const width=Math.floor(Math.min(side?w-2*Math.min(100,Math.max(68,.115*w)):w,avail*original/416,1200));
 field.style.width=width+'px';field.style.height=Math.round(width*416/original)+'px';
 machine.style.setProperty('--wing',Math.max(60,(w-width)/2-8)+'px');
 machine.style.setProperty('--deck',Math.max(370,width)+'px');
 if(table.width!==original)table.width=original;
 if(game&&frame)draw();
}
function text(id,v){if($(id).textContent!==v)$(id).textContent=v}
function format(v){return v.toLocaleString('en-CA')}
function draw(){
 const offset=game._pixels(),heap=game.HEAPU8;
 if(!frame||heap.buffer!==frame.data.buffer)frame=new ImageData(new Uint8ClampedArray(heap.buffer,offset,600*416*4),600,416);
 ctx.putImageData(frame,0,0);
 const score=game._status(0);
 if(score>record){record=score;store.set('best',record)}
 if(portrait){
   text('score',format(score));text('best',format(record));text('ball',String(game._status(1)));
   text('mission',game.UTF8ToString(game._message(1))||'Space Cadet');
   text('info',game.UTF8ToString(game._message(0)));
 }
 const power=game._status(3);
 if(power||$('launch').style.getPropertyValue('--power')!=='0%')$('launch').style.setProperty('--power',power+'%');
 if(!over&&game._status(2)){over=true;pause()}
}
function tick(now){
 if(game&&!menu.open){
   elapsed+=last?Math.min(90,now-last):0;
   last=now;
   const dt=1000/120;
   if(elapsed>=dt){
     while(elapsed>=dt){game._step();elapsed-=dt}
     draw();
   }
 }
 requestAnimationFrame(tick);
}
function unlock(){
 if(muted||menu.open)return;
 try{
   if(!audio){
     audio=new AudioContext({latencyHint:'interactive'});
     raw.forEach((b,i)=>{if(b)sounds[i]=audio.decodeAudioData(b.slice(0)).catch(()=>null)});
   }
   if(audio.state!=='running')audio.resume().catch(()=>{});
   if($('music').value!=='0'&&!synth){
     synth=new WebAudioTinySynth({voices:48,useReverb:0});
     synth.setMasterVol(.26);synth.setLoop(1);
   }
   if(synth&&$('music').value!=='0'){
     if(synth.getAudioContext().state!=='running')synth.getAudioContext().resume().catch(()=>{});
     const choice=$('music').value;
     if(track!==choice){
       track=choice;
       fetch(choice==='1'?'music.mid':'music2.mid').then(r=>r.arrayBuffer()).then(buf=>{
         if(track===choice){synth.loadMIDI(buf);synth.playMIDI()}
       }).catch(()=>{track=''});
     }
   }
 }catch(e){console.warn('Audio unavailable',e)}
}
function quiet(){
 for(const ac of [audio,synth?.getAudioContext()])if(ac?.state==='running')ac.suspend().catch(()=>{});
}
function playSample(i){
 if(!audio||muted||!$('effects').checked||menu.open)return;
 sounds[i]?.then(buffer=>{
  if(!buffer||muted||menu.open)return;
  const source=audio.createBufferSource();source.buffer=buffer;source.connect(audio.destination);source.start()
 });
}
function soundIcon(){
 $('sound').classList.toggle('muted',muted);
 $('sound').title=muted?'Unmute sound':'Mute sound';
 $('sound').setAttribute('aria-label',$('sound').title);
}
$('sound').onclick=()=>{muted=!muted;store.set('mute',+muted);soundIcon();if(muted)quiet();else unlock()};
$('classic').onchange=()=>{store.set('classic',+$('classic').checked);resize()};
$('effects').onchange=()=>{store.set('effects',+$('effects').checked);if($('effects').checked){muted=false;store.set('mute',0);soundIcon()}};
$('music').onchange=()=>{
  store.set('music',$('music').value);
  synth?.stopMIDI();track='';
  if($('music').value!=='0'){muted=false;store.set('mute',0);soundIcon()}
};
function press(id,key){
 if(menu.open||!game||held.has(id))return;
 unlock();
 const first=![...held.values()].some(v=>v.key===key);
 held.set(id,{key,at:performance.now()});
 if(!first)return;
 pads[key]?.classList.add('held');
 game._input(key,1);
 if(key>2){
   field.animate?.([{transform:'translate(0)'},{transform:'translate('+(key===3?4:key===4?-4:0)+'px,-3px)'},{transform:'translate(0)'}],{duration:125});
 }
}
function release(id,cancel=false){
 const value=held.get(id);if(!value)return;
 const {key,at}=value;held.delete(id);
 if([...held.values()].some(v=>v.key===key))return;
 pads[key]?.classList.remove('held');
 if(key===2&&!cancel&&performance.now()-at<255)game._launch();
 game._input(key,0);
}
for(const el of [table,...pads]){
 el.oncontextmenu=e=>e.preventDefault();
 el.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   e.preventDefault();
   const rect=table.getBoundingClientRect();
   const x=(e.clientX-rect.left)/rect.width*table.width/boardWidth;
   const y=(e.clientY-rect.top)/rect.height;
   const key=el===table?(x>1?2:y<.25?(x<.33?3:x>.67?4:5):x<.5?0:1):+el.dataset.key;
   el.setPointerCapture(e.pointerId);press(e.pointerId,key);
 });
 el.addEventListener('pointerup',e=>release(e.pointerId));
 for(const ev of ['pointercancel','lostpointercapture'])el.addEventListener(ev,e=>release(e.pointerId,true));
 if(el!==table)el.addEventListener('click',e=>{if(e.detail===0){press('access',+el.dataset.key);setTimeout(()=>release('access'),110)}});
}
const keys={KeyZ:0,ArrowLeft:0,ShiftLeft:0,Slash:1,ArrowRight:1,ShiftRight:1,Space:2,ArrowDown:2,KeyX:3,Period:4,ArrowUp:5};
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!game)return;
 if(e.code==='KeyP'||e.code==='Escape'||e.code==='F3'){
  e.preventDefault();if(!e.repeat)menu.open?resume():pause();return
 }
 if(menu.open)return;
 if(e.code==='F2'){e.preventDefault();if(!e.repeat)restart();return}
 if(e.code in keys){e.preventDefault();if(!e.repeat)press(e.code,keys[e.code])}
});
addEventListener('keyup',e=>release(e.code));
function releaseAll(){for(const id of [...held.keys()])release(id,true)}
function pause(){
 if(!game||menu.open)return;
 releaseAll();quiet();
 text('heading',over?'Game over':'Paused');
 text('summary','Score '+format(game._status(0))+'   ·   Best '+format(record));
 $('resume').hidden=over;
 menu.showModal()
}
function resume(){
 if(over)return;
 menu.close();last=0;unlock()
}
function restart(){
 if(!game)return;
 releaseAll();over=false;elapsed=0;
 game._start_game();resume();draw()
}
menu.oncancel=e=>{e.preventDefault();resume()};
$('pause').onclick=pause;$('resume').onclick=resume;$('restart').onclick=restart;
addEventListener('blur',pause);
addEventListener('pagehide',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
if(document.fullscreenEnabled&&!matchMedia('(display-mode: standalone)').matches){
 $('expand').hidden=false;
 $('expand').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{})}
}
addEventListener('resize',resize);
new ResizeObserver(resize).observe(machine);
soundIcon();resize();
async function init(){
 const instance=await Cadet({addSample:b=>raw.push(b)-1,playSample});
 const width=instance._boot();
 if(!width)throw Error('Table unavailable');
 boardWidth=width;game=instance;game._start_game();resize();draw();
 $('load').hidden=true;
 requestAnimationFrame(tick)
}
init().catch(error=>{console.error(error);text('load','Could not load the table. Tap to retry.');$('load').onclick=()=>location.reload()});
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>text('cache','Ready offline')).catch(()=>text('cache','Offline storage unavailable'));
}else text('cache','Offline storage unavailable');
