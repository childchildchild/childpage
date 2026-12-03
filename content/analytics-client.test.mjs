import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {recordEvent} from './analytics.mjs';

const source = await readFile(new URL('../dist/analytics.js', import.meta.url), 'utf8');

test('every story transition reaches analytics while views and video starts stay deduplicated', () => {
  const data = {};
  const items = [{id:'story-one', type:'story', status:'published', linkedId:'article-one'}];
  const listeners = {};
  const window = {};
  const requests = [];
  runInNewContext(source, {
    window,
    document: {body:{dataset:{}}, addEventListener:(name, handler) => { listeners[name] = handler; }},
    fetch:(url, options) => {
      assert.equal(url, '/api/admin?action=track');
      assert.equal(options.keepalive, true);
      const event = JSON.parse(options.body);
      requests.push(event);
      assert.equal(recordEvent(data, items, event, new Date('2026-12-03T10:00:00Z')), true);
      return Promise.resolve({ok:true});
    },
  });
  for (let visit = 0; visit < 3; visit++) {
    window.childpageTrack('story-one', 'views');
    listeners.play({target:{tagName:'VIDEO', dataset:{materialId:'story-one'}, currentSrc:'story.mp4'}});
    window.childpageTrack('story-one', 'storyClicks');
  }
  window.childpageTrack('', 'storyClicks');
  assert.equal(requests.length, 5);
  assert.deepEqual(data.days['2026-12-03']['story-one'], {views:1, videoStarts:1, storyClicks:3});
});
