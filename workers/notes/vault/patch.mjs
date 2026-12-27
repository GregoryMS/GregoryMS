// Integrate with the pinned editor bundle. Never insert decrypted content in the Markdown editor.
export function patchVault(source) {
  const edits=[
    ['this.version(1).stores({notes:"id,path,updated,account",attachments:"path,account"})',
      '$&;this.version(2).stores({vault:"id,queued"})'],
    ['We.transaction("rw",We.notes,We.attachments,async()=>{await We.notes.clear()',
      'We.transaction("rw",We.notes,We.attachments,We.vault,async()=>{await We.vault.clear(),await We.notes.clear()'],
    ['await pullSyncNotes(context, listing);',`let vaultFailure;
      try {await syncVault(context,listing)}
      catch(error){
        if(await We.vault.where("id").startsWith("remove-").count())throw error;
        vaultFailure=error;
      }
      $&`],
    ['await refreshSyncAttachments(context, listing);','$&if(vaultFailure)throw vaultFailure;'],
    ['const z0=',`const {Vault,LockedRow,Privacy,openVault,VaultIcon}=createVault({
      React:Ce,db:We,live:aT,read:readNoteAttachment,
      refs:note=>{
        const paths=attachmentReferences(note,Ln);
        for(const path of note.textBundleAssets||[]) if(isAttachmentPath(path)) paths.add(path);
        mapMarkdownDestinations(note.body,Ln,href=>{
          const path=noteAttachmentPath(note.path,href);
          if(path) paths.add(path);
          return href;
        },true);
        return paths;
      }
    });$&`],
    ['["sync","Sync",pp]','["privacy","Privacy & Security",VaultIcon],$&'],
    ['editing:M.jsxs(Ce.Fragment,{children:[M.jsx(NotesDateFormatSetting,{}),',
      'privacy:M.jsx(Privacy,{}),$&'],
    ['l!==null&&M.jsx(hq,','M.jsx(Vault,{sync:()=>An()}),$&'],
    ["row('pinned','Pinned',tp)","M.jsx(LockedRow,{},'locked'),$&"],
    ['async function toggleArchive(note){',`async function secureNote(note){
      ft(false);
      try {
        if(i.current) await i.current;
        await jn.current;
        const latest=await We.notes.get(note.id);
        if(!latest||latest.deleted)return;
        if(Vn.current===note.id)xa();
        F("");R("all");openVault(latest)
      }catch(error){fe(String(error))}
    }$&`],
    ['y&&!y.deleted&&M.jsxs("button",{onClick:()=>void toggleArchive(y)',
      'y&&!y.deleted&&M.jsxs("button",{onClick:()=>void secureNote(y),children:[M.jsx(VaultIcon,{size:16}),"Lock note"]}),$&'],
    ['!n.deleted&&M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("archive")',
      '!n.deleted&&M.jsxs("button",{type:"button",role:"menuitem",onClick:()=>t("lock"),children:[M.jsx(VaultIcon,{size:16}),"Lock note"]}),$&'],
    ['Z==="archive"?await toggleArchive(Mt):','Z==="lock"?await secureNote(Mt):$&']
  ];
  for(const [anchor,replacement] of edits) {
    if(!source.includes(anchor)) throw new Error('Missing vault integration point '+anchor);
    source=source.replace(anchor,replacement);
  }
  return 'import {createVault,syncVault} from "/vault.js";\n'+source;
}
