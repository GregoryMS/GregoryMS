import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {patchNotesTagIcons, solidTagIcons} from '../tag-icons.mjs';

test('sidebar defaults match nested tags without replacing saved icons', () => {
  const source = `function _S(n){const e=n.split("/")[0].toLowerCase();return "tag"}
    const Co={folder:{label:"Folder",paths:'<path d="M2 5h7l2 3h11v13H2Z"/>'}},wp="notes-tag-icons";
    function PP(n){return MS(n)||_S(n)};({PP,Co})`;
  const {PP, Co} = runInNewContext(patchNotesTagIcons(source), {MS: n => n === 'work' ? 'folder' : null});
  const tags = 'bookmarks books code daily database gregle health ideas iphone links linux math money nerd notes personal poems reading reading-archive science shopping starlog stickers storage tech travel tv victoria work writing'.split(' ');
  assert.equal(new Set(tags.map(tag => PP(tag + '/nested'))).size, 27);
  for (const tag of tags) {
    const icon = Co[PP(tag.toUpperCase() + '/nested')];
    assert.ok(icon.keywords.split(' ').includes(tag));
    assert.match(icon.paths, /<path /);
  }
  assert.equal(PP('work'), 'folder');
  assert.equal(PP('constructor'), 'tag');
  assert.equal(PP('unknown'), 'tag');
  assert.equal(Object.keys(solidTagIcons).length, 27);
});
