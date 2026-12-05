export const permissions={
  createMaterials:['Добавлять материалы','Создавать новые черновики.'],
  editOwn:['Редактировать свои материалы','Менять материалы, созданные этим пользователем.'],
  editOthers:['Редактировать чужие материалы','Менять материалы других пользователей.'],
  publishMaterials:['Публиковать материалы','Публиковать, планировать, снимать с публикации и менять материалы на сайте.'],
  deleteMaterials:['Удалять и восстанавливать материалы','Перемещать в корзину, восстанавливать и удалять навсегда материалы, которые разрешено редактировать.'],
  uploadMedia:['Загружать файлы','Загружать изображения, видео и аудио.'],
  viewStatistics:['Смотреть статистику','Открывать статистику, результаты опросов и скачивать отчёты.'],
  viewActivity:['Смотреть журнал действий','Просматривать изменения материалов.'],
  manageUsers:['Управлять пользователями','Добавлять пользователей, менять их доступ и сбрасывать пароли. Это позволяет выдавать любые права.'],
};
export const avatars={user:'Человек',cat:'Кот',dog:'Собака',bird:'Птица',fish:'Рыба',flower:'Цветок',sun:'Солнце',star:'Звезда',rocket:'Ракета',planet:'Планета',tree:'Дерево',butterfly:'Бабочка'};
export const allowed=(account,key)=>Boolean(account?.owner||account?.permissions?.[key]);
export const owns=(account,owners,id)=>Boolean(account&&owners?.[id]===account.id);
export const canEdit=(account,owners,item)=>item?allowed(account,owns(account,owners,item.id)?'editOwn':'editOthers'):allowed(account,'createMaterials');
export const defaultPermissions=()=>Object.fromEntries(Object.keys(permissions).map(key=>[key,['createMaterials','editOwn','uploadMedia'].includes(key)]));
