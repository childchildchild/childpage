import assert from 'node:assert/strict';
import test from 'node:test';
import {publicBuildChanged} from './public-build.mjs';

const content = items => ({version:1,items});
const live = {id:'live',type:'article',status:'published',title:'Live',slug:'live',body:'Public text'};

test('draft, trash and future schedule edits do not rebuild public pages', () => {
  for (const status of ['draft','trashed','scheduled']) {
    const privateItem = {id:'private',type:'article',status,title:'Private',slug:'private'};
    assert.equal(publicBuildChanged(content([live,privateItem]),content([live,{...privateItem,title:'Changed'}])),false);
    assert.equal(publicBuildChanged(content([live,privateItem]),content([live])),false);
  }
  assert.equal(publicBuildChanged(content([live]),content([{...live,updatedAt:'2030-01-01T10:00:00Z'}])),false);
});

test('publishing, unpublishing, editing and ordering published material require a build', () => {
  const other = {...live,id:'other',title:'Other',slug:'other'};
  assert.equal(publicBuildChanged(content([{...live,status:'draft'}]),content([live])),true);
  assert.equal(publicBuildChanged(content([live]),content([{...live,status:'draft'}])),true);
  assert.equal(publicBuildChanged(content([live]),content([{...live,body:'Changed'}])),true);
  assert.equal(publicBuildChanged(content([live,other]),content([other,live])),true);
  for (const type of ['story','video','cartoon','playlist','game']) {
    assert.equal(publicBuildChanged(content([{...live,type}]),content([{...live,type,title:'Changed'}])),true);
  }
});

test('a private slug reservation that changes a public URL still triggers a build', () => {
  const unsaved = {...live,slug:''};
  assert.equal(publicBuildChanged(content([unsaved]),content([{id:'reserved',status:'draft',title:'Draft',slug:'live'},unsaved])),true);
});
