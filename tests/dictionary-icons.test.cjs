const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const vm = require('node:vm')
const read = file => readFileSync(join(__dirname, '..', file))
const cached = new Set(vm.runInNewContext(read('dictionary-sw.js') + '\nfiles', {
  self: {addEventListener() {}}
}))

function checkPng(path, size) {
  const png = read(path)
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.equal(png.readUInt32BE(16), size)
  assert.equal(png.readUInt32BE(20), size)
  if (size >= 180) assert.equal(png[25], 2, 'launcher artwork must be opaque RGB')
}

for (const theme of ['clarendon', 'reading', 'burgundy', 'midnight']) {
  test(theme + ' supplies a complete offline icon set for the same app', () => {
    const dir = '/assets/dictionary-app/' + theme + '/'
    const manifest = JSON.parse(read(dir + 'app.webmanifest'))
    assert.equal(manifest.id, '/')
    assert.equal(manifest.scope, '/')
    assert.equal(manifest.start_url, '/?theme=' + theme)
    assert.deepEqual(manifest.icons.map(i => i.purpose), ['any', 'any', 'maskable'])
    for (const {src, sizes} of manifest.icons) {
      assert.ok(src.startsWith(dir))
      assert.ok(cached.has(src))
      checkPng(src, parseInt(sizes, 10))
    }
    for (const item of ['app.webmanifest','apple-touch-icon.png','icon.svg','favicon-16.png','favicon-32.png','favicon.ico']) {
      assert.ok(cached.has(dir + item), item)
    }
    checkPng(dir + 'apple-touch-icon.png', 180)
    for (const size of [16, 32]) checkPng(dir + 'favicon-' + size + '.png', size)
    const ico = read(dir + 'favicon.ico')
    assert.equal(ico.readUInt16LE(4), 3)
    assert.deepEqual([ico[6], ico[22], ico[38]], [16, 32, 48])
  })
}

test('reader scripts and styles are available offline', () => {
  const html = read('dictionary.html').toString()
  for (const [, path] of html.matchAll(/(?:href|src)="(\/assets\/(?:dictionary\.|reader\/)[^"]+)"/g)) {
    assert.ok(cached.has(path), path)
  }
})
