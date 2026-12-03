import { Readability } from '@mozilla/readability';
import createDOMPurify from 'dompurify';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
export const escapeMD = value => String(value??'').replace(/[\\`*_[\]<>#!|]/g,'\\$&').replace(/[\r\n]+/g,' ').trim();
export function sourceURL(value,base) {
  if(typeof value!=='string'||!value.trim())return null;
  try { const u=new URL(value,base); return u.protocol==='https:'&&!u.username&&!u.password?u.href:null; } catch { return null; }
}
function imageFromSrcset(value,base) {
  const candidates=[...String(value??'').matchAll(/(?:^|,\s*)(\S+)\s+(\d+(?:\.\d+)?)(w|x)(?=\s*(?:,|$))/g)].slice(0,30)
    .map(([,src,size,unit])=>({url:sourceURL(src,base),width:Number(size)*(unit==='x'?600:1)})).filter(c=>c.url&&c.width>0).sort((a,b)=>a.width-b.width);
  return candidates.filter(c=>c.width<=1200).at(-1)?.url||candidates[0]?.url||sourceURL(String(value??'').split(',')[0].trim(),base);
}
function imageIdentity(value) {
  const url=new URL(value);
  // WordPress image proxies wrap the original hostname and add sizing parameters.
  if (/^i[0-3]\.wp\.com$/.test(url.hostname)) {
    const [,hostname,...path]=url.pathname.split('/');
    if(hostname.includes('.')){url.hostname=hostname;url.pathname='/'+path.join('/');}
  }
  if (/\.(?:jpe?g|png|webp|gif|avif)$/i.test(url.pathname))
    for(const key of ['w','h','width','height','fit','resize','crop','quality','q','zoom','ssl','auto','format'])url.searchParams.delete(key);
  url.hash='';return url.href;
}
export function convertClip(window, input, mode='article') {
  const url=sourceURL(input.url);
  if (!url) throw new Error('Enter a valid HTTPS source URL.');
  const clean=createDOMPurify(window),metadataFields=new Map();
  clean.addHook('uponSanitizeElement',(node,data)=>{
    if(data.tagName==='meta'){
      const key=node.getAttribute('name')||node.getAttribute('property');
      if(['author','article:published_time','og:title','og:image','og:image:secure_url','og:image:alt','twitter:image','twitter:image:src','twitter:image:alt'].includes(key)&&!metadataFields.has(key))metadataFields.set(key,(node.getAttribute('content')||'').slice(0,4096));
    }
    if(data.tagName==='img'){
      // Promote deferred sources before sanitisation removes the data attributes.
      const deferred=['data-src','data-lazy-src','data-original'].map(attr=>sourceURL(node.getAttribute(attr),url)).find(Boolean);
      const responsive=imageFromSrcset(node.getAttribute('data-srcset')||node.getAttribute('data-lazy-srcset'),url);
      const current=sourceURL(node.getAttribute('src'),url);
      const src=deferred||responsive||current||imageFromSrcset(node.getAttribute('srcset'),url);
      if(src)node.setAttribute('src',src);
    }
    if(data.tagName==='picture'){
      const img=node.querySelector('img');
      if(img&&!sourceURL(img.getAttribute('src'),url)){
        const src=Array.from(node.querySelectorAll('source')).map(el=>imageFromSrcset(el.getAttribute('data-srcset')||el.getAttribute('srcset'),url)).find(Boolean);
        if(src)img.setAttribute('src',src);
      }
    }
  });
  const sanitize=html=>clean.sanitize(html,{WHOLE_DOCUMENT:true,ADD_TAGS:['meta'],FORBID_TAGS:['script','style','iframe','object','embed','form','input','button','textarea','select','svg','math','template','link','base','video','audio','source'],
    FORBID_ATTR:['style','srcset','id'],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false});
  const doc=new window.DOMParser().parseFromString(sanitize(input.html??''),'text/html');
  if(doc.getElementsByTagName('*').length>30000)throw new Error('This page has too many elements. Save a link or selected text.');
  const meta=name=>metadataFields.get(name)||'';
  let title=input.title||meta('og:title')||doc.title||new URL(url).hostname;
  let author=meta('author'),published=meta('article:published_time');
  // Resolve against the final fetched URL, never an untrusted <base> element.
  for (const el of doc.querySelectorAll('[href],[src]')) {
    for (const attr of ['href','src']) if (el.hasAttribute(attr)) {
      const safe=sourceURL(el.getAttribute(attr),url);
      if (safe) el.setAttribute(attr,safe); else el.removeAttribute(attr);
    }
  }
  let content=doc.body;
  if (mode==='article') {
    const base=doc.createElement('base');base.href=url;doc.head.append(base);
    const article=new Readability(doc.cloneNode(true),{maxElemsToParse:30000,charThreshold:100}).parse();
    if (!article?.textContent?.trim()) throw new Error('No readable article found. Try Full page or Link.');
    title=article.title||title; author=article.byline||author;published=article.publishedTime||published;
    content=new window.DOMParser().parseFromString(sanitize(article.content),'text/html').body;
    if(input.images){
      const featured=sourceURL(meta('og:image:secure_url')||meta('og:image')||meta('twitter:image')||meta('twitter:image:src'),url);
      const pageImages=Array.from(doc.querySelectorAll('img[src]'));
      const original=featured?pageImages.find(img=>imageIdentity(img.src)===imageIdentity(featured)):
        doc.querySelector('main > figure img,article > figure img,img.wp-post-image,[itemprop="image"] img,img[itemprop="image"]');
      const src=sourceURL(original?.getAttribute('src')||featured,url);
      if(src&&!Array.from(content.querySelectorAll('img[src]')).some(img=>imageIdentity(img.src)===imageIdentity(src))){
        const figure=doc.createElement('figure'),img=doc.createElement('img');img.src=src;
        const caption=original?.closest('figure')?.querySelector('figcaption');
        img.alt=original?.getAttribute('alt')||meta('og:image:alt')||meta('twitter:image:alt')||caption?.textContent.trim()||title;
        figure.append(img);if(caption)figure.append(caption.cloneNode(true));content.prepend(figure);
      }
    }
  }
  if (mode==='selection') {
    if (!input.text?.trim()) throw new Error('No selected text was shared.');
    content=doc.createElement('div');
    for (const line of input.text.split('\n')) { const p=doc.createElement('p');p.textContent=line;content.append(p); }
  }
  if (mode==='link') content=doc.createElement('div');
  const images=[],imageTokens=new Map();
  for (const img of content.querySelectorAll('img')) {
    const src=sourceURL(img.getAttribute('src'),url);
    if (src && input.images && (images.length<6||imageTokens.has(imageIdentity(src)))) {
      const token=imageTokens.get(imageIdentity(src))||`GREGLECLIPIMAGE${crypto.randomUUID().replaceAll('-','')}END`;
      if(!imageTokens.has(imageIdentity(src))){images.push({url:src,alt:escapeMD(img.getAttribute('alt')||'Image'),token});imageTokens.set(imageIdentity(src),token);}
      img.replaceWith(doc.createTextNode(token));
    } else img.replaceWith(doc.createTextNode(img.getAttribute('alt')?'['+img.getAttribute('alt')+']':''));
  }
  const heading=content.querySelector('h1');if(heading?.textContent.trim()===String(title).trim())heading.remove();
  const td=new TurndownService({headingStyle:'atx',codeBlockStyle:'fenced',bulletListMarker:'-'});td.use(gfm);
  td.addRule('safe-links',{filter:'a',replacement:(text,node)=>{
    const href=sourceURL(node.getAttribute('href'),url);return href?`[${text}](<${href.replace(/[<>\s]/g,c=>encodeURIComponent(c))}>)`:text;
  }});
  // Metadata is ordinary Markdown so it survives WebDAV and exports.
  const imported=new Date().toISOString();
  const sourceLine=`Source: [${escapeMD(url)}](<${url.replace(/[<>\s]/g,c=>encodeURIComponent(c))}>)`;
  const metadata=[author?`Author: ${escapeMD(author)}`:'',published?`Published: ${escapeMD(published)}`:'',`Imported: ${imported}`].filter(Boolean).join('  \n');
  const tags=[...new Set(String(input.tags??'WebClippings').split(/[,\s]+/).map(t=>t.replace(/^#+/,'').replace(/[^\p{L}\p{N}_/-]/gu,'')).filter(Boolean))].slice(0,20);
  const markdown=`${sourceLine}\n\n# ${escapeMD(title).slice(0,500)}\n\n${metadata}\n\n${mode==='selection'?input.text.split('\n').map(line=>escapeMD(line)).join('\n'):td.turndown(content)}\n\n${tags.map(t=>'#'+t).join(' ')}\n`;
  return {markdown,images,title:String(title).slice(0,500),source:{url,title,author,published,imported,mode}};
}
export async function storeClip(db,clip,attachments,account,requestId) {
  if(requestId&&!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId))throw new Error('Invalid clipping request.');
  const id=requestId||crypto.randomUUID();
  const note={id,path:`Webclip-${id}.md`,body:clip.markdown,updated:Date.now(),dirty:true,rev:1,titleBasedPath:true,...(account?{account}:{})};
  return db.transaction('rw',db.notes,db.attachments,async()=>{
    const existing=requestId?await db.notes.get(id):null;
    if(existing)return existing;
    for (const attachment of attachments) await db.attachments.add({...attachment,dirty:true,...(account?{account}:{})});
    await db.notes.add(note);
    return note;
  });
}
