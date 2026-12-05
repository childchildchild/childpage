import {element as el,formatCount,safeCount} from './statistics-utils.js?v=20261204-review2';

const colors=['--color-accent','--color-surface-lavender','--color-text-muted','--color-accent-soft','--color-danger','--color-black','--color-surface-soft','--color-surface-control'];
const percent=value=>value.toLocaleString('ru-RU',{maximumFractionDigits:1})+' %';

export function pieData(rows) {
  const segments=rows.map(row=>({...row,value:safeCount(row.value)}));
  const total=segments.reduce((sum,row)=>sum+row.value,0);
  return {total,segments:segments.map((row,index)=>({...row,color:`var(${colors[index%colors.length]})`,percent:total?row.value/total*100:0}))};
}

export function answerPieData(entry) {
  const known=new Set(entry.block?.options?.map(option=>option.id)||[]);
  const rows=(entry.block?.options||[]).map(option=>({label:option.text,value:safeCount(entry.options?.[option.id])}));
  const deleted=Object.entries(entry.options||{}).filter(([id])=>!known.has(id)).reduce((sum,[,count])=>sum+safeCount(count),0);
  if(deleted)rows.push({label:entry.block?'Удалённые варианты ответа':'Варианты ответа не сохранились',value:deleted});
  const recorded=rows.reduce((sum,row)=>sum+row.value,0),unassigned=Math.max(0,safeCount(entry.total)-recorded);
  if(unassigned)rows.push({label:'Без сохранённого варианта',value:unassigned});
  return rows;
}

export function createStatisticsPie({title,rows,note='',totalLabel='Всего'}) {
  const {segments,total}=pieData(rows),root=el('section','statistics-pie');
  root.append(el('h3','publication-title',title));
  if(note)root.append(el('p','analytics-note',note));
  const layout=el('div','statistics-pie-layout'),ring=el('div','statistics-pie-ring');
  let at=0;const stops=[];
  for(const segment of segments){if(!segment.value)continue;const end=at+segment.percent;stops.push(`${segment.color} ${at}% ${end}%`);at=end;}
  if(stops.length)ring.style.backgroundImage=`conic-gradient(${stops.join(',')})`;
  ring.setAttribute('role','img');ring.setAttribute('aria-label',`${title}. ${totalLabel}: ${formatCount(total)}. ${segments.map(row=>`${row.label}: ${formatCount(row.value)}, ${percent(row.percent)}`).join('; ')}`);
  const center=el('div','statistics-pie-center');center.setAttribute('aria-hidden','true');center.append(el('strong','',formatCount(total)),el('small','',totalLabel));ring.append(center);
  const legend=el('ul','statistics-pie-legend');
  for(const row of segments){
    const item=el('li'),dot=el('span','statistics-pie-dot');dot.style.setProperty('--statistics-slice-color',row.color);dot.setAttribute('aria-hidden','true');
    item.append(dot,el('span','statistics-pie-label',row.label),el('strong','statistics-pie-count',formatCount(row.value)),el('span','statistics-pie-percent',percent(row.percent)));legend.append(item);
  }
  if(!total)legend.append(el('li','analytics-note','Данных за выбранный период пока нет.'));
  layout.append(ring,legend);root.append(layout);return root;
}
