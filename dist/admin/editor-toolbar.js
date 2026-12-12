export function initRichToolbar(toolbar) {
  const icon = name => { const element=document.createElement('i'); element.className=`ph-bold ph-${name}`; element.setAttribute('aria-hidden','true'); return element; };
  let opened;
  function close(returnFocus=false) {
    if (!opened) return;
    const {trigger,menu}=opened;
    menu.hidden=true; trigger.setAttribute('aria-expanded','false'); opened=null;
    if (returnFocus) trigger.focus({preventScroll:true});
  }
  function label(button) {
    const text=button.getAttribute('aria-label') || button.textContent.trim();
    button.setAttribute('aria-label',text);
    if (!button.title) button.title=text;
    return text;
  }
  const groups = [
    ['format','Начертание','text-b',['[data-rich-command=bold]','[data-rich-command=italic]','[data-rich-command=underline]','[data-rich-command=strikeThrough]']],
    ['block','Абзац и цитата','text-aa',['[data-rich-value=P]','[data-rich-value=H2]','#rich-quote','#rich-apply-markdown']],
    ['list','Списки','list-bullets',['[data-rich-command=insertUnorderedList]','[data-rich-command=insertOrderedList]']],
    ['link','Ссылки','link',['#rich-insert-link','[data-rich-command=unlink]']],
    ['media','Фото, карусель и видео','images',['#rich-insert-image','#rich-insert-carousel','#rich-insert-video']],
  ];
  for (const [id,name,symbol,selectors] of groups) {
    const buttons=selectors.map(selector=>toolbar.querySelector(selector));
    const trigger=document.createElement('button'); trigger.type='button'; trigger.dataset.richGroup=id;
    trigger.title=name; trigger.setAttribute('aria-label',name); trigger.setAttribute('aria-haspopup','menu'); trigger.setAttribute('aria-expanded','false');
    trigger.append(icon(symbol),icon('caret-down'));
    const menu=document.createElement('div'); menu.className='select-menu rich-tool-menu'; menu.id=`rich-tool-menu-${id}`; menu.hidden=true;
    menu.setAttribute('role','menu'); menu.setAttribute('aria-label',name); trigger.setAttribute('aria-controls',menu.id);
    buttons[0].before(trigger,menu);
    for (const button of buttons) {
      const text=label(button), symbol=button.querySelector('i');
      const caption=document.createElement('span'); caption.textContent=text;
      button.replaceChildren(symbol,caption); button.classList.add('select-option'); button.setAttribute('role','menuitem');
      menu.append(button);
    }
    function open(last=false) {
      close(); menu.hidden=false; trigger.setAttribute('aria-expanded','true'); opened={trigger,menu};
      const rect=trigger.getBoundingClientRect(), box=menu.getBoundingClientRect();
      const gap=parseFloat(getComputedStyle(toolbar).gap), inset=parseFloat(getComputedStyle(toolbar).paddingLeft);
      const actions=document.querySelector('.editor-actions');
      const bottom=actions && getComputedStyle(actions).position==='fixed' ? actions.getBoundingClientRect().top : innerHeight;
      menu.style.left=`${Math.max(inset,Math.min(rect.left,innerWidth-box.width-inset))}px`;
      menu.style.top=`${rect.bottom+gap+box.height<=bottom-inset ? rect.bottom+gap : Math.max(inset,rect.top-box.height-gap)}px`;
      (last?buttons.at(-1):buttons[0]).focus({preventScroll:true});
    }
    trigger.addEventListener('mousedown',event=>event.preventDefault());
    trigger.addEventListener('click',()=>opened?.trigger===trigger?close():open());
    trigger.addEventListener('keydown',event=>{
      if (event.key==='ArrowDown'||event.key==='ArrowUp') { event.preventDefault(); open(event.key==='ArrowUp'); }
    });
    menu.addEventListener('click',event=>{ if (event.target.closest('button')) close(); });
    menu.addEventListener('mousedown',event=>event.preventDefault());
    menu.addEventListener('keydown',event=>{
      if (event.key==='Escape') {event.preventDefault();event.stopPropagation();close(true);return;}
      if (event.key==='Tab') {close(true);return;}
      const index=buttons.indexOf(document.activeElement);
      if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault();
        const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
        buttons[next].focus({preventScroll:true});
      }
    });
  }
  // Keep the remaining toolbar controls as icon buttons, with accessible names.
  for (const button of toolbar.querySelectorAll(':scope>button:not([data-rich-group])')) {
    label(button); button.replaceChildren(button.querySelector('i'));
  }
  const color=toolbar.querySelector('.color-picker-label>.select-trigger');
  color.title='Цвет текста';
  document.addEventListener('pointerdown',event=>{
    if (opened && !opened.menu.contains(event.target) && !opened.trigger.contains(event.target)) close();
  });
  document.addEventListener('scroll',event=>{if(opened&&!opened.menu.contains(event.target))close();},true);
  window.addEventListener('resize',()=>close());
  document.addEventListener('reset',()=>close());
}
