import {BlobReader, BlobWriter, ZipReader, ZipWriter} from '@zip.js/zip.js/lib/zip-core-custom.js';

export const archiveLimit = 256 * 1024 * 1024;
const entryLimit = 10_000;
const zipOptions = {useWebWorkers: false};
const sizeError = () => new Error('Choose a smaller set of TextBundles (up to 256 MiB and 10,000 files).');

export function safePath(path) {
  return typeof path === 'string' && !/^[a-z]:/i.test(path) &&
    path.split('/').every(part => part && part !== '.' && part !== '..' && !/[\\\x00-\x1f\x7f]/.test(part));
}

function checkPath(path) {
  if (!safePath(path)) throw new Error('A TextBundle contains an invalid file path.');
}

export function checkEntries(count, size) {
  if (size > archiveLimit || count > entryLimit) throw sizeError();
}

export async function readArchive(blob, consume) {
  checkEntries(1, blob.size);
  const reader = new ZipReader(new BlobReader(blob), {...zipOptions, strictness: 'strict'});
  try {
    const entries = new Map();
    let count = 0, total = 0;
    for await (const entry of reader.getEntriesGenerator()) {
      checkEntries(++count, total += entry.uncompressedSize);
      checkPath(entry.directory ? entry.filename.replace(/\/$/, '') : entry.filename);
      if (entry.directory || entry.filename.startsWith('__MACOSX/')) continue;
      if (entries.has(entry.filename) || entry.encrypted || entry.symlink)
        throw new Error('A TextBundle contains duplicate, encrypted or linked files.');
      entries.set(entry.filename, {
        size: entry.uncompressedSize,
        async blob() {
          let size = 0;
          const chunks = [];
          const sink = new WritableStream({
            write(chunk) {
              size += chunk.byteLength;
              if (size > entry.uncompressedSize) throw sizeError();
              chunks.push(chunk);
            }
          });
          await entry.getData(sink, {checkSignature: true, checkOverlappingEntry: true});
          if (size !== entry.uncompressedSize) throw new Error('A TextBundle file is incomplete.');
          return new Blob(chunks);
        }
      });
    }
    return await consume(entries);
  } finally {
    await reader.close();
  }
}

export function readFolder(files) {
  const entries = new Map();
  let total = 0;
  for (const file of files) {
    checkEntries(files.length, total += file.size);
    const path = file.webkitRelativePath;
    checkPath(path);
    if (entries.has(path)) throw new Error('A TextBundle contains duplicate files.');
    entries.set(path, {size: file.size, blob: async () => file});
  }
  return entries;
}

export async function writeArchive(write) {
  const zip = new ZipWriter(new BlobWriter('application/zip'), zipOptions);
  let count = 0, total = 0;
  const controller = new AbortController();
  try {
    await write(async (name, blob) => {
      checkPath(name);
      checkEntries(++count, total += blob.size);
      // Assets are often already compressed. Store the original bytes without re-encoding.
      await zip.add(name, new BlobReader(blob), {level: 0, signal: controller.signal});
    });
    const blob = await zip.close();
    checkEntries(count, blob.size);
    return blob;
  } catch (error) {
    controller.abort();
    throw error;
  }
}
