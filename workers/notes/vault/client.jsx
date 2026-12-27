import {aes,setup,unlock,wrap,backup,headerId,passkey,encryptItem,decryptItem,serial,parse,pending,newID,isNote,saveItems} from './core.mjs';
import {protect} from './sync.mjs';
export {syncVault} from './sync.mjs';
import styles from './styles.css';

const deviceKey=header=>'notes-passkey-'+header.id+'-'+header.salt;
const minutes=()=>[1,5,15,30].includes(Number(localStorage.getItem('notes-lock-minutes')))?Number(localStorage.getItem('notes-lock-minutes')):5;
const onLeave=()=>localStorage.getItem('notes-lock-leave')!=='no';
const title=data=>data.body.split('\n',1)[0].replace(/^#+\s*/,'').trim().slice(0,100)||data.path||'Untitled note';
function download(bytes,name) {
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}

export function createVault({React,db,live,refs,read}) {
  const {createElement:h,useState:state,useEffect:effect,useRef:ref}=React;
  let request;
  function openVault(note,manage=false) { request?.({note,manage}); }

  function VaultIcon({size=18}) {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="4" y="10" width="16" height="12" rx="2.5"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v3"/>
    </svg>;
  }
  function LockedRow() {
    const count=live(async()=>(await db.vault.toCollection().primaryKeys()).filter(isNote).length,[]);
    return <button type="button" className="nav-item" onClick={()=>openVault()}>
      <VaultIcon/><span>Locked</span><span className="count">{count}</span></button>;
  }
  function Privacy() {
    const row=live(()=>db.vault.get(headerId),[]);
    return <section className="gn-privacy"><h3>Locked notes</h3>
      <p>Protect selected notes and their attached files with a separate master password. Titles, tags and text stay out of ordinary search and exports.</p>
      <button onClick={()=>openVault(null,true)}>{row?'Manage security':'Set up locked notes'}</button>
      <h3>Auto-lock on this device</h3>
      <label>After inactivity <select defaultValue={minutes()} onChange={e=>localStorage.setItem('notes-lock-minutes',e.target.value)}>
        {[1,5,15,30].map(n=><option key={n} value={n}>{n} minute{n===1?'':'s'}</option>)}
      </select></label>
      <label className="gn-lock-option">
        <input type="checkbox" defaultChecked={onLeave()} onChange={e=>localStorage.setItem('notes-lock-leave',e.target.checked?'yes':'no')}/>
        <span>Lock when the app is hidden</span>
      </label>
      <p>Closing Locked always locks it. Enable Face ID, Touch ID or a compatible security key separately on each device. Your device may offer its PIN instead.</p>
      <p>Sync before clearing site data. Ordinary Markdown backups exclude locked notes. Back up the entire Gregle Locked folder in Nextcloud and keep your recovery key separately.</p>
    </section>;
  }
  function Vault({sync}) {
    const [options,set]=state(null);
    effect(()=>{request=set;return ()=>{request=null}},[]);
    return <><style>{styles}</style>{options&&<Dialog {...options} sync={sync} close={()=>set(null)}/>}</>;
  }

  function Dialog({note,manage,sync,close}) {
    const dialog=ref(null),alive=ref(true),last=ref(Date.now()),authenticating=ref(false);
    const channel=ref(null);
    const [view,show]=state('loading'),[ring,setRing]=state(),[session,enter]=state(null);
    const [error,warn]=state(''),[busy,working]=state(false),[proposal,propose]=state(null);
    const [current,edit]=state(),[available,setAvailable]=state(false);
    const [enabled,enable]=state(false);
    const pendingSync=live(()=>db.vault.where("queued").equals(1).count(),[]);
    const changed=live(async()=>(await db.vault.get(headerId))?.revision,[]);
    const header=ring&&parse(ring.bytes);
    const timeout=minutes()*60000;
    function lock() {
      if(!alive.current)return;
      alive.current=false;
      dialog.current?.close();
      close();
    }
    function check() {
      if(!authenticating.current && (Date.now()-last.current>=timeout||document.hidden&&onLeave())) lock();
    }
    function touch() {
      check();
      last.current=Date.now();
    }
    function go(next) { warn(''); show(next); }
    async function run(action) {
      if(busy||!alive.current)return;
      working(true);warn('');
      try { await action(); }
      catch(e) { if(alive.current) warn(e.message||'Operation failed. Try again.'); }
      finally { working(false); }
    }
    effect(()=>{
      const el=dialog.current;
      alive.current=true;
      el.showModal();
      if(window.BroadcastChannel) {
        channel.current=new BroadcastChannel('gregle-notes-lock');
        channel.current.onmessage=lock;
      }
      const timer=setInterval(check,2000);
      document.addEventListener('visibilitychange',check);
      window.addEventListener('pagehide',lock);
      window.addEventListener('focus',check);
      run(async()=>{
        const row=await db.vault.get(headerId);
        if(row){
          const header=parse(row.bytes);
          enable(!!localStorage.getItem(deviceKey(header)));
          setRing(row);
        }
        go(row?'unlock':'setup');
      });
      if(window.caches&&navigator.serviceWorker?.controller) {
        Promise.all(['/index.html','/vault.js','/assets/index-DhCJPDTI.js'].map(path=>caches.match(path,{ignoreSearch:true})))
          .then(results=>setAvailable(results.every(Boolean))).catch(()=>{});
      }
      return ()=>{alive.current=false;channel.current?.close();clearInterval(timer);el.close();
        document.removeEventListener('visibilitychange',check);
        window.removeEventListener('pagehide',lock);
        window.removeEventListener('focus',check)};
    },[]);
    effect(()=>{
      if(!session || changed===session.revision||busy)return;
      db.vault.get(headerId).then(row=>{if(row?.revision!==session.revision&&alive.current)lock()});
    },[changed,session,busy]);
    async function start(row,raw) {
      const key=await aes(raw);
      if(!alive.current)return;
      enter({id:parse(row.bytes).id,key,revision:row.revision});
      go(note?'confirm':manage?'manage':'list');
    }
    async function verifyDevice(record,raw,external) {
      authenticating.current=true;
      try {return await passkey(header,record,raw,external)}
      finally {authenticating.current=false;check()}
    }
    async function confirmKey() {
      const next=pending(headerId,serial(proposal.header),ring);
      if(!ring)next.account=localStorage.getItem('notes-account')||undefined;
      await saveItems(db,{revision:ring?.revision},[next],ring);
      setRing(next);propose(null);
      if(session){enter({...session,revision:next.revision});go('manage')}
      else go('unlock');
      void sync();
    }
    async function deviceUnlock() {
      const raw=await verifyDevice(JSON.parse(localStorage.getItem(deviceKey(header))));
      try {await start(ring,raw)} finally {raw.fill(0)}
    }
    async function authenticate(form) {
      const secret=form.elements.secret?.value, password=form.elements.password?.value;
      if(password!==form.elements.repeat?.value)throw Error('Passwords do not match.');
      if(view==='setup'){
        const result=await setup(password);
        if(alive.current){propose(result);go('backup')}
        return;
      }
      const raw=await unlock(header,secret,view==='recover');
      try {
        if(!alive.current)return;
        if(view==='recover'||view==='change'){
          const next=pending(headerId,serial({...header,...await wrap(raw,header.id,password)}),ring);
          if(!alive.current)return;
          await saveItems(db,{revision:ring.revision},[next],ring);
          localStorage.removeItem(deviceKey(header));enable(false);
          setRing(next);enter(null);go('unlock');void sync();
        } else if(view==='replace'){
          const {code,recovery}=await backup(raw,header.id);
          propose({code,header:{...header,recovery}});go('backup');
        } else if(view==='platform'||view==='external'){
          const record=await verifyDevice(null,raw,view==='external');
          if(!alive.current)return;
          localStorage.setItem(deviceKey(header),JSON.stringify(record));enable(true);go('manage');
        } else await start(ring,raw);
      } finally {raw.fill(0)}
    }
    async function convert() {
      const task=()=>{if(alive.current)return protect(db,session,note,refs,read)};
      const id=await (navigator.locks?navigator.locks.request('gregle-notes-webdav-sync',task):task());
      if(!id)return;
      void sync();
      await openItem(id);
    }
    async function openItem(id) {
      const row=id?await db.vault.get(id):null;
      const data=id?parse(await decryptItem(session,row)):{body:'',files:[]};
      if(!alive.current)return;
      edit({data,row,id:id||newID('note')});go('edit');
    }
    const reset=['setup','change','recover'].includes(view);
    const actions={setup:'Create master password',change:'Change password',recover:'Reset password',replace:'Replace recovery key',
      platform:'Set up device unlock',external:'Set up security key',unlock:'Unlock'};
    return <dialog className="gn-vault" ref={dialog} aria-labelledby="gn-title" onCancel={e=>{e.preventDefault();lock()}}
      onPointerDown={touch} onKeyDown={e=>{e.stopPropagation();touch()}} onInput={touch} onScroll={touch}>
      <header><VaultIcon size={21}/><h2 id="gn-title">Locked notes</h2>
        <button onClick={()=>{if(session)channel.current?.postMessage('lock');lock()}}>{session?'Lock now':'Close'}</button></header>
      {error&&<p role="alert">{error}</p>}
      {actions[view]&&<form key={view} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;run(()=>authenticate(form))}}>
        {view==='setup'&&<p>Set this up once, then sync before opening Locked on another device. If you already have locked notes, close this window and sync first.</p>}
        {view==='recover'&&<p>Enter your recovery key and choose a new master password.</p>}
        {view==='change'&&<p>Passkey unlock will need to be set up again. Old backups still use their original password.</p>}
        {view!=='setup'&&<label>{view==='recover'?'Recovery key':'Master password'}
          <input name="secret" type="password" autoComplete={view==='recover'?'off':'current-password'} required/></label>}
        {reset&&<><label>New master password<input name="password" type="password" minLength="12" placeholder="At least 12 characters" autoComplete="new-password" required/></label>
          <label>Confirm password<input name="repeat" type="password" autoComplete="new-password" required/></label></>}
        <button className="primary" disabled={busy}>{actions[view]}</button>
        {view==='unlock'&&enabled&&<button disabled={busy} type="button" onClick={()=>run(deviceUnlock)}>Use passkey</button>}
        {view==='unlock'&&<button type="button" disabled={busy} onClick={()=>go('recover')}>Use recovery key</button>}
        {view!=='unlock'&&ring&&<button type="button" disabled={busy} onClick={()=>go(session?'manage':'unlock')}>Back</button>}
      </form>}
      {view==='backup'&&<section><h3>Save your recovery key</h3>
        <p>Keep this key somewhere safe outside Notes. Anyone with it can unlock your notes. Losing both password and key can permanently lock you out.</p>
        <code>{proposal.code}</code>
        <button className="primary" disabled={busy} onClick={()=>run(confirmKey)}>I’ve saved my recovery key</button></section>}
      {view==='confirm'&&<section><h3>Lock this note?</h3>
        <p>The original note and its local attachments will move into encrypted storage. Linked websites and external files stay as they are.</p>
        <p>Readable originals can remain in Nextcloud until sync completes, and in version history, Bin, backups and other devices afterwards.</p>
        <button disabled={busy} className="primary" onClick={()=>run(convert)}>Lock note</button></section>}
      {view==='manage'&&<section><h3>Privacy &amp; Security</h3>
        <p>Device unlock requires a passkey provider with PRF support. Keep your master password for offline access on other devices.</p>
        {enabled?<button onClick={()=>{localStorage.removeItem(deviceKey(header));enable(false)}}>Disable passkey on this device</button>:
          window.PublicKeyCredential&&navigator.credentials?<><button onClick={()=>go('platform')}>Enable Face ID, Touch ID or device unlock</button>
          <button onClick={()=>go('external')}>Use a security key</button></>:<p>Passkey unlock is unavailable in this browser.</p>}
        <button onClick={()=>go('change')}>Change master password</button>
        <button onClick={()=>go('replace')}>Replace recovery key</button>
        <button onClick={()=>go('list')}>View locked notes</button></section>}
      {view==='list'&&<section><div className="gn-actions"><button className="primary" disabled={busy} onClick={()=>run(()=>openItem())}>New locked note</button>
        <button onClick={()=>go('manage')}>Security</button></div>
        <List session={session} select={id=>run(()=>openItem(id))}/></section>}
      {view==='edit'&&<Editor session={session} current={current} back={()=>{edit(null);go('list');void sync()}}/>}
      <footer>{available?'App cached for offline use':'Offline app cache unconfirmed'} · {pendingSync?'Sync pending':ring?.account?'Saved locally · no pending uploads':'On this device'}</footer>
    </dialog>;
  }
  function List({session,select}) {
    const entries=live(async()=>{
      const rows=await db.vault.where("id").startsWith("note-").toArray();
      const list=[];
      for(const row of rows){
        try{
          const data=parse(await decryptItem(session,row));
          list.push({id:row.id,name:title(data),updated:data.updated});
        }catch{list.push({id:row.id,name:'Cannot verify locked note'})}
      }
      return list.sort((a,b)=>b.updated-a.updated);
    },[]);
    if(!entries)return <p>Opening…</p>;
    return entries.length?entries.map(item=><button key={item.id} onClick={()=>select(item.id)}>{item.name}</button>):
      <p>No locked notes yet. Create one here or choose Lock note from an existing note’s menu.</p>;
  }

  function Editor({session,current,back}) {
    const [data,set]=state(current.data),[status,report]=state(''),[error,warn]=state('');
    const queue=ref(Promise.resolve()),latest=ref(current.data),prior=ref(current.row),active=ref(true);
    effect(()=>()=>{active.current=false},[]);
    function save(changes,attachment) {
      const next={...latest.current,...changes,updated:Date.now()};
      latest.current=next;
      set(next);report('Saving…');warn('');
      queue.current=queue.current.then(async()=>{
        if(latest.current!==next&&!attachment)return;
        const item=await encryptItem(session,current.id,serial(next),prior.current);
        await saveItems(db,session,attachment?[attachment,item]:[item],prior.current);
        prior.current=item;
        if(latest.current===next)report('Saved on this device');
      }).catch(e=>{
        if(attachment) {
          latest.current={...latest.current,files:latest.current.files.filter(f=>f.id!==attachment.id)};
          set(latest.current);
        }
        report('Save failed');warn(e.message);
      });
    }
    async function attach(file) {
      if(!file)return;
      try{
        report('Attaching…');
        if(file.size>21*1024*1024-28)throw Error('Choose a file smaller than 21 MiB.');
        const id=newID('file');
        const item=await encryptItem(session,id,new Uint8Array(await file.arrayBuffer()));
        if(active.current)save({files:[...latest.current.files,{id,name:file.name,type:file.type}]},item);
      }catch(e){report('');warn(e.message)}
    }
    const [missing,markMissing]=state(false);
    effect(()=>{
      let cancelled=false;
      Promise.all(data.files.map(f=>db.vault.where('id').equals(f.id).count())).then(found=>{
        if(!cancelled)markMissing(found.includes(0));
      });
      return ()=>{cancelled=true};
    },[data.files]);
    async function extract(file) {
      try {
        const bytes=await decryptItem(session,await db.vault.get(file.id));
        if(active.current)download(bytes,file.name);
      }catch(e){warn(e.message)}
    }
    return <section>
      <div className="gn-actions"><button disabled={!!status&&status!=='Saved on this device'} onClick={back}>All locked notes</button><small>{status}</small></div>
      {error&&<p role="alert">{error}</p>}
      {status==='Save failed'&&<button onClick={()=>save({})}>Retry save</button>}
      <textarea aria-label="Locked Markdown" placeholder="Write in Markdown…" value={data.body} spellCheck="false"
        autoComplete="off" autoCorrect="off" disabled={status==='Attaching…'} onChange={e=>save({body:e.target.value})}/>
      <div className="gn-actions"><label className="gn-file">Attach file<input type="file" disabled={status==='Attaching…'||status==='Saving…'}
        onChange={e=>{void attach(e.target.files[0]);e.target.value=''}}/></label>
        <button onClick={()=>download(data.body,'Note.md')}>Download unencrypted .md</button></div>
      {missing&&<p role="alert">Some attachments are missing on this device. Sync to download them.</p>}
      {data.files.map(file=><button key={file.id} onClick={()=>extract(file)}>Download unencrypted · {file.name}</button>)}
    </section>;
  }
  return {Vault,LockedRow,Privacy,openVault,VaultIcon};
}
