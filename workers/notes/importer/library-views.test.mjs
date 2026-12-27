import assert from 'node:assert/strict';
import {test} from 'node:test';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import {containsChecklist,libraryGroups,withUntagged,moveArchiveNote} from '../library-views.mjs';

test('Todo recognises completed, open, quoted and nested checkbox items but skips code samples', () => {
  for (const item of ['- [ ] open',' * [X] done','> 1. [x] done','+ [ ]','  - [x] nested'])
    assert.ok(containsChecklist(item),item);
  for (const item of ['plain [x]', '~~~md\n- [ ] ignored\n~~~', '```\n- [x] code\n```','[label](url)'])
    assert.equal(containsChecklist(item),false);
});

test('Today tracks edits between local midnights, excluding archives and the bin', () => {
  const day = new Date(2026,11,26).getTime();
  const note = {path:'Note.md',body:'- [ ] Task',created:day-500000,updated:day,pinned:true};
  const groups=libraryGroups([note,{...note,updated:day-1},{...note,updated:new Date(2026,11,27).getTime()},
    {...note,path:'Archive/Note.md'},{...note,deleted:true},{...note,deleted:true,moveTargetId:'id'}],day);
  assert.deepEqual(groups.today,[note]);
  assert.equal(groups.all.length,3);
  assert.equal(groups.todo.length,3);
  assert.equal(groups.pinned.length,3);
  assert.equal(groups.archive.length,1);
  assert.equal(groups.trash.length,1);
});

test('archive and immediate offline restore preserve the source revision and never overwrite another note', async t => {
  const db=new Dexie(crypto.randomUUID());
  db.version(1).stores({notes:'id,path'});
  t.after(()=>db.delete());
  const original={id:'1',path:'Work/A.md',body:'hello',rev:3,updated:1,etag:'"test"',dirty:false,pinned:true};
  await db.notes.add(original);
  const rewrite=n=>n.body;
  const archived=await moveArchiveNote(db,'1',rewrite,original.path);
  assert.equal(archived.path,'Archive/Work/A.md');
  assert.equal(archived.etag,undefined);
  assert.equal((await db.notes.get('1')).moveTargetId,archived.id);
  await db.notes.update(archived.id,{body:'edited',rev:2});
  const restored=await moveArchiveNote(db,archived.id,rewrite,archived.path);
  assert.equal(restored.body,'edited');
  assert.equal(restored.etag,original.etag);
  assert.equal(restored.path,original.path);
  assert.equal(restored.updated,1);
  assert.equal(restored.pinned,true);
  assert.equal(restored.moveTargetId,undefined);
  await db.notes.add({...original,id:'other',path:'ARCHIVE/work/a.md'});
  await assert.rejects(moveArchiveNote(db,'1',rewrite,original.path),/already in use/);
  assert.equal((await db.notes.get('1')).deleted,false);
});

test('library scrollbars hide independently after the last scroll', async t => {
  const {showLibraryScrollbar} = await import('../library-views.mjs');
  const {JSDOM} = await import('jsdom');
  const doc = new JSDOM('<nav></nav><main></main>').window.document;
  const [nav,list] = doc.body.children;
  t.mock.timers.enable({apis:['setTimeout']});
  showLibraryScrollbar({currentTarget:nav});
  showLibraryScrollbar({currentTarget:list});
  t.mock.timers.tick(500);
  showLibraryScrollbar({currentTarget:list});
  t.mock.timers.tick(300);
  assert.equal(nav.hasAttribute('data-scrolling'),false);
  assert.equal(list.hasAttribute('data-scrolling'),true);
  t.mock.timers.tick(500);
  assert.equal(list.hasAttribute('data-scrolling'),false);
});

test('Untagged follows the tag index and only includes active notes', () => {
  const notes = ['plain','nested','archived','deleted'].map(id=>({id,body:'# Heading',path:id+'.md'}));
  notes[2].path='Archive/Old.md';
  notes[3].deleted=true;
  const groups=libraryGroups(notes,0);
  const tags=new Map([['plain',[]],['nested',['work/project']]]);
  assert.deepEqual(withUntagged(groups,tags).untagged,[notes[0]]);
  tags.set('nested',[]);
  assert.deepEqual(withUntagged(groups,tags).untagged,notes.slice(0,2));
});
