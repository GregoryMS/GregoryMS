import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import worker from '../worker.mjs';
import {spellingRange, markdownSpellingTarget, spellingLookup} from '../spelling/menu.mjs';
import {spellingRevision} from '../generated/spelling-source.mjs';

test('spelling ranges preserve offsets, punctuation, and apostrophes', () => {
  assert.deepEqual(spellingRange('🖊 “speling!”', 6, 20), {word:'speling',from:24,to:31});
  assert.deepEqual(spellingRange('it’s fine', 4), {word:'it’s',from:0,to:4});
  for (const text of ['https://speling.com', 'speling@example.com','#speling','speling_01','💬  ', 'a'.repeat(40)])
    assert.equal(spellingRange(text, 3), undefined);
});

test('a correction replaces just the clicked word and ignores stale documents', () => {
  const doc = {lineAt: () => ({text:'a **speling** error', from:5})};
  const calls = [];
  const view = {state:{doc}, dispatch:change => calls.push(change)};
  const target = markdownSpellingTarget(view, 10);
  target.replace('spelling');
  assert.deepEqual(calls[0].changes, {from:9,to:16,insert:'spelling'});
  assert.equal(calls[0].userEvent,'input.replace');
  view.state.doc = {};
  target.replace('other');
  assert.equal(calls.length, 1);
});

test('disabling spelling stops the local worker and discards obsolete lookups', t => {
  let checker;
  const received = [];
  class Worker {
    constructor() { checker = this; }
    postMessage(message) { this.last = message; }
    terminate() { this.stopped = true; }
  }
  const original = globalThis.Worker;
  globalThis.Worker = Worker;
  t.after(() => { if (original) globalThis.Worker = original; else delete globalThis.Worker; });
  const lookup = spellingLookup();
  lookup.lookup('teh', value => received.push(value));
  const stale = checker.last;
  lookup.lookup('testt', value => received.push(value));
  checker.onmessage({data:{...stale, suggestions:['the']}});
  checker.onmessage({data:{...checker.last, suggestions:['test']}});
  assert.deepEqual(received,[['test']]);
  lookup.stop();
  assert.equal(checker.stopped, true);
});

test('offline worker serves British suggestions with no network or note data', async () => {
  const url = 'https://notes.gregle.uk/spelling-en-gb.js';
  const response = await worker.fetch(new Request(url), {});
  assert.match(response.headers.get('content-type'), /javascript/);
  let reply;
  const self = {postMessage: message => {reply = message;}};
  vm.runInNewContext(await response.text(), {self}, {timeout:5000});
  for (const [word, first] of [['teh','the'],['Speling','Spelling'],['recieve','receive'],
      ['color','colour'],['colur','colour'],['colour',undefined],['Gregle',undefined],['organisation',undefined]]) {
    self.onmessage({data:{id:1,word}});
    assert.equal(reply.id,1);
    assert.equal(reply.suggestions[0], first);
    assert.ok(reply.suggestions.length <= 3);
  }
  const sw = await worker.fetch(new Request('https://notes.gregle.uk/sw.js'), {
    ASSETS:{fetch:async () => new Response(String.raw`denylist:[/^\/api\//] {url:"assets/index-DhCJPDTI.js",revision:null},{url:"assets/RichEditor-B0XbVvDo.js",revision:null}`)}
  });
  const code = await sw.text();
  assert.ok(code.includes('{url:"spelling-en-gb.js",revision:"'+spellingRevision+'"}'));
  assert.equal(code.split('notes-spelling-menu-v2').length, 3);
});
