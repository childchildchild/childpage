const stamp=value=>new Date(`${value}T00:00:00Z`);
const shift=(value,days)=>{const date=stamp(value);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
const typeNames={article:'Статьи',story:'Сторис',video:'Видео',cartoon:'Мультфильмы',playlist:'Плейлисты',audio:'Аудио',game:'Игры'};
const ageNames={'0-3':'0–3 года','4-12':'4–12 лет','13+':'От 13 лет'};
const categoryNames={for_all:'Интересно всем',cartoons:'Мультики',games:'Игры',tales:'Сказки на ночь',creativity:'Творчество',help_ideas:'Полезные советы',techno:'Технологии',history_russia:'История России',music:'Музыка',animals:'Животные',logic:'Логика',medicine:'Медицина'};
export const chartStorageKey='childpage-admin-chart-v1';
const allowed={metric:['views','videoStarts','storyClicks'],period:['7','30','90','all','custom'],group:['day','week','month'],view:['line','area','bar'],scale:['auto','zero'],breakdown:['none','type','category','age']};
export function cleanChartSettings(saved){
    const result={};
    for(const [field,values]of Object.entries(allowed))if(values.includes(saved?.[field]))result[field]=saved[field];
    for(const field of ['start','end'])if(/^\d{4}-\d{2}-\d{2}$/.test(saved?.[field]))result[field]=saved[field];
    if(typeof saved?.compare==='boolean')result.compare=saved.compare;
    if(Array.isArray(saved?.hidden))result.hidden=saved.hidden.filter(value=>typeof value==='string').slice(0,100);
    return result;
}
export function readChartSettings(){try{return cleanChartSettings(JSON.parse(localStorage.getItem(chartStorageKey)||'{}'));}catch{return {};}}
export function saveChartSettings(settings){try{localStorage.setItem(chartStorageKey,JSON.stringify(settings));}catch{}}
export function comparisonText(current,previous){
  if(!Number.isFinite(current)||(previous!==null&&!Number.isFinite(previous)))return 'Нет данных для сравнения';
  if(previous===null)return 'Нет данных за прошлый период';
  if(previous===0)return current===0?'Без изменений':'В прошлом периоде — 0; процент не рассчитывается';
  const difference=(current-previous)/previous*100;
  return `${difference>0?'+':''}${difference.toLocaleString('ru-RU',{maximumFractionDigits:1})} %`;
}
export function chartDetails(data,settings,range,series,items){
  const materialMap=new Map(items.map(item=>[item.id,item])),lines=new Map();
  const first=Object.keys(data.days||{}).sort()[0];
  const duration=Math.round((stamp(range.end)-stamp(range.start))/86400000)+1;
  const compared=series.map(point=>{
    if(!settings.compare)return {start:'',end:'',value:null,materials:[]};
    const start=shift(point.start,-duration),end=shift(point.end,-duration),materials=new Map();
    const available=Boolean(first&&start>=first);
    if(available)for(const [date,counts]of Object.entries(data.days||{}))if(date>=start&&date<=end)for(const [id,values]of Object.entries(counts)){
      const raw=Number(values[settings.metric]),value=Number.isFinite(raw)?Math.max(0,raw):0;if(value)materials.set(id,(materials.get(id)||0)+value);
    }
    return {start,end,value:available?[...materials.values()].reduce((a,b)=>a+b,0):null,materials:[...materials].map(([id,value])=>({id,value}))};
  });
  const groups=id=>{
    if(settings.breakdown==='none')return [['all','Всего']];
    const item=materialMap.get(id);
    if(!item)return [[`${settings.breakdown}:unknown`,'Материал удалён']];
    if(settings.breakdown==='type')return [[`type:${item.type}`,typeNames[item.type]||'Другие материалы']];
    if(settings.breakdown==='category')return [[`category:${item.category||'none'}`,categoryNames[item.category]||'Другой раздел']];
    return item.ages?.length?item.ages.map(age=>[`age:${age}`,ageNames[age]||age]):[['age:none','Возраст не указан']];
  };
  const append=(materials,index,previous)=>{for(const material of materials)for(const [id,title]of groups(material.id)){
    if(!lines.has(id))lines.set(id,{id,title,values:series.map(()=>0),previous:compared.map(point=>point.value===null?null:0)});
    const line=lines.get(id);(previous?line.previous:line.values)[index]+=material.value;
  }};
  series.forEach((point,index)=>{append(point.materials,index,false);if(settings.compare)append(compared[index].materials,index,true);});
  if(settings.breakdown==='none'&&!lines.size)lines.set('all',{id:'all',title:'Всего',values:series.map(()=>0),previous:compared.map(point=>point.value)});
  return {lines:[...lines.values()].sort((a,b)=>a.id.localeCompare(b.id,'ru')).map((line,color)=>({...line,color:color%16})),compared};
}
