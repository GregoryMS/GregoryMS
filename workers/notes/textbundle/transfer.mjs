import {getMimeType} from '@zip.js/zip.js/mime-types';
import {checkEntries, readArchive, readFolder, safePath, writeArchive} from './archive.mjs';
import {mapMarkdownDestinations} from './markdown.mjs';

const identifier = 'uk.gregle.notes';
const markdownType = 'net.daringfireball.markdown';
const markdownFile = /^text\.[^/]+$/i;
const origin = 'https://notes.invalid';
const uuidPrefix = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}-/i;
const filename = path => path.split('/').at(-1);
const encodePath = path => path.split('/').map(encodeURIComponent).join('/').replace(/\(/g, '%28').replace(/\)/g, '%29');
const utf8 = new TextDecoder('utf-8', {fatal: true});

function resolvePath(link, base, directory) {
  if (!link || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(link)) return;
  try {
    const url = new URL(link, origin + '/' + encodePath(base));
    const path = decodeURIComponent(url.pathname.slice(1));
    if (url.origin === origin && path.startsWith(directory) && safePath(path)) return path;
  } catch {
    // Leave undecodable and external links alone.
  }
}

function mapAssetLinks(body, parser, base, directory, resolve) {
  return mapMarkdownDestinations(body, parser, raw => {
    const path = resolvePath(parser.utils.unescapeAll(raw), base, directory);
    if (!path) return raw;
    const replacement = resolve(path);
    return replacement ? replacement + (raw.match(/[?#].*$/)?.[0] ?? '') : raw;
  }, directory === 'assets/');
}

function validNotePath(path) {
  return safePath(path) && /\.md$/i.test(path) && !path.startsWith('attachments/');
}

function mime(value) {
  return typeof value === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(value) ? value : '';
}

async function readText(entry, limit) {
  if (entry.size > limit) throw new Error('The TextBundle Markdown or metadata file is too large.');
  return utf8.decode(await (await entry.blob()).arrayBuffer());
}

// Some export tools replace colons in a recording timestamp. Only fold
// separators inside a clock value, never arbitrary punctuation in a title.
function recordingKey(key) {
  return key.replace(/(^|[^0-9])(\d{2})(?:%3a|[:：꞉∶_./-])(\d{2})(?:%3a|[:：꞉∶_./-])(\d{2})(?=\.[a-z0-9]+$)/,
    '$1$2:$3:$4');
}

async function readBundle(files, fallback, parser, reserve, missing) {
  const info = files.get('info.json');
  const markdown = [...files.keys()].filter(name => markdownFile.test(name));
  if (!info || markdown.length !== 1) throw new Error('Each TextBundle needs info.json and a Markdown text file.');
  const text = files.get(markdown[0]);
  reserve(info.size);
  reserve(text.size);
  const metadata = JSON.parse(await readText(info, 1024 * 1024));
  if (![1, 2].includes(metadata?.version) || (metadata.type && metadata.type !== markdownType))
    throw new Error('Choose a version 1 or 2 Markdown TextBundle.');
  const body = await readText(text, 8 * 1024 * 1024);
  const gregle = metadata[identifier]?.version === 1 ? metadata[identifier] : {};
  const path = validNotePath(gregle.path) ? gregle.path :
    (safePath(fallback) ? filename(fallback) : 'Imported note').replace(/\.(?:textbundle|textpack|zip)$/i, '') + '.md';
  const assets = new Map();
  const aliases = new Map();
  const recordings = new Map();
  for (const [bundlePath, entry] of files) {
    if (!bundlePath.startsWith('assets/')) continue;
    if (entry.size > 21 * 1024 * 1024)
      throw new Error('“' + filename(bundlePath) + '” exceeds the 21 MiB Nextcloud upload limit.');
    reserve(entry.size);
    const key = bundlePath.normalize('NFC').toLowerCase();
    aliases.set(key, aliases.has(key) ? null : bundlePath);
    const clock = recordingKey(key);
    recordings.set(clock, recordings.has(clock) ? null : bundlePath);
    const details = Object.hasOwn(gregle.assets ?? {}, bundlePath) ? gregle.assets[bundlePath] : {};
    const name = filename(bundlePath);
    const original = await entry.blob();
    const type = mime(details?.type) || mime(original.type) || getMimeType(name);
    const blob = original.slice(0, original.size, type);
    const storageName = new TextEncoder().encode(name).length <= 210 ? name : Array.from(name).slice(-50).join('');
    assets.set(bundlePath, {
      path: 'attachments/' + crypto.randomUUID() + '-' + storageName,
      name, blob, bundlePath, dirty: true
    });
  }
  const linked = new Set();
  const root = '../'.repeat(path.split('/').length - 1);
  const rewritten = mapAssetLinks(body, parser, markdown[0], 'assets/', asset => {
    const key = asset.normalize('NFC').toLowerCase();
    const file = assets.get(asset) ?? assets.get(aliases.get(key)) ?? assets.get(recordings.get(recordingKey(key)));
    if (!file) {
      missing.add(path + ' → ' + asset);
      return;
    }
    linked.add(file.path);
    return root + encodePath(file.path);
  });
  return {
    path, body: rewritten, files: [...assets.values()],
    unlinked: [...assets.values()].filter(file => !linked.has(file.path)).map(file => file.path),
    updated: Number.isFinite(gregle.updated) && gregle.updated > 0 ? gregle.updated : Date.now()
  };
}

// Treat folders containing info.json and text.* as packages even after
// extraction tools remove the extension. Never open a package inside assets.
function bundleRoots(entries) {
  const candidates = new Set();
  for (const path of entries.keys()) {
    const named = /^(.*?\.textbundle)\//i.exec(path);
    if (named) candidates.add(named[1] + '/');
    if (markdownFile.test(filename(path))) {
      const prefix = path.slice(0, -filename(path).length);
      if (entries.has(prefix + 'info.json')) candidates.add(prefix);
    }
  }
  return candidates;
}

export async function isBundleArchive(file) {
  if (/\.(textpack|textbundle)$/i.test(file.name)) return true;
  if (!/\.zip$/i.test(file.name)) return false;
  return readArchive(file, entries => bundleRoots(entries).size > 0 ||
    [...entries.keys()].some(path => /\.textpack$/i.test(path)));
}

export async function importTextBundles(db, input, {parser, account, readAccount, confirmMissing}) {
  const missing = new Set();
  const bundles = [];
  let count = 0, total = 0;
  const reserve = size => checkEntries(++count, total += size);
  async function parse(entries, fallback, allowPacks) {
    const roots = new Map();
    const packs = [];
    const candidates = bundleRoots(entries);
    for (const [path, entry] of entries) {
      let prefix = '';
      for (const part of path.split('/').slice(0, -1)) {
        if (candidates.has(prefix)) break;
        prefix += part + '/';
      }
      if (!candidates.has(prefix)) {
        if (allowPacks && /\.textpack$/i.test(path)) packs.push([path, entry]);
        else if (/\.(md|markdown)$/i.test(path))
          throw new Error('Import loose Markdown files separately from TextBundles.');
        continue;
      }
      const root = prefix.slice(0, -1);
      if (!roots.has(root)) roots.set(root, new Map());
      roots.get(root).set(path.slice(prefix.length), entry);
    }
    if (!roots.size && !packs.length) throw new Error('No TextBundles were found in “' + fallback + '”.');
    for (const [root, entries] of roots)
      bundles.push(await readBundle(entries, root || fallback, parser, reserve, missing));
    for (const [path, entry] of packs) {
      reserve(entry.size);
      await readArchive(await entry.blob(), nested => parse(nested, filename(path), false));
    }
  }

  if (input[0]?.webkitRelativePath) {
    await parse(readFolder(input), 'selected folder', true);
  } else {
    for (const file of input) {
      if (!/\.(?:textpack|textbundle|zip)$/i.test(file.name))
        throw new Error('Choose a .textpack file, a TextBundle ZIP or a TextBundle folder.');
      await readArchive(file, entries => parse(entries, file.name, true));
    }
  }
  if (!bundles.length) return [];
  if (missing.size) {
    if (!confirmMissing) throw new Error('Missing TextBundle attachment “' + [...missing][0] + '”.');
    if (!await confirmMissing([...missing])) throw new Error('Import cancelled. No notes were added.');
  }
  return db.transaction('rw', db.notes, db.attachments, async () => {
    if (account !== readAccount()) throw new Error('The connected library changed. Try importing again.');
    const occupied = new Set((await db.notes.toArray()).map(note => note.path.normalize('NFC').toLowerCase()));
    const notes = [];
    for (const bundle of bundles) {
      let path = bundle.path;
      for (let number = 2; occupied.has(path.normalize('NFC').toLowerCase()); number++) {
        path = bundle.path.slice(0, -3) + ' (' + number + ').md';
      }
      occupied.add(path.normalize('NFC').toLowerCase());
      const record = account ? {account} : {};
      const note = {
        id: crypto.randomUUID(), path, body: bundle.body, updated: bundle.updated, dirty: true, rev: 1,
        titleBasedPath: false, ...record
      };
      if (bundle.unlinked.length) note.textBundleAssets = bundle.unlinked;
      await db.attachments.bulkAdd(bundle.files.map(file => ({...file, ...record})));
      await db.notes.add(note);
      notes.push(note);
    }
    return notes;
  });
}

export async function readAttachment(db, path, {account, readAccount, dav}) {
  const file = await db.attachments.get(path);
  if (file?.blob && (!file.account || file.account === account)) return file;
  if (account !== readAccount()) throw new Error('The connected library changed. Try exporting again.');
  const response = await dav(path);
  if (account !== readAccount()) throw new Error('The connected library changed. Try exporting again.');
  if (!response.ok) throw new Error('Attachment unavailable.');
  const reader = response.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    try {
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        size += value.byteLength;
        checkEntries(1, size);
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  return {blob: new Blob(chunks, {type: response.headers.get('Content-Type') ?? ''})};
}

export async function exportTextBundles(notes, {parser, loadAttachment, library = false}) {
  const roots = new Set();
  const blob = await writeArchive(async add => {
    for (const note of notes) {
      const flat = !library && notes.length === 1;
      const title = filename(note.path).replace(/\.md$/i, '') || 'Untitled note';
      let root = title + '.textbundle';
      for (let number = 2; roots.has(root.normalize('NFC').toLowerCase()); number++)
        root = title + ' (' + number + ').textbundle';
      roots.add(root.normalize('NFC').toLowerCase());
      const prefix = flat ? '' : root + '/';
      const paths = new Map();
      mapAssetLinks(note.body, parser, note.path, 'attachments/', path => { paths.set(path, ''); });
      for (const path of note.textBundleAssets ?? []) {
        if (safePath(path) && path.startsWith('attachments/')) paths.set(path, '');
      }
      const used = new Set();
      const assets = Object.create(null);
      for (const path of paths.keys()) {
        let file;
        try {
          file = await loadAttachment(path);
        } catch (error) {
          throw new Error('Could not export “' + title + '”. Attachment “' +
            filename(path).replace(uuidPrefix, '') + '” is unavailable. Sync with Nextcloud and try again.', {cause: error});
        }
        const name = safePath(file.name) ? filename(file.name) : filename(path).replace(uuidPrefix, '');
        const preferred = safePath(file.bundlePath) && file.bundlePath.startsWith('assets/') ?
          file.bundlePath : 'assets/' + name;
        let asset = preferred;
        for (let number = 2; used.has(asset.normalize('NFC').toLowerCase()); number++)
          asset = 'assets/' + number + '/' + name;
        used.add(asset.normalize('NFC').toLowerCase());
        await add(prefix + asset, file.blob);
        paths.set(path, encodePath(asset));
        assets[asset] = {type: mime(file.blob.type) || getMimeType(name)};
      }
      const body = mapAssetLinks(note.body, parser, note.path, 'attachments/', path => paths.get(path));
      const info = {
        version: 2, type: markdownType, creatorIdentifier: identifier, creatorURL: 'https://notes.gregle.uk',
        [identifier]: {version: 1, path: note.path, updated: note.updated, assets}
      };
      await add(prefix + 'info.json', new Blob([JSON.stringify(info, null, 2)]));
      await add(prefix + 'text.markdown', new Blob([body]));
    }
  });
  return {
    blob,
    name: library ? 'Gregle Notes TextBundles.zip' : filename(notes[0].path).replace(/\.md$/i, '') + '.textpack'
  };
}
