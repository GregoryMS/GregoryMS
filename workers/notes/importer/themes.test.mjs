import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {additionalThemes,extendThemes,themePicker} from '../themes.mjs';

test('new themes have unique names, complete colours and the right appearance', () => {
  assert.equal(new Set(additionalThemes.map(t=>t.id)).size,38);
  for (const [mode,count] of [['light',17],['dark',21]]) {
    const themes = additionalThemes.filter(t=>t.mode===mode);
    assert.equal(themes.length,count);
    for (const {colours} of themes) {
      for (const key of ['bg','panel','sidebar','heading','ink','link','accent','muted','soft','selected'])
        assert.match(colours[key],/^#[0-9a-f]{6}$/);
    }
  }
});

test('picker retains existing choices and filters single-mode themes', () => {
  const source = `(() => {
    const palette=(dark,p)=>({heading:p.heading || body,ink:p.ink});
    window.GregleNoteThemes = Object.freeze([{id:"gregle"}]);
  })();`;
  const window={};
  runInNewContext(extendThemes(source),{window});
  const X3=window.GregleNoteThemes;
  const picker = themePicker('({children:X3.map(i=>i.id)})');
  const list = t => runInNewContext(picker,{X3,t}).children;
  assert.ok(list('dark').includes('dark-graphite'));
  assert.ok(!list('dark').includes('gandalf'));
  assert.ok(list('light').includes('gandalf'));
  assert.ok(list('light').includes('gregle') && list('dark').includes('gregle'));
});
