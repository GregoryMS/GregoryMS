import {digest,headerId,folder,isNote,isFile,parse,newID,serial,encryptItem} from './core.mjs';

const strong=tag=>typeof tag==='string' && /^"[^"]+"$/.test(tag);
const tagOf=response=>response.headers.get('X-Notes-ETag')||response.headers.get('ETag');
const fail=message=>{ throw new Error('Locked notes: '+message); };
const canonical=path=>path.normalize('NFC').toLowerCase();
const same=(a,b)=>b && a.rev===b.rev && a.path===b.path && a.etag===b.etag && a.body===b.body && !b.deleted;

// Encrypt outside the transaction. Recheck the source and its dependencies at commit.
export async function protect(db,session,note,references,read) {
  if(!note || note.deleted || note.titleMove) fail('reopen the note and retry.');
  const account=localStorage.getItem('notes-account');
  const source=[note], files=[], items=[];
  const id=newID('note');
  for(const path of references(note)) {
    if(!path.startsWith('attachments/') || path.split('/').some(part=>!part||part==='.'||part==='..'))
      fail('invalid attachment path.');
    const file=await read(path);
    if(!file?.blob || file.account && file.account!==account) fail('download all attachments first.');
    const item=await encryptItem(session,newID('file'),new Uint8Array(await file.blob.arrayBuffer()));
    items.push(item);
    files.push({id:item.id,path,name:file.name||path.split('/').pop(),type:file.blob.type});
    source.push(file);
  }
  const data={path:note.path,body:note.body,updated:note.updated,files};
  items.push(await encryptItem(session,id,serial(data)));
  const remove=[];
  for(const file of source) {
    if(file.account && file.account!==account) fail('library changed.');
    if(file.etag && !strong(file.etag) || (file.remoteFileId || file.account && !file.dirty) && !file.etag) fail('sync the original before locking.');
    if(strong(file.etag)) remove.push({hash:await digest(file.path),etag:file.etag});
  }
  const paths=new Set(source.slice(1).map(f=>canonical(f.path)));
  await db.transaction('rw',db.vault,db.notes,db.attachments,async()=>{
    if((await db.vault.get(headerId))?.revision!==session.revision ||
      !same(note,await db.notes.get(note.id)) || account!==localStorage.getItem('notes-account')) fail('note changed. Try again.');
    const stale=[];
    for(const other of await db.notes.toArray()) {
      if(other.id===note.id) continue;
      if(other.moveTargetId===note.id) {
        if(other.dirty) fail('finish syncing the previous move first.');
        stale.push(other.id);
      } else if(paths.size && [...references(other)].some(path=>paths.has(canonical(path))))
        fail('an attachment is shared with another note or Bin item. Remove the shared link first.');
    }
    for(const file of source.slice(1)) {
      const current=await db.attachments.get(file.path);
      if(!current || current.etag!==file.etag || current.blob.size!==file.blob.size) fail('attachment changed. Try again.');
      await db.attachments.delete(file.path);
    }
    await db.notes.bulkDelete([...stale,note.id]);
    await db.vault.bulkAdd(items);
    if(remove.length) await db.vault.add({id:'remove-'+id,remove,queued:1,required:items.map(x=>x.id)});
  });
  return id;
}

async function download(ctx,entry) {
  if(!strong(entry.etag)||entry.size>21*1024*1024) fail('cannot verify remote file.');
  const response=await ctx.check(await ctx.dav(entry.path,'GET',undefined,{'If-Match':entry.etag}));
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!bytes.length || bytes.length>21*1024*1024 || (tagOf(response)&&tagOf(response)!==entry.etag))
    fail('incomplete download. Retry sync.');
  return bytes;
}
async function store(ctx,old,value) {
  const {db}=ctx;
  await db.transaction('rw',db.vault,async()=>{
    if(ctx.cleared()) fail('sync cancelled.');
    const current=await db.vault.get(value.id);
    if(current?.revision!==old?.revision) {
      if(current?.dirty && value.etag && current.etag===old?.etag && old?.dirty)
        await db.vault.update(current.id,{etag:value.etag});
      fail('edited during sync. Retry sync.');
    }
    await db.vault.put(value);
  });
}

