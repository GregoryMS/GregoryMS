import {storeClip} from './convert.mjs';
// Shared by manual imports and extension direct saves, using the same attachment/sync records.
export async function saveClip(db,clip,markdown,api,readAccount,requestId) {
  const account=readAccount();
  const existing=requestId?await db.notes.get(requestId):null;
  if(existing)return {note:existing,markdown:existing.body,warnings:[]};
  const saved={...clip,markdown},attachments=[],warnings=[];
  for(const image of clip.images){
    if(!saved.markdown.includes(image.token))continue;
    let replacement='['+image.alt+']';
    try{
      const response=await api(image.url,'image'),blob=await response.blob();
      const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'}[blob.type];
      if(!ext||blob.size>2*1024*1024)throw new Error('Unsupported image.');
      const path=`attachments/${crypto.randomUUID()}-webclip.${ext}`;
      attachments.push({path,blob,name:'Web clipping image.'+ext});
      replacement=`![${image.alt}](<${path}>)`;
    }catch{warnings.push('An image could not be saved; its description was kept.');}
    saved.markdown=saved.markdown.split(image.token).join(replacement);
  }
  if(account!==readAccount())throw new Error('The connected library changed. Try saving again.');
  const note=await storeClip(db,saved,attachments,account,requestId);
  return {note,markdown:note.body,warnings};
}
