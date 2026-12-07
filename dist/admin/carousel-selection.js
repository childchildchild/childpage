export function createCarouselSelection(dialog, {imageSource, notice}) {
  const input=dialog.querySelector('#rich-carousel-files');
  const list=document.createElement('div');list.className='carousel-selection';list.setAttribute('aria-label','Фотографии карусели');
  input.closest('label').after(list);
  const replacement=document.createElement('input');replacement.type='file';replacement.accept=input.accept;replacement.hidden=true;replacement.dataset.carouselReplace='';dialog.append(replacement);
  let items=[], busy=false, replacing=-1, drag=null, suppressClick=false;
  function cancelDrag(){if(!drag)return;drag.ghost?.remove();drag.tile.classList.remove('is-dragging');list.querySelectorAll('.is-drop-target').forEach(tile=>tile.classList.remove('is-drop-target'));drag=null;}
  function moveItem(from,to){const [item]=items.splice(from,1);items.splice(to,0,item);}
  list.addEventListener('pointerdown',event=>{
    const button=event.target.closest('.carousel-photo-replace');if(!button||busy||event.button!==0)return;
    const tile=button.closest('.carousel-selection-item'),rect=button.getBoundingClientRect();
    drag={id:event.pointerId,from:Number(tile.dataset.index),to:Number(tile.dataset.index),tile,x:event.clientX,y:event.clientY,rect};button.setPointerCapture(event.pointerId);
  });
  list.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const threshold=parseFloat(getComputedStyle(list).gap);
    if(!drag.ghost&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<threshold)return;
    event.preventDefault();
    if(!drag.ghost){drag.ghost=drag.tile.querySelector('img').cloneNode();drag.ghost.className='carousel-drag-preview';drag.ghost.setAttribute('aria-hidden','true');drag.ghost.style.width=`${drag.rect.width}px`;drag.ghost.style.height=`${drag.rect.height}px`;dialog.append(drag.ghost);drag.tile.classList.add('is-dragging');}
    drag.ghost.style.left=`${event.clientX-(drag.x-drag.rect.left)}px`;drag.ghost.style.top=`${event.clientY-(drag.y-drag.rect.top)}px`;
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('.carousel-selection-item');
    list.querySelectorAll('.is-drop-target').forEach(tile=>tile.classList.remove('is-drop-target'));
    drag.to=target&&list.contains(target)?Number(target.dataset.index):drag.from;
    if(drag.to!==drag.from)target.classList.add('is-drop-target');
  });
  list.addEventListener('pointerup',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const {from,to,ghost}=drag;cancelDrag();if(!ghost)return;
    suppressClick=true;if(from!==to)moveItem(from,to);
    setTimeout(()=>{render();suppressClick=false;},0);
  });
  list.addEventListener('pointercancel',cancelDrag);list.addEventListener('lostpointercapture',cancelDrag);
  list.addEventListener('click',event=>{if(suppressClick){event.preventDefault();event.stopImmediatePropagation();}},true);
  list.addEventListener('keydown',event=>{
    const button=event.target.closest('.carousel-photo-replace');if(!button||busy||!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();const from=Number(button.closest('.carousel-selection-item').dataset.index),to=from+(event.key==='ArrowLeft'?-1:1);if(to<0||to>=items.length)return;
    moveItem(from,to);render();list.children[to].querySelector('.carousel-photo-replace').focus();
  });
  function release(item){if(item.preview)URL.revokeObjectURL(item.preview);}
  function fromFile(file){
    if(!['image/jpeg','image/png','image/webp','image/avif','image/gif'].includes(file.type))throw new Error('Выберите фото или GIF.');
    if(file.size>(file.type==='image/gif'?7_000_000:2_500_000))throw new Error(file.type==='image/gif'?'GIF должен быть до 7 МБ.':'Фото должно быть до 2,5 МБ.');
    return {file,alt:file.name.replace(/\.[^.]+$/,''),preview:URL.createObjectURL(file)};
  }
  function render(){
    cancelDrag();
    list.replaceChildren();
    items.forEach((item,index)=>{
      const tile=document.createElement('div');tile.className='carousel-selection-item';tile.dataset.index=index;
      const image=document.createElement('img');image.src=item.preview||imageSource(item.src);image.alt=item.alt||`Фото ${index+1}`;image.draggable=false;
      const replace=document.createElement('button');replace.type='button';replace.className='carousel-photo-replace';replace.setAttribute('aria-label',`Заменить фото ${index+1}`);replace.title=`Заменить фото ${index+1}`;replace.append(image);replace.disabled=busy;replace.addEventListener('click',()=>{replacing=index;replacement.click();});
      const remove=document.createElement('button');remove.type='button';remove.className='carousel-photo-remove';remove.setAttribute('aria-label',`Убрать фото ${index+1}`);remove.title=`Убрать фото ${index+1}`;remove.innerHTML='<i class="ph-bold ph-x" aria-hidden="true"></i>';remove.disabled=busy;remove.addEventListener('click',()=>{release(items[index]);items.splice(index,1);render();});
      tile.append(replace,remove);list.append(tile);
    });
    const add=document.createElement('button');add.type='button';add.className='carousel-photo-add';add.setAttribute('aria-label','Добавить фото');add.innerHTML='<i class="ph-bold ph-plus" aria-hidden="true"></i><span>Добавить</span>';add.disabled=busy||items.length>=12;add.addEventListener('click',()=>input.click());list.append(add);
  }
  input.addEventListener('change',()=>{
    const files=[...input.files];input.value='';if(busy)return;
    if(items.length+files.length>12){notice('В карусели может быть до 12 изображений.',true);return;}
    const added=[];try{for(const file of files)added.push(fromFile(file));items.push(...added);render();}catch(error){added.forEach(release);notice(error.message,true);}
  });
  replacement.addEventListener('change',()=>{const file=replacement.files[0];replacement.value='';if(!file||busy||!items[replacing])return;try{const next=fromFile(file);release(items[replacing]);items[replacing]=next;render();}catch(error){notice(error.message,true);}});
  function clear(){items.forEach(release);items=[];busy=false;input.value='';replacement.value='';render();}
  render();
  return {read:()=>items.map(({src,alt,file})=>({src,alt,file})),setImages(images=[]){clear();items=images.map(image=>({...image}));render();},clear,setBusy(value){busy=value;render();}};
}