async function transfer(ctx,listing,id) {
  const path=folder+id, entry=listing.get(path), local=await ctx.db.vault.get(id);
  if(local && !local.dirty && local.etag===entry?.etag && entry) return;
  if(local?.dirty) {
    if(entry && entry.etag!==local.etag) {
      const remote=await download(ctx,entry);
      if(await digest(remote)!==await digest(local.bytes))
        fail('a different revision exists on Nextcloud. Both copies are preserved. Resolve the conflict before syncing.');
      await store(ctx,local,{...local,etag:entry.etag,dirty:false,queued:0});
      return;
    }
    if(!entry && local.etag) fail('a remote item is missing. Local copy retained.');
    await ctx.ensureFolder(path);
    const response=await ctx.check(await ctx.dav(path,'PUT',local.bytes,{
      'Content-Type':'application/octet-stream',...(local.etag?{'If-Match':local.etag}:{'If-None-Match':'*'})
    }));
    const etag=tagOf(response);
    if(!strong(etag)) fail('upload pending verification. Retry sync.');
    const stored=await download(ctx,{path,etag});
    if(await digest(stored)!==await digest(local.bytes)) fail('upload verification failed.');
    await store(ctx,local,{...local,etag,dirty:false,queued:0});
  } else if(entry) {
    const bytes=await download(ctx,entry);
    if(id===headerId) {
      const header=parse(bytes);
      if(header.v!==1 || !header.id || !header.password || !header.recovery ||
        local && parse(local.bytes).id!==header.id) fail('different or invalid key file. Local copy retained.');
    }
    await store(ctx,local,{id,bytes,etag:entry.etag,dirty:false,queued:0,revision:crypto.randomUUID()});
  } else if(local) fail('a remote item is missing. Local copy retained.');
}

export async function syncVault(ctx,listing) {
  const {db,account}=ctx;
  const keys=await db.vault.toCollection().primaryKeys();
  const ids=new Set(keys.filter(id=>isNote(id)||isFile(id)));
  for(const path of listing.keys()) {
    if(!path.startsWith(folder)) continue;
    const id=path.slice(folder.length);
    if(isNote(id)||isFile(id)) ids.add(id);
  }
  const ring=await db.vault.get(headerId);
  if(!ring&&!ids.size&&!listing.has(folder+headerId)) return;
  if(!ctx.listingComplete || ctx.cleared()) fail('incomplete Nextcloud listing. Retry sync.');
  if(ring?.account && ring.account!==account) fail('different Nextcloud account.');
  if(!ring&&!listing.has(folder+headerId)) fail('key file missing.');
  const jobs=await db.vault.where('id').startsWith('remove-').toArray();
  for(const job of jobs) {
    for(const id of [headerId,...job.required]) {
      const row=await db.vault.get(id);
      if(!row || !row.dirty && listing.get(folder+id)?.etag!==row.etag)
        fail('encrypted copy changed before verification. Original retained.');
    }
  }
  await transfer(ctx,listing,headerId);
  if(!ring?.account) await db.vault.update(headerId,{account});
  for(const id of [...ids].sort()) {
    if(ctx.cleared()) return;
    await transfer(ctx,listing,id);
  }
  if(!jobs.length) return;
  const paths=new Map();
  for(const path of listing.keys()) paths.set(await digest(path),path);
  for(const job of jobs) {
    // Never delete the source until all encrypted copies still exist and match.
    for(const id of [headerId,...job.required]) {
      const item=await db.vault.get(id);
      if(!item||item.dirty||!strong(item.etag)) fail('waiting for encrypted uploads.');
      const remote=await download(ctx,{path:folder+id,etag:item.etag});
      if(await digest(remote)!==await digest(item.bytes)) fail('remote copy did not verify.');
    }
    // A newer original belongs to another edit. Preserve it and its attachments.
    if(job.remove.some(({hash,etag})=>paths.has(hash)&&listing.get(paths.get(hash))?.etag!==etag)){
      await db.vault.delete(job.id);
      fail('original changed on Nextcloud. Kept the readable copy and encrypted your local version.');
    }
    for(const {hash,etag} of job.remove) {
      const path=paths.get(hash);
      if(!path) continue;
      if(ctx.cleared() || !strong(etag) || listing.get(path).etag!==etag ||
        (!/\.md$/i.test(path)&&!path.startsWith('attachments/'))) fail('the original changed. It was not removed.');
      const result=await ctx.dav(path,'DELETE',undefined,{'If-Match':etag});
      if(result.status!==404) await ctx.check(result);
      listing.delete(path);
    }
    await db.vault.delete(job.id);
  }
}
