import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEpisodeIds, playlistEpisodes} from './playlists.mjs';
import {validate} from '../api/admin.js';

test('keeps episode order and only resolves published videos', () => {
  const video = {type:'video', status:'published', mediaUrl:'assets/episode.mp4'};
  const items = [{...video,id:'episode-one'}, {...video,id:'episode-two'}, {...video,id:'hidden-episode',status:'draft'}, {...video,id:'other-playlist',type:'playlist'}];
  assert.deepEqual(playlistEpisodes({episodeIds:['episode-two','hidden-episode','missing-episode','other-playlist','episode-one']},items).map(item=>item.id), ['episode-two','episode-one']);
  assert.deepEqual(normalizeEpisodeIds(), []);
  for (const ids of ['episode-one', ['episode-one','episode-one'], ['../unsafe'], [null], Array.from({length:201},(_,i)=>`episode-${i}`)]) assert.throws(()=>normalizeEpisodeIds(ids));
});

test('persists playlist title, description and order; allows an empty draft', async () => {
  const item = {id:'cartoon-playlist',type:'playlist',status:'published',title:'Мультфильм',description:'Все серии',publishedAt:'2026-11-30T00:00:00Z',episodeIds:['episode-two','episode-one']};
  const result = await validate({version:1,items:[item]});
  assert.deepEqual(result.items[0].episodeIds, item.episodeIds);
  assert.equal(result.items[0].title,item.title);
  await assert.rejects(validate({version:1,items:[{...item,episodeIds:[]}]}));
  const draft = await validate({version:1,items:[{...item,status:'draft',episodeIds:undefined}]});
  assert.deepEqual(draft.items[0].episodeIds,[]);
});
