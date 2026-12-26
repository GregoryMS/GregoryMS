import assert from 'node:assert/strict';
import {test} from 'node:test';
import {needsLightEditor, indexNoteTags} from '../performance.mjs';

test('selects a lightweight initial editor for large or dense Markdown', () => {
  assert.equal(needsLightEditor('# Ordinary\n\nA note with a [link](file) and an image ![](pic.png)'), false);
  for (const body of [
    'a'.repeat(15000), 'x\n'.repeat(1200), '![photo](pic.png) '.repeat(32),
    '| a | b | c |\n'.repeat(250), 'word '.repeat(15000), '<img src="x">'.repeat(40)
  ]) assert.equal(needsLightEditor(body), true);
});

test('tag index skips plain text, reuses unchanged notes and drops old bodies', () => {
  const cache = new Map();
  let parses = 0;
  const parse = body => { parses++; return [body.slice(1)]; };
  const a = {id: 'one', body: '# Title\nPlain text'};
  const b = {id: 'two', body: '#first'};
  assert.deepEqual(indexNoteTags([a,b], cache, parse).get('two'), ['first']);
  indexNoteTags([{...b}, {...a}], cache, parse);
  assert.equal(parses, 1);
  for (let i = 0; i < 100; i++) indexNoteTags([{...b, body: '#edit' + i}], cache, parse);
  assert.equal(cache.size, 1);
  assert.deepEqual(cache.get('two').tags, ['edit99']);
  indexNoteTags([{...b, deleted: true}], cache, parse);
  assert.equal(cache.size, 0);
});
