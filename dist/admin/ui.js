import '../card-badges.js?v=20261202-auto-type1';
import { initWorkspaceUI } from './workspace-ui.js?v=20261204-chart4';

const icon = name => `<i class="ph-bold ph-${name}" aria-hidden="true"></i>`;
let toolbarReady;
export function initEditorToolbar() {
  return toolbarReady ||= import('./editor-toolbar.js?v=20261202-compact-toolbar1').then(module => module.initRichToolbar(document.querySelector('.rich-toolbar'))).catch(error => {toolbarReady=null;throw error;});
}
const icons = {all:'squares-four',article:'article',story:'circle',video:'play-circle',cartoon:'film-strip',playlist:'queue',audio:'headphones',game:'puzzle-piece',trash:'trash',calendar:'calendar-blank',analytics:'chart-bar',activity:'clock-counter-clockwise',users:'users'};
const selects = new Map();
let dynamicSelectId=0;
const categoryImages = {
  for_all:'for_all', cartoons:'cartoons', games:'games', tales:'storytales', new_year:'new-year-category',
  creativity:'creativity', help_ideas:'help_ideas', techno:'techno', space:'space',
  history_russia:'history_russia', music:'music', animals:'animals', logic:'logic', medicine:'medicine',
};
let opened;
function optionPresentation(select, option) {
  const content=document.createElement('span');content.className='select-presentation';
  if(!option){content.textContent='Выберите';return content;}
  if(select.name==='category' && categoryImages[option.value]) {
    const image=document.createElement('img');
    image.className='select-category-icon'; image.alt='';
    image.src=`../assets/optimized/${categoryImages[option.value]}.webp`;
    content.append(image);
  }
  if(select.id==='rich-color'){
    const swatch=document.createElement('span');swatch.className='select-color-swatch';swatch.style.backgroundColor=option.value;swatch.setAttribute('aria-hidden','true');content.append(swatch);
  }
  if(select.name==='cardType'||(select.name==='cardStatus'&&option.value)){
    const visual=document.createElement('span');
    window.childpageCardBadges.decorate(visual,{type:select.form?.elements.type.value||'article',category:select.form?.elements.category.value,cardType:select.name==='cardType'?option.value:undefined,cardStatus:select.name==='cardStatus'?option.value:undefined});
    if(select.name==='cardType'&&!option.value){const label=document.createElement('span');label.className='select-option-label';label.textContent='Автоматически';content.append(label);}
    content.append(visual.querySelector(select.name==='cardType'?'.card-type-badge':'.card-status-badge'));
  }else{const label=document.createElement('span');label.className='select-option-label';label.textContent=option.textContent;content.append(label);}
  return content;
}
export function syncSelects() {
  for (const [select, ui] of selects) {
    const option=select.selectedOptions[0];
    const signature=JSON.stringify([option?.value,option?.textContent,select.name==='cardType'?select.form?.elements.type.value:'',select.name==='cardType'?select.form?.elements.category.value:'']);
    if(signature!==ui.signature){ui.button.querySelector('.select-presentation').replaceWith(optionPresentation(select,option));ui.signature=signature;}
    ui.button.disabled=select.disabled;
  }
}
function closeSelect() { if (!opened) return; opened.menu.remove(); opened.button.setAttribute('aria-expanded', 'false'); opened.button.removeAttribute('aria-activedescendant'); opened = null; }
function enhanceSelect(select, index) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'select-trigger'; button.id = `select-control-${index}`;
  button.append(optionPresentation(select,select.selectedOptions[0]));button.insertAdjacentHTML('beforeend',icon('caret-down'));
  button.setAttribute('role', 'combobox'); button.setAttribute('aria-haspopup', 'listbox'); button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', select.getAttribute('aria-label') || select.closest('label')?.childNodes[0]?.textContent.trim() || 'Выберите значение');
  select.hidden = true; select.after(button);
  const label = select.closest('label'); if (label) label.htmlFor = button.id;
  const ui = { button, select }; selects.set(select, ui);
  const open = () => {
    if (opened?.select === select) { closeSelect(); return; }
    closeSelect(); const menu = document.createElement('div'); menu.className = 'select-menu'; menu.id = `select-menu-${index}`; menu.setAttribute('role', 'listbox');
    if(select.id==='rich-color')menu.classList.add('rich-color-menu');
    button.setAttribute('aria-controls', menu.id); button.setAttribute('aria-expanded', 'true');
    const options = [...select.options].filter(option=>!option.hidden);
    let active = Math.max(0, options.indexOf(select.selectedOptions[0]));
    const setActive = value => { active = value; [...menu.children].forEach((row, i) => row.classList.toggle('highlighted', i === active)); button.setAttribute('aria-activedescendant', `${menu.id}-${active}`); const row=menu.children[active];if(row){if(row.offsetTop<menu.scrollTop)menu.scrollTop=row.offsetTop;else if(row.offsetTop+row.offsetHeight>menu.scrollTop+menu.clientHeight)menu.scrollTop=row.offsetTop+row.offsetHeight-menu.clientHeight;} };
    const choose = i => { if (options[i].disabled) return; select.value = options[i].value; select.dispatchEvent(new Event('input', {bubbles:true})); select.dispatchEvent(new Event('change', {bubbles:true})); closeSelect(); syncSelects(); button.focus(); };
    options.forEach((option, i) => { const row = document.createElement('div'); row.id = `${menu.id}-${i}`; row.className = 'select-option'; row.setAttribute('role', 'option'); row.setAttribute('aria-label',option.textContent); row.title=option.textContent; row.setAttribute('aria-selected', String(option.selected)); row.setAttribute('aria-disabled', String(option.disabled)); row.append(optionPresentation(select,option)); if (option.selected) row.insertAdjacentHTML('beforeend', icon('check')); row.addEventListener('mousedown', e => e.preventDefault()); row.addEventListener('click', () => choose(i)); menu.append(row); });
    (select.closest('dialog') || document.body).append(menu);
    const rect = button.getBoundingClientRect();
    menu.style.width = `${Math.min(Math.max(rect.width, 190), innerWidth - 24)}px`;
    if(select.id==='rich-color')menu.style.removeProperty('width');
    const width=menu.getBoundingClientRect().width;
    const height = Math.min(parseFloat(getComputedStyle(menu).maxHeight), menu.scrollHeight); const below = innerHeight - rect.bottom - 12;
    menu.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - width - 12))}px`;
    menu.style.top = `${below >= height || rect.top < height ? rect.bottom + 6 : Math.max(12, rect.top - height - 6)}px`;
    opened = {...ui, menu, rect, setActive, choose, options, get active(){return active;}}; setActive(active);
  };
  button.addEventListener('click', open);
  button.addEventListener('keydown', event => {
    if (['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape','Tab'].includes(event.key) || select.id==='rich-color' && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      if (event.key === 'Tab') { closeSelect(); return; }
      event.preventDefault(); if (event.key === 'Escape') { closeSelect(); return; }
      if (!opened || opened.select !== select) { open(); return; }
      if (['Enter',' '].includes(event.key)) { opened.choose(opened.active); return; }
      const step=event.key==='ArrowDown'?(select.id==='rich-color'?5:1):event.key==='ArrowUp'?(select.id==='rich-color'?-5:-1):event.key==='ArrowRight'?1:-1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? opened.options.length - 1 : Math.max(0, Math.min(opened.options.length - 1, opened.active + step));
      opened.setActive(next);
    } else if (event.key.length === 1 && opened?.select === select) { const i = opened.options.findIndex(o => o.textContent.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase())); if (i >= 0) opened.setActive(i); }
  });
  select.addEventListener('change', syncSelects);
  const observer=new MutationObserver(syncSelects);
  observer.observe(select, {childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  return ()=>{if(opened?.select===select)closeSelect();observer.disconnect();select.removeEventListener('change',syncSelects);selects.delete(select);button.remove();select.hidden=false;};
}
export function mountSelects(root) {
  const cleanups=[...root.querySelectorAll('select')].filter(select=>!selects.has(select)).map(select=>enhanceSelect(select,`dynamic-${++dynamicSelectId}`));
  syncSelects();
  return ()=>cleanups.forEach(cleanup=>cleanup());
}
export function ask({title, message, action = 'Продолжить', danger = false, input = false, references = []}) {
  const dialog = document.querySelector('#action-dialog');
  if (dialog.open) return Promise.resolve(input ? null : false);
  dialog.querySelector('h2').textContent = title; dialog.querySelector('p').textContent = message;
  dialog.querySelector('.reference-list')?.remove();
  dialog.querySelector('.reference-context')?.remove();
  dialog.classList.toggle('has-references',Boolean(references.length));
  if(references.length){
    const context=document.createElement('div');context.className='reference-context';const symbol=document.createElement('i');symbol.className='ph-bold ph-link';symbol.setAttribute('aria-hidden','true');const text=document.createElement('span');text.textContent=`Связанных материалов: ${references.length}. После удаления ссылки в них перестанут работать.`;context.append(symbol,text);
    const list=document.createElement('div');list.className='reference-list';
    for(const reference of references){const button=document.createElement('button');button.type='button';button.className='reference-entry action-button';button.setAttribute('aria-label',reference.label);const iconNode=document.createElement('i');iconNode.className=`ph-bold ph-${icons[reference.type]||'link'}`;iconNode.setAttribute('aria-hidden','true');const copy=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');copy.className='reference-copy';title.textContent=reference.title||reference.label;meta.textContent=[reference.kind,reference.status].filter(Boolean).join(' · ');copy.append(title,meta);const arrow=document.createElement('i');arrow.className='ph-bold ph-caret-right';arrow.setAttribute('aria-hidden','true');button.append(iconNode,copy,arrow);button.addEventListener('click',()=>{dialog.addEventListener('close',()=>queueMicrotask(reference.open),{once:true});dialog.close('cancel');});list.append(button);}
    dialog.querySelector('p').after(context,list);
  }
  const field = dialog.querySelector('label'); field.hidden = !input; field.querySelector('input').value = '';
  const accept = dialog.querySelector('[value="accept"]'); accept.textContent = action; accept.className = danger ? 'danger-button action-button' : 'primary action-button';
  dialog.returnValue = 'cancel'; dialog.showModal();
  (input ? field.querySelector('input') : dialog.querySelector('[value="cancel"]')).focus();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'accept' ? (input ? field.querySelector('input').value : true) : (input ? null : false)), {once:true}));
}
export function initUI(updatePreview) {
  document.querySelector('#action-dialog input').addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.form.requestSubmit(event.currentTarget.form.querySelector('[value="accept"]')); }
  });
  initWorkspaceUI();
  document.querySelectorAll('select:not([data-ui-state])').forEach(enhanceSelect); syncSelects();
  document.querySelectorAll('dialog').forEach(dialog => new MutationObserver(() => { closeSelect(); syncSelects(); }).observe(dialog, {attributes:true,attributeFilter:['open']}));
  document.addEventListener('mousedown', e => { if (opened && !opened.menu.contains(e.target) && !opened.button.contains(e.target)) closeSelect(); });
  window.addEventListener('resize', closeSelect); document.addEventListener('scroll', e => { if (opened && !opened.menu.contains(e.target)) {const rect=opened.button.getBoundingClientRect();if(rect.top!==opened.rect.top||rect.left!==opened.rect.left)closeSelect();} }, true);
  document.addEventListener('reset', () => queueMicrotask(syncSelects));
  document.querySelectorAll('.side-nav button').forEach(b => b.insertAdjacentHTML('afterbegin', icon(icons[b.dataset.filter])));
  const commands = {bold:'text-b',italic:'text-italic',underline:'text-underline',strikeThrough:'text-strikethrough',formatBlock:'text-h-two',insertUnorderedList:'list-bullets',insertOrderedList:'list-numbers',unlink:'link-break'};
  document.querySelectorAll('[data-rich-command]').forEach(b => { b.innerHTML = icon(b.dataset.richValue==='P'?'text-align-left':commands[b.dataset.richCommand]); b.title = b.getAttribute('aria-label'); });
  const buttonIcons = {'new-item':'plus','logout':'sign-out','back-list':'arrow-left','delete-item':'trash','crop-cover':'crop','save-draft':'floppy-disk','publish':'upload-simple','rich-insert-link':'link','rich-insert-emoji':'smiley','rich-insert-image':'image','rich-insert-carousel':'images','expand-preview':'arrows-out','expand-preview-mobile':'arrows-out','close-preview':'x'};
  Object.assign(buttonIcons, {'rich-undo':'arrow-counter-clockwise','rich-redo':'arrow-clockwise','rich-quote':'quotes','rich-insert-video':'video-camera'});
  Object.assign(buttonIcons, {'schedule-publish':'calendar-check','cancel-schedule':'calendar-x','unpublish':'eye-slash'});
  const decorate = () => { for (const [id, name] of Object.entries(buttonIcons)) { const b = document.getElementById(id); if (b && !b.querySelector('i')) b.insertAdjacentHTML('afterbegin', icon(name)); } };
  decorate(); new MutationObserver(decorate).observe(document.querySelector('#app-view'), {childList:true,subtree:true});
  document.querySelectorAll('#type-dialog .type-options button').forEach(b => { const copy=document.createElement('span'),title=document.createElement('strong'),small=document.createElement('small');copy.className='type-option-copy';title.textContent=b.textContent;small.textContent={article:'Текст и фотографии',story:'Вертикальное фото или видео',video:'Один видеоролик',cartoon:'Мультфильм с сериями',playlist:'Подборка видео',audio:'Музыка, сказка или подкаст'}[b.value];copy.append(title,small);b.replaceChildren(copy);b.insertAdjacentHTML('afterbegin',icon(icons[b.value]));b.insertAdjacentHTML('beforeend',icon('caret-right')); });
  const preview = document.querySelector('.preview-card'), modal = document.querySelector('#preview-dialog');
  const previewPosition=document.createComment('preview-home'); preview.before(previewPosition);
  for (const trigger of document.querySelectorAll('#expand-preview, #expand-preview-mobile')) trigger.addEventListener('click', () => { modal.append(preview); modal.showModal(); updatePreview(); });
  document.querySelector('#close-preview').addEventListener('click', () => modal.close());
  modal.addEventListener('close', () => { previewPosition.after(preview); updatePreview(); });
  document.querySelectorAll('.media-dialog-form input[type=file]:not([data-carousel-replace])').forEach(input => {
    input.classList.add('file-input'); const label = document.createElement('label'); label.className = 'file-picker'; label.htmlFor = input.id; label.tabIndex = 0; label.setAttribute('role','button'); label.innerHTML = `${icon('upload-simple')}<span>Выбрать ${input.multiple ? 'изображения' : 'изображение'}</span>`; input.after(label);
    label.addEventListener('keydown', e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); input.click(); } });
    input.addEventListener('change', () => { label.querySelector('span').textContent = input.files.length ? (input.multiple ? `Выбрано файлов: ${input.files.length}` : input.files[0].name) : 'Выбрать изображение'; });
  });
}
