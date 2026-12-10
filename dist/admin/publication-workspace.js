import {scheduleInput, scheduleDate} from './material-actions.js?v=20261203-simple-pins1';

const dayKey = date => date.toISOString().slice(0,10);
const day = key => new Date(`${key}T00:00:00Z`);
const today = () => day(scheduleInput(new Date().toISOString()).slice(0,10));
const dateLabel = date => new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}).format(date);
export function initPublicationWorkspace({getContent, openEditor, request, persist, begin, end, notice,canManage=()=>false}) {
  const root = document.querySelector('#publication-view');
  let mode = 'month', anchor = today();
  let statisticsPage=null;
  let statisticsRevision=0,currentView='';
  const button = (text, action, className = 'secondary action-button') => {
    const node = document.createElement('button'); node.type='button'; node.className=className; node.textContent=text; node.addEventListener('click',action); return node;
  };
  const iconButton=(icon,label,action)=>{const control=button('',action,'publication-icon-button secondary action-button');control.setAttribute('aria-label',label);control.title=label;control.innerHTML=`<i class="ph-bold ph-${icon}" aria-hidden="true"></i>`;return control;};
  const edit = async item => {
    await openEditor(item.id);
    if(item.status === 'scheduled') {
      document.querySelector('#editor-schedule').open=true;
      document.querySelector('[name=scheduledAt]').nextElementSibling?.focus();
    }
  };
  async function move(id, key) {
    const item = getContent().items.find(item => item.id === id && item.status === 'scheduled');
    if(!item||!canManage(item)) return;
    const scheduledAt = scheduleDate(`${key}T${scheduleInput(item.scheduledAt).slice(11)}`);
    if(Date.parse(scheduledAt) <= Date.now()) return notice('Выберите будущую дату публикации.',true);
    const shift = Date.parse(scheduledAt)-Date.parse(item.scheduledAt);
    const updated = {...item, scheduledAt, updatedAt:new Date().toISOString(), ...(item.unpublishAt ? {unpublishAt:new Date(Date.parse(item.unpublishAt)+shift).toISOString()} : {})};
    if(!begin('Переношу публикацию…')) return;
    try { await persist({...getContent(),items:getContent().items.map(record=>record.id===id?updated:record)}); notice('Публикация перенесена.'); }
    catch(error) {notice(error.message,true);} finally {end();}
  }
  function calendar() {
    root.replaceChildren();
    const toolbar=document.createElement('div'); toolbar.className='publication-toolbar';
    const switcher=document.createElement('div'); switcher.className='stats';
    for(const [value,title] of [['week','Неделя'],['month','Месяц']]) {
      const control=button(title,()=>{mode=value;calendar();},''); control.setAttribute('aria-pressed',String(mode===value)); switcher.append(control);
    }
    const navigate = step => {if(mode==='week')anchor.setUTCDate(anchor.getUTCDate()+7*step);else anchor=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+step,1));calendar();};
    const nav=document.createElement('div');nav.className='publication-navigation';nav.append(iconButton('caret-left',mode==='week'?'Предыдущая неделя':'Предыдущий месяц',()=>navigate(-1)),button('Сегодня',()=>{anchor=today();calendar();}),iconButton('caret-right',mode==='week'?'Следующая неделя':'Следующий месяц',()=>navigate(1)));
    toolbar.append(switcher,nav);
    const start=new Date(anchor);
    if(mode==='month')start.setUTCDate(1);
    start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
    const endDate=mode==='week'?new Date(start.getTime()+6*86400000):new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,0));
    if(mode==='month')endDate.setUTCDate(endDate.getUTCDate()+(7-endDate.getUTCDay())%7);
    const title=document.createElement('h2'); title.className='publication-title'; title.textContent=mode==='week'?`${dateLabel(start)} — ${dateLabel(endDate)}, ${endDate.getUTCFullYear()}`:new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',month:'long',year:'numeric'}).format(anchor);
    const hint=document.createElement('p');hint.className='muted publication-hint';hint.textContent='Нажмите на публикацию для редактирования или перетащите её на другой день.';
    const scroll=document.createElement('div');scroll.className='publication-scroll';
    const grid=document.createElement('div');grid.className='publication-grid';grid.dataset.mode=mode;
    for(const name of ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']){const header=document.createElement('strong');header.textContent=name;grid.append(header);}
    const events=[];
    for(const item of getContent().items){
      if(item.status==='scheduled')events.push({item,date:item.scheduledAt,label:'Публикация',move:true});
      if(item.status==='published')events.push({item,date:item.publishedAt,label:'На сайте'});
      if(['published','scheduled'].includes(item.status)&&item.unpublishAt)events.push({item,date:item.unpublishAt,label:'Снять сторис'});
    }
    events.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    let total=0;
    for(let date=new Date(start);date<=endDate;date.setUTCDate(date.getUTCDate()+1)){
      const key=dayKey(date),cell=document.createElement('section');cell.className='publication-day';cell.dataset.date=key;cell.setAttribute('aria-label',dateLabel(date));cell.classList.toggle('is-today',key===dayKey(today()));cell.classList.toggle('outside-month',mode==='month'&&date.getUTCMonth()!==anchor.getUTCMonth());
      const daily=events.filter(event=>scheduleInput(event.date).startsWith(key));cell.dataset.empty=String(!daily.length);
      const heading=document.createElement('div');heading.className='publication-day-heading';
      const label=document.createElement('strong'),compact=document.createElement('span'),full=document.createElement('span');compact.className='publication-date-compact';compact.textContent=date.getUTCDate();full.className='publication-date-full';full.textContent=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',weekday:'short',day:'numeric',month:'long'}).format(date);label.append(compact,full);
      const count=document.createElement('span');count.className='publication-day-count';count.textContent=daily.length;count.setAttribute('aria-label',`Событий: ${daily.length}`);heading.append(label,count);cell.append(heading);
      const entries=document.createElement('div');entries.className='publication-events';entries.setAttribute('role','group');entries.setAttribute('aria-label',`Публикации за ${dateLabel(date)}`);
      for(const event of daily){
        total++;
        const entry=button('',()=>edit(event.item),'publication-event');entry.dataset.kind=event.move?'scheduled':event.label==='Снять сторис'?'expiry':'published';
        const time=document.createElement('small');time.textContent=`${scheduleInput(event.date).slice(11)} · ${event.label}`;
        const name=document.createElement('span');name.textContent=event.item.title||'Без названия';entry.append(time,name);entry.title=`${event.label}: ${event.item.title}. Нажмите, чтобы открыть редактор.`;
        if(event.move&&canManage(event.item)){entry.draggable=true;entry.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',event.item.id);e.dataTransfer.effectAllowed='move';entry.classList.add('is-dragging');});entry.addEventListener('dragend',()=>{entry.classList.remove('is-dragging');grid.querySelectorAll('.is-drop-target').forEach(cell=>cell.classList.remove('is-drop-target'));});}
        entries.append(entry);
      }
      cell.append(entries);
      cell.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';cell.classList.add('is-drop-target');});
      cell.addEventListener('dragleave',e=>{if(!cell.contains(e.relatedTarget))cell.classList.remove('is-drop-target');});
      cell.addEventListener('drop',e=>{e.preventDefault();cell.classList.remove('is-drop-target');move(e.dataTransfer.getData('text/plain'),key);});
      grid.append(cell);
    }
    scroll.append(grid);root.append(toolbar,title,hint,scroll);
    if(!total){const empty=document.createElement('p');empty.className='empty-list';empty.textContent='На этот период публикаций нет.';root.append(empty);}
  }
  async function statistics() {
    if(statisticsPage){statisticsPage.refresh();return;}
    const revision=++statisticsRevision;root.setAttribute('aria-busy','true');
    try {
      const {createStatisticsPage}=await import('./statistics-page.js?v=20261210-new-year-category');
      if(revision!==statisticsRevision||currentView!=='analytics')return;
      statisticsPage=createStatisticsPage({request,getContent,openEditor});
      root.replaceChildren(statisticsPage.element);statisticsPage.mount();
    } catch(error) {if(revision===statisticsRevision)notice('Не удалось загрузить статистику. Повторите открытие.',true);}
    finally {if(revision===statisticsRevision)root.removeAttribute('aria-busy');}
  }
  return {render(view){
    currentView=view;
    root.hidden=!['calendar','analytics'].includes(view);
    if(view==='analytics'){statistics();return;}
    statisticsRevision++;root.removeAttribute('aria-busy');statisticsPage?.destroy();statisticsPage=null;
    if(view==='calendar')calendar();
  },hide(){currentView='';statisticsRevision++;root.removeAttribute('aria-busy');statisticsPage?.destroy();statisticsPage=null;root.hidden=true;}};
}
