import {test} from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {aes,setup,unlock,wrap,passkey,encode,headerId,folder,encryptItem,decryptItem,serial,parse,pending,newID,saveItems} from '../vault/core.mjs';
import {protect,syncVault} from '../vault/sync.mjs';

const password='correct test passphrase',account='test';
const {header,code}=await setup(password);
const raw=await unlock(header,password);
const key=await aes(raw);
const attachment='attachments/Dr_Yokoyama_2023-12-29_15:21:02.mp3';
const note={id:'original',path:'Private.md',body:'# Personal\n[recording]('+attachment+')',account,rev:1,etag:'"note"'};
const file={path:attachment,blob:new Blob(['private audio']),account,etag:'"audio"'};
const references=item=>item.body.includes(attachment)?[attachment]:[];
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>account}});
function database(t){
  const db=new Dexie(crypto.randomUUID());
  db.version(1).stores({notes:'id,path,updated,account',attachments:'path,account'});
  db.version(2).stores({vault:'id,queued'});
  t.after(()=>db.delete());
  return db;
}
async function fixture(t) {
  const db=database(t),ring=pending(headerId,serial(header));
  await db.vault.add(ring);
  await db.notes.add(note);
  await db.attachments.add(file);
  const session={id:header.id,key,revision:ring.revision};
  const convert=()=>protect(db,session,note,references,path=>db.attachments.get(path));
  return {db,session,convert};
}
function remote() {
  const storage=new Map([[note.path,{etag:note.etag,bytes:note.body}],[file.path,{etag:file.etag,bytes:file.blob}]]);
  const requests=[];
  async function sync(db,damage=false){
    const listing=new Map([...storage].map(([path,{etag}])=>[path,{path,etag}]));
    return syncVault({db,account,listingComplete:true,cleared:()=>false,ensureFolder:()=>{},
      check:r=>{assert.ok(r.ok);return r},
      dav:async(path,method,bytes,headers)=>{
        requests.push([path,method]);
        let row=storage.get(path);
        if(row)assert.equal(headers['If-Match'],row.etag);
        if(method==='DELETE'){storage.delete(path);return new Response(null,{status:204})}
        if(method==='PUT'){
          if(!row)assert.equal(headers['If-None-Match'],'*');
          row={etag:'"'+crypto.randomUUID()+'"',bytes};storage.set(path,row);
        }
        return new Response(damage?'wrong bytes':row.bytes,{headers:{'X-Notes-ETag':row.etag}});
      }},listing);
  }
  return {storage,sync,requests};
}

test('password, recovery and rewrapping unlock the same key and reject incorrect secrets',async()=>{
  await assert.rejects(unlock(header,'wrong'));
  await assert.rejects(unlock(header,'wrong',true));
  assert.deepEqual(await unlock(header,code,true),raw);
  const next='another test password';
  const changed={...header,...await wrap(raw,header.id,next)};
  assert.deepEqual(await unlock(changed,next),raw);
  await assert.rejects(unlock(changed,password));
});

test('encrypted note and audio round trip offline through DAV and decrypt on a fresh device',async t=>{
  const {db,session,convert}=await fixture(t);
  const id=await convert();
  assert.equal(await db.notes.count(),0);
  assert.equal(await db.attachments.count(),0);
  const {storage,sync,requests}=remote();
  await sync(db);
  assert.equal(storage.size,3);
  for(const [path,row] of storage){
    assert.ok(path.startsWith(folder));
    assert.doesNotMatch(new TextDecoder().decode(row.bytes),/Personal|Dr_Yokoyama|private audio|Private.md/);
  }
  const firstDelete=requests.findIndex(([,m])=>m==='DELETE');
  assert.equal(requests.slice(0,firstDelete).filter(([,m])=>m==='PUT').length,3);
  assert.equal(await db.vault.where('queued').equals(1).count(),0);
  const second=database(t);
  await sync(second);
  const ring=await second.vault.get(headerId);
  const secondSession={...session,key:await aes(await unlock(parse(ring.bytes),password)),revision:ring.revision};
  const row=await second.vault.get(id);
  const data=parse(await decryptItem(secondSession,row));
  assert.equal(data.body,note.body);
  const audio=await second.vault.get(data.files[0].id);
  assert.equal(new TextDecoder().decode(await decryptItem(secondSession,audio)),'private audio');
  await assert.rejects(decryptItem(secondSession,{...audio,id:newID('file')}));
  audio.bytes[20]^=1;
  await assert.rejects(decryptItem(secondSession,audio));
  const edit=await encryptItem(secondSession,id,serial({...data,body:'changed offline'}),row);
  await saveItems(second,secondSession,[edit],row);
  await sync(second);
  await sync(db);
  assert.equal(parse(await decryptItem(session,await db.vault.get(id))).body,'changed offline');
});

test('a shared attachment or concurrent local edit prevents removal of the source',async t=>{
  const {db,convert}=await fixture(t);
  await db.notes.add({...note,id:'another',path:'Other.md'});
  await assert.rejects(convert(),/shared/);
  await db.notes.delete('another');
  await db.notes.update(note.id,{rev:2});
  await assert.rejects(convert(),/changed/);
  assert.equal(await db.attachments.count(),1);
  assert.equal(await db.notes.count(),1);
  assert.equal(await db.vault.count(),1);
});

test('failed verification never deletes originals and retries keep newer remote edits',async t=>{
  const {db,convert}=await fixture(t);
  await convert();
  const {storage,sync,requests}=remote();
  await assert.rejects(sync(db,true),/verification/);
  assert.ok(storage.has(note.path)&&storage.has(file.path));
  storage.get(note.path).etag='"changed"';
  await assert.rejects(sync(db),/original changed/);
  assert.ok(storage.has(note.path)&&storage.has(file.path));
  assert.ok(!requests.some(([,m])=>m==='DELETE'));
});

test('an upload between editor saves preserves the new ETag and stale writes fail',async t=>{
  const {db,session}=await fixture(t);
  const id=newID('note');
  const first=await encryptItem(session,id,serial(note));
  await saveItems(db,session,[first]);
  const {sync}=remote();
  await sync(db);
  const next=await encryptItem(session,id,serial({body:'new'}),first);
  await saveItems(db,session,[next],first);
  await assert.rejects(saveItems(db,session,[next],first),/changed elsewhere/);
  await sync(db);
  assert.equal((await db.vault.get(id)).dirty,false);
});

test('device unlock requires PRF output and user verification',async t=>{
  const rawId=new Uint8Array([7,2,3]),result=new Uint8Array(32).fill(8);
  const auth=new Uint8Array(37);auth[32]=4;
  const credential={id:encode(rawId),rawId,response:{authenticatorData:auth},
    getClientExtensionResults:()=>({prf:{enabled:true,results:{first:result}}})};
  const credentials={create:async()=>credential,get:async()=>credential};
  Object.defineProperty(navigator,'credentials',{configurable:true,value:credentials});
  globalThis.location={hostname:'notes.example'};
  t.after(()=>{delete navigator.credentials;delete globalThis.location});
  const record=await passkey(header,null,raw);
  assert.deepEqual(await passkey(header,record),raw);
  auth[32]=0;
  await assert.rejects(passkey(header,record),/verification/);
  credential.getClientExtensionResults=()=>({});
  await assert.rejects(passkey(header,null,raw),/provider/);
});
