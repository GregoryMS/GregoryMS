import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {publicURL,publicAddress,boundedBytes,safeFetch} from './fetcher.mjs';
import {convertClip,storeClip} from './convert.mjs';
import {patchWebClipper,patchClipperPrecache} from '../clipper-patch.mjs';
import {readFile} from 'node:fs/promises';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {createHash} from 'node:crypto';
import {installHTML} from '../generated/downloads.mjs';

test('rejects local, encoded IP, non-HTTPS, credentials, ports and own-service URLs',()=>{
 for(const u of ['file:///etc/passwd','http://example.com','https://127.1','https://2130706433','https://0x7f000001','https://[::1]','https://a@public.com','https://example.com:444','https://localhost','https://foo.local','https://notes.gregle.uk','https://cloud.gregle.uk'])assert.throws(()=>publicURL(u),u);
 assert.equal(publicURL('https://example.com/a#b').href,'https://example.com/a');
 for(const ip of ['127.0.0.1','10.0.0.2','169.254.169.254','100.64.0.1','192.168.1.1','198.18.0.1','192.0.0.1','192.0.2.1','192.88.99.1','198.51.100.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','2002:7f00:1::'])assert.equal(publicAddress(ip),false,ip);
 for(const ip of ['1.1.1.1','8.8.8.8','192.0.78.221','192.0.78.139','198.51.101.1','203.0.114.1','2606:4700:4700::1111','2001:4860:4860::8888'])assert.equal(publicAddress(ip),true,ip);
});
test('bounded body reading rejects streamed data and cancels the stream',async()=>{
 let canceled=false;const r=new Response(new ReadableStream({pull(c){c.enqueue(new Uint8Array(8));},cancel(){canceled=true;}}));
 await assert.rejects(boundedBytes(r,10),/large/);assert.equal(canceled,true);
});
test('rejects DNS private answers and redirects before making unsafe requests; never forwards credentials',async()=>{
 let targetCalls=0;
 const dns=addresses=>async(url,options)=>{
   if(String(url).startsWith('https://cloudflare-dns.com'))return Response.json({Status:0,Answer:addresses.map(data=>({type:1,data}))});
   targetCalls++;assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);
   return new Response(null,{status:302,headers:{Location:'https://127.0.0.1/secret'}});
 };
 await assert.rejects(safeFetch('https://example.com','page',dns(['127.0.0.1'])),/public address/);assert.equal(targetCalls,0);
 await assert.rejects(safeFetch('https://example.com','page',dns(['1.1.1.1'])),/public HTTPS/);assert.equal(targetCalls,1);
 await assert.rejects(safeFetch('https://example.com','image',async url=>String(url).includes('dns-query')?Response.json({Status:0,Answer:[{type:1,data:'1.1.1.1'}]}):new Response('<svg/>',{headers:{'Content-Type':'image/svg+xml'}})),/Unsupported image/);
});
const window=new JSDOM('',{url:'https://notes.gregle.uk'}).window;
const html=`<!doctype html><html><head><title>A test article</title><meta name="author" content="Jane Doe"><meta property="article:published_time" content="2026-12-01"></head><body><nav>Menu</nav><article><h1>A test article</h1><p>${'An interesting article about science and everyday life. '.repeat(30)}</p><h2>Details</h2><p><b>Bold words</b> and <a href="/more">relative link</a></p><ul><li>A point</li></ul><table><thead><tr><th>Item</th><th>Count</th></tr></thead><tbody><tr><td>A</td><td>2</td></tr></tbody></table><img src="/photo.png" alt="A photo"><script>alert(1)</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(1)">Bad link</a><img src="https://example.com/tracker.png" onerror="alert(1)"></article></body></html>`;
test('Readability produces editable Markdown, resolves links and excludes active HTML and remote images',()=>{
 const clip=convertClip(window,{url:'https://example.com/story',html,tags:'WebClippings, Science'},'article');
 assert.match(clip.markdown,/# A test article/);assert.match(clip.markdown,/## Details/);assert.match(clip.markdown,/\*\*Bold words\*\*/);assert.match(clip.markdown,/https:\/\/example.com\/more/);assert.match(clip.markdown,/#WebClippings #Science/);
 assert.doesNotMatch(clip.markdown,/javascript:|onerror|<script|<iframe|!\[|tracker\.png/);
 assert.equal(clip.images.length,0);
});
test('full, link and selected-text modes retain source metadata and optional attachment markers',()=>{
 const full=convertClip(window,{url:'https://example.com/story',html,images:true},'full');
 assert.equal(full.images.length,2);assert.match(full.markdown,/Item/);assert.match(full.markdown,/Jane Doe/);assert.match(full.markdown,/2026-12-01/);
 const selected=convertClip(window,{url:'https://example.com',text:'<script>code</script>\nSelected words'},'selection');
 assert.match(selected.markdown,/Selected words/);assert.doesNotMatch(selected.markdown,/<script>/);
 const link=convertClip(window,{url:'https://example.com',title:'Title'},'link');assert.match(link.markdown,/Source:/);assert.doesNotMatch(link.markdown,/Details/);
});

test('article imports retain featured and lazy images without duplicates, and source is first in every format',()=>{
 const story=`<html><head><title>Photo story</title><meta property="og:image" content="https://example.com/lead.jpg"></head><body><main><figure class="post-thumbnail"><img src="https://i0.wp.com/example.com/lead.jpg?w=1200" width="1200" height="675"><figcaption>Lead photo caption</figcaption></figure><article><h1>Photo story</h1><div class="entry-content"><p>${'A detailed account of the event and its significance. '.repeat(30)}</p><figure><img src="data:image/gif;base64,AAAA" data-src="/inline.jpg" alt="Inline photo"></figure><p>${'Additional reporting with context and observations. '.repeat(20)}</p></div></article></main></body></html>`;
 const input={url:'https://example.com/story',html:story,images:true,text:'Selected words'};
 const article=convertClip(window,input,'article');
 assert.equal(article.images.length,2);assert.equal(article.images.filter(i=>i.url.includes('lead.jpg')).length,1);assert.ok(article.images.some(i=>i.url==='https://example.com/inline.jpg'));assert.match(article.markdown,/Lead photo caption/);
 const again=convertClip(window,{...input,html:story.replace('data:image/gif;base64,AAAA','https://example.com/inline.jpg').replace('data-src="/inline.jpg"','')},'article');assert.equal(again.images.length,2);
 for(const mode of ['article','full','link','selection']){
  const clip=convertClip(window,input,mode);assert.ok(clip.markdown.startsWith('Source: [https://example.com/story](<https://example.com/story>)\n\n# Photo story'));
 }
 assert.equal(convertClip(window,{...input,images:false},'article').images.length,0);
 const unsafe=convertClip(window,{...input,html:story.replace('https://example.com/lead.jpg','javascript:alert(1)').replace('data-src="/inline.jpg"','data-src="javascript:alert(2)"')},'article');assert.doesNotMatch(unsafe.markdown,/javascript:/);assert.ok(unsafe.images.every(i=>i.url.startsWith('https:')));
});
test('saves note and attachment together, using sync-compatible dirty records; rolls back on failure',async()=>{
 const db=new Dexie('clip-test-'+crypto.randomUUID());db.version(1).stores({notes:'id,path,updated,account',attachments:'path,account'});
 const clip={markdown:'# Imported\n\n![Photo](attachments/photo.png)'};
 const note=await storeClip(db,clip,[{path:'attachments/photo.png',blob:new Blob(['image'])}],'test-account');
 assert.equal((await db.notes.get(note.id)).dirty,true);assert.equal(note.titleBasedPath,true);assert.equal((await db.attachments.get('attachments/photo.png')).account,'test-account');
 await assert.rejects(storeClip(db,clip,[{path:'attachments/photo.png',blob:new Blob()}],'test-account'));
 assert.equal(await db.notes.count(),1);await db.delete();
});
test('app patch fails closed when integration changes, and offline precache includes the importer',()=>{
 assert.throws(()=>patchWebClipper('changed app'),/no longer matches/);
 const sw=patchClipperPrecache('[{url:"assets/index-DhCJPDTI.js",revision:"old"}];denylist:[/^\\/api\\//]');assert.match(sw,/clipper\/client.js/);assert.match(sw,/webclip-v6-shortcut-download-old/);assert.ok(sw.includes('denylist:[/^\\/api\\//,/^\\/clipper\\//]'));assert.ok(sw.includes('url:"clipper/install",revision:"'+createHash('sha256').update(installHTML).digest('hex')+'"'));
});
