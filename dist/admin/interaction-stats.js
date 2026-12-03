export function summarizeInteractions(data, items, since = '', onlyId = '') {
  const entries=[];
  for(const item of items){
    if(onlyId && item.id!==onlyId)continue;
    if(item.type!=='article' || !Array.isArray(item.bodyBlocks))continue;
    for(const block of item.bodyBlocks.filter(block=>['poll','quiz'].includes(block.type))){
      const options=Object.fromEntries(block.options.map(option=>[option.id,0]));
      let total=0,correct=0;
      for(const [date,materials]of Object.entries(data.days||{})){
        if(date<since)continue;
        const values=materials[item.id]?.interactions?.[block.id];
        if(!values)continue;
        total+=values.total||0;correct+=values.correct||0;
        for(const option of block.options)options[option.id]+=values.options?.[option.id]||0;
      }
      entries.push({item,block,total,correct,options});
    }
  }
  return entries.sort((a,b)=>b.total-a.total||a.block.question.localeCompare(b.block.question,'ru-RU'));
}

export function interactionStatsCard({item,block,total,correct,options}, onOpen) {
  const card=document.createElement('details');card.className='interaction-stat-card';
  const heading=document.createElement('summary');
  const copy=document.createElement('span');copy.className='interaction-stat-heading';
  const kind=document.createElement('small');kind.textContent=block.type==='poll'?'Опрос':'Мини-викторина';
  const question=document.createElement('strong');question.textContent=block.question;
  const material=document.createElement('small');material.textContent=item.title||'Без названия';copy.append(kind,question,material);
  const number=document.createElement('span');number.className='interaction-stat-total';number.textContent=`Ответили: ${total.toLocaleString('ru-RU')}`;
  const caret=document.createElement('i');caret.className='ph-bold ph-caret-down';caret.setAttribute('aria-hidden','true');heading.append(copy,number,caret);
  const body=document.createElement('div');body.className='interaction-stat-body';
  for(const option of block.options){
    const votes=options[option.id]||0,percent=total?Math.round(votes/total*100):0;
    const row=document.createElement('div');row.className='interaction-stat-option';
    const label=document.createElement('span');label.textContent=option.text;
    const count=document.createElement('strong');count.textContent=`${votes.toLocaleString('ru-RU')} · ${percent} %`;
    const track=document.createElement('span');track.className='interaction-stat-track';
    const fill=document.createElement('span');fill.style.width=`${percent}%`;track.append(fill);row.append(label,count,track);body.append(row);
  }
  if(block.type==='quiz'){
    const accuracy=document.createElement('p');accuracy.className='interaction-stat-accuracy';accuracy.textContent=`Правильных ответов: ${total?Math.round(correct/total*100):0} %`;body.append(accuracy);
  }
  if(onOpen){const open=document.createElement('button');open.type='button';open.className='secondary action-button';open.textContent='Открыть материал';open.addEventListener('click',()=>onOpen(item));body.append(open);}
  card.append(heading,body);return card;
}
