import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {installGregleClipper} from './client.mjs';
import {saveClip} from './save.mjs';
const waitFor=async check=>{for(let i=0;i<200;i++){if(await check())return;await new Promise(r=>setTimeout(r,5));}throw new Error('Timed out waiting for clipping');};
function database(){const db=new Dexie('direct-clip-'+crypto.randomUUID());db.version(1).stores({notes:'id,path,updated,account',attachments:'path,account'});return db;}
function globals(w){Object.assign(globalThis,{window:w,document:w.document,localStorage:w.localStorage,location:w.location,history:w.history,CustomEvent:w.CustomEvent});}
test('direct save retains tags and images, opens the note without a dialog, and ignores a repeated request',async()=>{
 const w=new JSDOM('<html><head></head><body></body></html>',{url:'https://notes.gregle.uk/'}).window,db=database();globals(w);w.gregleNoteOpenReady=false;
 let imageCalls=0,opened;const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>{imageCalls++;return new Response(Uint8Array.from([137,80,78,71]),{headers:{'Content-Type':'image/png'}});};
 try{
  installGregleClipper(db);w.addEventListener('gregle-clip-saved',e=>{opened=e.detail.id;});
  const clip={requestId:crypto.randomUUID(),autoSave:true,mode:'article',images:true,tags:'Research',url:'https://example.com/story',html:`<title>A story</title><article><h1>A story</h1><p>${'Useful article text with plenty of context. '.repeat(30)}</p><img src="/photo.png" alt="Article photo"></article>`};
  const deliver=(origin='https://notes.gregle.uk')=>w.dispatchEvent(new w.MessageEvent('message',{source:w,origin,data:{type:'gregle-webclip-v1',clip}}));
  deliver('https://example.org');await new Promise(r=>setTimeout(r,10));assert.equal(await db.notes.count(),0);
  deliver();await waitFor(()=>db.notes.get(clip.requestId));assert.equal(opened,undefined);w.gregleNoteOpenReady=true;w.dispatchEvent(new w.Event('gregle-note-open-ready'));await waitFor(()=>opened===clip.requestId);assert.equal(w.document.querySelector('dialog'),null);
  const note=await db.notes.get(clip.requestId);assert.match(note.body,/#Research/);assert.match(note.body,/!\[Article photo\]\(<attachments\//);assert.ok(note.body.startsWith('Source:'));assert.equal(await db.attachments.count(),1);assert.equal(note.dirty,true);
  opened=undefined;deliver();await waitFor(()=>opened===clip.requestId);assert.equal(await db.notes.count(),1);assert.equal(await db.attachments.count(),1);assert.equal(imageCalls,1);
 }finally{globalThis.fetch=originalFetch;w.close();await db.delete();}
});
test('a direct-save failure preserves choices in a retry dialog',async()=>{
 const w=new JSDOM('<html><head></head><body></body></html>',{url:'https://notes.gregle.uk/'}).window,db=database();globals(w);
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 try{
  installGregleClipper(db);
  w.dispatchEvent(new w.MessageEvent('message',{source:w,origin:w.location.origin,data:{type:'gregle-webclip-v1',clip:{requestId:crypto.randomUUID(),autoSave:true,url:'https://example.com/story',mode:'selection',text:'',images:true,tags:'Research'}}}));
  await waitFor(()=>w.document.querySelector('dialog')?.open);
  const form=w.document.querySelector('form');assert.equal(form.elements.tags.value,'Research');assert.equal(form.elements.images.checked,true);assert.equal(form.elements.mode.value,'selection');assert.match(w.document.querySelector('.clip-status').textContent,/Could not add automatically/);assert.equal(await db.notes.count(),0);
 }finally{w.close();await db.delete();}
});
test('a changed library aborts without partially saving notes or attachments',async()=>{
 const db=database();let account='one';
 try{
  await assert.rejects(saveClip(db,{images:[{url:'https://example.com/image.png',alt:'Photo',token:'IMAGE'}]},'# Note\nIMAGE',async()=>{account='two';return new Response('image',{headers:{'Content-Type':'image/png'}});},()=>account),/library changed/);
  assert.equal(await db.notes.count(),0);assert.equal(await db.attachments.count(),0);
 }finally{await db.delete();}
});
test('the extension restores preferences and sends Add to Notes as a direct-save request',async()=>{
 const w=new JSDOM(await readFile(new URL('../../../clipper/chromium/popup.html',import.meta.url),'utf8'),{url:'https://extension.invalid/',runScripts:'outside-only'}).window;
 let stored={clipPreferences:{mode:'full',images:true,tags:'SavedTags'}},request,closed=false;const close=w.close.bind(w);w.close=()=>{closed=true;};
 w.chrome={storage:{local:{get:async()=>stored,set:async value=>{stored={...stored,...value};}}},tabs:{query:async()=>[{id:3}]},scripting:{executeScript:async()=>[{result:{url:'https://example.com/story',title:'Story',html:'<p>Story</p>'}}]},runtime:{sendMessage:async value=>{request=value;return {ok:true};}}};
 try{
  w.eval(await readFile(new URL('../../../clipper/chromium/popup.js',import.meta.url),'utf8'));
  const d=w.document;await waitFor(()=>!d.querySelector('#clip').disabled);assert.equal(d.querySelector('#mode').value,'full');assert.equal(d.querySelector('#images').checked,true);assert.equal(d.querySelector('#tags').value,'SavedTags');
  d.querySelector('#tags').value='NewTags';await d.querySelector('#clip').onclick();assert.equal(request.clip.autoSave,true);assert.equal(request.clip.mode,'full');assert.equal(request.clip.images,true);assert.equal(request.clip.tags,'NewTags');assert.equal(stored.clipPreferences.tags,'NewTags');assert.equal(closed,true);
 }finally{close();}
});
