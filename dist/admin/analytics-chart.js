import {mountSelects,syncSelects} from './ui.js?v=20261205-performance1';
import {initScheduleCalendar,syncScheduleCalendars} from './schedule-calendar.js?v=20261204-date-range1';
import {chartDetails,comparisonText,readChartSettings,saveChartSettings,cleanChartSettings} from './analytics-chart-details.js?v=20261210-new-year-category';
import {titleButton,makeTable,appendRow,listFooter,pageSize} from './statistics-utils.js?v=20261204-review5';

const key = date => date.toISOString().slice(0,10);
const date = value => new Date(`${value}T00:00:00Z`);
const shift = (value, days) => {const result=date(value);result.setUTCDate(result.getUTCDate()+days);return key(result);};
const labels={views:'Просмотры',videoStarts:'Запуски видео',storyClicks:'Переходы из сторис'};
const valuesStep=5;
const formatDate=value=>new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(date(value));
const number=value=>value.toLocaleString('ru-RU');

export function chartScale(values, fromZero=false) {
  let low=Infinity,high=0;for(const value of values)if(Number.isFinite(value)){low=Math.min(low,value);high=Math.max(high,value);}
  if(!values.length||high===0)return {min:0,max:4,step:1};
  const span=high-low||Math.max(1,high*.08),padding=span*.18;
  const lower=fromZero?0:Math.max(0,low-padding),upper=high+padding;
  const rough=(upper-lower)/4,power=10**Math.floor(Math.log10(rough));
  const step=Math.max(1,([1,2,5,10].find(factor=>factor*power>=rough)||10)*power);
  return {min:Math.floor(lower/step)*step,max:Math.ceil(upper/step)*step,step};
}

