const fields=new Map();
const pad=value=>String(value).padStart(2,'0');
const dayKey=date=>date.toISOString().slice(0,10);
const dayDate=value=>new Date(`${value}T00:00:00Z`);
const monthName=new Intl.DateTimeFormat('ru-RU',{month:'long',timeZone:'UTC'});
const fullDay=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',weekday:'long',timeZone:'UTC'});

export function syncScheduleCalendars(){
  for(const [input,button]of fields){
    const dateOnly='calendarDateOnly' in input.dataset;
    const match=(dateOnly?/^(\d{4})-(\d{2})-(\d{2})$/:/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/).exec(input.value);
    button.querySelector('span').textContent=match?`${match[3]}.${match[2]}.${match[1]}${dateOnly?'':`, ${match[4]}`}`:dateOnly?'Выберите дату':'Выберите дату и время';
    button.dataset.empty=String(!match);button.disabled=input.disabled;
  }
}

export function initScheduleCalendar(form,options={}){
  const dateOnly=Boolean(options.dateOnly),localFields=new Map();
  const popup=document.createElement('div');popup.id=options.id||'schedule-calendar';popup.className='schedule-calendar';popup.setAttribute('popover','auto');popup.setAttribute('role','dialog');popup.setAttribute('aria-label',dateOnly?'Выбор даты':'Выбор даты и времени по Москве');
  popup.innerHTML=`<div class="schedule-calendar-header"><button type="button" data-month="-1" aria-label="Предыдущий месяц"><i class="ph-bold ph-caret-left" aria-hidden="true"></i></button><h3></h3><button type="button" data-month="1" aria-label="Следующий месяц"><i class="ph-bold ph-caret-right" aria-hidden="true"></i></button></div><div class="schedule-weekdays" aria-hidden="true"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div><div class="schedule-days" role="group" aria-label="Дни месяца"></div><div class="schedule-time"><span><i class="ph-bold ph-clock" aria-hidden="true"></i>Время · МСК</span><div><input type="text" inputmode="numeric" maxlength="2" aria-label="Часы" autocomplete="off"><span aria-hidden="true">:</span><input type="text" inputmode="numeric" maxlength="2" aria-label="Минуты" autocomplete="off"></div></div><p class="schedule-calendar-error" role="alert" hidden></p><div class="schedule-calendar-actions"><button type="button" class="text-button action-button" data-calendar-today>Сегодня</button><button type="button" class="text-button action-button" data-calendar-clear>Очистить</button><button type="button" class="primary action-button" data-calendar-apply>Готово</button></div>`;
  document.body.append(popup);
  const days=popup.querySelector('.schedule-days'),[hours,minutes]=popup.querySelectorAll('input'),error=popup.querySelector('[role=alert]');
  if(dateOnly)popup.querySelector('.schedule-time').remove();
  let active=null,selected=null,view=null,minimum='',maximum='',today='',anchorRect=null;
  const isOpen=()=>popup.matches(':popover-open');
  function close(){if(isOpen())popup.hidePopover();for(const button of localFields.values())button.setAttribute('aria-expanded','false');}
  function render(){
    popup.querySelector('h3').textContent=`${monthName.format(view)} ${view.getUTCFullYear()}`;
    popup.querySelector('[data-month="-1"]').disabled=dayKey(view).slice(0,7)<=minimum.slice(0,7);
    popup.querySelector('[data-month="1"]').disabled=Boolean(maximum&&dayKey(view).slice(0,7)>=maximum.slice(0,7));
    popup.querySelector('[data-calendar-today]').disabled=today<minimum||Boolean(maximum&&today>maximum);
    const start=new Date(view);start.setUTCDate(1-((view.getUTCDay()+6)%7));days.replaceChildren();
    for(let i=0;i<42;i++){
      const date=new Date(start);date.setUTCDate(start.getUTCDate()+i);const key=dayKey(date),button=document.createElement('button');
      button.type='button';button.textContent=date.getUTCDate();button.dataset.date=key;button.disabled=key<minimum||Boolean(maximum&&key>maximum);button.classList.toggle('outside-month',date.getUTCMonth()!==view.getUTCMonth());
      button.setAttribute('aria-label',fullDay.format(date));button.setAttribute('aria-pressed',String(key===dayKey(selected)));if(key===today)button.setAttribute('aria-current','date');button.tabIndex=key===dayKey(selected)?0:-1;
      button.addEventListener('click',()=>{selected=date;view=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1));render();days.querySelector(`[data-date="${key}"]`).focus({preventScroll:true});});days.append(button);
    }
    if(!days.querySelector('button[tabindex="0"]:not(:disabled)')){const first=days.querySelector('button:not(:disabled):not(.outside-month)');if(first)first.tabIndex=0;}
  }
  function position(button){
    const rect=button.getBoundingClientRect(),box=popup.getBoundingClientRect(),gap=parseFloat(getComputedStyle(popup).getPropertyValue('--space-3'))*parseFloat(getComputedStyle(document.documentElement).fontSize);
    anchorRect=rect;
    popup.style.left=`${Math.max(0,Math.min(rect.left,innerWidth-box.width))}px`;
    const below=rect.bottom+gap,above=rect.top-box.height-gap;
    popup.style.top=`${Math.max(gap,Math.min(below+box.height<=innerHeight?below:above,innerHeight-box.height-gap))}px`;
  }
  function open(input,button){
    if(isOpen()&&active===input){close();return;}
    for(const trigger of localFields.values())trigger.setAttribute('aria-expanded','false');
    active=input;error.hidden=true;
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(part=>[part.type,part.value]));
    today=`${parts.year}-${parts.month}-${parts.day}`;minimum=today;
    if(dateOnly){minimum=input.min||'';maximum=input.max||'';}
    if(input.name==='unpublishAt'&&form.elements.scheduledAt.value.slice(0,10)>minimum)minimum=form.elements.scheduledAt.value.slice(0,10);
    const nextHour=new Date(Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day),Number(parts.hour)+1));
    const [savedDay,savedTime]=input.value.split('T'),candidate=savedDay&&Number.isFinite(dayDate(savedDay).getTime())?savedDay:dayKey(nextHour);
    selected=dayDate(candidate<minimum?minimum:maximum&&candidate>maximum?maximum:candidate);view=new Date(Date.UTC(selected.getUTCFullYear(),selected.getUTCMonth(),1));
    [hours.value,minutes.value]=savedTime?savedTime.split(':'):[pad(nextHour.getUTCHours()),'00'];
    render();if(!isOpen())popup.showPopover();button.setAttribute('aria-expanded','true');position(button);
  }
  function commit(value){
    const input=active;input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));syncScheduleCalendars();close();fields.get(input).focus({preventScroll:true});
  }
  for(const input of form.querySelectorAll(dateOnly?'input[type=date]':'input[type=datetime-local]')){
    input.type='hidden';input.dataset.scheduleInput='';if(dateOnly)input.dataset.calendarDateOnly='';const button=document.createElement('button');button.type='button';button.id=dateOnly?`${popup.id}-${input.name}`:`schedule-date-${input.name}`;button.className='select-trigger schedule-date-trigger';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',popup.id);
    button.innerHTML='<span></span><i class="ph-bold ph-calendar-blank" aria-hidden="true"></i>';
    const label=input.closest('label');button.setAttribute('aria-label',label.firstChild.textContent.trim());label.htmlFor=button.id;input.after(button);fields.set(input,button);localFields.set(input,button);button.addEventListener('click',()=>open(input,button));
  }
  popup.querySelectorAll('[data-month]').forEach(button=>button.addEventListener('click',()=>{view.setUTCMonth(view.getUTCMonth()+Number(button.dataset.month));render();position(fields.get(active));}));
  popup.querySelector('[data-calendar-today]').addEventListener('click',()=>{selected=dayDate(today);view=new Date(Date.UTC(selected.getUTCFullYear(),selected.getUTCMonth(),1));render();});
  popup.querySelector('[data-calendar-clear]').addEventListener('click',()=>commit(''));
  popup.querySelector('[data-calendar-apply]').addEventListener('click',()=>{
    if(dateOnly){commit(dayKey(selected));return;}
    if(!/^\d{1,2}$/.test(hours.value)||!/^\d{1,2}$/.test(minutes.value)||Number(hours.value)>23||Number(minutes.value)>59){error.textContent='Укажите время от 00:00 до 23:59.';error.hidden=false;position(fields.get(active));(Number(hours.value)>23||!hours.value?hours:minutes).focus();return;}
    commit(`${dayKey(selected)}T${pad(Number(hours.value))}:${pad(Number(minutes.value))}`);
  });
  for(const [input,max]of [[hours,23],[minutes,59]]){
    input.addEventListener('input',()=>{input.value=input.value.replace(/\D/g,'');error.hidden=true;});
    input.addEventListener('blur',()=>{if(input.value)input.value=pad(Number(input.value));});
    input.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();input.value=pad((Number(input.value)+(event.key==='ArrowUp'?1:-1)+max+1)%(max+1));}});
  }
  days.addEventListener('keydown',event=>{
    const button=event.target.closest('[data-date]');if(!button)return;
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];if(offset===undefined)return;
    event.preventDefault();const next=dayDate(button.dataset.date);next.setUTCDate(next.getUTCDate()+offset);if(dayKey(next)<minimum||(maximum&&dayKey(next)>maximum))return;selected=next;view=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth(),1));render();days.querySelector(`[data-date="${dayKey(next)}"]`).focus({preventScroll:true});
  });
  popup.addEventListener('toggle',event=>{if(event.newState==='closed'){for(const button of localFields.values())button.setAttribute('aria-expanded','false');}});
  popup.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();popup.querySelector('[data-calendar-apply]').click();}});
  const onEscape=event=>{if(event.key==='Escape'&&isOpen()){event.preventDefault();close();fields.get(active).focus({preventScroll:true});}};
  document.addEventListener('keydown',onEscape);
  window.addEventListener('resize',close);
  const onScroll=event=>{if(isOpen()&&!popup.contains(event.target)){const rect=fields.get(active).getBoundingClientRect();if(rect.top!==anchorRect.top||rect.left!==anchorRect.left)close();}};
  document.addEventListener('scroll',onScroll,true);
  syncScheduleCalendars();
  return ()=>{close();document.removeEventListener('keydown',onEscape);window.removeEventListener('resize',close);document.removeEventListener('scroll',onScroll,true);popup.remove();for(const [input,button]of localFields){fields.delete(input);button.remove();input.type=dateOnly?'date':'datetime-local';delete input.dataset.scheduleInput;delete input.dataset.calendarDateOnly;}};
}
