import {isDeepStrictEqual} from 'node:util';

export const activityLogLimit = 10_000;

export function boundedActivityLog(raw, entries = []) {
  const lines = raw.split(/\r?\n/).filter(line => line.trim());
  lines.push(...entries.map(entry => JSON.stringify(entry)));
  const retained = lines.slice(-activityLogLimit);
  return retained.length ? retained.join('\n') + '\n' : '';
}

const fieldNames = {
  type:'Тип материала', status:'Состояние', pinOrder:'Закрепление', title:'Название', description:'Описание',
  category:'Раздел', ages:'Возраст', tags:'Темы', image:'Обложка', bubbleImage:'Кружок сторис', imageAlt:'Описание обложки',
  label:'Надзаголовок', cardType:'Значок на карточке', cardStatus:'Наклейка', body:'Текст', bodyBlocks:'Содержимое',
  mediaUrl:'Фото, видео или аудио', gameUrl:'Ссылка на игру', linkedId:'Кнопка перехода', episodes:'Серии мультфильма',
  episodeIds:'Видео плейлиста', publishedAt:'Дата публикации', scheduledAt:'Расписание публикации',
  unpublishAt:'Дата снятия сторис', deletedAt:'Дата удаления', slug:'Адрес страницы',
};
const typeNames={article:'Статья',story:'Сторис',video:'Видео',playlist:'Плейлист',cartoon:'Мультфильм',audio:'Аудио',game:'Игра'};
const statusNames={draft:'Черновик',published:'На сайте',scheduled:'Запланировано',trashed:'В корзине'};
const categoryNames={for_all:'Интересно всем',cartoons:'Мультики',games:'Игры',tales:'Сказки на ночь',new_year:'Новый год',medicine:'Медицина',creativity:'Творчество',help_ideas:'Полезные советы',techno:'Технологии',space:'Космос',history_russia:'История России',music:'Музыка',logic:'Логика',animals:'Животные',more:'Другое'};
const cardStatusNames={new:'Новое',interesting:'Интересно',recommended:'Советуем'};
const cardTypeNames={video:'Видео',cartoon:'Мультик',article:'Статья',tale:'Сказка',game:'Игра',audio:'Слушать'};
const markNames={bold:'жирный',italic:'курсив',underline:'подчёркнутый',strike:'зачёркнутый'};
const hiddenFields=new Set(['id','updatedAt','previousStatus']);
const labelFor=(key,type)=>{
  if(key==='description')return type==='story'?'Текст сторис':type==='game'?'Описание игры':'Короткое описание';
  if(key==='image')return type==='story'?'Фото сторис':'Обложка';
  if(key==='mediaUrl')return type==='audio'?'Файл аудио':type==='story'?'Видео сторис':'Файл видео';
  if(key==='bodyBlocks')return type==='video'?'Текст под видео':'Содержимое статьи';
  return fieldNames[key]||key;
};

