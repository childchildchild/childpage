export function initCartoonEditor(container, {onChange, upload, track, isBusy}) {
  const field = container.querySelector('[name=episodes]'), list = container.querySelector('[data-cartoon-editor-list]'), add = container.querySelector('[data-cartoon-add]');
  let generation = 0;
  const pending = new Map();
  const read = () => JSON.parse(field.value || '[]');
  function write(episodes) { field.value=JSON.stringify(episodes); onChange(); }
  function patch(id, value) { const episodes=read(),episode=episodes.find(item=>item.id===id);if(!episode)return false;Object.assign(episode,value);write(episodes);return true; }
  function render() {
    const episodes=read();list.replaceChildren();add.disabled=episodes.length>=200;
    container.querySelector('[data-cartoon-no-episodes]').hidden=Boolean(episodes.length);
    episodes.forEach((episode,index)=>{
      const card=document.createElement('fieldset');card.className='cartoon-episode-editor';card.dataset.cartoonEpisode=episode.id;
      card.innerHTML=`<header><h4>Серия ${index+1}</h4><button type="button" data-cartoon-action="up" aria-label="Переместить серию выше"><i class="ph-bold ph-arrow-up" aria-hidden="true"></i></button><button type="button" data-cartoon-action="down" aria-label="Переместить серию ниже"><i class="ph-bold ph-arrow-down" aria-hidden="true"></i></button><button type="button" data-cartoon-action="remove" aria-label="Удалить серию"><i class="ph-bold ph-trash" aria-hidden="true"></i></button></header><label>Название серии<input data-cartoon-field="title" maxlength="160" placeholder="Например, Знакомство с героями"></label><label>Описание серии<textarea data-cartoon-field="description" maxlength="1000" rows="3" placeholder="Что произойдёт в этой серии"></textarea></label><label>Видео серии · MP4 до 100 МБ<input type="file" data-cartoon-upload accept="video/mp4,.mp4"></label><label>Или ссылка на видео<input data-cartoon-field="mediaUrl" placeholder="https://… или assets/uploads/…"></label><img data-cartoon-poster alt="Обложка серии" hidden><p class="cartoon-episode-status" role="status">${pending.has(episode.id)?'Загружаю видео…':episode.mediaUrl?'Видео добавлено':'Видео ещё не добавлено'}</p>`;
      for(const input of card.querySelectorAll('[data-cartoon-field]'))input.value=episode[input.dataset.cartoonField]||'';
      if(episode.image){const img=card.querySelector('img');img.src=episode.image.startsWith('assets/')?'../'+episode.image:episode.image;img.hidden=false;}
      card.querySelector('[data-cartoon-action=up]').disabled=index===0;
      card.querySelector('[data-cartoon-action=down]').disabled=index===episodes.length-1;
      card.querySelector('[data-cartoon-upload]').disabled=pending.has(episode.id);
      card.querySelector('[data-cartoon-field=mediaUrl]').disabled=pending.has(episode.id);
      list.append(card);
    });
  }
  add.addEventListener('click',()=>{if(isBusy())return;const episodes=read();if(episodes.length>=200)return;episodes.push({id:`episode-${crypto.randomUUID()}`,title:'',description:'',mediaUrl:'',image:''});write(episodes);render();list.lastElementChild.querySelector('input').focus();});
  list.addEventListener('input',event=>{const key=event.target.dataset.cartoonField;if(!key||isBusy())return;const id=event.target.closest('[data-cartoon-episode]').dataset.cartoonEpisode;patch(id,{[key]:event.target.value});});
  list.addEventListener('click',event=>{
    const button=event.target.closest('[data-cartoon-action]');if(!button||isBusy())return;
    const id=button.closest('[data-cartoon-episode]').dataset.cartoonEpisode,episodes=read(),index=episodes.findIndex(episode=>episode.id===id),action=button.dataset.cartoonAction;
    if(action==='remove')episodes.splice(index,1);
    else {const next=index+(action==='up'?-1:1);if(next<0||next>=episodes.length)return;[episodes[index],episodes[next]]=[episodes[next],episodes[index]];}
    write(episodes);render();
  });
  list.addEventListener('change',event=>{
    const input=event.target;if(!input.matches('[data-cartoon-upload]')||isBusy())return;
    const file=input.files[0];input.value='';if(!file)return;
    const card=input.closest('[data-cartoon-episode]'),id=card.dataset.cartoonEpisode,status=card.querySelector('[role=status]');
    if(file.type!=='video/mp4'||!file.size||file.size>100_000_000){status.textContent='Выберите MP4 до 100 МБ.';status.classList.add('is-error');return;}
    const epoch=generation,token=Symbol();pending.set(id,token);input.disabled=true;card.querySelector('[data-cartoon-field=mediaUrl]').disabled=true;status.textContent='Загружаю видео…';status.classList.remove('is-error');
    const task=(async()=>{
      try {
        const result=await upload(file);
        if(generation!==epoch||pending.get(id)!==token)return;
        if(!patch(id,{mediaUrl:result.path,image:result.image||''}))return;
        const current=[...list.children].find(node=>node.dataset.cartoonEpisode===id);
        if(current){current.querySelector('[data-cartoon-field=mediaUrl]').value=result.path;const img=current.querySelector('img');if(result.image){img.src='../'+result.image;img.hidden=false;}current.querySelector('[role=status]').textContent='Видео загружено. Сохраните мультфильм.';}
      }catch(error){if(generation===epoch){const current=[...list.children].find(node=>node.dataset.cartoonEpisode===id);if(current){const message=current.querySelector('[role=status]');message.textContent=error.message;message.classList.add('is-error');}}}
      finally{if(pending.get(id)===token){pending.delete(id);const current=[...list.children].find(node=>node.dataset.cartoonEpisode===id);if(current){current.querySelector('[data-cartoon-upload]').disabled=false;current.querySelector('[data-cartoon-field=mediaUrl]').disabled=false;}}}
    })();
    track(task);
  });
  return {read,load(episodes=[]){generation++;pending.clear();field.value=JSON.stringify(episodes);render();}};
}
