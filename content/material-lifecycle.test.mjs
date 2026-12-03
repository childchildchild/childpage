import assert from 'node:assert/strict';
import test from 'node:test';
import {applySchedule, updateRevisions} from './material-lifecycle.mjs';
import {bulkMaterials, duplicateMaterial, scheduleDate, scheduleInput} from '../dist/admin/material-actions.js';

test('publishes due materials, expires stories and keeps future schedules private', () => {
  const now = new Date('2030-01-01T12:00:00Z');
  const content = {version:1,items:[
    {id:'due',status:'scheduled',scheduledAt:'2030-01-01T11:00:00Z'},
    {id:'future',status:'scheduled',scheduledAt:'2030-01-02T11:00:00Z'},
    {id:'expired',type:'story',status:'published',unpublishAt:'2030-01-01T12:00:00Z'},
    {id:'missed',type:'story',status:'scheduled',scheduledAt:'2030-01-01T10:00:00Z',unpublishAt:'2030-01-01T11:00:00Z'},
    {id:'trash',type:'story',status:'trashed',unpublishAt:'2030-01-01T10:00:00Z'},
    {id:'legacy',status:'planned',body:'Keep'},
  ]};
  const result = applySchedule(content, now);
  assert.deepEqual(result.items.map(item => item.status), ['published','scheduled','draft','draft','trashed','draft']);
  assert.equal(result.items[0].publishedAt, '2030-01-01T11:00:00Z');
  assert.equal(content.items[0].status, 'scheduled');
  assert.equal(applySchedule(result, now), result);
});

test('retains the three most recent previous versions and prunes permanently deleted items', () => {
  let content = {version:1,items:[{id:'one',title:'v0',updatedAt:'2030-01-01T00:00:00Z'}]};
  let history = {};
  for (let i=1;i<=5;i++) {
    const updated = {...content,items:[{...content.items[0],title:`v${i}`}]};
    history = updateRevisions(content, updated, history);
    content = updated;
  }
  assert.deepEqual(history.one.map(revision=>revision.item.title), ['v4','v3','v2']);
  assert.deepEqual(updateRevisions(content, content, history), history);
  assert.deepEqual(updateRevisions(content, {version:1,items:[]}, history), {});
});

test('bulk actions affect only selected materials and retain recoverable trash metadata', () => {
  const content = {version:1,items:[{id:'one',status:'published',tags:['old']},{id:'two',status:'scheduled',scheduledAt:'2030-01-01T10:00:00Z'},{id:'three',status:'draft'},{id:'four',status:'trashed'}]};
  const unpublished = bulkMaterials(content, ['one','two'], 'unpublish');
  assert.deepEqual(unpublished.items.map(item=>item.status), ['draft','draft','draft','trashed']);
  assert.equal(unpublished.items[1].scheduledAt, '');
  const trashed = bulkMaterials(content, ['one','two'], 'trash');
  assert.equal(trashed.items[1].previousStatus, 'scheduled');
  assert.ok(trashed.items[0].deletedAt);
  const published = bulkMaterials(content, ['two','three','four'], 'publish', '2030-01-03T10:00:00Z');
  assert.deepEqual(published.items.map(item=>item.status), ['published','scheduled','published','trashed']);
  assert.equal(published.items[2].publishedAt, '2030-01-03T10:00:00Z');
  assert.equal(published.items[2].scheduledAt, '');
  assert.equal(content.items[0].status, 'published');
  assert.deepEqual(content.items[0].tags, ['old']);
});

test('copies are independent drafts with new identity and no publication schedule', () => {
  const source = {id:'one',slug:'one',type:'article',status:'published',publishedAt:'2030-01-01',scheduledAt:'2030-01-02',unpublishAt:'2030-01-03',bodyBlocks:[{type:'paragraph',runs:[{text:'Original'}]}]};
  const copy = duplicateMaterial(source, 'two');
  assert.equal(copy.id, 'two');
  assert.equal(copy.status, 'draft');
  assert.equal(copy.slug, '');
  assert.equal(copy.publishedAt, '');
  assert.equal(copy.scheduledAt, '');
  copy.bodyBlocks[0].runs[0].text = 'Changed';
  assert.equal(source.bodyBlocks[0].runs[0].text, 'Original');
  assert.throws(()=>duplicateMaterial({type:'game'},'copy'));
});

test('Moscow schedule fields round-trip independently of the browser timezone', () => {
  assert.equal(scheduleInput('2030-01-01T22:30:00Z'), '2030-01-02T01:30');
  assert.equal(scheduleDate('2030-01-02T01:30'), '2030-01-01T22:30:00.000Z');
  assert.equal(scheduleDate('2030-02-31T12:00'), '');
  assert.equal(scheduleDate('invalid'), '');
  assert.equal(scheduleInput('invalid'), '');
});
