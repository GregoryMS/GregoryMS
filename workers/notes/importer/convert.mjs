import { Readability } from '@mozilla/readability';
import createDOMPurify from 'dompurify';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
export const escapeMD = value => String(value??'').replace(/[\\`*_[\]<>#!|]/g,'\\$&').replace(/[\r\n]+/g,' ').trim();
export function sourceURL(value,base) {
  if(typeof value!=='string'||!value.trim())return null;
  try { const u=new URL(value,base); return u.protocol==='https:'&&!u.username&&!u.password?u.href:null; } catch { return null; }
}
export function convertClip(window, input, mode='article') {
  const url=sourceURL(input.url);
  if (!url) throw new Error('Enter a valid HTTPS source URL.');
  const clean=createDOMPurify(window),metadataFields=new Map();
  clean.addHook('uponSanitizeElement',(node,data)=>{
    if(data.tagName==='meta'){
      const key=node.getAttribute('name')||node.getAttribute('property');
      if(['author','article:published_time','og:title'].includes(key)&&!metadataFields.has(key))metadataFields.set(key,(node.getAttribute('content')||'').slice(0,500));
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
  }
  if (mode==='selection') {
    if (!input.text?.trim()) throw new Error('No selected text was shared.');
    content=doc.createElement('div');
    for (const line of input.text.split('\n')) { const p=doc.createElement('p');p.textContent=line;content.append(p); }
  }
  if (mode==='link') content=doc.createElement('div');
  const images=[];
  for (const img of content.querySelectorAll('img')) {
    const src=sourceURL(img.getAttribute('src'),url);
    if (src && input.images && images.length<6) {
      const token=`GREGLECLIPIMAGE${crypto.randomUUID().replaceAll('-','')}END`;
      images.push({url:src,alt:escapeMD(img.getAttribute('alt')||'Image'),token});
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
  const metadata=[`Source: [${escapeMD(new URL(url).hostname)}](<${url.replace(/[<>\s]/g,c=>encodeURIComponent(c))}>)`,
    author?`Author: ${escapeMD(author)}`:'',published?`Published: ${escapeMD(published)}`:'',`Imported: ${imported}`].filter(Boolean).join('  \n');
  const tags=[...new Set(String(input.tags??'WebClippings').split(/[,\s]+/).map(t=>t.replace(/^#+/,'').replace(/[^\p{L}\p{N}_/-]/gu,'')).filter(Boolean))].slice(0,20);
  const markdown=`# ${escapeMD(title).slice(0,500)}\n\n${metadata}\n\n${mode==='selection'?input.text.split('\n').map(line=>escapeMD(line)).join('\n'):td.turndown(content)}\n\n${tags.map(t=>'#'+t).join(' ')}\n`;
  return {markdown,images,title:String(title).slice(0,500),source:{url,title,author,published,imported,mode}};
}
export async function storeClip(db,clip,attachments,account) {
  const id=crypto.randomUUID();
  const note={id,path:`Webclip-${id}.md`,body:clip.markdown,updated:Date.now(),dirty:true,rev:1,titleBasedPath:true,...(account?{account}:{})};
  await db.transaction('rw',db.notes,db.attachments,async()=>{
    for (const attachment of attachments) await db.attachments.add({...attachment,dirty:true,...(account?{account}:{})});
    await db.notes.add(note);
  });
  return note;
}