export function chartRange(data, settings, today) {
  const first=[...Object.keys(data.days||{}),...Object.keys(data.devices||{})].filter(value=>value<=today).sort()[0]||today;
  if(settings.period==='custom')return {start:settings.start,end:settings.end};
  return {start:settings.period==='all'?first:shift(today,1-Number(settings.period)),end:today};
}
export function chartSeries(data, settings, range) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(range.start)||!/^\d{4}-\d{2}-\d{2}$/.test(range.end)||!Number.isFinite(+date(range.start))||!Number.isFinite(+date(range.end))||range.start>range.end)return [];
  const recorded=Object.keys(data.days||{}).filter(value=>value<=range.end).sort(),first=recorded[0],last=recorded.at(-1);
  if(!first||last<range.start)return [];
  const groups=new Map();
  for(let current=range.start<first?first:range.start;current<=last;current=shift(current,1)){
    const stamp=date(current);
    if(settings.group==='week')stamp.setUTCDate(stamp.getUTCDate()-(stamp.getUTCDay()+6)%7);
    if(settings.group==='month')stamp.setUTCDate(1);
    const group=key(stamp),entry=groups.get(group)||{start:current,end:current,value:0,materials:new Map()};
    entry.end=current;
    for(const [id,counts]of Object.entries(data.days?.[current]||{})){
      const raw=Number(counts[settings.metric]),value=Number.isFinite(raw)?Math.max(0,raw):0;
      entry.value+=value;
      if(value)entry.materials.set(id,(entry.materials.get(id)||0)+value);
    }
    groups.set(group,entry);
  }
  return [...groups.values()].map(entry=>({...entry,materials:[...entry.materials].map(([id,value])=>({id,value})).sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id,'ru'))}));
}
const svgNode=(tag,attrs={})=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [name,value]of Object.entries(attrs))node.setAttribute(name,value);return node;};
const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;};
// Horizontal control points keep the curve smooth without inventing peaks between days.
function curve(points){return points.map(([x,y],index)=>{if(!index)return `M${x},${y}`;const [px,py]=points[index-1],mid=(px+x)/2;return `C${mid},${py} ${mid},${y} ${x},${y}`;}).join(' ');}
let serial=0;
const loadedSettings=new WeakSet();
export function createAnalyticsChart(data, settings, today, items=[],options={}) {
  if(!loadedSettings.has(settings)){Object.assign(settings,readChartSettings());loadedSettings.add(settings);}
  settings.breakdown||='none';settings.compare??=false;settings.hidden||=[];
  settings.scale||='auto';
  const materials=new Map(items.map(item=>[item.id,item.title]));
  const card=element('section','analytics-chart');card.setAttribute('aria-label','График статистики');
  const heading=element('h2','publication-title','Динамика событий');
  const header=element('div','analytics-chart-header'),summary=element('dl','analytics-chart-overview');
  const totalLabel=element('dt',''),total=element('dd','analytics-chart-total'),averageLabel=element('dt',''),average=element('dd','analytics-chart-total');
  for(const [label,value]of [[totalLabel,total],[averageLabel,average]]){const metric=element('div','');metric.append(label,value);summary.append(metric);}
  header.append(heading,summary);
  const controls=element('div','analytics-chart-controls');
  const controlMap=new Map();
  const makeSelect=(caption,field,options)=>{
    const label=element('label','analytics-chart-field',caption),select=element('select','');
    select.setAttribute('aria-label',caption);
    select.dataset.uiState='statistics';
    select.dataset.chartSetting=field;
    for(const [value,title]of options){const option=element('option','',title);option.value=value;select.append(option);}
    select.value=settings[field];select.addEventListener('change',()=>{settings[field]=select.value;update();});label.append(select);controls.append(label);controlMap.set(field,select);return select;
  };
  makeSelect('Показатель','metric',Object.entries(labels));
  makeSelect('Период','period',[['7','7 дней'],['30','30 дней'],['90','90 дней'],['all','Всё время'],['custom','Свой период']]);
  makeSelect('По времени','group',[['day','По дням'],['week','По неделям'],['month','По месяцам']]);
  makeSelect('Показать отдельно','breakdown',[['none','Все вместе'],['type','По типам материалов'],['category','По разделам'],['age','По возрастам']]);
  const dates=element('div','analytics-chart-dates');
  const firstStored=[...Object.keys(data.days||{}),...Object.keys(data.devices||{})].filter(value=>value<=today).sort()[0]||today;
  const earliest=firstStored<shift(today,-365)?firstStored:shift(today,-365);
  for(const [field,caption]of [['start','С'],['end','По']]){
    const label=element('label','analytics-chart-field',caption),input=element('input','');input.type='date';input.name=field;input.value=settings[field];input.min=earliest;input.max=today;input.required=true;
    input.addEventListener('change',()=>{settings[field]=input.value;update();});label.append(input);dates.append(label);
  }
  const filters=element('div','statistics-global-filters'),primary=element('div','analytics-chart-controls');
  const globalRangeNote=element('p','analytics-note'),globalRangeError=element('p','statistics-range-error');globalRangeNote.setAttribute('role','status');globalRangeError.setAttribute('role','alert');
  if(options.externalControls){for(const field of ['period','metric'])primary.append(controlMap.get(field).closest('label'));filters.append(primary,dates,globalRangeNote,globalRangeError);}
  const types=element('div','stats analytics-chart-types');types.setAttribute('role','group');types.setAttribute('aria-label','Вид графика');
  for(const [value,caption,icon]of [['bar','Столбцы','chart-bar'],['line','Линия','chart-line'],['area','Область','chart-line-up']]){
    const button=element('button','');button.type='button';button.title=caption;button.setAttribute('aria-label',caption);button.dataset.view=value;
    const glyph=element('i',`ph-bold ph-${icon}`);glyph.setAttribute('aria-hidden','true');button.append(glyph);button.addEventListener('click',()=>{settings.view=value;initial=true;previous=new Map();update();});types.append(button);
  }
  const viewField=element('div','analytics-chart-field statistics-chart-view');viewField.append(element('span','','Вид графика'),types);controls.append(viewField);
  const note=element('p','analytics-note');note.setAttribute('role','status');
  const scaleControls=element('div','stats analytics-chart-scale');scaleControls.setAttribute('role','group');scaleControls.setAttribute('aria-label','Масштаб графика');
  for(const [value,title]of [['auto','По значениям'],['zero','От нуля']]){
    const button=element('button','',title);button.type='button';button.dataset.scale=value;
    button.title=value==='auto'?'Подстроить шкалу под значения, чтобы видеть изменения':'Показать полную шкалу от нуля';
    button.addEventListener('click',()=>{settings.scale=value;update();});scaleControls.append(button);
  }
  const caption=element('div','analytics-chart-caption');caption.append(note,scaleControls);
  const optionsBar=element('div','analytics-chart-options'),compareGroup=element('div','stats analytics-chart-compare'),compare=element('button','','Сравнить с прошлым периодом');compare.type='button';
  compare.addEventListener('click',()=>{settings.compare=!settings.compare;update();});compareGroup.append(compare);
  const reset=element('button','secondary action-button statistics-chart-reset');reset.type='button';reset.title='Сбросить настройки графика';reset.setAttribute('aria-label','Сбросить настройки графика');reset.append(element('i','ph-bold ph-arrow-counter-clockwise'));reset.addEventListener('click',()=>{
    Object.assign(settings,{metric:'views',period:'30',group:'day',view:'bar',scale:'auto',breakdown:'none',compare:false,hidden:[],start:shift(today,-29),end:today});
    for(const select of controlMap.values()){const field=select.dataset.chartSetting;select.value=settings[field];}
    for(const input of dates.querySelectorAll('input'))input.value=settings[input.name];
    syncScheduleCalendars();
    unmountSelects?.();unmountSelects=mountSelects(options.externalControls?filters:card);if(options.externalControls)unmountAdvancedSelects?.();if(options.externalControls)unmountAdvancedSelects=mountSelects(card);
    initial=true;previous=new Map();update();
  });optionsBar.append(compareGroup,reset);
  const legend=element('div','analytics-chart-legend'),detailNote=element('p','analytics-note'),empty=element('p','analytics-empty');empty.setAttribute('role','status');
  const plot=element('div','analytics-chart-plot'),svg=svgNode('svg',{role:'img',tabindex:'0','aria-label':'График. Стрелки влево и вправо — выбор даты.'});
  const tooltip=element('div','analytics-chart-tooltip');tooltip.hidden=true;tooltip.tabIndex=0;tooltip.setAttribute('aria-label','События по материалам');
  const tipState=element('span','analytics-chart-tooltip-pin');tipState.setAttribute('role','img');tipState.setAttribute('aria-label','Точка закреплена');
  const pinIcon=element('i','ph-bold ph-push-pin');pinIcon.setAttribute('aria-hidden','true');tipState.append(pinIcon);
  const valuesTable=element('section','statistics-values'),valuesTitle=element('h3','statistics-values-title'),valuesBody=element('div');valuesTable.append(valuesTitle,valuesBody);
  if(options.externalControls){summary.hidden=true;controls.classList.add('statistics-chart-toolbar');controls.append(compareGroup,scaleControls,reset);plot.append(svg,tooltip);card.append(header,controls,caption,legend,detailNote,plot,empty,valuesTable);}else{caption.append(scaleControls);plot.append(svg,tooltip);card.append(header,controls,dates,optionsBar,caption,legend,detailNote,plot,empty,valuesTable);}
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,series=[],model={lines:[],compared:[]},visible=[],geometry=null,previous=new Map(),active=0,disposed=false,initial=true,lastWidth=0,unmountSelects=null,unmountAdvancedSelects=null,unmountCalendar=null,tooltipKey='',modelKey='',tablePage=1;
  let tooltipPinned=false;
  const setTipPinned=value=>{
    tooltipPinned=value;plot.dataset.pinned=String(value);
  };
  setTipPinned(false);
  const hideTip=()=>{setTipPinned(false);tooltip.hidden=true;tooltipKey='';svg.querySelector('.analytics-chart-cursor')?.setAttribute('visibility','hidden');};
  function showTip(index,pointerX=null){
    if(!series.length||!geometry)return;
    active=Math.max(0,Math.min(series.length-1,index));
    const entry=series[active],{left,right,top,bottom,width,ys}=geometry;
    const x=left+(right-left)*(settings.view==='bar'?(active+.5)/series.length:series.length===1?.5:active/(series.length-1)),y=ys[active];
    let cursor=svg.querySelector('.analytics-chart-cursor');
    if(!cursor){cursor=svgNode('g',{class:'analytics-chart-cursor'});cursor.append(svgNode('line'),svgNode('circle'));svg.append(cursor);}
    cursor.setAttribute('visibility','visible');
    const [line,dot]=cursor.children;
    for(const [name,value]of Object.entries({x1:x,x2:x,y1:top,y2:bottom}))line.setAttribute(name,value);
    dot.setAttribute('cx',x);dot.setAttribute('cy',y);
    const nextKey=`${settings.metric}:${entry.start}:${entry.end}`;
    if(tooltipKey!==nextKey){
      const heading=element('div','analytics-chart-tooltip-heading');heading.setAttribute('role','status');
      heading.append(tipState);
      heading.append(element('span','',entry.start===entry.end?formatDate(entry.start):`${formatDate(entry.start)} — ${formatDate(entry.end)}`),element('strong','',`${labels[settings.metric]}: ${number(entry.value)}`));
      const compared=model.compared[active];
      if(settings.compare){heading.append(element('span','analytics-chart-comparison',`${formatDate(compared.start)} — ${formatDate(compared.end)}`),element('span','analytics-chart-comparison',compared.value===null?'Нет данных за прошлый период':`Ранее: ${number(compared.value)} · ${comparisonText(entry.value,compared.value)}`));}
      const details=element('div','analytics-chart-tooltip-details');details.tabIndex=0;
      if(settings.breakdown!=='none')for(const line of visible){const row=element('div','analytics-chart-material analytics-chart-series-info'),values=element('div','analytics-chart-series-values');row.dataset.color=line.color;values.append(element('strong','',number(line.values[active])));if(settings.compare)values.append(element('small','',line.previous[active]===null?'Нет данных':`Ранее: ${number(line.previous[active])} · ${comparisonText(line.values[active],line.previous[active])}`));row.append(element('span','',line.title),values);details.append(row);}
      const list=element('ul','analytics-chart-materials');list.setAttribute('aria-label','Материалы за выбранный период');
      const search=element('input','statistics-tooltip-search');search.type='search';search.placeholder='Найти материал';search.setAttribute('aria-label','Найти материал в подсказке');
      const sort=element('button','text-button action-button statistics-tooltip-sort');sort.type='button';sort.title='Изменить сортировку списка материалов';
      const sortIcon=element('i'),sortLabel=element('span');sortIcon.setAttribute('aria-hidden','true');sort.append(sortIcon,sortLabel);
      const sortModes=[{label:'По убыванию',icon:'sort-descending',compare:(a,b)=>b.value-a.value},{label:'По возрастанию',icon:'sort-ascending',compare:(a,b)=>a.value-b.value},{label:'По названию',icon:'text-aa',compare:(a,b)=>materials.get(a.id).localeCompare(materials.get(b.id),'ru')}];
      let sortIndex=0,limit=pageSize;
      const updateSort=()=>{sortIcon.className=`ph-bold ph-${sortModes[sortIndex].icon}`;sortLabel.textContent=sortModes[sortIndex].label;};updateSort();
      const footer=element('div');
      function renderMaterials(){
        const query=search.value.trim().toLocaleLowerCase('ru-RU'),rows=entry.materials.filter(row=>materials.has(row.id)&&materials.get(row.id).toLocaleLowerCase('ru-RU').includes(query)).sort(sortModes[sortIndex].compare);
        limit=Math.min(limit,Math.max(pageSize,Math.ceil(rows.length/pageSize)*pageSize));
        list.replaceChildren();for(const {id,value}of rows.slice(limit-pageSize,limit)){const row=element('li','analytics-chart-material');row.append(titleButton(materials.get(id)),element('strong','',number(value)));list.append(row);}
        footer.replaceChildren(rows.length?listFooter(limit/pageSize,rows.length,page=>{limit=page*pageSize;renderMaterials();}):element('p','analytics-chart-tooltip-empty','Материалов по этому запросу нет.'));
      }
      search.addEventListener('input',()=>{limit=pageSize;renderMaterials();});sort.addEventListener('click',()=>{sortIndex=(sortIndex+1)%sortModes.length;updateSort();limit=pageSize;renderMaterials();});
      if(entry.materials.some(row=>materials.has(row.id))){details.append(search,sort,list,footer);renderMaterials();}tooltip.replaceChildren(heading,...(details.childElementCount?[details]:[]));
      tooltipKey=nextKey;
    }
    tooltip.hidden=false;
    const style=getComputedStyle(tooltip),rootFont=parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap=parseFloat(style.getPropertyValue('--space-3'))*rootFont;
    const sideGap=Math.min(parseFloat(style.getPropertyValue('--space-13'))*rootFont*2,width/4);
    const anchor=Math.max(0,Math.min(width,pointerX??x)),rightSpace=width-anchor,leftSpace=anchor;
    tooltip.style.maxWidth='';
    const tipWidth=tooltip.offsetWidth;
    const placeRight=rightSpace>=tipWidth+sideGap||(leftSpace<tipWidth+sideGap&&rightSpace>=leftSpace);
    tooltip.style.maxWidth=`${Math.max(0,(placeRight?rightSpace:leftSpace)-sideGap)}px`;
    tooltip.style.left=`${placeRight?anchor+sideGap:anchor-sideGap-tooltip.offsetWidth}px`;
    tooltip.style.top=`${Math.max(0,Math.min(bottom-tooltip.offsetHeight,y-tooltip.offsetHeight-gap))}px`;
  }
  function draw(animate=true){
    if(disposed||!card.isConnected)return;
    cancelAnimationFrame(frame);hideTip();
    const style=getComputedStyle(plot),width=plot.clientWidth,height=plot.clientHeight;
    if(!width||!height)return;
    lastWidth=width;
    const lanes=visible.flatMap(line=>[{...line,laneId:line.id,values:line.values,comparison:false},...(settings.compare?[{...line,laneId:`${line.id}:previous`,values:line.previous,comparison:true}]:[])]);
    const scale=chartScale(lanes.flatMap(line=>line.values.filter(value=>value!==null)),settings.view==='bar'||settings.scale==='zero');
    const font=parseFloat(style.fontSize),measure=document.createElement('canvas').getContext('2d');measure.font=style.font;
    const left=Math.max(font*3.5,measure.measureText(number(scale.max)).width+font),right=width-font,top=font,bottom=height-font*3;
    const ys=visible[0]?.values.map(value=>bottom-(value-scale.min)/(scale.max-scale.min)*(bottom-top))||series.map(()=>bottom);
    svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    svg.setAttribute('aria-label',`${labels[settings.metric]}. ${note.textContent}. Стрелки влево и вправо — выбор даты.`);
    const clipId=`analytics-clip-${++serial}`,defs=svgNode('defs');
    const clip=svgNode('clipPath',{id:clipId}),reveal=svgNode('rect',{x:left,y:0,width:right-left,height});clip.append(reveal);defs.append(clip);svg.append(defs);
    for(let value=scale.min;value<=scale.max;value+=scale.step){
      const y=bottom-(bottom-top)*(value-scale.min)/(scale.max-scale.min);
      svg.append(svgNode('line',{x1:left,x2:right,y1:y,y2:y,class:'analytics-chart-grid'}));
      const text=svgNode('text',{x:left-font/2,y:y+font/3,'text-anchor':'end',class:'analytics-chart-tick'});text.textContent=number(value);svg.append(text);
    }
    const labelCount=Math.max(2,Math.floor((right-left)/(font*6))),stride=Math.max(1,Math.ceil((series.length-1)/(labelCount-1)));
    series.forEach((entry,index)=>{if(index%stride&&index!==series.length-1)return;if(index!==series.length-1&&series.length-1-index<stride*.65)return;
      const barView=settings.view==='bar',x=left+(right-left)*(barView?(index+.5)/series.length:series.length===1?.5:index/(series.length-1)),text=svgNode('text',{x,y:height-font/2,'text-anchor':barView||series.length===1?'middle':index===0?'start':index===series.length-1?'end':'middle'});
      text.textContent=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'short'}).format(date(entry.start));svg.append(text);
    });
    const marks=svgNode('g',{'clip-path':`url(#${clipId})`});svg.append(marks);
    const shapes=lanes.map((lane,laneIndex)=>{
      const group=svgNode('g',{'data-color':lane.color,class:lane.comparison?'analytics-chart-previous':''}),id=`analytics-gradient-${serial}-${laneIndex}`;
      const gradient=svgNode('linearGradient',{id,x1:0,y1:0,x2:0,y2:1,gradientUnits:'objectBoundingBox','data-color':lane.color});
      gradient.append(svgNode('stop',{offset:'0%',class:'analytics-chart-stop'}),svgNode('stop',{offset:'100%',class:'analytics-chart-stop analytics-chart-stop-end'}));defs.append(gradient);
      const area=svgNode('path',{fill:`url(#${id})`}),line=svgNode('path',{class:'analytics-chart-line',fill:'none'});
      if(settings.view==='area'&&!lane.comparison)group.append(area);if(settings.view!=='bar')group.append(line);
      const bars=settings.view==='bar'?series.map(()=>{const bar=svgNode('rect',{class:'analytics-chart-bar'});group.append(bar);return bar;}):[];
      const valueLabels=settings.view==='bar'&&series.length<=7&&lanes.length===1?series.map((_,index)=>{const label=svgNode('text',{class:'analytics-chart-value-label','text-anchor':'middle'});label.textContent=number(lane.values[index]);group.append(label);return label;}):[];
      const dot=svgNode('circle',{class:'analytics-chart-single'});if(series.length===1&&settings.view!=='bar')group.append(dot);marks.append(group);
      return {lane,area,line,bars,valueLabels,dot,target:lane.values.map(value=>value===null?null:bottom-(value-scale.min)/(scale.max-scale.min)*(bottom-top)),old:previous.get(lane.laneId)||series.map(()=>bottom)};
    });
    const first=initial;initial=false;const started=performance.now();
    function paint(now){
      const progress=!animate||motion.matches?1:Math.max(0,Math.min(1,(now-started)/650)),eased=1-(1-progress)**3;
      shapes.forEach(({lane,area,line,bars,valueLabels,dot,target,old},laneIndex)=>{
        const current=target.map((y,index)=>{if(y===null)return null;const at=target.length===1?(old.length-1)/2:index/(target.length-1)*(old.length-1),lo=Math.floor(at),hi=Math.min(old.length-1,lo+1);const before=(old[lo]??bottom)+((old[hi]??bottom)-(old[lo]??bottom))*(at-lo);return first&&settings.view!=='bar'?y:before*(1-eased)+y*eased;});
        const points=current.map((y,index)=>y===null?null:[left+(right-left)*(current.length===1?.5:index/(current.length-1)),y]);
        let segment=[],path='';for(const point of [...points,null]){if(point)segment.push(point);else{if(segment.length)path+=curve(segment)+' ';segment=[];}}line.setAttribute('d',path.trim());
        if(points.length&&points.every(Boolean))area.setAttribute('d',`${curve(points)} L${points.at(-1)[0]},${bottom} L${points[0][0]},${bottom} Z`);
        const slot=(right-left)/Math.max(1,series.length),rootStyle=getComputedStyle(document.documentElement),maxBarWidth=parseFloat(rootStyle.getPropertyValue('--control-height-standard'))*parseFloat(rootStyle.fontSize),barWidth=Math.min(slot*.8/lanes.length,maxBarWidth);
        bars.forEach((bar,index)=>{const x=left+slot*(index+.5)-barWidth*lanes.length/2+laneIndex*barWidth,y=current[index];bar.setAttribute('x',x);bar.setAttribute('y',y??bottom);bar.setAttribute('width',barWidth);bar.setAttribute('height',y===null?0:Math.max(0,bottom-y));if(valueLabels[index]){valueLabels[index].setAttribute('x',x+barWidth/2);valueLabels[index].setAttribute('y',Math.max(top+font,(y??bottom)-font/2));}});
        if(points[0]){dot.setAttribute('cx',points[0][0]);dot.setAttribute('cy',points[0][1]);}else dot.setAttribute('visibility','hidden');
        previous.set(lane.laneId,current);
      });
      reveal.setAttribute('width',first&&settings.view!=='bar'?(right-left)*eased:right-left);
      geometry={left,right,top,bottom,width,ys:previous.get(visible[0]?.id)||ys};
      if(progress<1)frame=requestAnimationFrame(paint);
    }
    paint(started);
  }
  function update(){
    dates.hidden=settings.period!=='custom';
    types.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===settings.view)));
    const range=chartRange(data,settings,today);
    const valid=Number.isFinite(date(range.start).getTime())&&Number.isFinite(date(range.end).getTime())&&key(date(range.start))===range.start&&key(date(range.end))===range.end&&range.start<=range.end&&range.end<=today&&(settings.period!=='custom'||[...dates.querySelectorAll('input')].every(input=>/^\d{4}-\d{2}-\d{2}$/.test(input.value)&&input.value>=input.min&&input.value<=input.max));
    const nextModelKey=JSON.stringify([range.start,range.end,valid,settings.metric,settings.group,settings.breakdown,settings.compare]);
    if(modelKey!==nextModelKey){modelKey=nextModelKey;series=valid?chartSeries(data,settings,range):[];model=series.length?chartDetails(data,settings,range,series,items):{lines:[],compared:[]};tablePage=1;}
    visible=model.lines.filter(line=>!settings.hidden.includes(line.id));
    legend.replaceChildren();legend.hidden=settings.breakdown==='none';
    for(const line of model.lines){const button=element('button','',`${line.color+1}. ${line.title}`);button.type='button';button.dataset.color=line.color;button.dataset.series=line.id;button.setAttribute('aria-pressed',String(!settings.hidden.includes(line.id)));button.prepend(element('span','analytics-chart-swatch'));button.addEventListener('click',()=>{settings.hidden=settings.hidden.includes(line.id)?settings.hidden.filter(id=>id!==line.id):[...settings.hidden,line.id];update();[...legend.children].find(node=>node.dataset.series===line.id)?.focus({preventScroll:true});});legend.append(button);}
    compare.setAttribute('aria-pressed',String(settings.compare));
    const hints=[];if(settings.compare)hints.push('Пунктир — предыдущий период.');if(settings.compare&&model.compared.some(point=>point.value===null))hints.push('Для части предыдущего периода нет сохранённых данных.');
    if(settings.breakdown==='age')hints.push('Возрастные метки материалов могут пересекаться.');if(settings.breakdown!=='none')hints.push('Разбивка по текущим свойствам материалов.');
    if(settings.breakdown!=='none')hints.push('Скрытие линий меняет только график; итог и список материалов включают всё.');
    detailNote.textContent=hints.join(' ');detailNote.hidden=!hints.length;
    const sum=series.reduce((count,entry)=>count+entry.value,0),unit={day:'за день',week:'за неделю',month:'за месяц'}[settings.group];
    totalLabel.textContent={views:'Всего просмотров',videoStarts:'Всего запусков видео',storyClicks:'Всего переходов из сторис'}[settings.metric];
    averageLabel.textContent=`В среднем ${unit}`;
    total.textContent=number(sum);average.textContent=number(series.length?Math.round(sum/series.length):0);
    const hasEvents=sum>0||(settings.compare&&model.compared.some(point=>point.value>0));plot.hidden=!series.length||!hasEvents||!visible.length;empty.hidden=!plot.hidden;
    empty.textContent=!valid?'Выберите корректный период.':!series.length?'За этот период нет сохранённой истории графика. Выберите другой период или показатель.':!hasEvents?'За выбранный период событий нет. Попробуйте другой период или показатель.':!model.lines.length?'Для выбранной разбивки нет доступных материалов.':'Все линии скрыты. Выберите нужные в легенде.';
    scaleControls.querySelectorAll('button').forEach(button=>{button.disabled=settings.view==='bar'&&button.dataset.scale==='auto';button.setAttribute('aria-pressed',String(button.dataset.scale===(settings.view==='bar'?'zero':settings.scale)));});
    scaleControls.hidden=settings.view==='bar';
    note.textContent=valid?`${formatDate(range.start)} — ${formatDate(range.end)} · Москва`:'Выберите даты в пределах доступной истории: начало периода должно быть не позже конца.';
    globalRangeNote.hidden=!valid||settings.period!=='custom';globalRangeNote.textContent=valid?note.textContent:'';globalRangeError.hidden=valid;globalRangeError.textContent=valid?'':'Укажите обе даты в пределах доступной истории. Начало периода должно быть не позже конца.';if(options.externalControls)caption.hidden=true;
    if(options.externalControls)heading.textContent=`${labels[settings.metric]} ${settings.group==='day'?'по дням':settings.group==='week'?'по неделям':'по месяцам'}`;
    valuesTitle.textContent=`${labels[settings.metric]} ${settings.group==='day'?'по датам':settings.group==='week'?'по неделям':'по месяцам'}`;
    saveChartSettings(settings);
    const selectedRange=valid&&range.start<=range.end?range:{start:'',end:''};
    options.onRangeChange?.(selectedRange);
    options.onSelectionChange?.({range:selectedRange,metric:settings.metric,settings:{...settings,hidden:[...settings.hidden]},average:series.length?Math.round(sum/series.length):0,averageUnit:unit});
    valuesTable.hidden=plot.hidden;if(!valuesTable.hidden)renderValues();
    draw();
  }
  const inspectPoint=event=>{if(!geometry)return;const rect=svg.getBoundingClientRect(),pointerX=event.clientX-rect.left,fraction=(pointerX-geometry.left)/(geometry.right-geometry.left);showTip(settings.view==='bar'?Math.floor(fraction*series.length):Math.round(fraction*(series.length-1)),pointerX);};
  svg.addEventListener('pointermove',event=>{if(!tooltipPinned)inspectPoint(event);});
  svg.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    if(tooltipPinned){hideTip();return;}
    setTipPinned(true);
    inspectPoint(event);
    if(tooltip.hidden)setTipPinned(false);
  });
  const dismissOutside=event=>{if(!plot.contains(event.target))hideTip();};
  plot.addEventListener('pointerleave',event=>{if(!tooltipPinned&&event.pointerType!=='touch')hideTip();});
  plot.addEventListener('focusout',event=>{if(!tooltipPinned&&!plot.contains(event.relatedTarget))hideTip();});
  tooltip.addEventListener('keydown',event=>{if(event.key==='Escape'){hideTip();svg.focus();}});
  svg.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape')hideTip();else showTip(event.key==='Home'?0:event.key==='End'?series.length-1:active+(event.key==='ArrowRight'?1:-1));}});
  function renderValues(){
    const grouped=settings.breakdown!=='none',columns=[['Дата'],...(grouped?[['Группа']]:[]),[labels[settings.metric],'statistics-number'],...(settings.compare?[['Ранее','statistics-number']]:[])];
    const dates=series.map((_,index)=>index).reverse(),total=dates.length;tablePage=Math.min(tablePage,Math.max(1,Math.ceil(total/valuesStep)));
    const {table,body}=makeTable('Значения графика',columns);
    for(const index of dates.slice((tablePage-1)*valuesStep,tablePage*valuesStep))for(const line of visible){const point=series[index],dateLabel=point.start===point.end?formatDate(point.start):`${formatDate(point.start)} — ${formatDate(point.end)}`,values=[[dateLabel],...(grouped?[[line.title]]:[]),[number(line.values[index]),'statistics-number']];if(settings.compare)values.push([line.previous[index]===null?'Нет данных':number(line.previous[index]),'statistics-number']);appendRow(body,values);}
    valuesBody.replaceChildren(table,listFooter(tablePage,total,page=>{tablePage=page;renderValues();},valuesStep,'Страницы просмотров по датам'));
  }
  const observer=new ResizeObserver(()=>{if(!plot.clientWidth){lastWidth=0;return;}if(plot.clientWidth!==lastWidth)draw(initial);});
  const motionChange=()=>draw(false);motion.addEventListener('change',motionChange);
  return {element:card,filters,getSettings:()=>({...settings,hidden:[...settings.hidden]}),setSettings(next){Object.assign(settings,cleanChartSettings(next));for(const [field,select]of controlMap)select.value=settings[field];for(const input of dates.querySelectorAll('input'))input.value=settings[input.name];syncScheduleCalendars();syncSelects();modelKey='';update();},setMetric(value){if(disposed||!Object.hasOwn(labels,value))return;const select=controlMap.get('metric');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));},mount(){unmountSelects=mountSelects(options.externalControls?filters:card);if(options.externalControls)unmountAdvancedSelects=mountSelects(card);unmountCalendar=initScheduleCalendar(dates,{dateOnly:true,id:`analytics-dates-${++serial}`});update();observer.observe(plot);document.addEventListener('pointerdown',dismissOutside);},destroy(){disposed=true;unmountSelects?.();unmountAdvancedSelects?.();unmountCalendar?.();observer.disconnect();cancelAnimationFrame(frame);motion.removeEventListener('change',motionChange);document.removeEventListener('pointerdown',dismissOutside);}};
}