const formatDate=value=>{
  const date=new Date(value);
  return Number.isNaN(date.getTime())?String(value):`${new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'}).format(date)} МСК`;
};
function formatRuns(runs=[]) {
  return runs.map(run=>{
    const details=[...(run.marks||[]).map(mark=>markNames[mark]||mark),run.color?`цвет ${run.color}`:'',run.href?`ссылка ${run.href}`:''].filter(Boolean);
    return `${run.text||''}${details.length?` [${details.join(', ')}]`:''}`;
  }).join('');
}
function formatBlocks(blocks, lookup) {
  const names={paragraph:'Абзац',heading:'Заголовок',quote:'Цитата',list:'Список',image:'Фото',carousel:'Карусель',video:'Видео',poll:'Опрос',quiz:'Мини-викторина'};
  return blocks.map((block,index)=>{
    const prefix=`${index+1}. ${names[block.type]||block.type}`;
    if(['paragraph','heading','quote'].includes(block.type))return `${prefix}: ${formatRuns(block.runs)}`;
    if(block.type==='list')return `${prefix} (${block.ordered?'нумерованный':'маркированный'}):\n${block.items.map((runs,i)=>`  ${i+1}. ${formatRuns(runs)}`).join('\n')}`;
    if(block.type==='image')return `${prefix}: ${block.src}${block.alt?` · ${block.alt}`:''}`;
    if(block.type==='carousel')return `${prefix}:\n${block.images.map((image,i)=>`  ${i+1}. ${image.src}${image.alt?` · ${image.alt}`:''}`).join('\n')}`;
    if(block.type==='video')return `${prefix}: ${lookup.get(block.videoId)||block.videoId}`;
    if(['poll','quiz'].includes(block.type))return `${prefix}: ${block.question}\n${block.options.map((option,i)=>`  ${i+1}. ${option.text}${option.id===block.correctOptionId?' (правильный)':''}`).join('\n')}${block.explanation?`\nПояснение: ${block.explanation}`:''}`;
    return `${prefix}: ${JSON.stringify(block,null,2)}`;
  }).join('\n\n');
}
function formatValue(key,value,lookup) {
  if(key==='pinOrder')return value?'Закреплено':'Не закреплено';
  if(value===undefined||value===null||value===''||Array.isArray(value)&&!value.length)return 'Не указано';
  if(key==='type')return typeNames[value]||String(value);
  if(key==='status')return statusNames[value]||String(value);
  if(key==='category')return categoryNames[value]||String(value);
  if(key==='cardStatus')return cardStatusNames[value]||String(value);
  if(key==='cardType')return cardTypeNames[value]||String(value);
  if(key==='ages')return value.map(age=>({'0-3':'0–3 года','4-12':'4–12 лет','13+':'13+ лет'}[age]||age)).join(', ');
  if(key==='tags')return value.join(', ');
  if(key==='linkedId')return lookup.get(value)||String(value);
  if(key==='episodeIds')return value.map((id,i)=>`${i+1}. ${lookup.get(id)||id}`).join('\n');
  if(key==='bodyBlocks')return formatBlocks(value,lookup)||'Не указано';
  if(key==='episodes')return value.map((episode,i)=>`${i+1}. ${episode.title||'Без названия'}\n${Object.entries(episode).filter(([field])=>!['id','title'].includes(field)).map(([field,text])=>`  ${fieldNames[field]||field}: ${text||'Не указано'}`).join('\n')}`).join('\n\n');
  if(['publishedAt','scheduledAt','unpublishAt','deletedAt'].includes(key))return formatDate(value);
  if(Array.isArray(value))return value.map(element=>typeof element==='object'?JSON.stringify(element,null,2):String(element)).join('\n');
  if(typeof value==='object')return JSON.stringify(value,null,2);
  return String(value);
}
function materialChanges(old,item,lookup) {
  const keys=new Set([...Object.keys(old||{}),...Object.keys(item||{})]);
  return [...keys].filter(key=>!hiddenFields.has(key)&&!isDeepStrictEqual(old?.[key],item?.[key]))
    .map(key=>({key,label:labelFor(key,item?.type||old?.type),before:formatValue(key,old?.[key],lookup),after:formatValue(key,item?.[key],lookup),
      ...(key==='bodyBlocks'?{
        beforeRich:old?.[key]||[],afterRich:item?.[key]||[],
        references:Object.fromEntries([...(old?.[key]||[]),...(item?.[key]||[])]
          .filter(block=>block.type==='video').map(block=>[block.videoId,lookup.get(block.videoId)||block.videoId])),
      }:{}),
    }))
    .filter(change=>change.before!==change.after);
}

export function materialActions(previous, updated, actor, at = new Date().toISOString(), {autosave = false, actorName, actorId} = {}) {
  const before = new Map(previous.items.map(item => [item.id, item]));
  const after = new Set(updated.items.map(item => item.id));
  const lookup=new Map([...previous.items,...updated.items].map(item=>[item.id,item.title||item.id]));
  const entries = [];
  const add = (item, kind, changes) => entries.push({at, actor, ...(actorName?{actorName}:{}), ...(actorId?{actorId}:{}), kind, materialId:item.id, materialType:item.type, title:item.title || 'Без названия',...(changes.length?{changes}:{})});
  for (const item of updated.items) {
    const old = before.get(item.id);
    if (!old) {
      const changes=materialChanges(undefined,item,lookup);
      add(item,'created',changes);
      if(item.status==='published')add(item,'published',changes.filter(change=>change.key==='status'));
      continue;
    }
    const changes=materialChanges(old,item,lookup);
    if(!changes.length)continue;
    const pin=changes.filter(change=>change.key==='pinOrder');
    const other=changes.filter(change=>change.key!=='pinOrder');
    let statusKind='';
    if(old.status==='trashed'&&item.status!=='trashed')statusKind='restored';
    else if(old.status!=='trashed'&&item.status==='trashed')statusKind='deleted';
    else if(old.status!=='published'&&item.status==='published')statusKind='published';
    else if(['published','scheduled'].includes(old.status)&&item.status==='draft')statusKind='hidden';
    else if(old.status!=='scheduled'&&item.status==='scheduled')statusKind='scheduled';
    if(statusKind)add(item,statusKind,other);
    if(pin.length)add(item,item.pinOrder?'pinned':'unpinned',pin);
    if(!statusKind&&other.length)add(item,'changed',other);
  }
  for(const item of previous.items)if(!after.has(item.id))add(item,'deleted',materialChanges(item,undefined,lookup));
  return entries;
}
