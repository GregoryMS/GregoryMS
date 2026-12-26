import assert from 'node:assert/strict';
import {test} from 'node:test';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import MarkdownIt from 'markdown-it';
import {BlobWriter, ZipWriter, TextReader} from '@zip.js/zip.js/lib/zip-core-custom.js';
import {readArchive, writeArchive} from './archive.mjs';
import {exportTextBundles, importTextBundles, isBundleArchive, readAttachment} from './transfer.mjs';

const parser = new MarkdownIt({linkify: true});
const account = 'test:Notes';
const options = {parser, account, readAccount: () => account};
const add = (name, value, type) => new File([value], name, {type});
const bytes = (...items) => Uint8Array.from(items);
const png = bytes(137, 80, 78, 71, 13, 10, 26, 10, 32, 0, 255);
const pdf = bytes(37, 80, 68, 70, 45, 0, 255, 10);
const video = bytes(0, 1, 2, 3, 4);
const info = JSON.stringify({version: 2, type: 'net.daringfireball.markdown'});
const root = 'Example.textbundle/';
const body = [
  '# Notes', '',
  '![Picture](<assets/scans/Café (1).png> "Caption")',
  '[Report][report]', '',
  '[report]: assets/report.pdf#page=4', '',
  '![Web image](https://example.org/image.jpg)',
  '`![Literal](assets/report.pdf)`', '',
  '~~~md', '[Example](assets/report.pdf)', '~~~', ''
].join('\n');

async function dbFor(t) {
  const db = new Dexie(crypto.randomUUID());
  db.version(1).stores({notes: 'id,path,account', attachments: 'path,account'});
  await db.open();
  t.after(() => db.delete());
  return db;
}

async function makeBundle({name = 'Example.textpack', text = body, extra = false} = {}) {
  const blob = await writeArchive(async write => {
    await write(root + 'info.json', new Blob([info]));
    await write(root + 'text.markdown', new Blob([text]));
    await write(root + 'assets/scans/Café (1).png', new Blob([png]));
    await write(root + 'assets/report.pdf', new Blob([pdf]));
    if (extra) await write(root + 'assets/video.mov', new Blob([video]));
  });
  return new File([blob], name);
}

