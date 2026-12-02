import {videoCoverFrames} from './video-frame.js?v=20261130-covers1';

export function initCartoonEditor(container, {onChange, upload, uploadCover, track, isBusy}) {
  const field = container.querySelector('[name=episodes]'), list = container.querySelector('[data-cartoon-editor-list]'), add = container.querySelector('[data-cartoon-add]');
  let generation = 0;
  const pending = new Map();
  const choices = new Map();
  const read = () => JSON.parse(field.value || '[]');
  function write(episodes) { field.value=JSON.stringify(episodes); onChange(); }
  function patch(id, value) { const episodes=read(),episode=episodes.find(item=>item.id===id);if(!episode)return false;Object.assign(episode,value);write(episodes);return true; }
  const cardFor=id=>[...list.children].find(node=>node.dataset.cartoonEpisode===id);
  function syncBusy(id) {const card=cardFor(id);if(card)for(const input of card.querySelectorAll('[data-cartoon-upload],[data-cartoon-field=mediaUrl],[data-cartoon-candidates],[data-cartoon-cover-upload],[data-cartoon-cover]'))input.disabled=pending.has(id)||isBusy();}
  function clearChoices(id) {const previous=choices.get(id);if(previous)previous.frames.forEach(frame=>URL.revokeObjectURL(frame.url));choices.delete(id);}
  function showChoices(id) {
    const card=cardFor(id),group=card?.querySelector('[data-cartoon-covers]'),choice=choices.get(id);if(!group)return;
    group.replaceChildren();if(!choice)return;
    choice.frames.forEach((frame,index)=>{const button=document.createElement('button');button.type='button';button.dataset.cartoonCover=index;button.setAttribute('aria-label',`Выбрать обложку ${index+1}`);button.setAttribute('aria-pressed',String(choice.selected===index));button.disabled=pending.has(id);const image=document.createElement('img');image.src=frame.url;image.alt='';const label=document.createElement('span');label.textContent=`Кадр ${index+1}`;button.append(image,label);group.append(button);});
  }
  function installChoices(id, frames, selected=-1) {clearChoices(id);choices.set(id,{frames:frames.map(frame=>({...frame,url:URL.createObjectURL(frame.file)})),selected});showChoices(id);}
  function setPoster(id,image) {
    if(!patch(id,{image}))return;
    const poster=cardFor(id)?.querySelector('[data-cartoon-poster]');if(poster){poster.src=image.startsWith('assets/')?'../'+image:image;poster.hidden=false;}
  }
  function coverTask(id, work, done) {
    if(pending.has(id)||isBusy())return;
    const epoch=generation,token=Symbol();pending.set(id,token);
    const status=cardFor(id)?.querySelector('[role=status]');if(status){status.textContent='Подготавливаю обложку…';status.classList.remove('is-error');}
    showChoices(id);syncBusy(id);
    const task=(async()=>{try{const result=await work();if(generation!==epoch||pending.get(id)!==token||!read().some(episode=>episode.id===id))return;done(result);const status=cardFor(id)?.querySelector('[role=status]');if(status)status.textContent='Выберите кадр или загрузите свою обложку. Сохраните мультфильм после изменения.';}catch(error){if(generation===epoch){const status=cardFor(id)?.querySelector('[role=status]');if(status){status.textContent=error.message;status.classList.add('is-error');}}}finally{if(pending.get(id)===token){pending.delete(id);showChoices(id);syncBusy(id);}}})();
    track(task);
  }
  function render(openId) {
    const expanded=new Set([...list.children].filter(card=>card.open).map(card=>card.dataset.cartoonEpisode));
    const episodes=read();list.replaceChildren();add.disabled=episodes.length>=200;
    container.querySelector('[data-cartoon-no-episodes]').hidden=Boolean(episodes.length);
    episodes.forEach((episode,index)=>{
      const card=document.createElement('details');card.className='cartoon-episode-editor';card.dataset.cartoonEpisode=episode.id;card.open=expanded.has(episode.id)||episode.id===openId;
      card.innerHTML=`
        <summary><h4></h4><i class="ph-bold ph-caret-down" aria-hidden="true"></i></summary>
        <div class="cartoon-episode-fields"><div class="episode-actions"><button type="button" data-cartoon-action="up" aria-label="Переместить серию выше"><i class="ph-bold ph-arrow-up" aria-hidden="true"></i></button><button type="button" data-cartoon-action="down" aria-label="Переместить серию ниже"><i class="ph-bold ph-arrow-down" aria-hidden="true"></i></button><button type="button" data-cartoon-action="remove" aria-label="Удалить серию"><i class="ph-bold ph-trash" aria-hidden="true"></i></button></div>
        <label>Название серии<input data-cartoon-field="title" maxlength="160" placeholder="Например, Знакомство с героями"></label>
        <label>Описание серии<textarea data-cartoon-field="description" maxlength="1000" rows="3" placeholder="Что произойдёт в этой серии"></textarea></label>
        <label>Видео серии · MP4 до 100 МБ<span class="admin-file-picker"><input type="file" data-cartoon-upload accept="video/mp4,.mp4"><span class="admin-file-picker-button"><i class="ph-bold ph-upload-simple" aria-hidden="true"></i>Выбрать видео</span><span class="admin-file-name" data-cartoon-file-name>Файл не выбран</span></span></label>
        <label>Или ссылка на видео<input data-cartoon-field="mediaUrl" placeholder="https://… или assets/uploads/…"></label>
        <img data-cartoon-poster alt="Обложка серии" hidden>
        <p class="cartoon-episode-status" role="status">${pending.has(episode.id)?'Загружаю видео…':episode.mediaUrl?'Видео добавлено':'Видео ещё не добавлено'}</p></div>`;
      card.querySelector('h4').textContent=episode.title?`${index+1}. ${episode.title}`:`Серия ${index+1}`;
      for(const input of card.querySelectorAll('[data-cartoon-field]'))input.value=episode[input.dataset.cartoonField]||'';
      const coverTools=document.createElement('div');coverTools.className='cartoon-cover-tools';
      coverTools.innerHTML='<strong>Обложка серии</strong><button type="button" class="secondary action-button" data-cartoon-candidates>Предложить 3 кадра из видео</button><div class="cartoon-cover-options" data-cartoon-covers></div><label>Или загрузите свою обложку<span class="admin-file-picker"><input type="file" data-cartoon-cover-upload accept="image/jpeg,image/png,image/webp,image/avif,image/gif"><span class="admin-file-picker-button"><i class="ph-bold ph-upload-simple" aria-hidden="true"></i>Выбрать фото</span><span class="admin-file-name" data-cartoon-file-name>Файл не выбран</span></span></label>';
      const coverOptions=document.createElement('details');coverOptions.className='editor-options';
      coverOptions.innerHTML='<summary><span>Обложка серии</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></summary><div class="editor-options-content"></div>';
      coverTools.querySelector('strong').remove();coverOptions.querySelector('div').append(coverTools);
      card.querySelector('[data-cartoon-poster]').before(coverOptions);
      const videoLink=document.createElement('details');videoLink.className='editor-options';
      videoLink.innerHTML='<summary><span>Видео по ссылке</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></summary><div class="editor-options-content"></div>';
      const videoLabel=card.querySelector('[data-cartoon-field=mediaUrl]').closest('label');videoLabel.before(videoLink);videoLink.querySelector('div').append(videoLabel);
      if(episode.image){const img=card.querySelector('[data-cartoon-poster]');img.src=episode.image.startsWith('assets/')?'../'+episode.image:episode.image;img.hidden=false;}
      card.querySelector('[data-cartoon-action=up]').disabled=index===0;
      card.querySelector('[data-cartoon-action=down]').disabled=index===episodes.length-1;
      card.querySelector('[data-cartoon-upload]').disabled=pending.has(episode.id);
      card.querySelector('[data-cartoon-field=mediaUrl]').disabled=pending.has(episode.id);
      list.append(card);
      showChoices(episode.id);
      syncBusy(episode.id);
    });
  }
  add.addEventListener('click',()=>{if(isBusy())return;const episodes=read();if(episodes.length>=200)return;const id=`episode-${crypto.randomUUID()}`;episodes.push({id,title:'',description:'',mediaUrl:'',image:''});write(episodes);render(id);list.lastElementChild.querySelector('input').focus();});
  list.addEventListener('input',event=>{const key=event.target.dataset.cartoonField;if(!key||isBusy())return;const card=event.target.closest('[data-cartoon-episode]'),id=card.dataset.cartoonEpisode;patch(id,{[key]:event.target.value});if(key==='title'){const index=read().findIndex(episode=>episode.id===id);card.querySelector('h4').textContent=event.target.value?`${index+1}. ${event.target.value}`:`Серия ${index+1}`;}});
  list.addEventListener('click',event=>{
    const candidate=event.target.closest('[data-cartoon-candidates]'),cover=event.target.closest('[data-cartoon-cover]');
    if(candidate||cover){const id=(candidate||cover).closest('[data-cartoon-episode]').dataset.cartoonEpisode,episode=read().find(item=>item.id===id);if(!episode)return;
      if(candidate){if(!episode.mediaUrl){cardFor(id).querySelector('[role=status]').textContent='Сначала загрузите видео серии.';return;}const source=episode.mediaUrl.startsWith('assets/')?'../'+episode.mediaUrl:episode.mediaUrl;coverTask(id,()=>videoCoverFrames(source),frames=>installChoices(id,frames));}
      else {const index=Number(cover.dataset.cartoonCover),choice=choices.get(id);if(!choice?.frames[index])return;coverTask(id,()=>uploadCover(choice.frames[index].file),image=>{setPoster(id,image);choice.selected=index;});}
      return;
    }
    const button=event.target.closest('[data-cartoon-action]');if(!button||isBusy())return;
    const id=button.closest('[data-cartoon-episode]').dataset.cartoonEpisode,episodes=read(),index=episodes.findIndex(episode=>episode.id===id),action=button.dataset.cartoonAction;
    if(action==='remove'){episodes.splice(index,1);clearChoices(id);}
    else {const next=index+(action==='up'?-1:1);if(next<0||next>=episodes.length)return;[episodes[index],episodes[next]]=[episodes[next],episodes[index]];}
    write(episodes);render();
  });
  list.addEventListener('change',event=>{
    if(event.target.matches('[data-cartoon-cover-upload]')){const input=event.target,file=input.files[0];if(!file)return;input.closest('.admin-file-picker').querySelector('[data-cartoon-file-name]').textContent=file.name;input.value='';const id=input.closest('[data-cartoon-episode]').dataset.cartoonEpisode;coverTask(id,()=>uploadCover(file),image=>{setPoster(id,image);const choice=choices.get(id);if(choice)choice.selected=-1;});return;}
    const input=event.target;if(!input.matches('[data-cartoon-upload]')||isBusy())return;
    const file=input.files[0];if(!file)return;
    input.closest('.admin-file-picker').querySelector('[data-cartoon-file-name]').textContent=file.name;input.value='';
    const card=input.closest('[data-cartoon-episode]'),id=card.dataset.cartoonEpisode,status=card.querySelector('[role=status]');
    if(file.type!=='video/mp4'||!file.size||file.size>100_000_000){status.textContent='Выберите MP4 до 100 МБ.';status.classList.add('is-error');return;}
    const epoch=generation,token=Symbol();pending.set(id,token);input.disabled=true;card.querySelector('[data-cartoon-field=mediaUrl]').disabled=true;status.textContent='Загружаю видео…';status.classList.remove('is-error');
    syncBusy(id);
    const task=(async()=>{
      try {
        const result=await upload(file);
        if(generation!==epoch||pending.get(id)!==token)return;
        if(!patch(id,{mediaUrl:result.path,image:result.image||''}))return;
        if(result.frames)installChoices(id,result.frames,1);
        const current=[...list.children].find(node=>node.dataset.cartoonEpisode===id);
        if(current){current.querySelector('[data-cartoon-field=mediaUrl]').value=result.path;const img=current.querySelector('[data-cartoon-poster]');if(result.image){img.src='../'+result.image;img.hidden=false;}current.querySelector('[role=status]').textContent='Видео загружено. Сохраните мультфильм.';}
      }catch(error){if(generation===epoch){const current=[...list.children].find(node=>node.dataset.cartoonEpisode===id);if(current){const message=current.querySelector('[role=status]');message.textContent=error.message;message.classList.add('is-error');}}}
      finally{if(pending.get(id)===token){pending.delete(id);showChoices(id);syncBusy(id);}}
    })();
    track(task);
  });
  return {read,refreshBusy(){for(const episode of read())syncBusy(episode.id);},load(episodes=[],{preserveExpanded=false}={}){generation++;pending.clear();for(const id of choices.keys())clearChoices(id);field.value=JSON.stringify(episodes);if(!preserveExpanded)list.replaceChildren();render(preserveExpanded?undefined:episodes[0]?.id);}};
}
