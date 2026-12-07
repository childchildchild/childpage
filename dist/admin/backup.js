export async function downloadBackup(button,note) {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  button.disabled=true;note.hidden=false;note.textContent='Проверяю доступ…';
  try{
    const response=await fetch('/api/admin?action=session',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Войдите в панель ещё раз.');
    if(!result.account?.owner&&!result.account?.permissions?.manageUsers)throw new Error('Нет доступа к резервной копии.');
    const link=document.createElement('a');link.href='/api/admin?action=backup';link.download='';document.body.append(link);link.click();link.remove();
    note.textContent='Скачивание запрошено. Дождитесь завершения загрузки в браузере.';
  }catch(error){note.textContent=error.name==='AbortError'?'Сервер не ответил вовремя. Повторите скачивание.':error.message;}finally{clearTimeout(timer);button.disabled=false;}
}
