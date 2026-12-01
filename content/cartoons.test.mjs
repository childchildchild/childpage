import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCartoonEpisodes} from './cartoons.mjs';
import {playlistEpisodes} from './playlists.mjs';
import {renderCartoonPage} from './cartoon-page.mjs';
import {validate} from '../api/admin.js';

const episode = {id:'episode-one',title:'Первая серия',description:'Знакомство',mediaUrl:'assets/uploads/first.mp4',image:'assets/poster.webp'};
test('cartoons store episodes inside the parent with independent titles and descriptions', async()=>{
  const cartoon={id:'sample-cartoon',type:'cartoon',status:'published',title:'Мультфильм',description:'Все серии мультфильма',publishedAt:'2026-11-30T00:00:00Z',episodes:[episode,{...episode,id:'episode-two',title:'Вторая серия',description:'Продолжение'}]};
  const result=await validate({version:1,items:[cartoon]});
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].category,'cartoons');
  assert.equal(result.items[0].cardType,'video');
  assert.deepEqual(result.items[0].episodes,cartoon.episodes);
  assert.deepEqual(playlistEpisodes(result.items[0],[]).map(item=>item.title),['Первая серия','Вторая серия']);
});
test('draft episodes can be incomplete; published cartoons require valid playable episodes',()=>{
  assert.deepEqual(normalizeCartoonEpisodes([{id:'unfinished-episode'}]),[{id:'unfinished-episode',title:'',description:'',mediaUrl:'',image:''}]);
  for(const episodes of [[],[{}],[episode,episode],[{...episode,title:''}],[{...episode,mediaUrl:'javascript:alert(1)'}],[{...episode,mediaUrl:'assets/../private.mp4'}],[{...episode,image:'http://example.org/poster.png'}]])assert.throws(()=>normalizeCartoonEpisodes(episodes,true));
});
test('cartoon landing marks its back link for source-aware navigation',()=>{
  const html=renderCartoonPage({title:'Мультфильм',description:'Описание'},{episodes:[],cover:'',path:value=>value});
  assert.match(html,/<a class="icon-button" data-article-back href="\/catalog\?category=cartoons"/);
});
