import {formatAdminDate} from './material-actions.js';
import {mountSelects} from './ui.js?v=20261205-performance1';

const richMarks = {bold:'strong',italic:'em',underline:'u',strike:'s'};
function safeMediaSource(source) {
  if (typeof source !== 'string') return '';
  if (/^assets\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/.test(source)&&source.split('/').every(part=>part!=='.'&&part!=='..')) return `../${source}`;
  try { const url=new URL(source); if(url.protocol==='https:')return url.href; } catch {}
  return '';
}
function safeRichLink(href) {
  if (typeof href !== 'string') return '';
  if (/^\/(?!\/)[A-Za-z0-9/_?&=.%#-]*$/.test(href)) return href;
  try { const url=new URL(href); if(url.protocol==='https:')return url.href; } catch {}
  return '';
}
function appendRichRuns(target,runs) {
  for(const run of Array.isArray(runs)?runs:[]){
    let node=document.createTextNode(String(run.text||''));
    const href=safeRichLink(run.href);
    if(href){const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.append(node);node=link;}
    if(typeof run.color==='string'&&/^#[a-fA-F0-9]{6}$/.test(run.color)){
      const color=document.createElement('span');color.style.color=run.color;color.append(node);node=color;
    }
    for(const mark of Array.isArray(run.marks)?run.marks:[]){
      if(!richMarks[mark])continue;
      const wrapper=document.createElement(richMarks[mark]);wrapper.append(node);node=wrapper;
    }
    target.append(node);
  }
}
function richBlock(block,references={}) {
  const type=block?.type;
  if(['paragraph','heading','quote'].includes(type)){
    const element=document.createElement(type==='heading'?'h2':type==='quote'?'blockquote':'p');
    appendRichRuns(element,block.runs);return element;
  }
  if(type==='list'){
    const list=document.createElement(block.ordered?'ol':'ul');
    for(const runs of Array.isArray(block.items)?block.items:[]){const item=document.createElement('li');appendRichRuns(item,runs);list.append(item);}
    return list;
  }
  if(type==='image'||type==='carousel'){
    const figure=document.createElement('figure');figure.className=type==='carousel'?'activity-rich-carousel':'activity-rich-image';
    const images=type==='image'?[block]:Array.isArray(block.images)?block.images:[];
    for(const image of images){const src=safeMediaSource(image.src);if(!src)continue;const photo=document.createElement('img');photo.src=src;photo.alt=String(image.alt||'');photo.loading='lazy';figure.append(photo);}
    return figure;
  }
  if(type==='video'){
    const figure=document.createElement('figure');figure.className='activity-rich-video';
    const icon=document.createElement('i');icon.className='ph-bold ph-play-circle';icon.setAttribute('aria-hidden','true');
    const label=document.createElement('figcaption');label.textContent=`Видео: ${references[block.videoId]||block.videoId||''}`;
    figure.append(icon,label);return figure;
  }
  if(type==='poll'||type==='quiz'){
    const section=document.createElement('section');section.className='activity-rich-interaction';
    const kind=document.createElement('small');kind.textContent=type==='poll'?'Опрос':'Мини-викторина';
    const question=document.createElement('h2');question.textContent=String(block.question||'');
    const options=document.createElement('ol');
    for(const option of Array.isArray(block.options)?block.options:[]){
      const item=document.createElement('li');item.textContent=String(option.text||'');
      if(type==='quiz'&&option.id===block.correctOptionId){const note=document.createElement('small');note.textContent=' · правильный ответ';item.append(note);}
      options.append(item);
    }
    section.append(kind,question,options);
    if(type==='quiz'&&block.explanation){const explanation=document.createElement('p');explanation.textContent=String(block.explanation);section.append(explanation);}
    return section;
  }
  const fallback=document.createElement('p');fallback.textContent=String(type||'Блок');return fallback;
}
function parseOldRuns(value) {
  const runs=[];let cursor=0;
  for(const match of String(value).matchAll(/ \[([^\]]+)\]/g)){
    const details=match[1].split(', ');
    if(!details.some(part=>['жирный','курсив','подчёркнутый','зачёркнутый'].includes(part)||part.startsWith('цвет ')||part.startsWith('ссылка ')))continue;
    const run={text:value.slice(cursor,match.index)};
    run.marks=details.map(part=>({жирный:'bold',курсив:'italic',подчёркнутый:'underline',зачёркнутый:'strike'}[part])).filter(Boolean);
    const color=details.find(part=>part.startsWith('цвет '))?.slice(5);
    const href=details.find(part=>part.startsWith('ссылка '))?.slice(7);
    if(color)run.color=color;
    if(href)run.href=href;
    runs.push(run);cursor=match.index+match[0].length;
  }
  if(cursor<value.length||!runs.length)runs.push({text:value.slice(cursor)});
  return runs;
}
function parseOldRichBlocks(value) {
  if(value==='Не указано')return [];
  if(typeof value!=='string')return null;
  const blocks=[];
  for(const chunk of value.split(/\n\n(?=\d+\. )/)){
    const match=chunk.match(/^\d+\. ([^:]+): ?([\s\S]*)$/);
    if(!match)return null;
    const [,kind,body]=match;
    if(kind==='Абзац'||kind==='Заголовок'||kind==='Цитата'){
      blocks.push({type:{Абзац:'paragraph',Заголовок:'heading',Цитата:'quote'}[kind],runs:parseOldRuns(body)});
    }else if(kind.startsWith('Список ')){
      blocks.push({type:'list',ordered:kind.includes('нумерованный'),items:body.split('\n').filter(Boolean).map(line=>parseOldRuns(line.replace(/^\s*\d+\. /,'')))});
    }else if(kind==='Фото'){
      const [src,...alt]=body.split(' · ');blocks.push({type:'image',src,alt:alt.join(' · ')});
    }else if(kind==='Карусель'){
      blocks.push({type:'carousel',images:body.split('\n').filter(Boolean).map(line=>{const [src,...alt]=line.replace(/^\s*\d+\. /,'').split(' · ');return {src,alt:alt.join(' · ')};})});
    }else if(kind==='Видео'){
      blocks.push({type:'video',videoId:body});
    }else if(kind==='Опрос'||kind==='Мини-викторина'){
      const [question,...lines]=body.split('\n');
      const options=lines.filter(line=>/^\s*\d+\. /.test(line)).map((line,index)=>({id:String(index),text:line.replace(/^\s*\d+\. /,'').replace(/ \(правильный\)$/,'')}));
      const correct=lines.findIndex(line=>line.endsWith(' (правильный)'));
      blocks.push({type:kind==='Опрос'?'poll':'quiz',question,options,correctOptionId:String(correct),explanation:lines.find(line=>line.startsWith('Пояснение: '))?.slice(11)||''});
    }else return null;
  }
  return blocks;
}
function parseLegacyBody(value) {
  if(typeof value!=='string')return null;
  if(!value||value==='Не указано')return [];
  const blocks=[];let list;
  const runs=text=>text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(part=>part.startsWith('**')&&part.endsWith('**')?{text:part.slice(2,-2),marks:['bold']}:{text:part});
  for(const raw of value.replace(/\r/g,'').split('\n')){
    const line=raw.trim();
    if(!line){list=null;continue;}
    if(line.startsWith('## ')){blocks.push({type:'heading',runs:runs(line.slice(3))});list=null;continue;}
    const numbered=line.match(/^\d+\. (.+)$/),bullet=line.match(/^[-*] (.+)$/);
    if(numbered||bullet){
      const ordered=Boolean(numbered);
      if(!list||list.ordered!==ordered){list={type:'list',ordered,items:[]};blocks.push(list);}
      list.items.push(runs((numbered||bullet)[1]));continue;
    }
    blocks.push({type:'paragraph',runs:runs(line)});list=null;
  }
  return blocks;
}
function showRichDifference(beforeNode,afterNode,before,after,references) {
  const oldBlocks=Array.isArray(before)?before:[],newBlocks=Array.isArray(after)?after:[];
  for(const [target,blocks,other] of [[beforeNode,oldBlocks,newBlocks],[afterNode,newBlocks,oldBlocks]]){
    target.classList.add('activity-rich-body');
    if(!blocks.length){target.textContent='Не указано';continue;}
    blocks.forEach((block,index)=>{
      const wrapper=document.createElement('div');wrapper.className='activity-rich-block';
      if(JSON.stringify(block)!==JSON.stringify(other[index]))wrapper.classList.add('is-changed');
      wrapper.append(richBlock(block,references||{}));target.append(wrapper);
    });
  }
}

const actionNames = {created:'Создал',changed:'Изменил',published:'Опубликовал',hidden:'Скрыл',deleted:'Удалил',restored:'Восстановил',scheduled:'Запланировал',pinned:'Закрепил',unpinned:'Открепил'};
const actionIcons = {created:'plus',changed:'pencil-simple',published:'upload-simple',hidden:'eye-slash',deleted:'trash',restored:'arrow-counter-clockwise',scheduled:'calendar-blank',pinned:'push-pin',unpinned:'push-pin-slash'};
export const activityActorLabel = entry => [entry.actorName, entry.actor].filter(Boolean).join(' · ');

export function initActivityView({request}) {
  const root = document.querySelector('#activity-view');
  const controls = document.createElement('div'); controls.className = 'activity-controls';
  const search = document.createElement('input'); search.type = 'search'; search.placeholder = 'Поиск по названию'; search.setAttribute('aria-label','Поиск по названию материала');
  const kind = document.createElement('select'); kind.setAttribute('aria-label','Тип действия');
  for (const [value,label] of [['','Все действия'],...Object.entries(actionNames).map(([key,name]) => [key,name])]) kind.add(new Option(label,value));
  const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'secondary action-button'; refresh.innerHTML = '<i class="ph-bold ph-arrow-clockwise" aria-hidden="true"></i> Обновить';
  controls.append(search,kind,refresh);
  const status = document.createElement('p'); status.className = 'muted'; status.setAttribute('role','status');
  const list = document.createElement('div'); list.className = 'activity-list';
  const more = document.createElement('button'); more.type = 'button'; more.className = 'secondary action-button'; more.textContent = 'Показать ещё'; more.hidden = true;
  const dialog=document.createElement('dialog');dialog.className='activity-diff-dialog';
  const dialogHeading=document.createElement('header');dialogHeading.className='preview-dialog-header';
  const dialogTitle=document.createElement('h2');dialogTitle.textContent='Что изменилось';
  const close=document.createElement('button');close.type='button';close.className='dialog-close text-button action-button';close.setAttribute('aria-label','Закрыть');close.innerHTML='<i class="ph-bold ph-x" aria-hidden="true"></i>';close.addEventListener('click',()=>dialog.close());dialogHeading.append(dialogTitle,close);
  const dialogMeta=document.createElement('p');dialogMeta.className='activity-diff-meta';
  const changeList=document.createElement('div');changeList.className='activity-change-list';
  dialog.append(dialogHeading,dialogMeta,changeList);root.append(controls,status,list,more,dialog);
  mountSelects(controls);
  let generation = 0;
  let offset = 0;
  let searchTimer = 0;
  let shown = false;
  function showDifference(beforeNode,afterNode,before,after) {
    let start=0,end=0;
    while(start<before.length&&start<after.length&&before[start]===after[start])start++;
    while(end<before.length-start&&end<after.length-start&&before[before.length-1-end]===after[after.length-1-end])end++;
    while(start>0&&!/\s/.test(before[start-1]))start--;
    const fill=(target,value)=>{
      target.replaceChildren();
      const changedEnd=Math.max(start,value.length-end);
      target.append(document.createTextNode(value.slice(0,start)));
      if(changedEnd>start){const mark=document.createElement('mark');mark.textContent=value.slice(start,changedEnd);target.append(mark);}
      target.append(document.createTextNode(value.slice(changedEnd)));
    };
    fill(beforeNode,before);fill(afterNode,after);
  }
  function showChanges(entry) {
    const changes=entry.changes?.length?entry.changes:[{key:'body',label:'Текст статьи',before:entry.beforeText||'Не указано',after:entry.afterText||'Не указано'}];
    changeList.replaceChildren();
    for(const change of changes){
      const card=document.createElement('section');card.className='activity-change';
      const heading=document.createElement('h3');heading.textContent=change.label;card.append(heading);
      const comparison=document.createElement('div');comparison.className='activity-comparison';
      const beforeRich=Array.isArray(change.beforeRich)?change.beforeRich:change.key==='bodyBlocks'?parseOldRichBlocks(change.before):change.key==='body'?parseLegacyBody(change.before):null;
      const afterRich=Array.isArray(change.afterRich)?change.afterRich:change.key==='bodyBlocks'?parseOldRichBlocks(change.after):change.key==='body'?parseLegacyBody(change.after):null;
      const formatted=Array.isArray(beforeRich)&&Array.isArray(afterRich);
      const versions=[];
      for(const label of ['Было','Стало']){
        const panel=document.createElement('div'),title=document.createElement('h4'),value=document.createElement(formatted?'div':'pre');
        title.textContent=label;panel.append(title,value);comparison.append(panel);versions.push(value);
      }
      if(formatted)showRichDifference(versions[0],versions[1],beforeRich,afterRich,change.references);
      else showDifference(versions[0],versions[1],change.before,change.after);
      card.append(comparison);changeList.append(card);
    }
  }
  function row(entry) {
    const item = document.createElement('article'); item.className = 'activity-entry';
    const icon = document.createElement('i'); icon.className = `ph-bold ph-${actionIcons[entry.kind] || 'clock-counter-clockwise'}`; icon.setAttribute('aria-hidden','true');
    const body = document.createElement('div'); body.className = 'activity-entry-body';
    const heading = document.createElement('strong'); heading.textContent = `${actionNames[entry.kind] || 'Изменил'} · ${entry.title}`;
    const meta = document.createElement('small'); meta.textContent = `${activityActorLabel(entry)} · ${formatAdminDate(entry.at)} МСК`;
    body.append(heading,meta);
    if(entry.changes?.length||Object.hasOwn(entry,'beforeText')&&Object.hasOwn(entry,'afterText')){
      const inspect=document.createElement('button');inspect.type='button';inspect.className='secondary action-button activity-inspect';inspect.innerHTML='<i class="ph-bold ph-text-aa" aria-hidden="true"></i> Посмотреть изменения';
      inspect.addEventListener('click',()=>{
        dialogTitle.textContent=entry.title;
        dialogMeta.textContent=`${activityActorLabel(entry)} · ${formatAdminDate(entry.at)} МСК`;
        showChanges(entry);
        dialog.showModal();
      });body.append(inspect);
    }
    item.append(icon,body); return item;
  }
  async function load(reset = true) {
    if (root.hidden) return;
    const token = ++generation;
    if (reset) {offset = 0;list.replaceChildren();}
    more.hidden = true;
    status.textContent = 'Загружаю действия…';
    try {
      const result = await request('activity',undefined,{q:search.value.trim(),kind:kind.value,offset});
      if (token !== generation || root.hidden) return;
      list.append(...result.entries.map(row));
      offset += result.entries.length;
      status.textContent = result.total ? `Записей: ${result.total}` : 'Действий пока нет.';
      more.hidden = offset >= result.total;
    } catch (error) {if (token === generation) status.textContent = error.message;}
  }
  search.addEventListener('input', () => {clearTimeout(searchTimer);searchTimer = setTimeout(() => load(),250);});
  kind.addEventListener('change', () => load());
  refresh.addEventListener('click', () => load());
  more.addEventListener('click', () => load(false));
  return {render(view) {const active = view === 'activity';root.hidden = !active;if (active && !shown) load();if (!active) generation++;shown = active;},hide() {root.hidden = true; generation++;shown = false;}};
}
