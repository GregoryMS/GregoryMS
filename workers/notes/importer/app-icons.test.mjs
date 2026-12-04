import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker.mjs';
import {appIconFiles, appIconOptions, appIconSizes} from '../app-icon-options.mjs';
import {patchAppIconBundle, patchAppIconPrecache} from '../app-icons.mjs';

const host = 'https://notes.gregle.uk';
const originalFiles = appIconFiles('original');
const shell = `<!doctype html><head>${Object.values(originalFiles).map(path => `<link href="${path}">`).join('')}
<link rel="manifest" href="/manifest.webmanifest"></head><body><div id="root"></div></body>`;
const originalManifest = {name: 'Gregle Notes', start_url: '/', scope: '/', display: 'standalone', icons: [
  {src: originalFiles.png192, sizes: '192x192', type: 'image/png'}
]};
const env = {ASSETS: {fetch(request) {
  const {pathname} = new URL(request.url);
  if (pathname === '/') return new Response(shell, {headers: {'Content-Type': 'text/html'}});
  if (pathname === '/manifest.webmanifest') return Response.json(originalManifest);
  return new Response(null, {status: 404});
}}};
const fetchNotes = (path, method) => worker.fetch(new Request(host + path, {method}), env);

test('each install URL serves icon metadata before JavaScript and keeps the app identity', async () => {
  const original = await fetchNotes('/');
  assert.equal(await original.text(), shell);
  assert.deepEqual(await (await fetchNotes('/manifest.webmanifest')).json(), originalManifest);
  for (const icon of Object.keys(appIconOptions)) {
    const path = '/app-icon/' + icon;
    const {svg, png180, png192, png512} = appIconFiles(icon);
    const page = await fetchNotes(path);
    assert.match(page.headers.get('Content-Security-Policy'), /frame-ancestors https:\/\/cloud\.gregle\.uk/);
    const html = await page.text();
    for (const href of [svg, png180, path + '/manifest.webmanifest']) assert.ok(html.includes(`href="${href}"`));
    const manifest = await (await fetchNotes(path + '/manifest.webmanifest')).json();
    assert.equal(manifest.id, '/');
    assert.equal(manifest.start_url, path);
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual(manifest.icons.map(item => item.src), icon === 'original' ? [png192] : [png192, png512]);
  }
});

test('all new icons return SVGs and correctly sized PNGs, with HEAD support', async () => {
  for (const icon of Object.keys(appIconOptions).filter(key => key !== 'original')) {
    const files = appIconFiles(icon);
    const svg = await fetchNotes(files.svg);
    assert.equal(svg.headers.get('Content-Type'), 'image/svg+xml');
    assert.match(await svg.text(), /<svg /);
    for (const size of appIconSizes) {
      const response = await fetchNotes(files['png' + size]);
      assert.equal(response.headers.get('Content-Type'), 'image/png');
      const image = new DataView(await response.arrayBuffer());
      assert.equal(image.getUint32(0), 0x89504e47);
      assert.equal(image.getUint32(16), size);
      assert.equal(image.getUint32(20), size);
    }
  }
  const head = await fetchNotes(appIconFiles('coral-red').png180, 'HEAD');
  assert.equal(head.headers.get('Content-Type'), 'image/png');
  assert.equal(await head.text(), '');
  assert.equal((await fetchNotes('/app-icon/constructor')).status, 404);
  assert.equal((await fetchNotes('/app-icon/coral-red/180.png/extra')).status, 404);
});

test('the app patch installs the picker and precaches its routes and dependencies', () => {
  const bundle = '/assets/main.js';
  const styles = '/assets/styles.css';
  const input = 'function sq({initialSection:n}){} M.jsx("img",{src:"/notes-icon.svg",width:"44",height:"44",alt:""}) M.jsx(nq,{})]}),sync:';
  const patched = patchAppIconBundle(input);
  assert.match(patched, /import {createNotesIconComponents} from "\/app-icon\/client\.js"/);
  assert.match(patched, /M.jsx\(NotesBrandIcon,{}/);
  assert.match(patched, /M.jsx\(NotesIconSetting,{}/);

  const precache = patchAppIconPrecache('{url:"assets/main.js",revision:"old"},{url:"assets/styles.css",revision:"old"}', bundle, styles);
  assert.match(precache, /assets\/main\.js",revision:"notes-app-icons-v\d+-/);
  assert.match(precache, /assets\/styles\.css",revision:"notes-app-icons-v\d+-/);
  for (const key of Object.keys(appIconOptions)) {
    assert.ok(precache.includes(`"app-icon/${key}"`));
    assert.ok(precache.includes(`"app-icon/${key}/manifest.webmanifest"`));
    if (key !== 'original') for (const file of Object.values(appIconFiles(key))) {
      assert.ok(precache.includes(JSON.stringify(file.slice(1))));
    }
  }
});