test('preserves bytes, names, nested paths, MIME and Markdown across import and export', async t => {
  const db = await dbFor(t);
  const [note] = await importTextBundles(db, [await makeBundle({extra: true})], options);
  const files = await db.attachments.toArray();
  assert.equal(note.path, 'Example.md');
  assert.equal(note.account, account);
  assert.equal(files.length, 3);
  assert.ok(files.every(file => file.dirty && file.account === account));
  assert.equal(files.find(file => file.name.endsWith('.png')).blob.type, 'image/png');
  assert.equal(files.find(file => file.name.endsWith('.pdf')).blob.type, 'application/pdf');
  assert.match(note.body, /\[report\]: attachments\/[a-f0-9-]+-report\.pdf#page=4/);
  assert.match(note.body, /\`!\[Literal\]\(assets\/report.pdf\)\`/);
  assert.match(note.body, /~~~md\n\[Example\]\(assets\/report.pdf\)\n~~~/);

  const exported = await exportTextBundles([note], {parser, loadAttachment: path => db.attachments.get(path)});
  assert.equal(exported.name, 'Example.textpack');
  await readArchive(exported.blob, async entries => {
    for (const [path, expected] of [
      ['scans/Café (1).png', png], ['report.pdf', pdf], ['video.mov', video]
    ]) {
      const file = await entries.get('assets/' + path).blob();
      assert.deepEqual(new Uint8Array(await file.arrayBuffer()), expected);
    }
    const markdown = await (await entries.get('text.markdown').blob()).text();
    assert.equal(markdown, body.replace('Café (1).png', 'Caf%C3%A9%20%281%29.png'));
  });

  const imported = await importTextBundles(db, [new File([exported.blob], exported.name)], options);
  assert.equal(imported[0].path, 'Example (2).md');
  assert.equal(await db.attachments.count(), 6);
  assert.notEqual(files[0].path, (await db.attachments.toArray())[5].path);
});

test('handles unescaped spaces in asset links without swallowing titles', async t => {
  const db = await dbFor(t);
  const text = '![Picture](assets/scans/Café (1).png "Caption")';
  const [note] = await importTextBundles(db, [await makeBundle({text})], options);
  assert.match(note.body, /attachments\/.*Caf%C3%A9%20%281%29.png "Caption"\)$/);
});

test('handles native deflate and directory selections', async t => {
  const db = await dbFor(t);
  const writer = new ZipWriter(new BlobWriter(), {useWebWorkers: false});
  await writer.add('info.json', new TextReader(info), {level: 6});
  await writer.add('text.md', new TextReader('# Compressed'), {level: 6});
  const compressed = new File([await writer.close()], 'Compressed.textpack');
  const [first] = await importTextBundles(db, [compressed], options);
  assert.equal(first.body, '# Compressed');

  const folder = [['info.json', info], ['text.md', '[Report](assets/report.pdf)'], ['assets/report.pdf', pdf]]
    .map(([path, value]) => Object.defineProperty(add(path.split('/').at(-1), value), 'webkitRelativePath', {
      value: 'Folder.textbundle/' + path
    }));
  const [second] = await importTextBundles(db, folder, options);
  assert.equal(second.path, 'Folder.md');
  assert.equal(await db.attachments.count(), 1);
});

test('exports colliding library note names with distinct folders and reimports their original paths', async t => {
  const db = await dbFor(t);
  const notes = [
    {path: 'Folder A/Example.md', body: '![Photo](../attachments/one.png)'},
    {path: 'Folder B/Example.md', body: '![Photo](../attachments/two.png)'}
  ];
  const library = await exportTextBundles(notes, {
    parser, library: true, loadAttachment: async path => ({
      name: 'same.png', blob: new Blob([path.endsWith('one.png') ? png : pdf], {type: 'image/png'})
    })
  });
  const imported = await importTextBundles(db, [new File([library.blob], library.name)], options);
  assert.deepEqual(imported.map(note => note.path), notes.map(note => note.path));
  assert.ok(imported.every(note => /^!\[Photo\]\(\.\.\/attachments\//.test(note.body)));
  assert.equal(await db.attachments.count(), 2);
});

test('rejects an incomplete selection atomically and reports missing attachments on export', async t => {
  const db = await dbFor(t);
  const bad = await makeBundle({text: '[File](assets/missing.zip)'});
  await assert.rejects(importTextBundles(db, [await makeBundle(), bad], options), /missing.zip/);
  assert.equal(await db.notes.count(), 0);
  assert.equal(await db.attachments.count(), 0);
  await assert.rejects(importTextBundles(db, [await makeBundle()], {
    ...options, readAccount: () => 'switched'
  }), /library changed/);
  assert.equal(await db.notes.count(), 0);
  await assert.rejects(exportTextBundles([{path: 'Test.md', body: '![File](attachments/missing.svg)'}], {
    parser, loadAttachment: async () => { throw new Error('Offline'); }
  }), /missing.svg/);
});

test('uses an on-device copy first and fetches an uncached attachment byte for byte', async t => {
  const db = await dbFor(t);
  const path = 'attachments/photo.png';
  let requests = 0;
  const dav = async key => {
    requests++;
    assert.equal(key, path);
    return new Response(png, {headers: {'Content-Type': 'image/png'}});
  };
  const remote = await readAttachment(db, path, {...options, dav});
  assert.deepEqual(new Uint8Array(await remote.blob.arrayBuffer()), png);
  assert.equal(remote.blob.type, 'image/png');
  await db.attachments.add({path, blob: new Blob([video]), dirty: true, account});
  const local = await readAttachment(db, path, {...options, dav});
  assert.deepEqual(new Uint8Array(await local.blob.arrayBuffer()), video);
  assert.equal(requests, 1);
});

test('recognises extracted packs, normalises Mac names and retains nested assets', async t => {
  const db = await dbFor(t);
  const archive = await writeArchive(async write => {
    await write('Export/Trip/info.json', new Blob([info]));
    await write('Export/Trip/text.mdown', new Blob(['[Photo](assets/Caf%C3%A9.PNG)']));
    await write('Export/Trip/assets/Cafe\u0301.png', new Blob([png]));
    await write('Export/Trip/assets/Extra.textbundle/info.json', new Blob([info]));
    await write('Export/Trip/assets/Extra.textbundle/text.md', new Blob(['asset']));
  });
  const file = add('Notes.ZIP', archive);
  assert.equal(await isBundleArchive(file), true);
  const notes = await importTextBundles(db, [file], options);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].path, 'Trip.md');
  assert.match(notes[0].body, /attachments\/.*-Cafe%CC%81.png/);
  assert.equal(await db.attachments.count(), 3);
  const plain = await writeArchive(write => write('Notes/one.md', new Blob(['hello'])));
  assert.equal(await isBundleArchive(add('plain.zip', plain)), false);
});

test('the general file picker routes bundles and keeps regular Markdown import working', async t => {
  const db = await dbFor(t);
  const {createTextBundleControls} = await import('./client.mjs');
  const {importFiles} = createTextBundleControls(null, null, {db, parser});
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {getItem: () => account}});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const pick = files => ({files, value: 'chosen'});
  const ordinary = pick([add('Hello.Markdown', 'Hello')]);
  let legacy;
  await importFiles(ordinary, files => { legacy = files; }, assert.fail, assert.fail, assert.fail, assert.fail);
  assert.equal(legacy[0].name, 'Hello.md');
  assert.equal(await legacy[0].text(), 'Hello');
  const input = pick([await makeBundle({name: 'Notes.zip'})]);
  let selected;
  await importFiles(input, assert.fail, async () => {}, notes => { selected = notes; }, () => {}, assert.fail);
  assert.equal(input.value, '');
  assert.equal(selected[0].path, 'Example.md');
  assert.equal(await db.attachments.count(), 2);
});

test('matches recording timestamps only when unambiguous and keeps audio bytes', async t => {
  const db = await dbFor(t);
  const file = (name, value) => Object.assign(add(name.split('/').at(-1), value),
    {webkitRelativePath: 'Audio.textbundle/' + name});
  const link = '[Memo](assets/Memo_2024-05-30_14:22:09.mp3)';
  const base = [file('info.json', info), file('text.md', link)];
  for (const sep of ['_', '-', '.', '：', '%3A', '/', ':']) {
    const name = 'Memo_2024-05-30_14:22:09.mp3'.replaceAll(':', sep);
    const [note] = await importTextBundles(db, [...base, file('assets/' + name, video)], options);
    assert.match(note.body, /\(attachments\//);
    const stored = await db.attachments.get(decodeURIComponent(note.body.slice(7, -1)));
    assert.deepEqual(new Uint8Array(await stored.blob.arrayBuffer()), video);
  }
  const ambiguous = [...base, file('assets/Memo_2024-05-30_14-22-09.mp3', video),
    file('assets/Memo_2024-05-30_14_22_09.mp3', pdf)];
  await assert.rejects(importTextBundles(db, ambiguous, options), /Missing TextBundle/);
});

test('allows explicit recovery with unresolved links and cancels without partial writes', async t => {
  const db = await dbFor(t);
  const text = '[Memo](assets/missing.mp3)';
  const files = [await makeBundle(), await makeBundle({text})];
  await assert.rejects(importTextBundles(db, files, {...options, confirmMissing: () => false}), /cancelled/);
  assert.equal(await db.notes.count(), 0);
  assert.equal(await db.attachments.count(), 0);
  const notes = await importTextBundles(db, files, {...options, confirmMissing: paths => {
    assert.deepEqual(paths, ['Example.md → assets/missing.mp3']);
    return true;
  }});
  assert.equal(notes[1].body, text);
  assert.equal(await db.attachments.count(), 4);
});
