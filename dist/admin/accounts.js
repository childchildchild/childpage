import {permissions,avatars,allowed,defaultPermissions} from './access.js?v=20261205-users1';
import {createSelectionBox} from './workspace-ui.js?v=20261204-chart4';
import {downloadBackup} from './backup.js?v=20261207-fixes3';
let savingAccount=false;
const el=(tag,cls='',text='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;};
const button=(text,action,cls='secondary action-button')=>{const node=el('button',cls,text);node.type='button';node.addEventListener('click',action);return node;};
export function avatarIcon(value){const node=el('span','account-avatar');node.setAttribute('aria-hidden','true');node.append(el('i',`ph-bold ph-${Object.hasOwn(avatars,value)?value:'user'}`));return node;}
function field(form,label,name,{type='text',value='',required=true,autocomplete='off',minLength,maxLength}={}){const wrap=el('label','',label),input=el('input');Object.assign(input,{name,type,value,required,autocomplete});if(minLength)input.minLength=minLength;if(maxLength)input.maxLength=maxLength;wrap.append(input);form.append(wrap);return input;}
function avatarPicker(form,value){const group=el('fieldset','account-avatars'),legend=el('legend','','Значок');group.append(legend);const hidden=el('input');hidden.type='hidden';hidden.name='avatar';hidden.value=value||'user';group.append(hidden);for(const [id,title]of Object.entries(avatars)){const control=button('',()=>{hidden.value=id;for(const choice of group.querySelectorAll('button'))choice.setAttribute('aria-pressed',String(choice===control));},'account-avatar-choice');control.title=title;control.setAttribute('aria-label',title);control.setAttribute('aria-pressed',String(hidden.value===id));control.append(avatarIcon(id));group.append(control);}form.append(group);}
function status(form){const note=el('p','account-message');note.setAttribute('role','status');note.hidden=true;form.append(note);return note;}
function actionForm(form,note,handler){let busy=false;form.addEventListener('submit',async event=>{event.preventDefault();if(busy||savingAccount||!form.reportValidity())return;busy=savingAccount=true;const values=new FormData(form);const controls=[...form.querySelectorAll('button,input'),document.querySelector('#logout')].filter(Boolean).map(control=>[control,control.disabled]);controls.forEach(([control])=>control.disabled=true);note.hidden=false;note.classList.remove('danger-text');note.textContent='Сохраняю…';form.setAttribute('aria-busy','true');try{await handler(values);}catch(error){note.classList.add('danger-text');note.textContent=error.message;}finally{busy=savingAccount=false;controls.forEach(([control,disabled])=>control.disabled=disabled);form.removeAttribute('aria-busy');}});}
export function initAccounts({request,getAccount,notice}){
  const root=document.querySelector('#accounts-view');let mode='',generation=0;
  function seasonalSettings(){
    const card=el('section','form-card account-form');
    card.append(el('h2','','Оформление сайта'));
    const controls=el('div','account-theme-options');
    const choices=[
      [true,'Новый год','Снег, гирлянда и зимние картинки до 15 января, 00:00 по Москве.'],
      [false,'Основное оформление','Обычный вид сайта.'],
    ];
    let enabled;
    let busy=false;
    const switches=choices.map(([value,title,description])=>{
      const row=button('',()=>update(enabled===value ? !value : value),'account-theme-row');
      row.setAttribute('role','switch');
      row.setAttribute('aria-label',title);
      row.setAttribute('aria-checked','false');
      row.setAttribute('aria-disabled','true');
      const copy=el('span','account-copy');
      copy.append(el('strong','',title),el('small','muted',description));
      const track=el('span','setting-switch');
      track.setAttribute('aria-hidden','true');
      track.append(el('span','setting-switch-thumb'));
      row.append(copy,track);
      controls.append(row);
      return row;
    });
    card.append(controls);
    const note=status(card);
    const retry=button('Повторить загрузку',()=>update(),'secondary action-button');
    retry.hidden=true;
    card.append(retry);

    async function update(next){
      if(busy || (next!==undefined && enabled===undefined))return;
      busy=true;
      retry.hidden=true;
      card.setAttribute('aria-busy','true');
      for(const row of switches)row.setAttribute('aria-disabled','true');
      note.hidden=false;
      note.classList.remove('danger-text');
      note.textContent=next===undefined?'Загружаю…':'Сохраняю…';
      try{
        const result=next===undefined
          ? await request('seasonal-settings')
          : await request('seasonal-settings',{enabled:next});
        enabled=result.enabled;
        switches.forEach((row,index)=>row.setAttribute('aria-checked',String(choices[index][0]===enabled)));
        note.hidden=next===undefined;
        note.textContent=next===undefined?'':'Оформление сохранено.';
      }catch(error){
        note.classList.add('danger-text');
        note.textContent=error.message;
        retry.hidden=enabled!==undefined;
      }finally{
        busy=false;
        card.removeAttribute('aria-busy');
        if(enabled!==undefined) for(const row of switches)row.setAttribute('aria-disabled','false');
      }
    }
    update();
    return card;
  }
  function profile(){
    const account=getAccount(),form=el('form','form-card account-form');form.append(el('h2','','Мой профиль'));field(form,'Имя','name',{value:account.name,maxLength:80,autocomplete:'name'});const login=el('p','muted',`Логин: ${account.login}`);form.append(login);avatarPicker(form,account.avatar);const note=status(form),submit=el('button','primary action-button','Сохранить профиль');submit.type='submit';form.append(submit);actionForm(form,note,async values=>{await request('profile',{name:values.get('name'),avatar:values.get('avatar')});note.textContent='Профиль сохранён.';});
    const password=el('form','form-card account-form');password.append(el('h2','','Сменить пароль'));field(password,'Текущий пароль','currentPassword',{type:'password',maxLength:128,autocomplete:'current-password'});field(password,'Новый пароль','newPassword',{type:'password',minLength:10,maxLength:128,autocomplete:'new-password'});field(password,'Повторите новый пароль','repeatPassword',{type:'password',minLength:10,maxLength:128,autocomplete:'new-password'});password.append(el('p','muted','От 10 до 128 символов. После смены пароля остальные сеансы будут завершены.'));const passwordNote=status(password),save=el('button','primary action-button','Сменить пароль');save.type='submit';password.append(save);actionForm(password,passwordNote,async values=>{if(values.get('newPassword')!==values.get('repeatPassword'))throw new Error('Новые пароли не совпадают.');await request('password',{currentPassword:values.get('currentPassword'),newPassword:values.get('newPassword')});password.reset();passwordNote.textContent='Пароль изменён.';});root.replaceChildren(form,password);
    {
      const canDownload=allowed(account,'manageUsers');
      const card=el('section','form-card account-form');card.append(el('h2','','Резервная копия'),el('p','muted','В архиве — все материалы, включая черновики, и загруженные фото, видео и аудио. Пароли, пользователи, журналы и настройки сервера не входят. Храните копию в безопасном месте.'));
      const note=el('p','account-message');note.id='backup-message';note.setAttribute('role','status');note.hidden=canDownload;
      if(!canDownload)note.textContent='Для скачивания нужно право «Управлять пользователями». Обратитесь к администратору.';
      const download=button('Скачать резервную копию',()=>downloadBackup(download,note),'secondary action-button');download.disabled=!canDownload;download.setAttribute('aria-describedby',note.id);card.append(download,note);root.prepend(card);
    }
    if(account.owner)root.prepend(seasonalSettings());
  }
  async function users(){
    const ticket=++generation;root.replaceChildren(el('p','','Загружаю пользователей…'));
    try{const result=await request('users');if(ticket!==generation||mode!=='users')return;
      const actions=el('div','account-actions'),list=el('div','account-list');actions.append(button('Добавить пользователя',()=>edit(), 'primary action-button'));
      for(const user of result.users){const copy=el('span','account-copy');copy.append(el('strong','',user.name),el('small','muted',`${user.login} · ${user.disabled?'Вход отключён':user.owner?'Основной администратор':allowed(user,'manageUsers')?'Администратор':'Пользователь'}`));const row=button('',()=>edit(user),'account-row');row.title=user.name;row.append(avatarIcon(user.avatar),copy,el('i','ph-bold ph-caret-right'));list.append(row);}root.replaceChildren(actions,list);
    }catch(error){if(ticket!==generation)return;const message=el('div','form-card');message.setAttribute('role','alert');message.append(el('p','',error.message),button('Повторить',users));root.replaceChildren(message);}
  }
  function edit(user){
    const form=el('form','form-card account-form'),back=button('К пользователям',users);form.append(back,el('h2','',user?'Настройки пользователя':'Новый пользователь'));field(form,'Имя','name',{value:user?.name||'',maxLength:80,autocomplete:'off'});field(form,'Логин','login',{value:user?.login||'',maxLength:40,autocomplete:'off'});
    const own=user?.id===getAccount().id;
    if(!own){field(form,user?'Новый пароль — если нужно сменить':'Пароль','password',{type:'password',required:!user,minLength:10,maxLength:128,autocomplete:'new-password'});form.append(el('p','muted',user?'Оставьте поле пустым, чтобы сохранить текущий пароль.':'От 10 до 128 символов. Пользователь сможет сменить пароль в своём профиле.'));}else form.append(el('p','muted','Свой пароль можно сменить в разделе «Мой профиль».'));
    avatarPicker(form,user?.avatar);
    const access=el('fieldset','account-permissions');access.append(el('legend','','Права доступа'));const values=user?.permissions||defaultPermissions();
    for(const [key,[title,description]]of Object.entries(permissions)){const row=el('label','account-permission'),input=el('input');input.type='checkbox';input.name=key;input.checked=Boolean(user?.owner||values[key]);input.disabled=Boolean(user?.owner);const copy=el('span','account-copy');copy.append(el('strong','',title),el('small','muted',description));row.append(createSelectionBox(input),copy);access.append(row);}form.append(access);
    const enabled=el('label','account-permission'),check=el('input');check.type='checkbox';check.name='enabled';check.checked=!user?.disabled;check.disabled=Boolean(user?.owner||own);enabled.append(createSelectionBox(check),el('span','','Разрешить вход в админку'));form.append(enabled);if(user?.owner)form.append(el('p','muted','Основного администратора нельзя отключить или ограничить.'));
    const note=status(form),submit=el('button','primary action-button','Сохранить');submit.type='submit';form.append(submit);actionForm(form,note,async values=>{const result=await request('user-save',{id:user?.id,login:values.get('login'),name:values.get('name'),password:values.get('password')||'',avatar:values.get('avatar'),disabled:!check.checked,permissions:Object.fromEntries(Object.keys(permissions).map(key=>[key,Boolean(form.elements[key].checked)]))});notice(user?'Настройки пользователя сохранены.':'Пользователь добавлен.');await users();});root.replaceChildren(form);form.querySelector('input').focus();
  }
  return {render(next){const visible=['users','profile'].includes(next);root.hidden=!visible;if(!visible){if(mode){mode='';generation++;root.replaceChildren();}return;}if(mode===next)return;mode=next;if(next==='profile')profile();else users();},hide(){mode='';generation++;root.hidden=true;root.replaceChildren();}};
}
