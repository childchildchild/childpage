import {formatAdminDate} from './material-actions.js';

const actionNames = {created:'Создал',changed:'Изменил',published:'Опубликовал',hidden:'Скрыл',deleted:'Удалил',restored:'Восстановил',scheduled:'Запланировал',pinned:'Закрепил',unpinned:'Открепил'};
const actionIcons = {created:'plus',changed:'pencil-simple',published:'upload-simple',hidden:'eye-slash',deleted:'trash',restored:'arrow-counter-clockwise',scheduled:'calendar-blank',pinned:'push-pin',unpinned:'push-pin-slash'};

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
  const dialogTitle=document.createElement('h2');dialogTitle.textContent='Изменения в тексте';
  const close=document.createElement('button');close.type='button';close.className='dialog-close text-button action-button';close.setAttribute('aria-label','Закрыть');close.innerHTML='<i class="ph-bold ph-x" aria-hidden="true"></i>';close.addEventListener('click',()=>dialog.close());dialogHeading.append(dialogTitle,close);
  const dialogMeta=document.createElement('p');dialogMeta.className='activity-diff-meta';
  const comparison=document.createElement('div');comparison.className='activity-comparison';
  for(const [label,value]of [['Было','before'],['Стало','after']]){const section=document.createElement('section'),title=document.createElement('h3'),text=document.createElement('pre');title.textContent=label;text.dataset.version=value;section.append(title,text);comparison.append(section);}
  dialog.append(dialogHeading,dialogMeta,comparison);root.append(controls,status,list,more,dialog);
  let generation = 0;
  let offset = 0;
  let searchTimer = 0;
  let shown = false;
  function showDifference(before, after) {
    let start=0,end=0;
    while(start<before.length&&start<after.length&&before[start]===after[start])start++;
    while(end<before.length-start&&end<after.length-start&&before[before.length-1-end]===after[after.length-1-end])end++;
    while(start>0&&!/\s/.test(before[start-1]))start--;
    const fill=(selector,value,empty)=>{
      const target=comparison.querySelector(selector);target.replaceChildren();
      if(!value){target.textContent=empty;return;}
      const changedEnd=Math.max(start,value.length-end);
      target.append(document.createTextNode(value.slice(0,start)));
      if(changedEnd>start){const mark=document.createElement('mark');mark.textContent=value.slice(start,changedEnd);target.append(mark);}
      target.append(document.createTextNode(value.slice(changedEnd)));
    };
    fill('[data-version=before]',before,'Текста не было');fill('[data-version=after]',after,'Текст удалён');
  }
  function row(entry) {
    const item = document.createElement('article'); item.className = 'activity-entry';
    const icon = document.createElement('i'); icon.className = `ph-bold ph-${actionIcons[entry.kind] || 'clock-counter-clockwise'}`; icon.setAttribute('aria-hidden','true');
    const body = document.createElement('div'); body.className = 'activity-entry-body';
    const heading = document.createElement('strong'); heading.textContent = `${actionNames[entry.kind] || 'Изменил'} · ${entry.title}`;
    const meta = document.createElement('small'); meta.textContent = `${entry.actor} · ${formatAdminDate(entry.at)} МСК`;
    body.append(heading,meta);
    if(Object.hasOwn(entry,'beforeText')&&Object.hasOwn(entry,'afterText')){
      const inspect=document.createElement('button');inspect.type='button';inspect.className='secondary action-button activity-inspect';inspect.innerHTML='<i class="ph-bold ph-text-aa" aria-hidden="true"></i> Посмотреть изменения';
      inspect.addEventListener('click',()=>{
        dialogTitle.textContent=entry.title;
        dialogMeta.textContent=`${entry.actor} · ${formatAdminDate(entry.at)} МСК`;
        showDifference(entry.beforeText||'',entry.afterText||'');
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
