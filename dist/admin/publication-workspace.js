import {scheduleInput, scheduleDate} from './material-actions.js?v=20261203-simple-pins1';
import {summarizeInteractions, interactionStatsCard} from './interaction-stats.js?v=20261203-interactions1';
import {createAnalyticsChart} from './analytics-chart.js?v=20261204-expanded1';
import {createSiteReports} from './site-analytics-reports.js?v=20261204-expanded1';

const dayKey = date => date.toISOString().slice(0,10);
const day = key => new Date(`${key}T00:00:00Z`);
const today = () => day(scheduleInput(new Date().toISOString()).slice(0,10));
const dateLabel = date => new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}).format(date);
export function initPublicationWorkspace({getContent, openEditor, request, persist, begin, end, notice}) {
  const root = document.querySelector('#publication-view');
  let mode = 'month', anchor = today(), period = 30, metric = 'views', search = '', generation = 0;
  let chart=null,reports=null;
  const chartSettings={metric:'views',period:'30',group:'day',view:'area',start:dayKey(new Date(today().getTime()-29*86400000)),end:dayKey(today())};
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
    if(!item) return;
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
    const hint=document.createElement('p');hint.className='muted publication-hint';hint.textContent='Время по Москве. Нажмите на публикацию для редактирования или перетащите её на другой день.';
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
        if(event.move){entry.draggable=true;entry.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',event.item.id);e.dataTransfer.effectAllowed='move';entry.classList.add('is-dragging');});entry.addEventListener('dragend',()=>{entry.classList.remove('is-dragging');grid.querySelectorAll('.is-drop-target').forEach(cell=>cell.classList.remove('is-drop-target'));});}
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
    const current=++generation;
    chart?.destroy();chart=null;
    reports?.destroy();reports=null;
    root.replaceChildren();
    const toolbar=document.createElement('div');toolbar.className='publication-toolbar';
    const switcher=document.createElement('div');switcher.className='stats';
    for(const [days,title]of [[7,'7 дней'],[30,'30 дней'],[366,'Год']]){const control=button(title,()=>{period=days;statistics();},'');control.setAttribute('aria-pressed',String(days===period));switcher.append(control);}
    toolbar.append(switcher,iconButton('arrow-clockwise','Обновить статистику',statistics));
    const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');status.textContent='Загружаю статистику…';root.append(toolbar,status);
    try {
      let demonstration=false;
      const data=await request('analytics').catch(error=>{
        if(!error.message.includes('недоступна в локальном предпросмотре'))throw error;
        demonstration=true;
        const days={},searches={},devices={};
        const materials=getContent().items;
        const date=today();date.setUTCDate(date.getUTCDate()-89);
        for(let index=0;index<90;index++,date.setUTCDate(date.getUTCDate()+1)){
          const counts={};
          materials.forEach((item,offset)=>{
            const views=5+Math.round((1+Math.sin(index/6+offset))*12)+(index+offset)%9;
            counts[item.id]={views,videoStarts:['video','cartoon','playlist','story'].includes(item.type)?Math.floor(views/3):0,storyClicks:item.type==='story'&&item.linkedId?Math.floor(views/4):0};
          });
          days[dayKey(date)]=counts;
          searches[dayKey(date)]={a:{query:'динозавры',count:3+index%7,empty:0},b:{query:'космос',count:2+index%4,empty:1},c:{query:'опыты с водой',count:1+index%3,empty:1+index%3}};
          devices[dayKey(date)]={a:{type:'mobile',os:'Android',browser:'Chrome',count:18+index%12},b:{type:'mobile',os:'iOS',browser:'Safari',count:12+index%8},c:{type:'tablet',os:'iPadOS',browser:'Safari',count:5+index%4},d:{type:'desktop',os:'Windows',browser:'Edge',count:9+index%6}};
        }
        return {days,searches,devices};
      });
      if(current!==generation||root.hidden)return;
      const cutoff=today();cutoff.setUTCDate(cutoff.getUTCDate()-period+1);
      const counts=new Map();const metrics=['views','videoStarts','storyClicks'];
      for(const [date,items] of Object.entries(data.days||{}))if(date>=dayKey(cutoff))for(const [id,values]of Object.entries(items)){
        const count=counts.get(id)||{views:0,videoStarts:0,storyClicks:0};for(const metric of metrics)count[metric]+=values[metric]||0;counts.set(id,count);
      }
      status.classList.add('analytics-note');status.textContent=`${dateLabel(cutoff)} — ${dateLabel(today())} · Москва`;
      if(demonstration){
        const note=document.createElement('p');note.className='publication-hint';note.setAttribute('role','note');
        const label=document.createElement('strong');label.textContent='Демонстрационный режим. ';
        note.append(label,'Здесь показаны вымышленные значения для проверки интерфейса. Настоящая статистика доступна на сервере сайта.');
        root.prepend(note);
      }
      reports=createSiteReports(data,dayKey(today()));
      chart=createAnalyticsChart(data,chartSettings,dayKey(today()),getContent().items,{onRangeChange:range=>reports.updateRange(range)});
      toolbar.before(chart.element);
      const totals={views:0,videoStarts:0,storyClicks:0};for(const values of counts.values())for(const metric of metrics)totals[metric]+=values[metric];
      const labels={views:'Просмотры',videoStarts:'Запуски видео',storyClicks:'Переходы из сторис'};
      const typeLabels={article:'Статья',story:'Сторис',video:'Видео',playlist:'Плейлист',cartoon:'Мультфильм',audio:'Аудио',game:'Игра'};
      const summary=document.createElement('div');summary.className='analytics-summary';
      const listHeading=document.createElement('div');listHeading.className='analytics-list-heading';
      const listTitle=document.createElement('h2');listTitle.className='publication-title';
      const listCount=document.createElement('span');listCount.className='muted';listHeading.append(listTitle,listCount);
      const searchControls=document.createElement('div');searchControls.className='list-controls analytics-search';
      const searchLabel=document.createElement('label');searchLabel.className='search-label';
      const searchDescription=document.createElement('span');searchDescription.className='sr-only';searchDescription.textContent='Поиск материала в статистике';
      const searchInput=document.createElement('input');searchInput.type='search';searchInput.placeholder='Поиск по названию';searchInput.value=search;searchLabel.append(searchDescription,searchInput);searchControls.append(searchLabel);
      const list=document.createElement('div');list.className='analytics-list';
      const empty=document.createElement('p');empty.className='analytics-empty';empty.hidden=true;
      const items=new Map(getContent().items.map(item=>[item.id,item]));
      const renderList=()=>{
        summary.querySelectorAll('button').forEach(control=>control.setAttribute('aria-pressed',String(control.dataset.metric===metric)));
        listTitle.textContent=labels[metric];
        const query=search.trim().toLocaleLowerCase('ru-RU');
        const rows=[...counts.entries()].filter(([,values])=>values[metric]>0).map(([id,values])=>({id,values,item:items.get(id)}))
          .filter(({id,item})=>(item?.title||`Удалённый материал (${id})`).toLocaleLowerCase('ru-RU').includes(query))
          .sort((a,b)=>b.values[metric]-a.values[metric]||(a.item?.title||a.id).localeCompare(b.item?.title||b.id,'ru-RU'));
        listCount.textContent=`Материалов: ${rows.length}`;list.replaceChildren();
        for(const {id,values,item} of rows){
          const row=document.createElement(item&&item.status!=='trashed'?'button':'div');row.className='analytics-entry';
          if(row.tagName==='BUTTON'){row.type='button';row.addEventListener('click',()=>openEditor(id));}
          const copy=document.createElement('span');copy.className='analytics-entry-copy';
          const name=document.createElement('strong');name.textContent=item?.title||`Удалённый материал (${id})`;
          const kind=document.createElement('small');kind.textContent=item?`${typeLabels[item.type]||'Материал'}${item.status==='trashed'?' · в корзине':''}`:'Материал удалён';copy.append(name,kind);
          const value=document.createElement('strong');value.className='analytics-entry-value';value.textContent=values[metric].toLocaleString('ru-RU');
          row.append(copy,value);if(row.tagName==='BUTTON')row.insertAdjacentHTML('beforeend','<i class="ph-bold ph-caret-right" aria-hidden="true"></i>');list.append(row);
        }
        empty.hidden=rows.length>0;empty.textContent=query?'По вашему запросу событий нет.':'За этот период событий нет.';
      };
      metrics.forEach(key=>{const card=button('',()=>{metric=key;renderList();},'analytics-metric');card.dataset.metric=key;const value=document.createElement('strong'),caption=document.createElement('span');value.textContent=totals[key].toLocaleString('ru-RU');caption.textContent=labels[key];card.append(value,caption);summary.append(card);});
      searchInput.addEventListener('input',()=>{search=searchInput.value;renderList();});
      status.after(summary,listHeading,searchControls,list,empty);renderList();
      const interactions=summarizeInteractions(data,getContent().items.filter(item=>item.status==='published'),dayKey(cutoff));
      if(interactions.length){
        const section=document.createElement('section');section.className='analytics-interactions';
        const heading=document.createElement('h2');heading.className='publication-title';heading.textContent='Опросы и викторины';
        const cards=document.createElement('div');cards.className='interaction-stat-list';cards.append(...interactions.map(entry=>interactionStatsCard(entry,edit)));
        section.append(heading,cards);root.append(section);
      }
      root.append(reports.element);reports.mount();chart.mount();
    }catch(error){if(current!==generation)return;status.textContent=error.message;root.append(button('Повторить',statistics));}
  }
  return {render(view){generation++;chart?.destroy();chart=null;reports?.destroy();reports=null;root.hidden=!['calendar','analytics'].includes(view);if(!root.hidden)(view==='calendar'?calendar():statistics());},hide(){generation++;chart?.destroy();chart=null;reports?.destroy();reports=null;root.hidden=true;}};
}
