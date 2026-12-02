function disclosure(id, title) {
  const root=document.createElement('details'); root.id=id; root.className='editor-options';
  const summary=document.createElement('summary');
  const label=document.createElement('span'); label.textContent=title;
  const arrow=document.createElement('i'); arrow.className='ph-bold ph-caret-down'; arrow.setAttribute('aria-hidden','true');
  summary.append(label,arrow);
  const body=document.createElement('div'); body.className='editor-options-content';
  root.append(summary,body); return {root,body,label};
}

export function initWorkspaceUI() {
  const form=document.querySelector('#content-form');
  const main=form.querySelector('[data-editor-section="1"]');
  const metadata=disclosure('editor-metadata','Раздел, возраст и темы');
  metadata.body.append(main.querySelector('.two-cols'),main.querySelector('.age-choices'),document.querySelector('#tags-field'));
  main.append(metadata.root);

  const cover=form.querySelector('[data-editor-section="2"]');
  const appearance=disclosure('editor-appearance','Оформление карточки');
  for(const name of ['cardStatus','cardType','label'])appearance.body.append(form.elements[name].closest('label'));
  cover.append(appearance.root);
  for(const block of [metadata,appearance]){const value=document.createElement('span');value.className='editor-summary-value';block.root.querySelector('summary').insertBefore(value,block.root.querySelector('summary>i'));}

  const imageLabel=form.elements.image.closest('label');
  const source=disclosure('image-source','Изображение по ссылке');
  source.root.dataset.for=imageLabel.dataset.for;
  imageLabel.before(source.root); source.body.append(imageLabel);
  const imageControls=cover.querySelector('.image-controls'); imageControls.append(source.root);

  form.querySelectorAll('.section-description,.section-heading>span,#description-card-hint').forEach(element=>element.remove());
  form.querySelector('.rich-editor-field>.field-label').hidden=true;

  const more=document.querySelector('#editor-more');
  more.addEventListener('click',event=>{if(event.target.closest('button,a'))more.open=false;});
  document.addEventListener('pointerdown',event=>{if(!more.contains(event.target))more.open=false;});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')more.open=false;});
}

export function syncWorkspaceSummary(item) {
  const form=document.querySelector('#content-form');
  const ages=[...form.querySelectorAll('[name=ages]:checked')].map(input=>input.parentElement.textContent.trim());
  document.querySelector('#editor-metadata .editor-summary-value').textContent=[item.type==='cartoon'?'':form.elements.category.selectedOptions[0]?.textContent,...ages,item.tags?.length?`Темы: ${item.tags.length}`:''].filter(Boolean).join(' · ');
  const visual=document.createElement('span');window.childpageCardBadges.decorate(visual,item);
  const summary=document.querySelector('#editor-appearance .editor-summary-value');summary.replaceChildren(...visual.children);
  if(item.type==='game')summary.querySelector('.card-type-badge')?.remove();
}
