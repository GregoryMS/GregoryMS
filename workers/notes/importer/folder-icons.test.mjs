import assert from 'node:assert/strict';
import {test} from 'node:test';
import {folderStyle} from '../folder-icons.mjs';

test('folder styles use full paths, preserve independent choices, and reset without editing tags',()=>{
  const values=new Map([['notes-tag-icons','{"Books":"idea"}']]);
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const style=(path,changes)=>folderStyle(path,{book:{},idea:{}},storage,changes);
  style('Books',{icon:'book'});
  style('Books',{colour:'#4087e5'});
  style('Private/Books',{icon:'idea',colour:'#db5994'});
  assert.deepEqual(style('Books'),{icon:'book',colour:'#4087e5'});
  assert.deepEqual(style('Private/Books'),{icon:'idea',colour:'#db5994'});
  assert.deepEqual(style('Books',{icon:null}),{icon:null,colour:'#4087e5'});
  style('Books',{colour:null});
  assert.ok(!values.has('notes-folder-style:Books'));
  assert.equal(values.get('notes-tag-icons'),'{"Books":"idea"}');
  assert.deepEqual(style('Test',{icon:'constructor',colour:'url(x)'}),{icon:null,colour:null});
});
