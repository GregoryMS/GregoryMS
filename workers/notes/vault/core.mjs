const utf8 = new TextEncoder();
const decoder = new TextDecoder('utf-8',{fatal:true});
const subtle = () => crypto.subtle;
export const random = length => crypto.getRandomValues(new Uint8Array(length));
export function encode(bytes) {
  let result='';
  for(let i=0;i<bytes.length;i+=8192) result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(result).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export const decode = value => Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export async function digest(input) {
  return encode(new Uint8Array(await subtle().digest('SHA-256',typeof input==='string'?utf8.encode(input):input)));
}
export const aes = bytes => subtle().importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
async function passwordKey(password,salt) {
  const input=await subtle().importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey']);
  return subtle().deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:decode(salt)},
    input,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function params(context,iv) {
  return {name:'AES-GCM',iv,additionalData:utf8.encode('Gregle Notes v1/'+context),tagLength:128};
}
export async function seal(key,context,data) {
  const iv=random(12);
  const cipher=await subtle().encrypt(params(context,iv),key,data);
  const out=new Uint8Array(12+cipher.byteLength);
  out.set(iv); out.set(new Uint8Array(cipher),12);
  return out;
}
export async function open(key,context,bytes) {
  return new Uint8Array(await subtle().decrypt(params(context,bytes.subarray(0,12)),key,bytes.subarray(12)));
}
export async function wrap(raw,id,password) {
  if(password.length<12) throw new Error('Use at least 12 characters for your master password.');
  const salt=encode(random(16));
  return {salt,password:encode(await seal(await passwordKey(password,salt),id+'/password',raw))};
}
export async function backup(raw,id) {
  const code=random(32);
  const recovery=encode(await seal(await aes(code),id+'/recovery',raw));
  return {recovery,code:encode(code)};
}
export async function setup(password) {
  const raw=random(32), id=crypto.randomUUID();
  const {recovery,code}=await backup(raw,id);
  return {header:{v:1,id,recovery,...await wrap(raw,id,password)},code};
}
export async function unlock(header,secret,recover=false) {
  try {
    if(header.v!==1) throw Error();
    const method=recover?'recovery':'password';
    const key=recover?await aes(decode(secret.trim())):await passwordKey(secret,header.salt);
    return await open(key,header.id+'/'+method,decode(header[method]));
  } catch { throw new Error(recover?'Recovery key not recognised.':'Incorrect master password or damaged key file.'); }
}
export const headerId='keyring.gnv';
export const folder='Gregle Locked/';
export const isNote=id=>/^note-[0-9a-f-]{36}\.gnv$/.test(id);
export const isFile=id=>/^file-[0-9a-f-]{36}\.gnv$/.test(id);
export const newID=type=>type+'-'+crypto.randomUUID()+'.gnv';
export const serial=value=>utf8.encode(JSON.stringify(value));
export const parse=bytes=>JSON.parse(decoder.decode(bytes));
export const pending=(id,bytes,previous)=>({id,bytes,account:previous?.account,etag:previous?.etag,dirty:true,queued:1,revision:crypto.randomUUID()});
export async function encryptItem(session,id,bytes,previous) {
  if(bytes.length>21*1024*1024-28) throw new Error('This item exceeds the encrypted upload limit of 21 MiB.');
  return pending(id,await seal(session.key,session.id+'/'+id,bytes),previous);
}
export async function decryptItem(session,item) {
  if(!item) throw new Error('File unavailable offline. Sync and try again.');
  try { return await open(session.key,session.id+'/'+item.id,item.bytes); }
  catch { throw new Error('Unable to verify this locked item. Keep your local data and check your backup.'); }
}
export async function saveItems(db,session,items,prior) {
  await db.transaction('rw',db.vault,async()=>{
    if ((await db.vault.get(headerId))?.revision!==session.revision)
      throw new Error('Security settings changed. Unlock again.');
    if(prior) {
      const current=await db.vault.get(prior.id);
      if(current?.revision!==prior.revision)
        throw new Error('This note changed elsewhere. Download this edit before continuing.');
      // A background upload can advance the ETag without changing the content.
      const next=items.find(item=>item.id===prior.id);
      if(next){next.etag=current.etag;next.account=current.account}
    }
    await db.vault.bulkPut(items);
  });
}

export async function passkey(header,record,raw,external=false) {
  const rpId=location.hostname;
  const salt=record?decode(record.salt):random(32);
  const publicKey={challenge:random(32),timeout:90000,userVerification:'required',rpId,
    extensions:{prf:{eval:{first:salt}}}};
  if(!record) {
    const created=await navigator.credentials.create({publicKey:{
      rp:{id:rpId,name:'Gregle Notes'},challenge:random(32),
      user:{id:random(32),name:'Locked notes',displayName:'Gregle Notes'},
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
      authenticatorSelection:{authenticatorAttachment:external?'cross-platform':'platform',
        userVerification:'required',residentKey:'preferred'},extensions:{prf:{}},timeout:90000}});
    if(!created || !created.getClientExtensionResults().prf)
      throw new Error('This provider cannot unlock encrypted data. Use your master password.');
    record={credential:encode(new Uint8Array(created.rawId)),salt:encode(salt)};
  }
  publicKey.allowCredentials=[{type:'public-key',id:decode(record.credential)}];
  const assertion=await navigator.credentials.get({publicKey});
  const result=assertion?.getClientExtensionResults().prf?.results?.first;
  if(!result || assertion.id!==record.credential || !(new Uint8Array(assertion.response.authenticatorData)[32]&4))
    throw new Error('Passkey verification unavailable. Use the master password.');
  const key=await aes(result), context=header.id+'/passkey/'+header.salt;
  if(raw) return {...record,wrapped:encode(await seal(key,context,raw))};
  return open(key,context,decode(record.wrapped));
}
