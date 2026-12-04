export const pageSize=50;
export const safeCount=value=>{const number=Number(value);return Number.isFinite(number)?Math.max(0,number):0;};
export const formatCount=value=>safeCount(value).toLocaleString('ru-RU',{maximumFractionDigits:0});
export const element=(tag,className='',text='')=>{const node=document.createElement(tag);node.className=className;node.textContent=text;return node;};
export function titleButton(text){
  const button=element('button','statistics-title',text);button.type='button';button.title=text;button.setAttribute('aria-expanded','false');
  button.addEventListener('click',()=>button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true')));
  return button;
}
export function makeTable(caption,columns){
  const table=element('table','statistics-table');table.append(element('caption','sr-only',caption));
  const head=element('thead'),row=element('tr');
  for(const [text,className='']of columns){const cell=element('th',className,text);cell.scope='col';row.append(cell);}
  head.append(row);const body=element('tbody');table.append(head,body);return {table,body};
}
export function appendRow(body,cells){const row=element('tr');for(const [content,className='']of cells){const cell=element('td',className);if(typeof content==='string')cell.textContent=content;else cell.append(content);row.append(cell);}body.append(row);return row;}
export function listFooter(page,total,change){
  const pages=Math.max(1,Math.ceil(total/pageSize)),current=Math.max(1,Math.min(pages,page));
  const root=element('div','statistics-list-footer');root.append(element('span','muted',`Показано ${formatCount(total?(current-1)*pageSize+1:0)}–${formatCount(Math.min(current*pageSize,total))} из ${formatCount(total)}`));
  if(pages>1){
    const navigation=element('nav','statistics-pagination');navigation.setAttribute('aria-label','Страницы списка');
    const go=value=>{const target=Math.max(1,Math.min(pages,Math.trunc(Number(value)||1)));input.value=String(target);if(target!==current){const host=root.parentElement,focused=document.activeElement,kind=focused===input?'input':focused===previous?'previous':focused===next?'next':null;change(target);if(kind&&host){let target=kind==='input'?host.querySelector('.statistics-page-jump input'):host.querySelectorAll('.statistics-pagination button')[kind==='previous'?0:1];if(target?.disabled)target=host.querySelector('.statistics-page-jump input');target?.focus({preventScroll:true});}}};
    const previous=element('button','secondary action-button');previous.type='button';previous.setAttribute('aria-label','Предыдущая страница');previous.title='Предыдущая страница';previous.disabled=current===1;previous.append(element('i','ph-bold ph-caret-left'));previous.addEventListener('click',()=>go(current-1));
    const label=element('label','statistics-page-jump','Страница'),input=element('input');input.type='number';input.inputMode='numeric';input.min='1';input.max=String(pages);input.value=String(current);input.setAttribute('aria-label','Номер страницы');input.addEventListener('change',()=>go(input.value));input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();go(input.value);}});label.append(input,element('span','',`из ${formatCount(pages)}`));
    const next=element('button','secondary action-button');next.type='button';next.setAttribute('aria-label','Следующая страница');next.title='Следующая страница';next.disabled=current===pages;next.append(element('i','ph-bold ph-caret-right'));next.addEventListener('click',()=>go(current+1));navigation.append(previous,label,next);root.append(navigation);
  }return root;
}
