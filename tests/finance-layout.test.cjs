const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {createServer} = require('node:http');
const {readFileSync,existsSync} = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const chrome = process.env.CHROME_BIN || '/usr/bin/google-chrome';

// Run the real UI in a same-origin frame at phone, tablet and desktop widths.
// The fixture deliberately blocks the remote feed so no prices or accounts are needed.
function inspectLayout() {
  const frame = document.querySelector('iframe');
  frame.onload = () => {
    const doc = frame.contentDocument;
    const byId = id => doc.getElementById(id);
    const failures = [];
    for (const width of [320,390,768,1024,1366]) {
      frame.width = width;
      for (const theme of ['light','dark']) {
        if (doc.documentElement.classList.contains('dark-mode') !== (theme==='dark')) byId('themeToggle').click();
        for (const view of ['markets','currencies','explore']) {
          byId(view+'Tab').click();
          const bounds = el => el.getBoundingClientRect();
          const check = (ok,name) => { if (!ok) failures.push([width,theme,view,name]); };
          check(bounds(byId(view)).width>0,'active panel');
          check(doc.documentElement.scrollWidth<=width,'page width');
          check(bounds(byId('symbolSearch')).width>150,'search');
          check(bounds(byId('calculatorToggle')).right<=width,'calculator');
          const saved = bounds(byId('favouritesRow')), panel = bounds(byId(view));
          check(width>850 ? saved.left>=panel.right :
            (saved.bottom<=panel.top || saved.top>=panel.bottom),'favourites');
          const select=(id,label)=>[...byId(id).children].find(b=>b.textContent===label).click();
          if (view==='markets') {
            check(bounds(byId('clocks')).height>0,'market clocks');
            select('marketFilters','Europe');
            select('europeFilters','Nordics');
            check(bounds(byId('europeClocks')).height>0,'regional clocks');
            check(doc.documentElement.scrollWidth<=width,'Nordic layout');
            check(bounds(byId('europeFilters').lastElementChild).right<=width,'regional buttons');
            select('marketFilters','Indices');
          }
          if (view==='currencies') {
            select('rateFilters','Europe');
            check(bounds(byId('quoteCurrency')).right<=width,'currency pair');
            check(doc.documentElement.scrollWidth<=width,'European rates');
          }
        }
      }
    }
    document.querySelector('output').textContent = failures.length ? JSON.stringify(failures) : 'passed';
  };
  frame.src = '/finance.html';
}

test('Finance fits mobile and desktop in both themes', {skip: !existsSync(chrome) && 'Chrome not installed'}, async t=>{
  const fixture = '<!doctype html><output>pending</output><iframe height="844"></iframe><script>('+inspectLayout+')()</script>';
  const types = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.woff':'font/woff','.svg':'image/svg+xml'};
  const server = createServer((req,res)=>{
    const file = new URL(req.url,'http://localhost').pathname;
    if(file==='/') return res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);
    if(file!=='/finance.html' && !/^\/assets\/(?:fonts\/)?[\w.-]+$/.test(file)) return res.writeHead(404).end();
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'");
    res.setHeader('Content-Type',(types[path.extname(file)] || 'application/octet-stream')+'; charset=utf-8');
    try { res.end(readFileSync(path.join(root,file))); } catch { res.writeHead(404).end(); }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const {stdout} = await promisify(execFile)(chrome,[
    '--headless','--disable-gpu','--disable-background-networking','--dump-dom',
    'http://127.0.0.1:'+server.address().port+'/'
  ],{timeout:30000});
  assert.equal(stdout.match(/<output>(.*?)<\/output>/)?.[1],'passed');
});
