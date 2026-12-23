const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {gunzipSync} = require('node:zlib')
const catalog = require('../assets/lexicon/catalog.json')

// Read the same block layout used by the offline reader, checking each
// volume boundary without having to decompress the entire dictionary.
function senses(id, word) {
  const meta = catalog[id]
  let bytes = 0, previous, match
  for (let i = 0; i < meta.parts; i++) {
    const data = readFileSync(join(__dirname, '../assets/lexicon', id + i + '.bin'))
    bytes += data.length
    let offset = data.indexOf(10) + 1
    for (const [key, length] of JSON.parse(data.subarray(0, offset))) {
      if (previous !== undefined) assert.ok(previous < key, id + ' out of order at ' + key)
      previous = key
      if (key <= word) match = data.subarray(offset, offset + length)
      offset += length
    }
    assert.equal(offset, data.length)
  }
  assert.equal(bytes, meta.bytes)
  const entry = JSON.parse(gunzipSync(match)).find(([key]) => key === word)
  assert.ok(entry, id + ' missing ' + word)
  return entry[1].flatMap(row => row[2].map(sense => sense[0])).join(' ')
}

for (const [id, group, word, gloss] of [
  ['deDE', 'de', 'haus', /Gebäude/],
  ['frFR', 'fr', 'maison', /Bâtiment/],
  ['nbNO', 'no', 'hus', /tilholdssted/],
  ['nnNO', 'no', 'hus', /tilhaldsstad/]
]) {
  test(id + ' has local definitions alongside English glosses', () => {
    assert.equal(catalog[id].lang, group)
    assert.match(senses(id, word), gloss)
    assert.match(senses(group, word), /\bhouse\b/)
  })
}
