import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {randomUUID,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify,isDeepStrictEqual} from 'node:util';
import {dirname} from 'node:path';
import {permissions,avatars,allowed,canEdit} from '../dist/admin/access.js';
const derive=promisify(scrypt),fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const fullPermissions=()=>Object.fromEntries(Object.keys(permissions).map(key=>[key,true]));
const validInput=input=>{if(!input||typeof input!=='object'||Array.isArray(input))fail('Не удалось прочитать настройки пользователя.');};
const passwordValid=value=>{if(typeof value!=='string'||value.length<10||value.length>128)fail('Пароль должен содержать от 10 до 128 символов.');return value;};
async function passwordHash(password){const salt=randomBytes(16).toString('hex'),hash=await derive(password,salt,64,{N:32768,maxmem:64*1024*1024});return `${salt}:${hash.toString('hex')}`;}
async function verify(password,stored){if(typeof password!=='string'||password.length>128)return false;const [salt,encoded]=stored.split(':'),expected=Buffer.from(encoded,'hex'),actual=await derive(password,salt,64,{N:32768,maxmem:64*1024*1024});return actual.length===expected.length&&timingSafeEqual(actual,expected);}
export const publicAccount=user=>({id:user.id,login:user.login,name:user.name,avatar:user.avatar,permissions:user.permissions,owner:Boolean(user.owner),disabled:Boolean(user.disabled)});
export function assertContentAccess(user,owners,previous,updated){
  const before=new Map(previous.items.map(item=>[item.id,item])),after=new Map(updated.items.map(item=>[item.id,item]));
  if(!isDeepStrictEqual(previous.items.filter(item=>after.has(item.id)).map(item=>item.id),updated.items.filter(item=>before.has(item.id)).map(item=>item.id))&&(!allowed(user,'publishMaterials')||previous.items.some(item=>after.has(item.id)&&!canEdit(user,owners,item))))fail('Нет права менять порядок этих материалов.',403);
  for(const [id,item]of after){
    const old=before.get(id);if(old&&isDeepStrictEqual(old,item))continue;
    if(!canEdit(user,owners,old))fail(old?'Нет права редактировать этот материал.':'Нет права добавлять материалы.',403);
    const trash=old?.status==='trashed'||item.status==='trashed';
    if(trash&&!allowed(user,'deleteMaterials'))fail('Нет права удалять или восстанавливать материалы.',403);
    const live=value=>['published','scheduled'].includes(value?.status);
    if((!trash&&(live(old)||live(item))||old?.status==='trashed'&&live(item)||(old?.pinOrder||0)!==(item.pinOrder||0))&&!allowed(user,'publishMaterials'))fail('Нет права публиковать, планировать или менять материалы на сайте.',403);
  }
  for(const [id,item]of before)if(!after.has(id)&&(!canEdit(user,owners,item)||!allowed(user,'deleteMaterials')))fail('Нет права удалять этот материал.',403);
}
export function createUserStore(file,env=process.env){
  let queue=Promise.resolve();
  const locked=operation=>{const task=queue.then(operation);queue=task.catch(()=>{});return task;};
  async function write(db){await mkdir(dirname(file),{recursive:true});const temp=`${file}.${randomUUID()}.tmp`;try{await writeFile(temp,JSON.stringify(db,null,2)+'\n',{flag:'wx',mode:0o600});await rename(temp,file);}catch(error){await unlink(temp).catch(()=>{});throw error;}}
  async function read(){
    try{const db=JSON.parse(await readFile(file,'utf8'));if(db.version!==1||!Array.isArray(db.users)||!db.users.some(user=>user.owner&&!user.disabled))throw new Error('Invalid users file');return db;}
    catch(error){if(error.code!=='ENOENT')throw error;
      const users=[];for(const suffix of ['ONE','TWO']){const login=env[`ADMIN_USER_${suffix}`],password=env[`ADMIN_PASSWORD_${suffix}`];if(!login||!password||users.some(user=>user.login.toLowerCase()===login.toLowerCase()))continue;users.push({id:randomUUID(),login,name:login,avatar:suffix==='ONE'?'user':'cat',permissions:{...fullPermissions(),manageUsers:suffix==='ONE'},owner:suffix==='ONE',disabled:false,revision:1,password:await passwordHash(password)});}
      if(!users.length)throw new Error('Admin bootstrap is not configured');const db={version:1,users,owners:{}};await write(db);return db;
    }
  }
  function resolve(db,session){const user=db.users.find(user=>user.id===session?.id&&!user.disabled&&user.revision===session.revision);if(!user)fail('Войдите в админку снова.',401);return user;}
  const withSession=(session,operation)=>locked(async()=>{const db=await read();return operation(db,resolve(db,session),()=>write(db));});
  return {
    withSession,
    authenticate:(login,password)=>locked(async()=>{const db=await read(),user=db.users.find(user=>user.login.toLowerCase()===String(login).trim().toLowerCase());const valid=await verify(password,user?.password||db.users[0].password);return valid&&user&&!user.disabled?user:null;}),
    account:session=>withSession(session,(_,user)=>publicAccount(user)),
    contentAccess:(session,items)=>withSession(session,async(db,user,save)=>{let changed=false;const owner=db.users.find(user=>user.owner).id;for(const item of items)if(!Object.hasOwn(db.owners,item.id)){db.owners[item.id]=owner;changed=true;}if(changed)await save();return {account:publicAccount(user),owners:Object.fromEntries(items.map(item=>[item.id,db.owners[item.id]]))};}),
    list:session=>withSession(session,(db,user)=>{if(!allowed(user,'manageUsers'))fail('Нет доступа к пользователям.',403);return db.users.map(publicAccount);}),
    activityNames:session=>withSession(session,(db,user)=>{if(!allowed(user,'viewActivity'))fail('Нет доступа к журналу действий.',403);return Object.fromEntries(db.users.map(account=>[account.login.toLowerCase(),account.name]));}),
    update:(session,input)=>withSession(session,async(db,actor,save)=>{
      if(!allowed(actor,'manageUsers'))fail('Нет права управлять пользователями.',403);
      validInput(input);
      let user=input.id?db.users.find(user=>user.id===input.id):null;if(input.id&&!user)fail('Пользователь не найден.',404);if(!user&&db.users.length>=100)fail('В админке уже 100 пользователей.');
      const login=String(input.login||'').trim(),name=String(input.name||'').trim();if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,39}$/.test(login))fail('Логин: от 2 до 40 латинских букв, цифр, точек, дефисов или знаков подчёркивания.');if(!name||name.length>80)fail('Укажите имя длиной до 80 символов.');if(!Object.hasOwn(avatars,input.avatar))fail('Выберите значок пользователя.');
      if(db.users.some(entry=>entry.id!==user?.id&&entry.login.toLowerCase()===login.toLowerCase()))fail('Этот логин уже занят.');
      if(!input.permissions||typeof input.permissions!=='object'||Object.keys(permissions).some(key=>typeof input.permissions[key]!=='boolean'))fail('Проверьте параметры доступа.');
      const nextPermissions=Object.fromEntries(Object.keys(permissions).map(key=>[key,input.permissions[key]])),disabled=input.disabled===true;
      if(user?.owner&&(disabled||Object.keys(permissions).some(key=>!nextPermissions[key])))fail('Основного администратора нельзя отключить или ограничить.');
      if(user?.id===actor.id&&(disabled||!nextPermissions.manageUsers))fail('Нельзя отключить свой доступ к управлению пользователями.');
      if(input.password&&user?.id===actor.id)fail('Свой пароль меняйте в разделе «Мой профиль».');
      const nextPassword=input.password?await passwordHash(passwordValid(input.password)):null;if(!user&&!nextPassword)fail('Задайте пароль новому пользователю.');
      if(!user){user={id:randomUUID(),revision:1,owner:false};db.users.push(user);}else if(nextPassword||disabled!==user.disabled||!isDeepStrictEqual(nextPermissions,user.permissions))user.revision++;
      Object.assign(user,{login,name,avatar:input.avatar,permissions:nextPermissions,disabled,...(nextPassword?{password:nextPassword}:{})});await save();return user;
    }),
    profile:(session,input)=>withSession(session,async(db,user,save)=>{validInput(input);const name=String(input.name||'').trim();if(!name||name.length>80)fail('Укажите имя длиной до 80 символов.');if(!Object.hasOwn(avatars,input.avatar))fail('Выберите значок пользователя.');user.name=name;user.avatar=input.avatar;await save();return publicAccount(user);}),
    changePassword:(session,input)=>withSession(session,async(db,user,save)=>{validInput(input);if(!await verify(input.currentPassword,user.password))fail('Текущий пароль указан неверно.');const password=passwordValid(input.newPassword);if(await verify(password,user.password))fail('Новый пароль должен отличаться от текущего.');user.password=await passwordHash(password);user.revision++;await save();return user;}),
    saveContent:(session,previous,updated,persist)=>withSession(session,async(db,user,save)=>{
      const fallback=db.users.find(user=>user.owner).id;for(const item of previous.items)if(!Object.hasOwn(db.owners,item.id))db.owners[item.id]=fallback;
      assertContentAccess(user,db.owners,previous,updated);
      for(const item of updated.items)if(!previous.items.some(old=>old.id===item.id))db.owners[item.id]=user.id;
      await save();const result=await persist(user.login,{id:user.id,name:user.name});return {...result,account:publicAccount(user),owners:Object.fromEntries(updated.items.map(item=>[item.id,db.owners[item.id]]))};
    }),
  };
}
