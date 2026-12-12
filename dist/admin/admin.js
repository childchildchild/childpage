import { initUI, initEditorToolbar, syncSelects, ask } from './ui.js?v=20261212-markdown-paste';
import { syncWorkspaceSummary, createSelectionBox } from './workspace-ui.js?v=20261204-chart4';
import { textPalette } from '../text-palette.js?v=20261202-expanded-palette1';
import {prepareImageUpload} from './image-upload.js?v=20261205-webp1';
import { createCarouselSelection } from './carousel-selection.js?v=20261203-carousel-drag1';
import { normalizeTags } from '../content-tags.js?v=20261127-1';
import { slugify } from '../content-slugs.js?v=20261129-1';
import { createTagInput } from './tag-input.js?v=20261127-3';
import { formatAdminDate, scheduleInput, scheduleDate, duplicateMaterial, bulkMaterials } from './material-actions.js?v=20261203-simple-pins1';
import {lazyWorkspace} from './lazy-workspace.js?v=20261205-performance1';
import {summarizeInteractions, interactionStatsCard} from './interaction-stats.js?v=20261203-interactions2';
import {findReferences} from './material-references.js';
import {applyTypedBold, parsePastedMarkdown} from './article-markdown.js?v=20261212-markdown-interactions';
import {allowed,canEdit} from './access.js?v=20261205-users1';
import {initAccounts,avatarIcon} from './accounts.js?v=20261210-theme-switches';

const apiUrl = '/api/admin';
const $ = selector => document.querySelector(selector);
const labels = { article: 'Статья', story: 'Сторис', video: 'Видео', playlist: 'Плейлист', cartoon: 'Мультфильм', audio: 'Аудио', game: 'Игра' };
const states = { published: 'На сайте', draft: 'Черновик', scheduled: 'Запланировано', trashed: 'В корзине' };
const selectedItems = new Set();
let selectionMode = false;
let selectionAnchor = '';
let visibleItemIds = [];
const contentForm = $('#content-form');
const revisionBar = document.createElement('div'); revisionBar.className = 'revision-preview-bar'; revisionBar.hidden = true;
const revisionBarLabel = document.createElement('strong');
const revisionCurrent = document.createElement('button'); revisionCurrent.type = 'button'; revisionCurrent.className = 'secondary action-button'; revisionCurrent.textContent = 'Вернуться к текущей';
const revisionRestore = document.createElement('button'); revisionRestore.type = 'button'; revisionRestore.className = 'primary action-button'; revisionRestore.textContent = 'Восстановить эту версию';
revisionBar.append(revisionBarLabel, revisionCurrent, revisionRestore);
document.querySelector('.editor-head').after(revisionBar);
let previewedRevision = null;
const bubbleImageField = document.createElement('input');
bubbleImageField.type = 'hidden'; bubbleImageField.name = 'bubbleImage'; contentForm.append(bubbleImageField);
const bubbleTools = document.createElement('div'); bubbleTools.className = 'story-bubble-tools';
const bubblePreview = document.createElement('span'); bubblePreview.id = 'story-bubble-preview'; bubblePreview.setAttribute('aria-hidden', 'true');
const bubbleCrop = document.createElement('button'); bubbleCrop.type = 'button'; bubbleCrop.id = 'crop-story-bubble'; bubbleCrop.className = 'secondary action-button';
bubbleCrop.innerHTML = '<i class="ph-bold ph-circle-dashed" aria-hidden="true"></i> Кадрировать кружок';
bubbleTools.append(bubblePreview, bubbleCrop);
document.querySelector('.image-controls').append(bubbleTools);
const articleEditor = $('#article-editor');
let carouselSelection, editorHistory, cartoonEditor;
let renderStoryPreview, initPhotoCarousel, initVideoPlayer, renderCartoonPage, initPlaylistPlayer;
let firstVideoFrame, videoCoverFrames, validateStoryVideoDuration, editorRuntime;
async function cropImage(...args) { const module = await import('./crop.js?v=20261203-zoom-control1'); return module.cropImage(...args); }
function ensureEditorRuntime() {
  return editorRuntime ||= Promise.all([
    import('./editor-history.js?v=20261202-editor-tools1'),
    import('./story-preview.js?v=20261202-no-focus-kicker1'),
    import('./emoji-picker.js?v=20261202-expanded-emoji1'),
    import('../article-carousel.js?v=20261127-2'),
    import('./video-frame.js?v=20261206-webm1'),
    import('../video-player.js?v=20261130-clean-seek1'),
    import('./cartoon-editor.js?v=20261206-webm1'),
    import('../cartoon-page.js?v=20261201-cartoon-back1'),
    import('../playlist-player.js?v=20261201-cartoon-current-hidden1'),
    initEditorToolbar(),
  ]).then(([history,story,emoji,carousel,frames,video,cartoon,page,playlist]) => {
    ({renderStoryPreview} = story); ({initPhotoCarousel} = carousel); ({initVideoPlayer} = video);
    ({renderCartoonPage} = page); ({initPlaylistPlayer} = playlist);
    ({firstVideoFrame,videoCoverFrames,validateStoryVideoDuration} = frames);
    editorHistory = setupEditorHistory(history.createEditorHistory);
    cartoonEditor = setupCartoonEditor(cartoon.initCartoonEditor);
    carouselSelection = createCarouselSelection($('#carousel-dialog'),{imageSource,notice});
    emoji.initEmojiPicker($('#rich-insert-emoji'), $('#emoji-picker'), insertEmoji);
  }).catch(error => { editorRuntime = null; throw error; });
}
let richImageTarget=null, richCarouselTarget=null;
const tagsControl = createTagInput($('#tags-field'));
const trashLifetime = 7 * 24 * 60 * 60 * 1000;
const richColors = new Set(textPalette.map(color => color.value));
$('#rich-color').replaceChildren(...textPalette.map(color => new Option(color.label, color.value)));
let content = { version: 1, items: [] };
let currentAccount=null,materialOwners={},editorReadOnly=false,permissionControls=[];
const navPermissions={analytics:'viewStatistics',activity:'viewActivity',users:'manageUsers'};
const may=key=>allowed(currentAccount,key);
const editable=item=>canEdit(currentAccount,materialOwners,item);
const writable=item=>editable(item)&&(!['published','scheduled'].includes(item?.status)||may('publishMaterials'));
function acceptIdentity(result){
  if(result.account)currentAccount=result.account;if(result.owners)materialOwners=result.owners;
  if(!currentAccount)return;
  $('#signed-user').textContent=currentAccount.name;$('#my-profile').title=`Мой профиль: ${currentAccount.name} (${currentAccount.login})`;$('#profile-avatar').replaceChildren(avatarIcon(currentAccount.avatar));
  for(const [view,permission]of Object.entries(navPermissions))$(`[data-filter=${view}]`).hidden=!may(permission);
  if(navPermissions[typeFilter]&&!may(navPermissions[typeFilter]))typeFilter='all';
  if(!mutationBusy)applyEditorAccess();
}
function releaseEditorAccess(){for(const [control,disabled]of permissionControls)if(control.isConnected)control.disabled=disabled;permissionControls=[];articleEditor.contentEditable='true';editorReadOnly=false;}
function applyEditorAccess(){
  if(!editorOpen()||mutationBusy)return;releaseEditorAccess();const item=content.items.find(item=>item.id===currentId);editorReadOnly=!writable(item);
  if(editorReadOnly){permissionControls=[...contentForm.querySelectorAll('input,textarea,select,button')].map(control=>[control,control.disabled]);for(const [control]of permissionControls)control.disabled=true;articleEditor.contentEditable='false';}
  let note=$('#account-readonly');if(!note){note=document.createElement('p');note.id='account-readonly';note.className='account-readonly';note.setAttribute('role','status');contentForm.before(note);}note.hidden=!editorReadOnly;note.textContent=editable(item)?'Только просмотр. Для изменения опубликованного или запланированного материала нужно право публикации.':'Только просмотр. У вас нет права редактировать этот материал.';
  $('#publish').hidden=editorReadOnly||!may('publishMaterials');$('#schedule-publish').hidden=editorReadOnly||!may('publishMaterials')||item?.status==='published';$('#cancel-schedule').hidden=!may('publishMaterials')||item?.status!=='scheduled';$('#editor-schedule').hidden=!may('publishMaterials')||item?.status==='published'&&item?.type!=='story';
  $('#delete-item').hidden=!item||!editable(item)||!may('deleteMaterials');$('#delete-item').disabled=mutationBusy;
  $('#unpublish').hidden=editorReadOnly||!may('publishMaterials')||item?.status!=='published';$('#duplicate-item').hidden=!item||item.type==='game'||!may('createMaterials');$('#duplicate-item').disabled=mutationBusy;
  if(editorReadOnly)$('#save-draft').hidden=true;
  for(const input of contentForm.querySelectorAll('input[type=file]')){input.disabled=editorReadOnly||!may('uploadMedia');const label=input.closest('.upload-label');if(label)label.hidden=!may('uploadMedia');}
  if(!may('uploadMedia')){$('#crop-cover').hidden=true;$('#crop-story-bubble').hidden=true;}else{$('#crop-cover').hidden=false;$('#crop-story-bubble').hidden=contentForm.elements.type.value!=='story';}
  if(!may('viewStatistics'))$('#interaction-stats').hidden=true;
}
let editorAnalytics={days:{}};
let sha = '';
let currentId = '';
let typeFilter = new URLSearchParams(location.search).get('admin-view')==='analytics'?'analytics':'all';
let previewMode = 'card';
let noticeTimer;
let editorGeneration = 0;
let savedEditorSnapshot = '';
let mutationBusy = false;
const draftBackupPrefix = 'kidspage-article-draft-v1:';
let pendingDraftId = '';
let autoSaveTimer = 0;
let autoSaveRequest = null;
const draftBackupKey = id => `${draftBackupPrefix}${currentAccount?.id||'anonymous'}:${id || 'new'}`;
function saveDraftBackup() {
  if (!editorOpen() || editorReadOnly || contentForm.elements.type.value !== 'article') return;
  try {
    localStorage.setItem(draftBackupKey(currentId), JSON.stringify({item:readForm('draft'), at:Date.now()}));
  } catch { $('#editor-save-state').textContent = 'Не удалось сохранить копию в браузере'; }
}
function removeDraftBackup(id = currentId) {
  try { localStorage.removeItem(draftBackupKey(id)); } catch {}
}
function recoverDraftBackup(id, item) {
  if (item.type !== 'article' || item.status === 'trashed') return item;
  try {
    const backup = JSON.parse(localStorage.getItem(draftBackupKey(id)) || 'null');
    if (backup?.item?.type === 'article' && backup.at > (Date.parse(item.updatedAt || '') || 0)) return {...item,...backup.item, id:item.id || backup.item.id, status:item.status};
  } catch {}
  return item;
}
function scheduleDraftAutoSave() {
  if(editorReadOnly||!writable(content.items.find(item=>item.id===currentId)))return;
  if (!editorOpen() || contentForm.elements.type.value !== 'article') return;
  saveDraftBackup();
  clearTimeout(autoSaveTimer);
  if ((content.items.find(item => item.id === currentId)?.status || 'draft') !== 'draft') return;
  autoSaveTimer = setTimeout(autoSaveDraft, 1500);
}
async function autoSaveDraft() {
  if(editorReadOnly||!writable(content.items.find(item=>item.id===currentId)))return;
  if (autoSaveRequest || mutationBusy || !editorOpen() || contentForm.elements.type.value !== 'article' || coverUploadPromise || richUploads.size) return;
  if (!editorHasChanges()) return;
  const sourceId = currentId;
  const item = readForm('draft');
  const snapshot = editorSnapshot();
  const updated = {version:1,items:[...content.items]};
  const index = updated.items.findIndex(record => record.id === item.id);
  if (index < 0) updated.items.push(item); else updated.items[index] = item;
  $('#editor-save-state').textContent = 'Сохраняю черновик…';
  let retryAutoSave=true;
  autoSaveRequest = request('save',{content:updated,sha,mode:'autosave'});
  try {
    const result = await autoSaveRequest;
    content = result.content || updated; sha = result.sha;
    if (currentId === sourceId && editorOpen()) {
      currentId = item.id;
      savedEditorSnapshot = snapshot;
      if (sourceId !== item.id) { removeDraftBackup(sourceId); saveDraftBackup(); }
      if (editorSnapshot() === snapshot) removeDraftBackup();
      $('#editor-more').hidden = false;
      $('#duplicate-item').hidden = false;
      updateSaveState();
      renderList();
      applyEditorAccess();
    }
  } catch(error) {
    if([401,403].includes(error.status)){retryAutoSave=false;$('#editor-save-state').textContent=error.message;return;}
    $('#editor-save-state').textContent = 'Сохранено в этом браузере · нет связи';
    if (editorOpen() && pendingDraftId === item.id) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(autoSaveDraft, 5000);
    }
  }
  finally {
    autoSaveRequest = null;
    if (retryAutoSave && editorOpen() && currentId === item.id && editorHasChanges()) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(autoSaveDraft, 5000);
    }
  }
}
function setupEditorHistory(createEditorHistory) { return createEditorHistory(articleEditor, $('#rich-undo'), $('#rich-redo'), {
  isBusy: () => mutationBusy,
  onRestore: () => { savedEditorRange = null; updateRichBlockControls(); rememberEditorSelection(); updatePreview(); renderEditorInteractionStats(); },
}); }
let releaseMutation = null;
let previewTimer = 0;
let previewCardObserver;
let previewRevision = 0;
let mediaOperation = 0;
function setupCartoonEditor(initCartoonEditor) { return initCartoonEditor($('#cartoon-editor'), {
  onChange: () => schedulePreview(),
  isBusy: () => mutationBusy,
  uploadCover: file => uploadImageFile(file),
  track: task => {richUploads.add(task);updateSaveState();task.finally(()=>{richUploads.delete(task);updateSaveState();});},
  upload: async file => {
    const local=URL.createObjectURL(file);
    try {
      const frames=await videoCoverFrames(local);
      const response=await fetch(`${apiUrl}?action=video-upload`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type},body:file});
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.path)throw new Error(result?.error||'Не удалось загрузить серию.');
      result.image=await uploadImageFile(frames[1].file);
      result.frames=frames;
      return result;
    } finally {URL.revokeObjectURL(local);}
  },
}); }
let listScrollY = 0;
let loadingContent = false;
const filterTitles = { all: 'Все материалы', article: 'Статьи', story: 'Сторис', video: 'Видео', playlist: 'Плейлисты', cartoon: 'Мультфильмы', audio: 'Аудио', game: 'Игры', trash: 'Корзина', calendar:'Календарь публикаций', analytics:'Статистика', activity:'Журнал действий',users:'Пользователи',profile:'Мой профиль' };

function editorOpen() { return !$('#app-view').hidden && !$('#editor-view').hidden; }
function editorSnapshot() {
  const item = readForm('draft');
  item.scheduledAt = contentForm.elements.scheduledAt.value;
  item.unpublishAt = contentForm.elements.unpublishAt.value;
  for (const key of ['id', 'status', 'publishedAt', 'updatedAt']) delete item[key];
  return JSON.stringify(item);
}
function editorHasChanges() {
  return editorOpen() && !editorReadOnly && Boolean(savedEditorSnapshot) && (editorSnapshot() !== savedEditorSnapshot || Boolean(pendingCoverUrl) || Boolean(coverUploadPromise) || Boolean(storyVideoUploadPromise) || richUploads.size > 0);
}
function updateSaveState() {
  const state = $('#editor-save-state');
  if (!state || mutationBusy) return;
  const updatedAt = content.items.find(item => item.id === currentId)?.updatedAt;
  const savedTime = formatAdminDate(updatedAt);
  const savedMessage = savedTime ? `Сохранено ${savedTime} МСК` : 'Сохранено';
  const message = editorHasChanges() ? 'Есть несохранённые изменения' : currentId ? savedMessage : 'Ещё не сохранено';
  if (state.textContent !== message) state.textContent = message;
  state.classList.toggle('has-changes', editorHasChanges());
}
async function allowNavigation() {
  if (mutationBusy) { notice('Дождитесь завершения операции.'); return false; }
  return !editorHasChanges() || await ask({title:'Выйти без сохранения?', message:'В материале есть изменения. Сохраните их перед выходом или продолжите без сохранения.', action:'Выйти без сохранения', danger:true});
}
function invalidateEditorMedia() {
  clearTimeout(previewTimer);
  previewRevision++;
  editorGeneration++;
  mediaOperation++;
  coverUploadId++;
  storyVideoUploadId++;
  storyVideoUploadPromise = null;
  coverUploadPromise = null;
  richUploads.clear();
  if (pendingCoverUrl && ![...localImageUrls.values()].includes(pendingCoverUrl)) URL.revokeObjectURL(pendingCoverUrl);
  pendingCoverUrl = '';
}
function beginMutation(message, {notify=true} = {}) {
  if (mutationBusy) return false;
  mutationBusy = true;
  const controls = [...$('#app-view').querySelectorAll('button,input,select,textarea')].map(control => [control, control.disabled]);
  controls.forEach(([control]) => { control.disabled = true; });
  const editable = articleEditor.contentEditable;
  articleEditor.contentEditable = 'false';
  contentForm.setAttribute('aria-busy', 'true');
  $('#editor-save-state').textContent = message;
  releaseMutation = () => {
    controls.forEach(([control, disabled]) => { control.disabled = disabled; });
    articleEditor.contentEditable = editable;
    contentForm.removeAttribute('aria-busy');
  };
  if (notify) notice(message);
  return true;
}
function endMutation() {
  releaseMutation?.();
  releaseMutation = null;
  mutationBusy = false;
  cartoonEditor?.refreshBusy();
  $('#crop-cover').disabled = !contentForm.elements.image.value.trim();
  updateBulkState();
  updateSaveState();
  applyEditorAccess();
}
async function showList(force = false, keepNotice = false) {
  if (!force && !(await allowNavigation())) return;
  previewedRevision = null;
  revisionBar.hidden = true;
  contentForm.inert = false;
  clearTimeout(autoSaveTimer);
  if (!keepNotice) { clearTimeout(noticeTimer); $('#notice').classList.remove('show', 'error'); }
  const focusId = currentId;
  invalidateEditorMedia();
  savedEditorSnapshot = '';
  $('#editor-view').hidden = true;
  $('#list-view').hidden = false;
  $('#view-title').textContent = filterTitles[typeFilter];
  renderList();
  window.scrollTo({ top: listScrollY, behavior: 'instant' });
  [...document.querySelectorAll('.item-row[data-item-id]')].find(row => row.dataset.itemId === focusId)?.focus({ preventScroll: true });
}
function clearFormError() {
  $('#editor-validation').hidden = true;
  contentForm.querySelectorAll('[aria-invalid="true"]').forEach(control => { control.removeAttribute('aria-invalid'); if (control.id === 'tags-entry') control.setAttribute('aria-describedby', 'tags-help tags-error'); else control.removeAttribute('aria-describedby'); });
}
function showFormError(error) {
  let control = error.field === 'body' ? articleEditor : error.field === 'tags' ? $('#tags-entry') : contentForm.elements[error.field];
  if(['image','storyVideoUrl'].includes(error.field)&&contentForm.elements.type.value==='story')control=$('#image-preview');
  if(error.field==='image')control=$('#image-preview');
  if(error.field==='mediaUrl')control=contentForm.elements.type.value==='audio'?$('#material-audio-upload'):$('#material-video-upload');
  if(error.field==='episodeIds')control=$('#playlist-video-select');
  if(error.field==='episodes'){
    const card=[...document.querySelectorAll('[data-cartoon-episode]')].find(card=>!card.querySelector('[data-cartoon-field=title]').value.trim()||!validMaterialUrl(card.querySelector('[data-cartoon-field=mediaUrl]').value));
    control=card?card.querySelector(card.querySelector('[data-cartoon-field=title]').value.trim()?'[data-cartoon-upload]':'[data-cartoon-field=title]'):document.querySelector('[data-cartoon-add]');
  }
  const summary = $('#editor-validation');
  summary.textContent = error.message;
  summary.hidden = false;
  if (control) {
    for (let parent=control.parentElement;parent;parent=parent.parentElement) if(parent.tagName==='DETAILS')parent.open=true;
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', summary.id);
    const target=control.hasAttribute('data-schedule-input')||control.tagName==='SELECT' && control.nextElementSibling?.classList.contains('select-trigger') ? control.nextElementSibling : control;
    if(target!==control){target.setAttribute('aria-invalid','true');target.setAttribute('aria-describedby',summary.id);}
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  notice(error.message, true);
}
const localImageUrls = new Map();
let pendingCoverUrl = '';
let coverUploadId = 0;
let coverUploadPromise = null;
let storyVideoUploadPromise = null;
let storyVideoUploadId = 0;
const localVideoUrls = new Map();
const richUploads = new Set();

function notice(message, error = false) {
  const node = $('#notice');
  node.textContent = message;
  node.classList.toggle('error', error);
  node.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => node.classList.remove('show'), 6000);
}
async function request(action, body, params = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(`${apiUrl}?${new URLSearchParams({action, ...params})}`, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin', signal: controller.signal,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify({ action, ...body }) : undefined,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const message = response.status === 409 ? 'Материалы уже изменены в другой вкладке. Ваши правки остались в форме. Скопируйте их перед обновлением списка.'
        : response.status === 401 ? (action === 'login' ? result?.error || 'Проверьте логин и пароль.' : 'Сеанс закончился. Правки остались в форме. Скопируйте их перед повторным входом.')
        : result?.error || 'Не удалось связаться с сервером. Повторите попытку.';
      const error = new Error(message); error.status = response.status; throw error;
    }
    if (!result || typeof result !== 'object') throw new Error('Сервер прислал непонятный ответ. Повторите попытку.');
    if(['session','login','content','save','password','profile'].includes(action)||action==='user-save'&&result.account?.id===currentAccount?.id)acceptIdentity(result);
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Сервер не ответил вовремя. Проверьте соединение и повторите попытку; правки остались в форме.');
    if (error instanceof TypeError) throw new Error('Нет связи с сервером. Проверьте интернет и повторите попытку.');
    throw error;
  } finally { clearTimeout(timer); }
}
function setView(loggedIn) {
  if (!loggedIn) {selectedItems.clear();selectionMode=false;}
  $('#admin-loading').hidden = true;
  $('#login-view').hidden = loggedIn;
  $('#app-view').hidden = !loggedIn;
}
async function loadContent() {
  const result = await request('content');
  if (result.content?.version !== 1 || !Array.isArray(result.content.items)) throw new Error('Не удалось прочитать список материалов. Повторите вход.');
  content = result.content;
  sha = result.sha;
  renderList();
}
async function refreshContent() {
  if (loadingContent) return;
  loadingContent = true;
  $('#content-loading').hidden = false;
  $('#content-load-error').hidden = true;
  $('#retry-content').disabled = true;
  $('#new-item').disabled = true;
  try { await loadContent(); $('#new-item').disabled = false; }
  catch (error) { $('#content-error-message').textContent = error.message; $('#content-load-error').hidden = false; }
  finally { loadingContent = false; $('#content-loading').hidden = true; $('#retry-content').disabled = false; }
}
function imageSource(path) {
  if (!path) return '';
  if (localImageUrls.has(path)) return localImageUrls.get(path);
  if (path.startsWith('blob:')) return path;
  if (path.startsWith('assets/')) return `../${path}`;
  if (path.startsWith('https://')) return path;
  return '';
}
function contentUrl(item) {
  if (item.status !== 'published') return '';
  const publicRoot = location.hostname === 'admin.kidspage.ru' ? 'https://kidspage.ru/' : '../';
  if (item.type === 'story') return `${publicRoot}?story=${encodeURIComponent(item.id)}`;
  if (item.type === 'game') {
    const path = String(item.gameUrl || '').replace(/^(assets\/games\/[a-z0-9-]+)\.html$/, '$1');
    return path.startsWith('assets/') ? `${publicRoot}${path}` : path.startsWith('https://') ? path : '';
  }
  return item.id === 'handwashing' ? `${publicRoot}handwashing` : `${publicRoot}read/${item.slug || slugify(item.title)}`;
}
function statusBadge(status) {
  const badge = document.createElement('span');
  badge.className = `status ${status}`;
  badge.textContent = states[status];
  return badge;
}
function parseLegacyBody(markdown) {
  const blocks = [];
  let list;
  for (const raw of String(markdown || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) { list = undefined; continue; }
    const runs = line.split(/(\*\*.+?\*\*)/g).filter(Boolean).map(part => part.startsWith('**') && part.endsWith('**')
      ? { text: part.slice(2, -2), marks: ['bold'] }
      : { text: part });
    if (line.startsWith('## ')) {
      list = undefined;
      blocks.push({ type: 'heading', runs: parseLegacyBody(line.slice(3))[0]?.runs || [{ text: line.slice(3) }] });
      continue;
    }
    const numbered = line.match(/^\d+\. (.+)$/);
    const bullet = line.match(/^[-*] (.+)$/);
    if (numbered || bullet) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        list = { type: 'list', ordered, items: [] };
        blocks.push(list);
      }
      list.items.push(parseLegacyBody((numbered || bullet)[1])[0]?.runs || runs);
      continue;
    }
    list = undefined;
    blocks.push({ type: 'paragraph', runs });
  }
  return blocks;
}
function appendRichRuns(doc, parent, runs) {
  for (const run of runs || []) {
    let node = doc.createTextNode(run.text);
    if (run.href) {
      const link = doc.createElement('a'); link.href = run.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.append(node); node = link;
    }
    if (run.color && richColors.has(run.color)) {
      const color = doc.createElement('span'); color.style.color = run.color; color.append(node); node = color;
    }
    for (const mark of run.marks || []) {
      const tag = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' }[mark];
      if (tag) { const wrapper = doc.createElement(tag); wrapper.append(node); node = wrapper; }
    }
    parent.append(node);
  }
}
function editorImageSource(source) {
  return imageSource(source);
}
function readEpisodeIds() {
  return JSON.parse(contentForm.elements.episodeIds.value || '[]');
}
function renderEpisodeEditor() {
  const ids = readEpisodeIds();
  const select = $('#playlist-video-select');
  select.replaceChildren(new Option('Выберите опубликованное видео', ''));
  for (const video of content.items.filter(item => item.type === 'video' && item.status === 'published' && !ids.includes(item.id))) select.add(new Option(video.title, video.id));
  $('#playlist-add-video').disabled = true;
  $('#playlist-no-episodes').hidden = Boolean(ids.length);
  const list = $('#playlist-episode-list'); list.replaceChildren();
  ids.forEach((id, index) => {
    const episode = content.items.find(item => item.id === id && item.type === 'video');
    const row = document.createElement('li');
    const title = document.createElement('strong'); title.textContent = episode ? episode.title + (episode.status !== 'published' ? ' (не опубликовано)' : '') : 'Видео недоступно'; row.append(title);
    for (const [action, text, label] of [['up','↑','Переместить выше'],['down','↓','Переместить ниже'],['remove','×','Убрать из плейлиста']]) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = text; button.setAttribute('aria-label', label); button.dataset.episodeAction = action; button.dataset.episodeIndex = index;
      button.disabled = action === 'up' && index === 0 || action === 'down' && index === ids.length - 1;
      row.append(button);
    }
    list.append(row);
  });
  syncSelects();
}
function createVideoCard(doc, video) {
  const link = doc.createElement('a'); link.className = 'article-video-link';
  link.href = `${contentUrl(video)}#video-player`; link.target = '_blank'; link.rel = 'noopener';
  link.setAttribute('aria-label', `Смотреть видео: ${video.title}`);
  const poster = doc.createElement('span'); poster.className = 'article-video-poster';
  if (video.image) { const img = doc.createElement('img'); img.src = imageSource(video.image); img.alt = ''; poster.append(img); }
  const play = doc.createElement('span'); play.className = 'article-video-play'; play.setAttribute('aria-hidden', 'true');
  const icon = doc.createElement('i'); icon.className = 'ph-fill ph-play'; icon.setAttribute('aria-hidden', 'true'); play.append(icon);
  poster.append(play);
  const title = doc.createElement('span'); title.className = 'article-video-title'; title.textContent = video.title;
  const description = doc.createElement('span'); description.className = 'article-video-description'; description.textContent = video.description || '';
  link.append(poster, title, description); return link;
}
function createRichMediaBlock(block) {
  if (block.type === 'poll' || block.type === 'quiz') {
    const figure=document.createElement('figure');figure.className='rich-media-block rich-interaction-block';figure.dataset.richType=block.type;figure.dataset.blockJson=JSON.stringify(block);figure.contentEditable='false';
    const kind=document.createElement('span');kind.className='rich-interaction-kind';kind.textContent=block.type==='poll'?'Опрос':'Мини-викторина';
    const question=document.createElement('strong');question.textContent=block.question;
    const options=document.createElement('div');options.className='rich-interaction-options';
    block.options.forEach(option=>{const label=document.createElement('span');label.textContent=option.text;options.append(label);});
    const actions=document.createElement('div');actions.className='rich-media-actions';
    for(const [name,label,icon] of [['edit','Редактировать блок','pencil-simple'],['up','Переместить выше','arrow-up'],['down','Переместить ниже','arrow-down'],['remove','Удалить блок','trash']]){
      const control=document.createElement('button');control.type='button';control.title=label;control.setAttribute('aria-label',label);control.innerHTML=`<i class="ph-bold ph-${icon}" aria-hidden="true"></i>`;
      if(name==='edit')control.dataset.editInteraction='';else if(name==='remove')control.dataset.removeRichBlock='';else control.dataset.moveRichBlock=name;
      actions.append(control);
    }
    figure.append(kind,question,options,actions);return figure;
  }
  const figure = document.createElement('figure');
  figure.className = block.type === 'carousel' ? 'rich-media-block rich-carousel-block' : 'rich-media-block';
  figure.dataset.richType = block.type;
  figure.contentEditable = 'false';
  const images = block.type === 'video' ? [] : block.type === 'carousel' ? block.images : [block];
  if (block.type === 'video') {
    figure.dataset.videoId = block.videoId;
    const video = content.items.find(item => item.id === block.videoId && ['video', 'playlist', 'cartoon'].includes(item.type));
    if (video) { const card = createVideoCard(document, video); card.removeAttribute('href'); figure.append(card); }
    else { const message = document.createElement('p'); message.textContent = 'Видео недоступно. Выберите другое видео.'; figure.append(message); }
  }
  const strip = document.createElement('div'); strip.className = 'rich-media-strip';
  for (const image of images) {
    const item = document.createElement('div');
    item.className = 'rich-media-item';
    const img = document.createElement('img');
    img.src = editorImageSource(image.src);
    img.alt = image.alt || '';
    img.dataset.src = image.src;
    img.dataset.alt = image.alt || '';
    const crop = document.createElement('button');
    crop.type = 'button';
    crop.dataset.cropRichImage = '';
    crop.innerHTML = '<i class="ph-bold ph-crop" aria-hidden="true"></i>';
    crop.title = 'Кадрировать';
    crop.setAttribute('aria-label', `Кадрировать фото: ${image.alt || 'без описания'}`);
    const replace=document.createElement('button');replace.type='button';replace.dataset.replaceRichImage='';replace.textContent='Заменить';replace.setAttribute('aria-label','Заменить фото или GIF');
    const tools=document.createElement('div');tools.className='rich-image-tools';tools.append(replace,crop);
    item.append(img, tools);
    strip.append(item);
  }
  figure.append(strip);
  const actions = document.createElement('div'); actions.className = 'rich-media-actions';
  if(block.type==='carousel'){
    for(const [action,label,icon]of [['edit','Редактировать карусель','pencil-simple'],['add','Добавить фото в карусель','plus']]){const button=document.createElement('button');button.type='button';button.dataset.editRichCarousel=action;button.setAttribute('aria-label',label);button.title=label;button.innerHTML=`<i class="ph-bold ph-${icon}" aria-hidden="true"></i>`;actions.append(button);}
  }
  for (const [direction, label, icon] of [['up','Переместить выше','arrow-up'],['down','Переместить ниже','arrow-down']]) {
    const move = document.createElement('button'); move.type = 'button'; move.dataset.moveRichBlock = direction;
    move.setAttribute('aria-label', label); move.title = label;
    move.innerHTML = `<i class="ph-bold ph-${icon}" aria-hidden="true"></i>`;
    actions.append(move);
  }
  const remove = document.createElement('button');
  remove.type = 'button'; remove.dataset.removeRichBlock = ''; remove.setAttribute('aria-label', 'Удалить блок'); remove.title = 'Удалить блок';
  remove.innerHTML = '<i class="ph-bold ph-trash" aria-hidden="true"></i>';
  actions.append(remove); figure.append(actions);
  return figure;
}
function updateRichBlockControls() {
  for (const figure of articleEditor.querySelectorAll(':scope > .rich-media-block')) {
    figure.querySelector('[data-move-rich-block="up"]').disabled = !figure.previousElementSibling;
    figure.querySelector('[data-move-rich-block="down"]').disabled = !figure.nextElementSibling;
  }
}
function editorRuns(element) {
  const runs = [];
  function add(text, state) {
    if (!text) return;
    const last = runs[runs.length - 1];
    if (last && last.marks.join() === state.marks.join() && last.color === state.color && last.href === state.href) last.text += text;
    else runs.push({ text, ...state, marks: [...state.marks] });
  }
  function visit(node, state) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.parentElement?.closest('[data-markdown-caret]') ? node.nodeValue.replace(/\u200B/g, '') : node.nodeValue;
      add(text, state);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.tagName === 'BR') return;
    const next = { marks: [...state.marks], color: state.color, href: state.href };
    const tag = node.tagName.toLowerCase();
    const mark = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline', s: 'strike', strike: 'strike', del: 'strike' }[tag];
    if (mark && !next.marks.includes(mark)) next.marks.push(mark);
    const color = node.getAttribute('color') || node.style.color;
    if (color) {
      const hex = color.startsWith('#') ? color.toLowerCase() : (() => {
        const rgb = color.match(/\d+/g);
        return rgb?.length >= 3 ? `#${rgb.slice(0, 3).map(value => Number(value).toString(16).padStart(2, '0')).join('')}` : '';
      })();
      if (richColors.has(hex)) next.color = hex;
    }
    if (tag === 'a' && node.getAttribute('href')) next.href = node.getAttribute('href');
    for (const child of node.childNodes) visit(child, next);
  }
  visit(element, { marks: [], color: undefined, href: undefined });
  return runs;
}
function readRichBlocks() {
  const blocks = [];
  function readNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.nodeValue.trim()) blocks.push({ type: 'paragraph', runs: [{ text: node.nodeValue }] });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'figure' && node.dataset.richType) {
      if (node.dataset.richType === 'video') { blocks.push({type:'video', videoId:node.dataset.videoId}); return; }
      if (['poll','quiz'].includes(node.dataset.richType)) { blocks.push(JSON.parse(node.dataset.blockJson)); return; }
      const images = [...node.querySelectorAll('img')].map(img => ({ src: img.dataset.src || img.getAttribute('src')?.replace(/^\.\.\//, ''), alt: img.dataset.alt || img.alt || '' }));
      if (node.dataset.richType === 'carousel') blocks.push({ type: 'carousel', images });
      else if (images[0]) blocks.push({ type: 'image', ...images[0] });
    } else if (tag === 'ol' || tag === 'ul') {
      const items = [...node.children].filter(child => child.tagName === 'LI').map(editorRuns);
      if (items.length) blocks.push({ type: 'list', ordered: tag === 'ol', items });
    } else if (/^h[1-6]$/.test(tag)) {
      blocks.push({ type: 'heading', runs: editorRuns(node) });
    } else if (tag === 'blockquote') {
      const quote = node.cloneNode(true);
      quote.querySelectorAll('br').forEach(br => br.replaceWith(document.createTextNode('\n')));
      quote.querySelectorAll('p,div,blockquote').forEach(child => {
        if (child.previousSibling) child.before(document.createTextNode('\n'));
      });
      const runs = editorRuns(quote);
      if (runs.some(run => run.text.trim())) blocks.push({ type: 'quote', runs });
    } else if (tag === 'p') {
      const runs = editorRuns(node);
      if (runs.some(run => run.text.trim())) blocks.push({ type: 'paragraph', runs });
    } else if (tag === 'div' && [...node.children].some(child => /^(p|h[1-6]|ul|ol|figure|blockquote)$/.test(child.tagName.toLowerCase()))) {
      for (const child of node.childNodes) readNode(child);
    } else if (tag !== 'br') {
      const runs = editorRuns(node);
      if (runs.some(run => run.text.trim())) blocks.push({ type: 'paragraph', runs });
    }
  }
  // Browsers can place inline formatting directly in the editor on its first line.
  const paragraph = document.createElement('p');
  for (const node of articleEditor.childNodes) {
    if (node.nodeType === Node.TEXT_NODE || node.matches?.('a,b,br,del,em,font,i,s,span,strike,strong,u')) {
      paragraph.append(node.cloneNode(true));
      continue;
    }
    if (paragraph.hasChildNodes()) { readNode(paragraph); paragraph.replaceChildren(); }
    readNode(node);
  }
  if (paragraph.hasChildNodes()) readNode(paragraph);
  return blocks;
}
function updateArticleCharacterCount() {
  const count = readRichBlocks().reduce((total, block) => {
    const runs = block.type === 'list' ? block.items.flat() : block.runs || [];
    return total + runs.reduce((length, run) => length + Array.from(run.text || '').length, 0);
  }, 0);
  const form = new Intl.PluralRules('ru-RU').select(count);
  $('#article-character-count').textContent = `${count.toLocaleString('ru-RU')} ${form === 'one' ? 'символ' : form === 'few' ? 'символа' : 'символов'}`;
}
function normalizeEditorLists() {
  for (const paragraph of articleEditor.querySelectorAll('p')) {
    const list = [...paragraph.children].find(child => child.matches('ol,ul'));
    if (!list) continue;
    const before = document.createElement('p');
    const after = document.createElement('p');
    let target = before;
    for (const child of [...paragraph.childNodes]) {
      if (child === list) { target = after; continue; }
      target.append(child);
    }
    paragraph.replaceWith(...(before.textContent.trim() ? [before] : []), list, ...(after.textContent.trim() ? [after] : []));
  }
}
function renderRichTextBlock(doc, block) {
  if (block.type === 'list') {
    const list = doc.createElement(block.ordered ? 'ol' : 'ul');
    for (const runs of block.items) {
      const item = doc.createElement('li');
      appendRichRuns(doc, item, runs);
      list.append(item);
    }
    return list;
  }
  const element = doc.createElement(block.type === 'heading' ? 'h2' : block.type === 'quote' ? 'blockquote' : 'p');
  appendRichRuns(doc, element, block.runs);
  return element;
}
function setRichEditor(item) {
  articleEditor.replaceChildren();
  const blocks = Array.isArray(item.bodyBlocks) ? item.bodyBlocks : parseLegacyBody(item.body);
  for (const block of blocks) {
    if (['image', 'carousel', 'video', 'poll', 'quiz'].includes(block.type)) {
      articleEditor.append(createRichMediaBlock(block));
      continue;
    }
    articleEditor.append(renderRichTextBlock(document, block));
  }
  updateRichBlockControls();
  updateArticleCharacterCount();
  editorHistory.reset();
}
let savedEditorRange;
function rememberEditorSelection() {
  if (document.activeElement !== articleEditor) return;
  const selection = window.getSelection();
  if (selection?.rangeCount && articleEditor.contains(selection.anchorNode)) savedEditorRange = selection.getRangeAt(0).cloneRange();
  const node = selection?.anchorNode;
  const quote = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('blockquote');
  $('#rich-quote').setAttribute('aria-pressed', String(Boolean(quote && articleEditor.contains(quote))));
}
function restoreEditorSelection() {
  const range = savedEditorRange?.cloneRange();
  articleEditor.focus({preventScroll:true});
  if (!range || !articleEditor.contains(range.commonAncestorContainer)) return;
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
function insertEmoji(emoji) {
  if (mutationBusy) return;
  const hasSavedRange = savedEditorRange && articleEditor.contains(savedEditorRange.commonAncestorContainer);
  restoreEditorSelection();
  const selection = window.getSelection();
  if (!hasSavedRange) {
    let target = articleEditor.lastElementChild;
    if (!target || !/^(P|H[1-6]|LI)$/.test(target.tagName)) {
      target = document.createElement('p'); articleEditor.append(target);
    }
    const range = document.createRange(); range.selectNodeContents(target); range.collapse(false);
    selection.removeAllRanges(); selection.addRange(range);
  }
  if (!document.execCommand('insertText', false, emoji)) {
    const range = selection.getRangeAt(0); range.deleteContents();
    const node = document.createTextNode(emoji); range.insertNode(node);
    range.setStartAfter(node); range.collapse(true); selection.removeAllRanges(); selection.addRange(range);
  }
  rememberEditorSelection();
  updatePreview();
}
function insertRichBlock(block) {
  const figure = createRichMediaBlock(block);
  restoreEditorSelection();
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : document.createRange();
  range.collapse(false);
  const selectedNode = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
  const currentBlock = selectedNode?.closest('p,h1,h2,h3,h4,h5,h6,ul,ol');
  let nextBlock;
  if (currentBlock && articleEditor.contains(currentBlock) && /^(P|H[1-6])$/.test(currentBlock.tagName)) {
    const suffix = range.cloneRange(); suffix.setEnd(currentBlock, currentBlock.childNodes.length);
    const remaining = suffix.extractContents();
    if (remaining.textContent || remaining.childNodes.length) { nextBlock = currentBlock.cloneNode(false); nextBlock.append(remaining); currentBlock.after(figure, nextBlock); }
    else currentBlock.after(figure);
    if (!currentBlock.textContent.trim()) currentBlock.remove();
  } else if (currentBlock && articleEditor.contains(currentBlock)) currentBlock.after(figure);
  else if (range.startContainer === articleEditor) articleEditor.insertBefore(figure, articleEditor.childNodes[range.startOffset] || null);
  else articleEditor.append(figure);
  nextBlock ||= figure.nextElementSibling;
  if (!nextBlock || nextBlock.matches('figure')) { nextBlock = document.createElement('p'); nextBlock.append(document.createElement('br')); figure.after(nextBlock); }
  const nextRange = document.createRange(); nextRange.selectNodeContents(nextBlock); nextRange.collapse(true);
  selection?.removeAllRanges(); selection?.addRange(nextRange);
  rememberEditorSelection();
  updateRichBlockControls();
  updatePreview();
}
let interactionTarget=null, interactionType='poll';
const interactionId=()=>`answer-${crypto.randomUUID()}`;
function renderMarkdownBlock(block) {
  if (block.type !== 'poll' && block.type !== 'quiz') return renderRichTextBlock(document, block);
  const options = block.choices.map(text => ({id: interactionId(), text}));
  const interaction = {type: block.type, id: interactionId(), question: block.question, options};
  if (block.type === 'quiz') {
    interaction.correctOptionId = options[block.answer - 1].id;
    interaction.explanation = block.explanation;
  }
  return createRichMediaBlock(interaction);
}
function addInteractionOption(option={}) {
  const row=document.createElement('div');row.className='interaction-option-row';row.dataset.optionId=option.id||interactionId();
  const correct=document.createElement('input');correct.type='radio';correct.name='interaction-correct';correct.value=row.dataset.optionId;correct.setAttribute('aria-label','Правильный ответ');correct.checked=Boolean(option.correct);
  const text=document.createElement('input');text.type='text';text.maxLength=200;text.placeholder='Вариант ответа';text.value=option.text||'';text.setAttribute('aria-label','Вариант ответа');
  const remove=document.createElement('button');remove.type='button';remove.className='secondary action-button';remove.setAttribute('aria-label','Удалить вариант');remove.innerHTML='<i class="ph-bold ph-x" aria-hidden="true"></i>';
  remove.addEventListener('click',()=>{if($('#interaction-options').children.length>2){row.remove();updateInteractionOptions();}});
  row.append(correct,text,remove);$('#interaction-options').append(row);
  updateInteractionOptions();
}
function updateInteractionOptions() {
  const rows=[...$('#interaction-options').children];
  rows.forEach(row=>{row.querySelector('[type=radio]').hidden=interactionType!=='quiz';row.querySelector('button').disabled=rows.length<=2;});
  $('#interaction-add-option').disabled=rows.length>=(interactionType==='quiz'?4:6);
}
function openInteractionDialog(type,figure=null) {
  interactionType=type;interactionTarget=figure;
  const block=figure?JSON.parse(figure.dataset.blockJson):null;
  $('#interaction-dialog-title').textContent=type==='poll'?'Опрос':'Мини-викторина';
  $('#interaction-question').value=block?.question||'';
  $('#interaction-explanation-field').hidden=type!=='quiz';
  $('#interaction-explanation').value=block?.explanation||'';
  $('#interaction-dialog-error').hidden=true;
  $('#interaction-options').replaceChildren();
  for(const option of block?.options||[{},{}])addInteractionOption({...option,correct:Boolean(block&&option.id===block.correctOptionId)});
  $('#interaction-confirm').textContent=figure?'Сохранить':'Вставить';
  $('#interaction-dialog').showModal();$('#interaction-question').focus();
}
function confirmInteraction() {
  const question=$('#interaction-question').value.trim();
  const options=[...$('#interaction-options').children].map(row=>({id:row.dataset.optionId,text:row.querySelector('[type=text]').value.trim()}));
  const correctOptionId=$('#interaction-options [type=radio]:checked')?.value;
  const explanation=$('#interaction-explanation').value.trim();
  const error=!question?'Напишите вопрос.':options.some(option=>!option.text)?'Заполните все варианты.':interactionType==='quiz'&&!correctOptionId?'Выберите правильный ответ.':interactionType==='quiz'&&!explanation?'Напишите пояснение после ответа.':'';
  if(error){$('#interaction-dialog-error').textContent=error;$('#interaction-dialog-error').hidden=false;return;}
  const block={type:interactionType,id:interactionTarget?JSON.parse(interactionTarget.dataset.blockJson).id:interactionId(),question,options,...(interactionType==='quiz'?{correctOptionId,explanation}:{})};
  if(interactionTarget){interactionTarget.replaceWith(createRichMediaBlock(block));updateRichBlockControls();updatePreview();}
  else insertRichBlock(block);
  renderEditorInteractionStats();
  $('#interaction-dialog').close();interactionTarget=null;
}
function renderEditorInteractionStats() {
  const section=$('#interaction-stats'),list=$('#interaction-stats-list');
  const item=readForm('draft');
  const entries=item.type==='article'?summarizeInteractions(editorAnalytics,[item]):[];
  section.hidden=!may('viewStatistics')||!entries.length;list.replaceChildren(...entries.map(entry=>interactionStatsCard(entry)));
}
$('#refresh-interaction-stats').addEventListener('click',async()=>{
  const id=currentId;
  try {const data=await request('analytics');if(currentId===id){editorAnalytics=data;renderEditorInteractionStats();}}
  catch(error){notice(error.message,true);}
});
function renderList() {
  if(navPermissions[typeFilter]&&!may(navPermissions[typeFilter]))typeFilter='all';
  $('#view-title').textContent = filterTitles[typeFilter];
  const list = $('#items-list');
  list.replaceChildren();
  const query = $('#filter-text').value.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
  const status = $('#filter-status').value;
  const inTrash = typeFilter === 'trash';
  const statusFilter = $('#filter-status');
  statusFilter.hidden = true;
  if (statusFilter.nextElementSibling?.classList.contains('select-trigger')) statusFilter.nextElementSibling.hidden = inTrash;
  const matching = content.items.filter(item =>
    (inTrash ? item.status === 'trashed' : item.status !== 'trashed' && (typeFilter === 'all' || item.type === typeFilter)) &&
    (!query || [item.title || 'Без названия',item.description,...(item.tags || [])].join(' ').toLocaleLowerCase('ru').replaceAll('ё','е').includes(query))
  );
  const items = matching.filter(item => inTrash || status === 'all' || item.status === status);
  $('#list-view .stats').hidden=inTrash;
  for(const button of document.querySelectorAll('[data-status-filter]'))button.setAttribute('aria-pressed',String(button.dataset.statusFilter===status));
  $('#stat-all').textContent=matching.length;
  for(const state of ['published','draft','scheduled'])$(`#stat-${state}`).textContent=matching.filter(item=>item.status===state).length;
  const addLabels={article:'Добавить статью',story:'Добавить сторис',video:'Добавить видео',cartoon:'Добавить мультфильм',playlist:'Добавить плейлист',audio:'Добавить аудио'};
  $('#new-item').hidden=inTrash || typeFilter==='game'||!may('createMaterials');
  const addLabel=addLabels[typeFilter] || 'Добавить';
  if($('#new-item').textContent.trim()!==addLabel)$('#new-item').textContent=addLabel;
  const sorted = [...items].sort((a, b) => inTrash
    ? Date.parse(b.deletedAt) - Date.parse(a.deletedAt)
    : Number(Boolean(b.pinOrder)) - Number(Boolean(a.pinOrder)) || (a.status === 'published' ? 0 : 1) - (b.status === 'published' ? 0 : 1) || Date.parse(b.publishedAt || b.updatedAt || 0) - Date.parse(a.publishedAt || a.updatedAt || 0));
  visibleItemIds = inTrash ? [] : sorted.filter(editable).map(item => item.id);
  for (const id of selectedItems) if (!visibleItemIds.includes(id)) selectedItems.delete(id);
  $('#toggle-selection').hidden = !visibleItemIds.length;
  const pinnedCount = inTrash ? 0 : sorted.filter(item => item.pinOrder).length;
  let group = '';
  for (const item of sorted) {
    if (pinnedCount && group !== (item.pinOrder ? 'pinned' : 'other')) {
      group = item.pinOrder ? 'pinned' : 'other';
      const heading=document.createElement('h2');heading.className='section-heading material-group-heading';
      if(item.pinOrder){const icon=document.createElement('i');icon.className='ph-bold ph-push-pin';icon.setAttribute('aria-hidden','true');heading.append(icon);}
      heading.append(document.createTextNode(item.pinOrder ? 'Закреплённые' : 'Остальные материалы'));
      if(item.pinOrder){const count=document.createElement('span');count.className='material-group-count';count.textContent=pinnedCount;heading.append(count);}
      list.append(heading);
    }
    if (inTrash) {
      const entry = document.createElement('div');
      entry.className = 'trash-entry';
      const row = document.createElement('div');
      row.className = 'item-row';
      const thumb = document.createElement('span');
      thumb.className = 'item-thumb';
      thumb.classList.toggle('item-thumb--story', item.type === 'story');
      const image = imageSource(item.image);
      if (image) { const img = document.createElement('img'); img.src = image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; thumb.append(img); }
      else thumb.textContent = '◦';
      const main = document.createElement('span');
      main.className = 'item-main';
      const title = document.createElement('strong');
      title.textContent = item.title || 'Без названия';
      const meta = document.createElement('small');
      const daysLeft = Math.max(0, Math.ceil((Date.parse(item.deletedAt) + trashLifetime - Date.now()) / 86400000));
      meta.textContent = `${labels[item.type]} · удаление через ${daysLeft} дн.`;
      main.append(title, meta);
      row.append(thumb, main, statusBadge(item.status));
      const actions = document.createElement('div');
      actions.className = 'trash-actions';
      const restore = document.createElement('button');
      restore.type = 'button'; restore.className = 'secondary action-button'; restore.textContent = 'Восстановить';
      restore.addEventListener('click', () => restoreItem(item.id));
      restore.hidden=!editable(item)||!may('deleteMaterials')||['published','scheduled'].includes(item.previousStatus)&&!may('publishMaterials');
      const destroy = document.createElement('button');
      destroy.type = 'button'; destroy.className = 'danger-text action-button'; destroy.textContent = 'Удалить навсегда';
      destroy.addEventListener('click', () => deletePermanently(item.id));
      destroy.hidden=!editable(item)||!may('deleteMaterials');
      actions.append(restore, destroy);
      entry.append(row, actions);
      list.append(entry);
      continue;
    }
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'item-row';
    row.dataset.itemId = item.id;
    row.addEventListener('click', event => {if(selectionMode)selectItem(item.id,event);else openEditor(item.id);});
    const thumb = document.createElement('span');
    thumb.className = 'item-thumb';
    thumb.classList.toggle('item-thumb--story', item.type === 'story');
    const image = imageSource(item.image);
    if (image) { const img = document.createElement('img'); img.src = image; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; thumb.append(img); }
    else thumb.textContent = '◦';
    const main = document.createElement('span');
    main.className = 'item-main';
    const title = document.createElement('strong');
    title.textContent = item.title || 'Без названия';
    const meta = document.createElement('small');
    meta.textContent = labels[item.type] + (item.status === 'scheduled' ? ` · ${formatAdminDate(item.scheduledAt)} МСК` : item.publishedAt && item.status === 'published' ? ` · ${new Date(item.publishedAt).toLocaleDateString('ru-RU')}` : '');
    if (item.status === 'published' && item.unpublishAt) meta.textContent += ` · до ${formatAdminDate(item.unpublishAt)} МСК`;
    if(item.pinOrder)meta.textContent+=' · Закреплено';
    main.append(title, meta);
    const arrow = document.createElement('i'); arrow.className = 'item-arrow ph-bold ph-caret-right'; arrow.setAttribute('aria-hidden','true');
    row.append(thumb, main, statusBadge(item.status), arrow);
    const entry = document.createElement('div'); entry.className = 'selectable-entry';
    const selection = document.createElement('label'); selection.className = 'item-selection';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = selectedItems.has(item.id); checkbox.dataset.selectId = item.id;
    checkbox.setAttribute('aria-label', `Выбрать: ${item.title || 'Без названия'}`);
    checkbox.disabled=!editable(item);
    checkbox.addEventListener('click', event => selectItem(item.id,event,checkbox.checked));
    selection.append(createSelectionBox(checkbox)); entry.append(selection, row); list.append(entry);
  }
  $('#empty-list').hidden = sorted.length !== 0;
  const hasFilters = Boolean(query) || (!inTrash && status !== 'all');
  $('#empty-list').textContent = hasFilters ? 'По этим условиям ничего не найдено. Попробуйте другой запрос или сбросьте фильтры.'
    : inTrash ? 'Корзина пуста.' : 'В этом разделе пока нет материалов. Можно добавить первый.';
  const emptyIcon=document.createElement('i');emptyIcon.className=`ph-bold ph-${inTrash?'trash':hasFilters?'magnifying-glass':'files'}`;emptyIcon.setAttribute('aria-hidden','true');$('#empty-list').prepend(emptyIcon);
  if(!hasFilters&&!inTrash&&typeFilter!=='game'&&may('createMaterials')){const add=document.createElement('button');add.type='button';add.className='primary action-button';add.textContent=addLabel;add.addEventListener('click',()=>$('#new-item').click());$('#empty-list').append(add);}
  $('#clear-filters').hidden = !hasFilters;
  document.querySelectorAll('.side-nav button').forEach(button => {
    button.classList.toggle('active', button.dataset.filter === typeFilter);
    if (button.dataset.filter === typeFilter) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const navCount=(id,value)=>{const number=document.createElement('span');number.textContent=value;$(id).replaceChildren(number);};
  for (const type of ['article', 'story', 'video', 'playlist', 'cartoon', 'audio', 'game']) navCount(`#count-${type}`,content.items.filter(item => item.type === type && item.status !== 'trashed').length);
  navCount('#count-all',content.items.filter(item => item.status !== 'trashed').length);
  navCount('#count-trash',content.items.filter(item => item.status === 'trashed').length);
  updateBulkState();
  const special=['calendar','analytics','activity','users','profile'].includes(typeFilter);
  $('#list-view').hidden=special || editorOpen();
  if(!editorOpen()){publicationWorkspace.render(typeFilter);activityView.render(typeFilter);accountsWorkspace.render(typeFilter);}
  if(special)$('#new-item').hidden=true;
}
function selectItem(id, event, checked=!selectedItems.has(id)) {
  if(!visibleItemIds.includes(id))return;
  const from=visibleItemIds.indexOf(selectionAnchor),to=visibleItemIds.indexOf(id);
  const ids=event.shiftKey&&from>=0&&to>=0?visibleItemIds.slice(Math.min(from,to),Math.max(from,to)+1):[id];
  for(const itemId of ids){if(checked)selectedItems.add(itemId);else selectedItems.delete(itemId);}
  selectionAnchor=id;updateBulkState();
}
function updateBulkState() {
  const count = selectedItems.size;
  $('#list-view').dataset.selectionMode=String(selectionMode);
  $('#bulk-toolbar').hidden=!selectionMode||!visibleItemIds.length;
  $('#bulk-action-bar').hidden=!selectionMode||!count;
  $('#toggle-selection').setAttribute('aria-pressed',String(selectionMode));
  $('#toggle-selection-label').textContent=selectionMode?'Отмена':'Выбрать';
  const draftFilter=$('#filter-status').value==='draft';
  $('#bulk-publish').hidden=!draftFilter;
  $('#bulk-unpublish').hidden=draftFilter;
  $('#bulk-toolbar').dataset.active = String(count > 0);
  $('#bulk-count').textContent = `Выбрано: ${count}`;
  const all = $('#bulk-select-all');
  all.checked = Boolean(visibleItemIds.length) && count === visibleItemIds.length;
  all.indeterminate = count > 0 && count < visibleItemIds.length;
  for (const checkbox of document.querySelectorAll('[data-select-id]')) checkbox.checked = selectedItems.has(checkbox.dataset.selectId);
  for (const row of document.querySelectorAll('.item-row[data-item-id]')) {if(selectionMode)row.setAttribute('aria-pressed',String(selectedItems.has(row.dataset.itemId)));else row.removeAttribute('aria-pressed');}
  for (const id of ['bulk-publish', 'bulk-trash']) $(`#${id}`).disabled = mutationBusy || !count;
  $('#bulk-unpublish').disabled = mutationBusy || !content.items.some(item => selectedItems.has(item.id) && ['published','scheduled'].includes(item.status));
  const selected = content.items.filter(item => selectedItems.has(item.id) && item.status !== 'trashed');
  $('#bulk-pin').hidden = !selected.some(item => !item.pinOrder);
  $('#bulk-unpin').hidden = !selected.some(item => item.pinOrder);
  for(const id of ['bulk-pin','bulk-unpin'])$(`#${id}`).disabled=mutationBusy || !count;
  for(const id of ['bulk-publish','bulk-unpublish','bulk-pin','bulk-unpin'])$(`#${id}`).hidden=$(`#${id}`).hidden||!may('publishMaterials');
  $('#bulk-trash').hidden=!may('deleteMaterials');
}
async function runBulk(action) {
  if(!may(action==='trash'?'deleteMaterials':'publishMaterials'))return notice('Нет права на это действие.',true);
  if (mutationBusy || !selectedItems.size) return false;
  const ids = [...selectedItems];
  const publish=action==='publish';
  const pinning=action==='pin'||action==='unpin';
  if (!pinning && !(await ask({title:publish?'Выложить выбранные черновики?':action === 'trash' ? 'Переместить выбранные материалы в корзину?' : 'Снять выбранные материалы с публикации?', message:publish?`Выбрано: ${ids.length}. Они сразу появятся на сайте. Если что-то не заполнено, публикация не выполнится.`:action === 'trash' ? `Выбрано: ${ids.length}. Материалы можно будет восстановить в течение 7 дней.` : 'Опубликованные и запланированные материалы станут черновиками. Остальные останутся без изменений.', action:publish?'Выложить':action === 'trash' ? 'В корзину' : 'Снять с публикации', danger:action==='trash', ...(action==='trash'?deletionReferences(ids):{})}))) return false;
  if (!beginMutation('Сохраняю выбранные материалы…')) return false;
  try {
    if(publish)for(const item of content.items.filter(item=>selectedItems.has(item.id)&&item.type==='story'&&item.mediaUrl))await validateStoryVideoDuration(localVideoUrls.get(item.mediaUrl)||imageSource(item.mediaUrl));
    await persistContent(bulkMaterials(content, ids, action));
    selectedItems.clear();
    selectionMode=false;
    renderList();
    notice(pinning ? action==='pin'?'Материалы закреплены.':'Материалы откреплены.' : publish?`Выложено: ${ids.length}.`:'Изменения выбранных материалов сохранены.');
    return true;
  } catch (error) {const message=content.items.filter(item=>selectedItems.has(item.id)).reduce((message,item)=>message.replaceAll(item.id,`«${item.title||'Без названия'}»`),error.message);notice(message, true); return false; }
  finally { endMutation(); }
}
async function duplicateCurrentItem() {
  if (mutationBusy || !(await allowNavigation())) return;
  const item = content.items.find(record => record.id === currentId);
  if (!item || item.type === 'game' || !beginMutation('Создаю копию…')) return;
  let copy;
  try {
    copy = duplicateMaterial(item, `item-${crypto.randomUUID()}`);
    await persistContent({...content, items:[...content.items, copy]});
  } catch (error) { copy = null; notice(error.message, true); }
  finally { endMutation(); }
  if (copy) { await openEditor(copy.id, copy.type, true); notice('Копия сохранена в черновиках.'); }
}
async function showRevisionHistory() {
  if (mutationBusy) return;
  const id = currentId;
  const dialog = $('#revision-dialog');
  const list = $('#revision-list');
  const message=(text,icon='clock-counter-clockwise')=>{const state=document.createElement('div');state.className='revision-message';const symbol=document.createElement('i');symbol.className=`ph-bold ph-${icon}`;symbol.setAttribute('aria-hidden','true');const label=document.createElement('p');label.textContent=text;state.append(symbol,label);list.replaceChildren(state);};
  message('Загружаю версии…','hourglass');
  dialog.showModal();
  try {
    const result = await request('history', undefined, {id});
    if (!dialog.open || currentId !== id) return;
    list.replaceChildren();
    const currentItem = content.items.find(item => item.id === id);
    const currentEntry = document.createElement('section'); currentEntry.className = 'revision-entry revision-entry-current';
    const currentIcon = document.createElement('i'); currentIcon.className = 'revision-icon ph-bold ph-check-circle'; currentIcon.setAttribute('aria-hidden','true');
    const currentCopy = document.createElement('div'); currentCopy.className = 'revision-copy';
    const currentName = document.createElement('strong'); currentName.textContent = 'Текущая версия';
    const currentTitle = document.createElement('span'); currentTitle.textContent = currentItem?.title || 'Без названия';
    const currentDate = document.createElement('p'); currentDate.textContent = currentItem?.updatedAt ? `${formatAdminDate(currentItem.updatedAt)} МСК` : '';
    currentCopy.append(currentName,currentTitle,currentDate);
    const openCurrent = document.createElement('button'); openCurrent.type = 'button'; openCurrent.className = 'secondary action-button'; openCurrent.textContent = 'Открыть';
    openCurrent.addEventListener('click', async () => { dialog.close(); if (await allowNavigation()) await openEditor(id, 'article', true, content.items.find(item => item.id === id)); });
    currentEntry.append(currentIcon,currentCopy,openCurrent); list.append(currentEntry);
    if (!result.revisions.length) { const empty=document.createElement('p'); empty.className='muted'; empty.textContent='Предыдущих версий пока нет.'; list.append(empty); }
    for (const revision of result.revisions) {
      const entry = document.createElement('section'); entry.className = 'revision-entry';
      const date = document.createElement('strong'); date.textContent = `${formatAdminDate(revision.savedAt)} МСК`;
      const title = document.createElement('span'); title.textContent = revision.item.title || 'Без названия';
      const description = document.createElement('p'); description.textContent = revision.item.description || '';
      const inspect = document.createElement('button'); inspect.type = 'button'; inspect.className = 'secondary action-button'; inspect.textContent = 'Посмотреть'; inspect.setAttribute('aria-label',`Посмотреть версию от ${formatAdminDate(revision.savedAt)}`);
      inspect.addEventListener('click', async () => {
        dialog.close();
        if (!(await allowNavigation())) return;
        await openEditor(id, 'article', true, revision.item);
        previewedRevision = structuredClone(revision.item);
        revisionBarLabel.textContent = `Версия от ${formatAdminDate(revision.savedAt)} МСК · просмотр`;
        revisionBar.hidden = false;
        contentForm.inert = true;
        revisionCurrent.focus({preventScroll:true});
      });
      const icon=document.createElement('i');icon.className='revision-icon ph-bold ph-clock-counter-clockwise';icon.setAttribute('aria-hidden','true');
      const copy=document.createElement('div');copy.className='revision-copy';copy.append(date,title,description);
      entry.append(icon,copy,inspect); list.append(entry);
    }
  } catch (error) { if (dialog.open) message(error.message,'warning-circle'); }
}
revisionCurrent.addEventListener('click', () => { if (currentId) openEditor(currentId, 'article', true, content.items.find(item => item.id === currentId)); });
revisionRestore.addEventListener('click', async () => {
  if (!previewedRevision || !currentId || mutationBusy) return;
  const id = currentId;
  const current = content.items.find(item => item.id === id);
  if (!current || !beginMutation('Восстанавливаю версию…', {notify:false})) return;
  try {
    const restored = {...structuredClone(current),...structuredClone(previewedRevision),id,slug:current.slug,status:current.status,pinOrder:current.pinOrder,publishedAt:current.publishedAt,scheduledAt:current.scheduledAt,unpublishAt:current.unpublishAt,updatedAt:new Date().toISOString()};
    await persistContent({...content,items:content.items.map(item => item.id === id ? restored : item)});
    await openEditor(id, 'article', true, content.items.find(item => item.id === id));
    notice('Версия восстановлена и сохранена как новая. Предыдущая текущая версия осталась в истории.');
  } catch (error) { notice(error.message,true); }
  finally { endMutation(); }
});
function updateTypeFields() {
  const type = contentForm.elements.type.value;
  contentForm.querySelectorAll('[data-for]').forEach(field => { field.hidden = !field.dataset.for.split(' ').includes(type); });
  const story = type === 'story';
  const game = type === 'game';
  const focused = story || game;
  contentForm.dataset.editorType = type;
  contentForm.querySelector('.two-cols').hidden = focused || type === 'cartoon';
  $('.age-choices').hidden = story;
  $('#tags-field').hidden = focused;
  contentForm.elements.cardType.closest('label').hidden = focused;
  $('#editor-metadata').hidden=story;
  $('#editor-metadata summary>span').textContent=game?'Возраст':type==='cartoon'?'Возраст и темы':'Раздел, возраст и темы';
  contentForm.elements.category.closest('label').hidden=type==='cartoon';
  $('#editor-appearance').hidden=story;
  $('#editor-appearance summary>span').textContent=game?'Наклейка':'Оформление карточки';
  $('#story-video-preview').closest('.story-video-field').hidden = true;
  $('#title-field-label').textContent = story ? 'Заголовок сторис' : game ? 'Название игры' : 'Название';
  $('#description-field-label').textContent = story ? 'Текст сторис' : game ? 'Описание игры' : 'Короткое описание';
  contentForm.elements.description.placeholder = story ? 'Текст поверх фото или видео' : game ? 'Коротко расскажите, что нужно делать в игре' : 'Этот текст появится на карточке';
  $('#main-section-title').textContent = story ? 'Текст сторис' : game ? 'Об игре' : 'Основное';
  $('#content-section-title').textContent = {article:'Текст статьи',story:'Кнопка перехода',game:'Запуск игры',video:'Видео',audio:'Аудио',cartoon:'Серии мультфильма',playlist:'Серии плейлиста'}[type];
  if(type === 'cartoon') contentForm.elements.category.value = 'cartoons';
  $('#cover-section-title').textContent = story ? 'Фото или видео' : 'Обложка';
  $('#image-upload-label').textContent = story ? 'Загрузить фото или видео' : 'Загрузить фото';
  $('#image-upload').accept = `image/jpeg,image/png,image/webp,image/avif,image/gif${story ? ',video/mp4,video/webm,.mp4,.webm' : ''}`;
  $('#image-upload-hint').textContent = story ? 'Фото — до 2,5 МБ, GIF — до 7 МБ. Видео — до 15 секунд и 25 МБ.' : 'Фото — до 2,5 МБ, GIF — до 7 МБ.';
  $('#image-preview').setAttribute('aria-label', story ? 'Загрузить фото или видео сторис' : 'Выбрать обложку');
  $('#editor-title').textContent = currentId ? labels[type] : {article:'Новая статья',story:'Новая сторис',video:'Новое видео',cartoon:'Новый мультфильм',playlist:'Новый плейлист',audio:'Новое аудио'}[type];
  const richField=articleEditor.closest('.rich-editor-field');
  richField.parentElement.append(richField,$('#interaction-stats'));
  richField.querySelector('.field-label').hidden=type!=='video';
  $('#article-character-count').hidden=type!=='article';
  richField.querySelector('.field-label').textContent=type==='video'?'Текст под видео':'Текст статьи';
  articleEditor.setAttribute('aria-label',type==='video'?'Текст под видео':'Текст статьи');
  articleEditor.dataset.placeholder=type==='video'?'Необязательный текст под видео…':'Введите текст статьи…';
  updatePreview();
}
function updateStoryVideoPreview() {
  const field = contentForm.elements.storyVideoUrl;
  const source = field.value.trim();
  const preview = $('#story-video-preview');
  const url = localVideoUrls.get(source) || (source.startsWith('assets/') ? `../${source}` : source.startsWith('https://') ? source : '');
  if (preview.getAttribute('src') !== url) {
    preview.pause();
    if (url) preview.src = url;
    else preview.removeAttribute('src');
  }
  preview.hidden = !url;
  $('#story-video-status').textContent = url ? 'Видео выбрано' : 'Фото сторис';
}
function previewDocument(stylesheet) {
  const frame = $('#site-preview');
  const doc = frame.contentDocument;
  const css = new URL(`../${stylesheet}?v=20261202-blue-controls1`, location.href).href;
  doc.open();
  doc.write(`<!doctype html><html lang="ru"><head><link rel="stylesheet" href="${new URL("../tokens.css?v=20261202-no-focus-kicker1", location.href).href}"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="stylesheet" href="${new URL("../styles.css?v=20261130-fixed-search1", location.href).href}"><link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${new URL("../cartoon.css?v=20261202-blue-controls1", location.href).href}"><link rel="stylesheet" href="${new URL("../video-player.css?v=20261130-clean-seek1", location.href).href}"><link rel="stylesheet" href="${new URL("../playlist.css?v=20261202-blue-controls1", location.href).href}"><link rel="stylesheet" href="${new URL("../video-card.css?v=20261201-video-card3", location.href).href}"><link rel="stylesheet" href="${new URL("../card-badges.css?v=20261202-recommended1", location.href).href}"><link rel="stylesheet" href="${new URL("../assets/phosphor/bold/style.css", location.href).href}"><link rel="stylesheet" href="${new URL("../assets/phosphor/fill/style.css", location.href).href}"><link rel="stylesheet" href="${new URL("preview.css?v=20261202-preview-clean1", location.href).href}"><link rel="stylesheet" href="${new URL("../page-header.css?v=20261201-nav2", location.href).href}"></head><body></body></html>`);
  doc.close();
  return doc;
}
function appendFormattedText(doc, parent, text) {
  for (const part of text.split(/(\*\*.+?\*\*)/g)) {
    if (part.startsWith('**') && part.endsWith('**')) {
      const strong = doc.createElement('strong');
      strong.textContent = part.slice(2, -2);
      parent.append(strong);
    } else {
      parent.append(doc.createTextNode(part));
    }
  }
}
function renderPreviewBody(doc, container, markdown) {
  let list;
  for (const raw of String(markdown || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) { list = undefined; continue; }
    if (line.startsWith('## ')) {
      list = undefined;
      const heading = doc.createElement('h2');
      appendFormattedText(doc, heading, line.slice(3));
      container.append(heading);
      continue;
    }
    const numbered = line.match(/^\d+\. (.+)$/);
    const bullet = line.match(/^[-*] (.+)$/);
    if (numbered || bullet) {
      const kind = numbered ? 'ol' : 'ul';
      if (!list || list.tagName.toLowerCase() !== kind) {
        list = doc.createElement(kind);
        container.append(list);
      }
      const item = doc.createElement('li');
      appendFormattedText(doc, item, (numbered || bullet)[1]);
      list.append(item);
      continue;
    }
    list = undefined;
    const paragraph = doc.createElement('p');
    appendFormattedText(doc, paragraph, line);
    container.append(paragraph);
  }
}
function renderPreviewRichBody(doc, container, blocks) {
  for (const block of blocks) {
    if (['paragraph', 'heading', 'quote', 'list'].includes(block.type)) {
      container.append(renderRichTextBlock(doc, block));
    } else if (block.type === 'video') {
      const video = content.items.find(item => item.id === block.videoId && ['video', 'playlist', 'cartoon'].includes(item.type) && item.status === 'published');
      if (video) { const figure = doc.createElement('figure'); figure.className = 'article-video'; figure.append(createVideoCard(doc, video)); container.append(figure); }
    } else if (block.type === 'poll' || block.type === 'quiz') {
      const section=doc.createElement('section');section.className='article-interaction';
      const kind=doc.createElement('span');kind.className='article-interaction-kind';kind.textContent=block.type==='poll'?'Опрос':'Мини-викторина';
      const question=doc.createElement('h2');question.textContent=block.question;
      const options=doc.createElement('div');options.className='article-interaction-options';
      block.options.forEach(option=>{const control=doc.createElement('button');control.type='button';control.className='article-interaction-option action-button';control.textContent=option.text;control.disabled=true;options.append(control);});
      const hint=doc.createElement('p');hint.className='article-interaction-feedback';hint.textContent='Ответить можно на опубликованной странице.';
      section.append(kind,question,options,hint);container.append(section);
    } else if (block.type === 'image') {
      const figure = doc.createElement('figure'); figure.className = 'article-media';
      const img = doc.createElement('img'); img.src = imageSource(block.src); img.alt = block.alt; figure.append(img); container.append(figure);
    } else {
      const carousel = doc.createElement('section'); carousel.className = 'article-carousel'; carousel.dataset.carousel = ''; carousel.setAttribute('aria-label', 'Фотографии');
      const previous = doc.createElement('button'); previous.type = 'button'; previous.className = 'article-carousel-arrow previous'; previous.dataset.carouselPrevious = ''; previous.innerHTML = '<i class="ph-bold ph-caret-left" aria-hidden="true"></i>'; previous.setAttribute('aria-label', 'Предыдущее фото');
      const track = doc.createElement('div'); track.className = 'article-carousel-track'; track.tabIndex = 0;
      for (const image of block.images) {
        const slide = doc.createElement('figure'); slide.className = 'article-carousel-slide';
        const frame = doc.createElement('div'); frame.className = 'article-carousel-frame';
        const img = doc.createElement('img'); img.src = imageSource(image.src); img.alt = image.alt; frame.append(img); slide.append(frame);
        track.append(slide);
      }
      const next = doc.createElement('button'); next.type = 'button'; next.className = 'article-carousel-arrow next'; next.dataset.carouselNext = ''; next.innerHTML = '<i class="ph-bold ph-caret-right" aria-hidden="true"></i>'; next.setAttribute('aria-label', 'Следующее фото');
      const controls = doc.createElement('div'); controls.className = 'article-carousel-controls';
      const counter = doc.createElement('p'); counter.className = 'article-carousel-count'; counter.setAttribute('role', 'status'); counter.setAttribute('aria-live', 'polite');
      controls.append(previous, counter, next); carousel.append(track, controls); container.append(carousel);
    }
  }
}
function renderPreviewCard(doc, item) {
  doc.body.classList.add('admin-card-preview');
  const page = doc.createElement('main'); page.className = 'catalog-page';
  const section = doc.createElement('section'); section.className = 'catalog-content';
  const grid = doc.createElement('div'); grid.className = 'catalog-grid admin-card-grid';
  const card = doc.createElement('article'); card.className = 'catalog-card';
  const link = doc.createElement('a'); link.href = '#preview-page';
  const visual = doc.createElement('div'); visual.className = 'catalog-image';
  const image = imageSource(item.image);
  if (image) { const img = doc.createElement('img'); img.src = image; img.alt = item.imageAlt || ''; visual.append(img); }
  else visual.textContent = 'Ожидается изображение';
  const kind = doc.createElement('span'); kind.className = 'catalog-kind'; kind.textContent = labels[item.type];
  if (item.type !== 'story') window.childpageCardBadges.decorate(visual, item);
  const title = doc.createElement('h2'); title.textContent = item.title || 'Название материала';
  const description = doc.createElement('p'); description.textContent = item.description || 'Короткое описание материала';
  link.append(visual, ...(item.type === 'story' ? [kind] : []), title, description);
  if (item.type === 'game') {
    link.href = imageSource(item.gameUrl); link.target = '_blank'; link.rel = 'noopener noreferrer';
  } else link.addEventListener('click', event => { event.preventDefault(); previewMode = 'page'; updatePreview(); });
  card.append(link); grid.append(card); section.append(grid); page.append(section); doc.body.append(page);
}
function renderPreviewPage(doc, item) {
  if (item.type === 'cartoon') {
    const episodes = (item.episodes || []).filter(episode=>episode.title && episode.mediaUrl);
    const shell = doc.createElement('div');
    shell.innerHTML = renderCartoonPage(item, {episodes, cover:item.image || episodes[0]?.image || '', path:value=>imageSource(value || '')});
    doc.body.append(shell.firstElementChild);
    doc.querySelector('.cartoon-header a').addEventListener('click',event=>{event.preventDefault();previewMode='card';updatePreview();});
    initPlaylistPlayer(doc.querySelector('[data-playlist]'), {preview:true});
    return;
  }
  const page = doc.createElement('main'); page.className = 'article-page';
  const header = doc.createElement('header'); header.className = 'article-header';
  const back = doc.createElement('a'); back.className = 'article-back'; back.href = '#preview-card'; back.setAttribute('aria-label', 'Вернуться к карточке');
  back.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5 5 20l15 15M6 20h30"/></svg>';
  back.addEventListener('click', event => { event.preventDefault(); previewMode = 'card'; updatePreview(); });
  const label = doc.createElement('span'); label.textContent = item.label || labels[item.type];
  header.append(back, label);
  const article = doc.createElement('article');
  const image = imageSource(item.image);
  if (image && !['video', 'playlist', 'cartoon'].includes(item.type)) { const photo = doc.createElement('img'); photo.className = 'article-photo'; photo.src = image; photo.alt = item.imageAlt || ''; article.append(photo); }
  const body = doc.createElement('div'); body.className = 'article-body';
  const title = doc.createElement('h1'); title.textContent = item.title || 'Название материала';
  const intro = doc.createElement('p'); intro.className = 'article-intro'; intro.textContent = item.description || 'Короткое описание материала';
  body.append(title, intro);
  const media = item.mediaUrl?.startsWith('assets/') ? `../${item.mediaUrl}` : item.mediaUrl?.startsWith('https://') ? item.mediaUrl : '';
  if (item.type === 'video' && media) {
    const player = doc.createElement('video'); player.className = 'content-player'; player.controls = true; player.playsInline = true; player.preload = 'metadata'; player.src = media;
    if (image) player.poster = image;
    body.append(player);
  } else if (item.type === 'audio' && media) {
    const player = doc.createElement('audio'); player.className = 'content-audio'; player.controls = true; player.preload = 'metadata'; player.src = media; body.append(player);
  } else if (['playlist','cartoon'].includes(item.type)) {
    const episodes = item.type === 'cartoon' ? (item.episodes || []).filter(episode=>episode.mediaUrl) : (item.episodeIds || []).map(id => content.items.find(video => video.id === id && video.type === 'video' && video.status === 'published')).filter(Boolean);
    if (episodes[0]) {
      const first = episodes[0], player = doc.createElement('video'); player.className = 'content-player'; player.controls = true; player.playsInline = true; player.preload = 'metadata'; player.src = imageSource(first.mediaUrl); player.poster = imageSource(first.image || ''); body.append(player);
      const list = doc.createElement('ol'); list.className = 'playlist-episodes';
      for (const [index, episode] of episodes.entries()) {
        const row = doc.createElement('li'), button = doc.createElement('button'); button.className = 'playlist-episode'; button.type = 'button'; button.textContent = `${index + 1}. ${episode.title}`;
        button.addEventListener('click', () => { player.src = imageSource(episode.mediaUrl); player.poster = imageSource(episode.image || ''); player.play().catch(() => {}); });
        row.append(button); list.append(row);
      }
      body.append(list);
    }
  }
  const text = doc.createElement('div'); text.className = 'article-text';
  if (Array.isArray(item.bodyBlocks)) renderPreviewRichBody(doc, text, item.bodyBlocks);
  else renderPreviewBody(doc, text, item.body);
  body.append(text);
  const home = doc.createElement('a'); home.className = 'article-home'; home.href = '#preview-card'; home.textContent = 'Вернуться к карточке';
  home.addEventListener('click', event => { event.preventDefault(); previewMode = 'card'; updatePreview(); });
  body.append(home);
  for (const video of body.querySelectorAll('video.content-player')) body.prepend(initVideoPlayer(video));
  article.append(body); page.append(header, article); doc.body.append(page);
  page.querySelectorAll('[data-carousel]').forEach(initPhotoCarousel);
}
function schedulePreview() {
  scheduleDraftAutoSave();
  updateSaveState();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, 180);
}
function updatePreview() {
  previewCardObserver?.disconnect();
  clearTimeout(previewTimer);
  if ($('#editor-view').hidden) return;
  updateArticleCharacterCount();
  updateSaveState();
  updateStoryVideoPreview();
  const item = readForm('draft');
  $('#material-media-status').textContent=['video','audio'].includes(item.type)?item.mediaUrl?'Файл добавлен':'Файл ещё не добавлен':'';
  syncWorkspaceSummary(item);
  $('#crop-cover').hidden = !item.image || item.type === 'story' && Boolean(item.mediaUrl);
  bubbleTools.hidden = item.type !== 'story' || !item.image;
  bubblePreview.style.backgroundImage = item.image ? `url(${JSON.stringify(imageSource(item.bubbleImage || item.image))})` : '';
  if (pendingCoverUrl) item.image = pendingCoverUrl;
  if (!['story','game'].includes(item.type)) tagsControl.setContext({items:content.items,title:item.title,description:item.description,text:item.type==='article'?articleEditor.innerText:''});
  $('#crop-cover').disabled = mutationBusy || !item.image;
  syncSelects();
  if (item.type === 'game') previewMode = 'card';
  $('.preview-card').dataset.previewType = item.type;
  $('.preview-switch').hidden = ['story','game'].includes(item.type);
  for (const button of document.querySelectorAll('[data-preview-view]')) {
    button.hidden = item.type === 'game' && button.dataset.previewView === 'page';
    button.classList.toggle('active', button.dataset.previewView === previewMode);
  }
  const frame = $('#site-preview');
  frame.style.removeProperty('height');
  frame.title = item.type === 'story' ? 'Предпросмотр сторис' : item.type === 'game' ? 'Предпросмотр карточки игры' : 'Интерактивный предпросмотр карточки и страницы';
  $('#preview-dialog-title').textContent = item.type === 'story' ? 'Предпросмотр сторис' : item.type === 'game' ? 'Предпросмотр карточки игры' : 'Предпросмотр материала';
  const oldScroll = frame.contentDocument?.body?.dataset.previewMode === previewMode ? frame.contentWindow.scrollY : 0;
  const revision = ++previewRevision;
  frame.addEventListener('load', () => {
    if (revision === previewRevision) frame.contentWindow.scrollTo(0, oldScroll);
    const card=frame.contentDocument?.querySelector('.admin-preview-inline .catalog-card');
    if(revision===previewRevision&&card){previewCardObserver=new ResizeObserver(()=>{frame.style.height=`${Math.ceil(card.getBoundingClientRect().height)}px`;});previewCardObserver.observe(card);}
  }, { once: true });
  const doc = previewDocument(item.type === 'story' ? 'stories.css?v=20261202-no-focus-kicker1' : previewMode === 'card' ? 'catalog.css?v=20261202-blue-controls1' : 'content-page.css?v=20261203-interactions2');
  doc.body.dataset.previewMode = item.type === 'story' ? 'story' : previewMode;
  doc.body.classList.toggle('admin-preview-inline',!$('#preview-dialog').open);
  if (item.type === 'story') {
    const linked = content.items.find(candidate => candidate.id === item.linkedId && candidate.status === 'published');
    const modal = $('#preview-dialog');
    renderStoryPreview(doc, item, {image:imageSource(item.image), video:imageSource(item.mediaUrl), link:linked ? contentUrl(linked) : '', onClose:modal.open ? () => modal.close() : null});
  } else if (previewMode === 'card') renderPreviewCard(doc, item);
  else renderPreviewPage(doc, item);
  const imagePreview = $('#image-preview');
  imagePreview.replaceChildren();
  const path = imageSource(item.image);
  if (path) { const img = document.createElement('img'); img.src = path; img.alt = ''; img.addEventListener('error', () => { if (img.isConnected) imagePreview.textContent = 'Фото не загрузилось. Проверьте ссылку.'; }, { once: true }); imagePreview.append(img); }
  else imagePreview.textContent = item.type === 'story' ? 'Добавить фото или видео' : 'Добавить обложку';
}
async function openEditor(id = '', type = 'article', force = false, revision = null) {
  if(!id&&!may('createMaterials'))return notice('Нет права добавлять материалы.',true);
  if (!id && type === 'game') return;
  if (!force && !(await allowNavigation())) return;
  try { await ensureEditorRuntime(); } catch { notice('Не удалось загрузить редактор. Повторите открытие материала.', true); return; }
  releaseEditorAccess();accountsWorkspace.hide();
  previewedRevision = null;
  revisionBar.hidden = true;
  contentForm.inert = false;
  if (!force) { clearTimeout(noticeTimer); $('#notice').classList.remove('show', 'error'); }
  if (!editorOpen()) listScrollY = window.scrollY;
  const disclosureState=new Map(['editor-metadata','editor-appearance'].map(id=>[id,$(`#${id}`).open]));
  invalidateEditorMedia();
  clearTimeout(previewTimer);
  previewRevision++;
  currentId = id;
  previewMode = force ? previewMode : 'card';
  const liveItem = content.items.find(record => record.id === id) || { type, status: 'draft', ages: [] };
  const sourceItem = revision ? { ...revision, id, slug: liveItem.slug, status: liveItem.status, publishedAt: liveItem.publishedAt, scheduledAt: liveItem.scheduledAt, unpublishAt: liveItem.unpublishAt } : liveItem;
  const item = revision||!writable(id?sourceItem:null) ? sourceItem : recoverDraftBackup(id, sourceItem);
  pendingDraftId = id || item.id || `item-${crypto.randomUUID()}`;
  contentForm.reset();
  for (const key of ['type', 'category', 'title', 'description', 'image', 'bubbleImage', 'imageAlt', 'label', 'cardType', 'cardStatus', 'body', 'mediaUrl', 'gameUrl', 'linkedId']) {
    if (item[key] !== undefined && contentForm.elements[key]) {
      contentForm.elements[key].value = key === 'cardStatus' && item[key] === 'new' ? '' : item[key];
    }
  }
  contentForm.elements.storyVideoUrl.value = item.type === 'story' ? item.mediaUrl || '' : '';
  contentForm.elements.scheduledAt.value = scheduleInput(item.scheduledAt);
  contentForm.elements.unpublishAt.value = scheduleInput(item.unpublishAt);
  contentForm.elements.scheduledAt.closest('label').hidden = item.status === 'published';
  $('#schedule-publish').hidden = item.status === 'published';
  $('#schedule-publish').textContent = item.status === 'scheduled' ? 'Сохранить расписание' : 'Запланировать публикацию';
  $('#cancel-schedule').hidden = item.status !== 'scheduled';
  $('#editor-schedule').hidden = item.status === 'published' && item.type !== 'story';
  $('#editor-schedule').open = item.status === 'scheduled' || Boolean(item.unpublishAt);
  contentForm.elements.episodeIds.value = JSON.stringify(item.episodeIds || []);
  renderEpisodeEditor();
  cartoonEditor.load(item.episodes || [],{preserveExpanded:force});
  tagsControl.load(item.tags || []);
  setRichEditor(item);
  savedEditorRange = null;
  contentForm.querySelectorAll('input[name="ages"]').forEach(input => { input.checked = item.ages?.includes(input.value) || false; });
  const linked = $('#linked-item');
  linked.replaceChildren(new Option('Без кнопки перехода', ''));
  for (const candidate of content.items.filter(record => record.type !== 'story' && record.status === 'published')) linked.add(new Option(candidate.title, candidate.id));
  linked.value = item.linkedId || '';
  $('#editor-status').replaceWith(statusBadge(item.status));
  $('#editor-status')?.remove();
  const badge = $('.editor-head-actions .status'); badge.id = 'editor-status';
  $('#delete-item').hidden = !id;
  $('#editor-more').hidden=!id;
  $('#editor-more').open=false;
  $('#duplicate-item').hidden = !id || item.type === 'game';
  for(const [key,wasOpen]of disclosureState)$(`#${key}`).open=force?wasOpen:key==='editor-metadata'&&!id;
  $('#unpublish').hidden = item.status !== 'published';
  $('#save-draft').hidden = item.status === 'published';
  $('#publish').textContent = item.status === 'published' ? 'Сохранить' : 'Опубликовать';
  $('#publish').title=item.status==='published'?'Сохранить (Ctrl+S)':'Опубликовать материал';
  $('#save-draft').textContent = item.status === 'scheduled' ? 'Сохранить расписание' : 'Сохранить черновик';
  if (item.status === 'scheduled') $('#publish').textContent = 'Опубликовать сейчас';
  const link = $('#public-link'); link.hidden = item.status !== 'published'; link.href = contentUrl(item);
  $('#list-view').hidden = true;
  publicationWorkspace.hide();
  activityView.hide();
  $('#editor-view').hidden = false;
  $('#view-title').textContent = id ? item.title || 'Без названия' : 'Новый материал';
  updateTypeFields();
  clearFormError();
  savedEditorSnapshot = item === sourceItem ? editorSnapshot() : '{}';
  updateSaveState();
  editorAnalytics={days:{}};
  renderEditorInteractionStats();
  if(may('viewStatistics')&&id && item.type==='article' && item.bodyBlocks?.some(block=>['poll','quiz'].includes(block.type))){
    request('analytics').then(data=>{if(currentId===id && !$('#editor-view').hidden){editorAnalytics=data;renderEditorInteractionStats();}}).catch(()=>{});
  }
  if (item !== sourceItem && item.status === 'draft') scheduleDraftAutoSave();
  applyEditorAccess();
  window.scrollTo(0, 0);
}
function readForm(status) {
  const old = content.items.find(item => item.id === currentId) || {};
  const get = name => contentForm.elements[name].value.trim();
  const now = new Date().toISOString();
  const item = {
    ...old,
    id: old.id || pendingDraftId || `item-${crypto.randomUUID()}`,
    slug: old.slug || '',
    type: get('type'),
    cardType: get('cardType'),
    cardStatus: get('cardStatus'),
    status,
    title: get('title'),
    description: get('description'),
    category: get('category') || old.category || 'for_all',
    ages: [...contentForm.querySelectorAll('input[name="ages"]:checked')].map(input => input.value),
    tags: tagsControl.values(),
    image: get('image'), bubbleImage: get('type') === 'story' ? get('bubbleImage') : '', imageAlt: get('imageAlt'), label: get('label'), body: get('body'),
    episodes: get('type') === 'cartoon' ? cartoonEditor.read() : undefined,
    episodeIds: get('type') === 'playlist' ? readEpisodeIds() : undefined,
    bodyBlocks: ['article','video'].includes(contentForm.elements.type.value) ? readRichBlocks() : old.bodyBlocks,
    linkedId: get('linkedId'), mediaUrl: get('type') === 'story' ? get('storyVideoUrl') : get('mediaUrl'), gameUrl: get('gameUrl'),
    publishedAt: status === 'published' ? old.publishedAt || now : old.publishedAt || '',
    updatedAt: now,
    scheduledAt: status === 'scheduled' ? scheduleDate(get('scheduledAt')) : '',
    unpublishAt: get('type') === 'story' && ['published', 'scheduled'].includes(status) ? scheduleDate(get('unpublishAt')) : '',
  };
  if (item.type === 'story') delete item.label;
  return item;
}
function validMaterialUrl(value, mp4 = false) {
  if (/^assets\//.test(value)) {
    const parts = value.slice(7).split('/');
    return parts.every(part => part && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part)) && (!mp4 || /\.(?:mp4|webm)$/i.test(value));
  }
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}
function validateItem(item) {
  if (item.type === 'game' && !content.items.some(record => record.id === currentId && record.type === 'game')) return { message: 'Добавлять игры через админку нельзя.', field: 'type' };
  try { item.tags = normalizeTags(item.tags); }
  catch (error) { return { message: error.message, field: 'tags' }; }
  if (!['published', 'scheduled'].includes(item.status)) return null;
  if (item.status === 'scheduled' && (!item.scheduledAt || Date.parse(item.scheduledAt) <= Date.now())) return {message:'Укажите будущую дату и время публикации по Москве.',field:'scheduledAt'};
  if (item.type === 'story' && contentForm.elements.unpublishAt.value && (!item.unpublishAt || Date.parse(item.unpublishAt) <= (item.status === 'scheduled' ? Date.parse(item.scheduledAt) : Date.now()))) return {message:'Снятие сторис должно быть позже публикации и текущего времени.',field:'unpublishAt'};
  if (!item.title) return { message: 'Добавьте название материала.', field: 'title' };
  if (!item.description) return { message: 'Добавьте короткое описание для карточки.', field: 'description' };
  if (item.image && !validMaterialUrl(item.image)) return { message: 'Обложка должна быть файлом из assets/ или корректной HTTPS-ссылкой.', field: 'image' };
  if (item.type === 'cartoon' && (!item.episodes?.length || item.episodes.some(episode => !episode.title.trim() || !validMaterialUrl(episode.mediaUrl)))) return {message:'Добавьте серии, заполните название и загрузите видео каждой серии.',field:'episodes'};
  if (item.type === 'playlist' && !item.episodeIds?.length) return {message:'Добавьте серии в плейлист.', field:'episodeIds'};
  if (item.type === 'article' && !item.bodyBlocks?.some(block => {
    const runs = block.type === 'list' ? block.items.flat() : block.runs || [];
    return runs.some(run => run.text.trim());
  })) return { message: 'Добавьте текст статьи.', field: 'body' };
  if (item.type === 'story' && !item.image && !item.mediaUrl) return { message: 'Загрузите фото или видео сторис.', field: 'image' };
  if (item.type === 'story' && item.mediaUrl && !validMaterialUrl(item.mediaUrl, true)) return { message: 'Загрузите видео сторис в формате MP4 или WebM.', field: 'storyVideoUrl' };
  if (['video', 'audio'].includes(item.type) && !validMaterialUrl(item.mediaUrl)) return { message: 'Загрузите файл видео или аудио.', field: 'mediaUrl' };
  if (item.type === 'game' && !validMaterialUrl(item.gameUrl)) return { message: 'Добавьте корректную HTTPS-ссылку на игру или путь assets/.', field: 'gameUrl' };
  return null;
}
async function save(status) {
  if(!writable(content.items.find(item=>item.id===currentId))||['published','scheduled'].includes(status)&&!may('publishMaterials'))return notice('Нет права сохранять материал с этим состоянием.',true);
  if (previewedRevision) return;
  clearTimeout(autoSaveTimer);
  if (autoSaveRequest) await autoSaveRequest.catch(() => {});
  if (!tagsControl.commit()) { showFormError({field:'tags', message:tagsControl.error}); return; }
  const scrollPosition=window.scrollY;
  if (!beginMutation('Сохраняю…',{notify:false})) return;
  clearTimeout(noticeTimer); $('#notice').classList.remove('show','error');
  let savedId = '';
  let validationError;
  try {
    clearFormError();
    if (storyVideoUploadPromise || coverUploadPromise || richUploads.size) {
      $('#editor-save-state').textContent = 'Дожидаюсь загрузки файлов…';
      while (storyVideoUploadPromise || coverUploadPromise || richUploads.size) {
        await Promise.all([storyVideoUploadPromise, coverUploadPromise, ...richUploads].filter(Boolean));
      }
    }
    const item = readForm(status);
    validationError = validateItem(item);
    if (validationError) return;
    if(item.type==='story'&&item.mediaUrl){
      try {await validateStoryVideoDuration(localVideoUrls.get(item.mediaUrl)||imageSource(item.mediaUrl));}
      catch(error){validationError={field:'storyVideoUrl',message:error.message};return;}
    }
    const index = content.items.findIndex(record => record.id === currentId);
    const updated = { version: 1, items: [...content.items] };
    if (index < 0) updated.items.push(item); else updated.items[index] = item;
    $('#editor-save-state').textContent = 'Отправляю изменения…';
    const result = await request('save', { content: updated, sha });
    content = result.content || updated; sha = result.sha; savedId = item.id;
    removeDraftBackup(currentId);
    removeDraftBackup(item.id);
  } catch (failure) { notice(failure.message, true); }
  finally {
    endMutation();
    if (validationError) showFormError(validationError);
    else if (savedId) { await openEditor(savedId, 'article', true); renderList(); window.scrollTo({top:scrollPosition,behavior:'instant'}); }
  }
}
async function persistContent(updated) {
  if (autoSaveRequest) await autoSaveRequest.catch(() => {});
  const result = await request('save', { content: updated, sha });
  content = result.content || updated;
  sha = result.sha;
  renderList();
}
function deletionReferences(ids) {
  const selected=new Set(ids);
  const sources=new Map();
  for(const id of ids){const target=content.items.find(item=>item.id===id);if(target)for(const source of findReferences(content.items,target,[location.hostname]))if(!selected.has(source.id))sources.set(source.id,source);}
  return {references:[...sources.values()].map(item=>({label:`${labels[item.type]}: ${item.title || 'Без названия'} · ${states[item.status]}`,title:item.title||'Без названия',type:item.type,kind:labels[item.type],status:states[item.status],open:()=>item.status==='trashed'?(typeFilter='trash',showList(true)):openEditor(item.id)}))};
}
async function removeItem() {
  if (mutationBusy) return;
  const item = content.items.find(record => record.id === currentId);
  if (!item || item.status === 'trashed' || !(await ask({title:'Переместить в корзину?', message:`«${item.title || 'Без названия'}» можно будет восстановить в течение 7 дней.`, action:'В корзину', danger:true, ...deletionReferences([item.id])}))) return;
  const trashedItem = { ...item, status: 'trashed', previousStatus: item.status, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const updated = { version: 1, items: content.items.map(record => record.id === item.id ? trashedItem : record) };
  if (!beginMutation('Перемещаю в корзину…')) return;
  let removed = false;
  try {
    await persistContent(updated);
    removed = true;
    notice('Материал перемещён в корзину. Он будет удалён окончательно через 7 дней.');
  } catch (error) { notice(error.message, true); }
  finally { endMutation(); if (removed) { showList(true, true); currentId = ''; } }
}
async function restoreItem(id) {
  const item = content.items.find(record => record.id === id && record.status === 'trashed');
  if (!item) return;
  const restored = { ...item, status: item.previousStatus, updatedAt: new Date().toISOString() };
  delete restored.previousStatus;
  delete restored.deletedAt;
  const updated = { version: 1, items: content.items.map(record => record.id === id ? restored : record) };
  if (!beginMutation('Восстанавливаю материал…')) return;
  try { await persistContent(updated); notice('Материал восстановлен.'); }
  catch (error) { notice(error.message, true); }
  finally { endMutation(); }
}
async function deletePermanently(id) {
  if (mutationBusy) return;
  const item = content.items.find(record => record.id === id && record.status === 'trashed');
  if (!item || !(await ask({title:'Удалить навсегда?', message:`«${item.title || 'Без названия'}» нельзя будет восстановить.`, action:'Удалить навсегда', danger:true, ...deletionReferences([item.id])}))) return;
  const updated = { version: 1, items: content.items.filter(record => record.id !== id) };
  if (!beginMutation('Удаляю материал…')) return;
  try { await persistContent(updated); notice('Материал удалён навсегда.'); }
  catch (error) { notice(error.message, true); }
  finally { endMutation(); }
}
async function uploadImageFile(file, previewUrl = '') {
  const supportedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
  if (!supportedTypes.includes(file.type)) throw new Error('Поддерживаются JPG, PNG, WebP, AVIF и GIF.');
  file = await prepareImageUpload(file);
  if (file.size > (file.type==='image/gif'?7_000_000:2_500_000)) throw new Error(file.type==='image/gif'?'GIF должен быть до 7 МБ.':'Фото должно быть до 2,5 МБ.');
  const localUrl = previewUrl || URL.createObjectURL(file);
  try {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
      reader.readAsDataURL(file);
    });
    const result = await request('upload', { mime: file.type, base64 });
    localImageUrls.set(result.path, localUrl);
    return result.path;
  } catch (error) {
    URL.revokeObjectURL(localUrl);
    throw error;
  }
}
async function uploadStoryVideo(file, fieldName = 'storyVideoUrl') {
  if (!file || mutationBusy) return;
  const audio=fieldName==='mediaUrl'&&contentForm.elements.type.value==='audio';
  const maxVideoSize = fieldName === 'storyVideoUrl' ? 25_000_000 : 100_000_000;
  if ((audio?!['audio/mpeg','audio/mp3'].includes(file.type):!['video/mp4','video/webm'].includes(file.type)) || file.size > maxVideoSize || !file.size) { notice(`Выберите ${audio?'MP3':'MP4 или WebM'} до ${maxVideoSize / 1_000_000} МБ.`, true); return; }
  const uploadId = ++storyVideoUploadId;
  const localUrl = URL.createObjectURL(file);
  const field = contentForm.elements[fieldName];
  const previousSource = field.value;
  field.value = localUrl;
  localVideoUrls.set(localUrl, localUrl);
  if (fieldName === 'storyVideoUrl') updateStoryVideoPreview();
  updateSaveState();
  notice(audio?'Загружаю аудио…':'Загружаю видео…');
  const transfer = (async () => {
    const poster = !audio&&(fieldName === 'storyVideoUrl' || !contentForm.elements.image.value) ? await firstVideoFrame(localUrl,{story:fieldName==='storyVideoUrl'}) : null;
    if (uploadId !== storyVideoUploadId) return null;
    let result;
    if (audio || file.size > 2_500_000) {
      const response = await fetch(`${apiUrl}?action=${audio?'audio-upload':'video-upload'}`, {
        method:'POST', credentials:'same-origin', headers:{'Content-Type':audio?'audio/mpeg':file.type}, body:file,
      });
      result = await response.json().catch(() => null);
      if (!response.ok || !result?.path) throw new Error(result?.error || 'Не удалось загрузить видео.');
    } else {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('Не удалось прочитать видео.'));
        reader.readAsDataURL(file);
      });
      result = await request('upload', { mime: file.type, base64 });
    }
    if (poster && uploadId === storyVideoUploadId) result.image = await uploadImageFile(poster);
    return result;
  })();
  storyVideoUploadPromise = transfer;
  try {
    const result = await transfer;
    if (uploadId !== storyVideoUploadId) { localVideoUrls.delete(localUrl); URL.revokeObjectURL(localUrl); return; }
    localVideoUrls.set(result.path, localUrl);
    field.value = result.path;
    if (result.image) {
      coverUploadId++;
      pendingCoverUrl = '';
      contentForm.elements.image.value = result.image;
      if (fieldName === 'storyVideoUrl') bubbleImageField.value = '';
    }
    if (fieldName === 'storyVideoUrl') updateStoryVideoPreview();
    updatePreview();
    notice(audio?'Аудио загружено. Сохраните материал.':'Видео загружено. Сохраните материал, чтобы оно появилось на сайте.');
  } catch (error) {
    localVideoUrls.delete(localUrl);
    URL.revokeObjectURL(localUrl);
    if (uploadId === storyVideoUploadId) { field.value = previousSource; if (fieldName === 'storyVideoUrl') updateStoryVideoPreview(); notice(error.message, true); }
  } finally {
    if (storyVideoUploadPromise === transfer) storyVideoUploadPromise = null;
    updateSaveState();
  }
}
async function uploadImage(file) {
  if (!file) return;
  const uploadId = ++coverUploadId;
  const localUrl = URL.createObjectURL(file);
  pendingCoverUrl = localUrl;
  updatePreview();
  notice('Загружаю фото…');
  const transfer = uploadImageFile(file, localUrl);
  coverUploadPromise = transfer;
  try {
    const path = await transfer;
    if (uploadId !== coverUploadId) {
      localImageUrls.delete(path);
      URL.revokeObjectURL(localUrl);
      return;
    }
    contentForm.elements.image.value = path;
    if (contentForm.elements.type.value === 'story') {
      bubbleImageField.value = '';
      storyVideoUploadId++;
      contentForm.elements.storyVideoUrl.value = '';
    }
    pendingCoverUrl = '';
    updatePreview();
    notice('Фото загружено. Сохраните материал, чтобы использовать его.');
  } catch (error) {
    URL.revokeObjectURL(localUrl);
    if (uploadId === coverUploadId) { pendingCoverUrl = ''; updatePreview(); notice(error.message, true); }
  } finally {
    if (coverUploadPromise === transfer) coverUploadPromise = null;
    updateSaveState();
  }
}
async function chooseCover(file) {
  if (!file || mutationBusy) return;
  const generation = editorGeneration;
  try {
    const type = contentForm.elements.type.value;
    const result = await cropImage(file, { ratio: type === 'story' ? 'story' : 'card', formats:coverCropFormats(type), caption: 'Настройте кадр обложки пальцем или мышью.' });
    if (generation === editorGeneration && editorOpen() && result instanceof File) await uploadImage(result);
  } catch (error) { if (generation === editorGeneration) notice(error.message, true); }
}
function coverCropFormats(type) {
  if (type === 'story') return ['story'];
  if (['video','cartoon','playlist'].includes(type)) return ['card','landscape'];
  return ['card'];
}
async function chooseStoryMedia(file) {
  if (!file || mutationBusy) return;
  if (storyVideoUploadPromise || coverUploadPromise) { notice('Дождитесь завершения загрузки.', true); return; }
  if (contentForm.elements.type.value === 'story' && ['video/mp4','video/webm'].includes(file.type)) return uploadStoryVideo(file);
  return chooseCover(file);
}
async function cropCurrentCover() {
  if (mutationBusy) return;
  const path = contentForm.elements.image.value.trim();
  if (!path) return;
  const generation = editorGeneration;
  try {
    const type = contentForm.elements.type.value;
    const result = await cropImage(imageSource(path), { ratio: type === 'story' ? 'story' : 'card', formats:coverCropFormats(type), animated:/\.gif(?:$|[?#])/i.test(path), caption: 'Измените кадр уже загруженной обложки.' });
    if (generation === editorGeneration && editorOpen() && result instanceof File) await uploadImage(result);
  } catch (error) { if (generation === editorGeneration) notice(error.message, true); }
}
async function cropStoryBubble() {
  if (mutationBusy || contentForm.elements.type.value !== 'story') return;
  const source = contentForm.elements.image.value.trim();
  if (!source) return;
  const generation = editorGeneration;
  try {
    const cropped = await cropImage(imageSource(source), {ratio:'circle', formats:['circle'], animated:/\.gif(?:$|[?#])/i.test(source), caption:'Передвиньте фото и выберите, что будет видно в кружке на сайте.'});
    if (!(cropped instanceof File) || generation !== editorGeneration || !editorOpen()) return;
    const transfer = uploadImageFile(cropped);
    richUploads.add(transfer); updateSaveState();
    try {
      const path = await transfer;
      if (generation === editorGeneration) {
        bubbleImageField.value = path;
        updatePreview();
        notice('Кружок сторис обновлён. Сохраните изменения.');
      }
    } finally { richUploads.delete(transfer); updateSaveState(); }
  } catch (error) { if (generation === editorGeneration) notice(error.message, true); }
}
async function cropRichPhoto(button) {
  if (mutationBusy) return;
  const generation = editorGeneration;
  const figure = button.closest('[data-rich-type]');
  const image = button.closest('.rich-media-item').querySelector('img');
  const oldSource = image.dataset.src;
  try {
    const result = await cropImage(imageSource(oldSource), { ratio: figure.dataset.richType === 'carousel' ? 'card' : 'original', animated:/\.gif(?:$|[?#])/i.test(oldSource), caption: 'Кадрируйте это фото, не удаляя его из статьи.' });
    if (!(result instanceof File) || generation !== editorGeneration || !figure.isConnected) return;
    const localUrl = URL.createObjectURL(result);
    image.src = localUrl;
    const transfer = uploadImageFile(result, localUrl);
    richUploads.add(transfer);
    notice('Загружаю кадрированное фото…');
    try {
      const src = await transfer;
      if (generation !== editorGeneration || !figure.isConnected) return;
      image.dataset.src = src;
      image.src = imageSource(image.dataset.src);
      updatePreview();
      notice('Фото в статье обновлено. Сохраните материал.');
    } catch (error) {
      if (generation === editorGeneration && figure.isConnected) { image.src = imageSource(oldSource); notice(error.message, true); }
    } finally { richUploads.delete(transfer); updateSaveState(); }
  } catch (error) { if (generation === editorGeneration) notice(error.message, true); }
}
function httpsUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Введите корректную HTTPS-ссылку.'); }
  if (url.protocol !== 'https:') throw new Error('Разрешены только HTTPS-ссылки.');
  return url.href;
}
function closeMediaDialog(dialogId) {
  const dialog = $(`#${dialogId}`);
  dialog.querySelector('form').reset();
  dialog.close();
}
function openRichImage(image=null){
  richImageTarget=image;$('#media-dialog form').reset();
  $('#media-dialog-title').textContent=image?'Заменить фото или GIF':'Вставить фото или GIF';
  $('#rich-media-confirm').textContent=image?'Заменить':'Вставить';
  $('#media-dialog').showModal();
}
function openRichCarousel(figure=null){
  richCarouselTarget=figure;$('#carousel-dialog form').reset();
  carouselSelection.setImages(figure?[...figure.querySelectorAll('.rich-media-item img')].map(img=>({src:img.dataset.src,alt:img.dataset.alt||''})):[]);
  $('#rich-carousel-confirm').textContent=figure?'Сохранить карусель':'Вставить карусель';
  $('#carousel-dialog').showModal();
}
async function insertRichImage() {
  if (mutationBusy) return;
  const generation = editorGeneration;
  const operation = ++mediaOperation;
  const target=richImageTarget;
  const stillCurrent = () => generation === editorGeneration && operation === mediaOperation && editorOpen() && (!target||target.isConnected);
  const file = $('#rich-media-file').files[0];
  const alt = target?.dataset.alt || '';
  if (!file) { notice('Выберите фото или GIF файлом.', true); return; }
  const button = $('#rich-media-confirm');
  button.disabled = true;
  let transfer;
  try {
    const selected = file;
    const cropped = await cropImage(selected, { ratio: 'original', caption: 'Выберите кадр фотографии для статьи.' });
    if (cropped === null || !stillCurrent()) return;
    transfer = cropped instanceof File ? uploadImageFile(cropped) : Promise.resolve(cropped);
    richUploads.add(transfer);
    updateSaveState();
    const src = await transfer;
    if (!stillCurrent()) return;
    if(target){target.dataset.src=src;target.dataset.alt=alt;target.alt=alt;target.src=editorImageSource(src);updatePreview();}
    else insertRichBlock({ type: 'image', src, alt });
    closeMediaDialog('media-dialog');
    notice(target?'Изображение заменено.':'Изображение добавлено.');
  } catch (error) { if (stillCurrent()) notice(error.message, true); }
  finally { if (transfer) richUploads.delete(transfer); if (operation === mediaOperation) button.disabled = false; updateSaveState(); }
}
async function insertRichCarousel() {
  if (mutationBusy) return;
  const generation = editorGeneration;
  const operation = ++mediaOperation;
  const target=richCarouselTarget;
  const stillCurrent = () => generation === editorGeneration && operation === mediaOperation && editorOpen() && (!target||target.isConnected);
  const selected=carouselSelection.read();
  if (selected.length < 2 || selected.length > 12) { notice('Добавьте в карусель от 2 до 12 изображений.', true); return; }
  const button = $('#rich-carousel-confirm');
  button.disabled = true;
  carouselSelection.setBusy(true);
  try {
    const sources = selected;
    const cropped = [];
    for (const [index, source] of sources.entries()) {
      if(source.src){cropped.push({value:source.src,alt:source.alt});continue;}
      const result = await cropImage(source.file, { ratio: 'card', caption: `Кадрируйте фото ${index + 1} из ${sources.length}.` });
      if (result === null || !stillCurrent()) return;
      cropped.push({ value: result, alt: source.alt || `Фото ${index + 1}` });
    }
    const images = [];
    for (const [index, item] of cropped.entries()) {
      if (!stillCurrent()) return;
      if (item.value instanceof File) notice(`Загружаю фото ${index + 1} из ${cropped.length}…`);
      const transfer = item.value instanceof File ? uploadImageFile(item.value) : Promise.resolve(item.value);
      richUploads.add(transfer);
      updateSaveState();
      let src;
      try { src = await transfer; } finally { richUploads.delete(transfer); }
      if (!stillCurrent()) return;
      images.push({ src, alt: item.alt || `Фото ${index + 1}` });
    }
    if(target){target.replaceWith(createRichMediaBlock({type:'carousel',images}));updateRichBlockControls();updatePreview();}
    else insertRichBlock({ type: 'carousel', images });
    closeMediaDialog('carousel-dialog');
    notice(target?'Карусель обновлена.':'Карусель добавлена.');
  } catch (error) { if (stillCurrent()) notice(error.message, true); }
  finally { if (operation === mediaOperation) {button.disabled = false;carouselSelection.setBusy(false);} updateSaveState(); }
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button'); button.disabled = true;
  try {
    const result = await request('login', { user: form.elements.user.value, password: form.elements.password.value });
    form.elements.password.value = '';
    acceptIdentity(result);
    setView(true); await refreshContent();
  } catch (error) { notice(error.message, true); }
  finally { button.disabled = false; }
});
$('#logout').addEventListener('click', async () => {
  if(autoSaveRequest)await autoSaveRequest.catch(()=>{});
  if (!(await allowNavigation()) || !beginMutation('Выхожу из панели…')) return;
  try { await request('logout', {}); typeFilter = 'all'; listScrollY = 0; showList(true); currentId = ''; setView(false);currentAccount=null;materialOwners={}; }
  catch (error) { notice(error.message, true); }
  finally { endMutation(); }
});
document.querySelectorAll('.side-nav button').forEach(button => button.addEventListener('click', async () => {
  if(navPermissions[button.dataset.filter]&&!may(navPermissions[button.dataset.filter]))return;
  if (!(await allowNavigation())) return;
  typeFilter = button.dataset.filter;
  selectionMode=false;selectedItems.clear();
  listScrollY = 0;
  showList(true);
}));
$('#my-profile').addEventListener('click',async()=>{if(!await allowNavigation())return;typeFilter='profile';selectedItems.clear();selectionMode=false;showList(true);});
$('#filter-text').addEventListener('input', renderList);
$('#filter-status').addEventListener('change', renderList);
document.querySelectorAll('[data-status-filter]').forEach(button=>button.addEventListener('click',()=>{$('#filter-status').value=button.dataset.statusFilter;renderList();}));
$('#retry-content').addEventListener('click', refreshContent);
$('#clear-filters').addEventListener('click', () => { $('#filter-text').value = ''; $('#filter-status').value = 'all'; renderList(); $('#filter-text').focus(); });
$('#new-item').addEventListener('click', () => {
  if (mutationBusy) return;
  if(['article','story','video','cartoon','playlist','audio'].includes(typeFilter)){openEditor('',typeFilter);return;}
  const dialog = $('#type-dialog'); dialog.returnValue = 'cancel'; dialog.showModal();
});
$('#type-dialog').addEventListener('close', event => { if (['article', 'story', 'video', 'playlist', 'cartoon', 'audio'].includes(event.currentTarget.returnValue)) openEditor('', event.currentTarget.returnValue); });
$('#back-list').addEventListener('click', () => showList());
contentForm.addEventListener('input', event => {
  if (event.target.getAttribute('aria-invalid') === 'true' || event.target.closest('[aria-invalid="true"]')) clearFormError();
  if (contentForm.elements.type.value === 'story' && ['title','description'].includes(event.target.name)) {
    const preview = $('#site-preview').contentDocument;
    const text = preview?.querySelector(event.target.name === 'title' ? '#story-title' : '.story-text');
    if (text) {
      text.textContent = event.target.value;
      updateSaveState();
      return;
    }
  }
  schedulePreview();
});
contentForm.elements.image.addEventListener('input', () => {
  coverUploadId++;
  if (pendingCoverUrl) URL.revokeObjectURL(pendingCoverUrl);
  pendingCoverUrl = '';
});
contentForm.addEventListener('submit', event => event.preventDefault());
$('#save-draft').addEventListener('click', () => save(content.items.find(item => item.id === currentId)?.status === 'scheduled' ? 'scheduled' : 'draft'));
$('#publish').addEventListener('click', () => save('published'));
$('#schedule-publish').addEventListener('click', () => save('scheduled'));
$('#cancel-schedule').addEventListener('click', async () => {
  if (mutationBusy || !(await ask({title:'Отменить публикацию по расписанию?', message:'Материал останется в черновиках. Текущие правки будут сохранены.', action:'Отменить расписание'}))) return;
  await save('draft');
});
$('#duplicate-item').addEventListener('click', duplicateCurrentItem);
$('#item-history').addEventListener('click', showRevisionHistory);
$('#toggle-selection').addEventListener('click',()=>{selectionMode=!selectionMode;selectionAnchor='';selectedItems.clear();updateBulkState();});
$('#bulk-select-all').addEventListener('change', event => {
  if (event.target.checked) visibleItemIds.forEach(id => selectedItems.add(id)); else selectedItems.clear();
  updateBulkState();
});
$('#bulk-trash').addEventListener('click', () => runBulk('trash'));
$('#bulk-unpublish').addEventListener('click', () => runBulk('unpublish'));
$('#bulk-publish').addEventListener('click', () => runBulk('publish'));
$('#bulk-pin').addEventListener('click', () => runBulk('pin'));
$('#bulk-unpin').addEventListener('click', () => runBulk('unpin'));
document.addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&editorOpen()){
    event.preventDefault();
    if(document.querySelector('dialog[open], [popover]:popover-open')||mutationBusy||previewedRevision)return;
    const status=content.items.find(item=>item.id===currentId)?.status;
    save(status==='published'?'published':status==='scheduled'?'scheduled':'draft');
  }
});
$('#unpublish').addEventListener('click', () => save('draft'));
$('#delete-item').addEventListener('click', removeItem);
$('#image-upload').addEventListener('change', event => chooseStoryMedia(event.target.files[0]));
$('#material-video-upload').addEventListener('change', event => { uploadStoryVideo(event.target.files[0], 'mediaUrl'); event.target.value = ''; });
$('#material-audio-upload').addEventListener('change', event => { uploadStoryVideo(event.target.files[0], 'mediaUrl'); event.target.value = ''; });
contentForm.elements.storyVideoUrl.addEventListener('input', () => { storyVideoUploadId++; });
contentForm.elements.mediaUrl.addEventListener('input', () => { storyVideoUploadId++; });
$('#image-upload').addEventListener('change', event => { event.target.value = ''; });
$('#crop-cover').addEventListener('click', cropCurrentCover);
$('#crop-story-bubble').addEventListener('click', cropStoryBubble);
$('#image-preview').addEventListener('keydown', event => {
  if (['Enter', ' '].includes(event.key) && !mutationBusy) { event.preventDefault(); $('#image-upload').click(); }
});
$('#image-preview').addEventListener('click', () => { if (!mutationBusy) $('#image-upload').click(); });
document.querySelectorAll('.upload-label').forEach(label => {
  label.tabIndex = 0;
  label.setAttribute('role', 'button');
  label.addEventListener('keydown', event => {
    if (['Enter', ' '].includes(event.key) && !mutationBusy) { event.preventDefault(); label.querySelector('input[type="file"]').click(); }
  });
});
window.addEventListener('beforeunload', event => {
  if (editorHasChanges()) saveDraftBackup();
  if (editorHasChanges() || mutationBusy) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('online', () => { if (editorHasChanges() && contentForm.elements.type.value === 'article') scheduleDraftAutoSave(); });
document.addEventListener('click', async event => {
  const link = event.target.closest('a[href]');
  if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0 || link.target === '_blank' || link.getAttribute('href').startsWith('#')) return;
  event.preventDefault();
  if (await allowNavigation()) { savedEditorSnapshot = ''; location.assign(link.href); }
});
$('#image-preview').addEventListener('dragover', event => {
  event.preventDefault();
  event.currentTarget.classList.add('is-dragging');
});
$('#image-preview').addEventListener('dragleave', event => {
  if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove('is-dragging');
});
$('#image-preview').addEventListener('drop', event => {
  event.preventDefault();
  event.currentTarget.classList.remove('is-dragging');
  chooseStoryMedia(event.dataTransfer.files[0]);
});
document.querySelectorAll('[data-preview-view]').forEach(button => button.addEventListener('click', () => {
  previewMode = button.dataset.previewView;
  updatePreview();
}));
articleEditor.addEventListener('mouseup', rememberEditorSelection);
articleEditor.addEventListener('keyup', rememberEditorSelection);
articleEditor.addEventListener('input', event => {
  if (editorReadOnly || mutationBusy) return;
  applyTypedBold(articleEditor, event);
});
articleEditor.addEventListener('input', rememberEditorSelection);
articleEditor.addEventListener('input', updateArticleCharacterCount);
articleEditor.addEventListener('paste', event => {
  if (editorReadOnly || mutationBusy || event.defaultPrevented) return;
  const clipboard = event.clipboardData;
  const html = clipboard?.getData('text/html') || '';
  const formattedList = /<[ou]l\b/i.test(html);
  const markdown = parsePastedMarkdown(clipboard?.getData('text/plain') || '', {allowListsOnly: !formattedList});
  if (!markdown) return;
  if (markdown.error) { notice(markdown.error, true); return; }
  const container = document.createElement('div');
  if (markdown.inline) appendRichRuns(document, container, markdown.blocks[0].runs);
  else for (const block of markdown.blocks) container.append(renderMarkdownBlock(block));
  const before = articleEditor.innerHTML;
  const inserted = document.execCommand('insertHTML', false, container.innerHTML);
  // Chromium can report failure after inserting a non-editable block at the end.
  if (inserted || articleEditor.innerHTML !== before) {
    event.preventDefault();
    updateRichBlockControls();
    schedulePreview();
    renderEditorInteractionStats();
  }
});
$('#rich-apply-markdown').addEventListener('click', () => {
  if (editorReadOnly || mutationBusy) return;
  const plain = 'p,div,br,span:not([style])';
  let group = [], error;
  const replacements = [];
  function collectGroup() {
    const text = group.map(node => node.innerText ?? node.textContent).join('\n');
    const markdown = parsePastedMarkdown(text, {separateLines: true});
    if (markdown?.error) error ||= markdown.error;
    else if (markdown) replacements.push({nodes: group, blocks: markdown.blocks});
    group = [];
  }
  for (const node of [...articleEditor.childNodes]) {
    if (node.nodeType === Node.TEXT_NODE || (node.matches?.(plain) && !node.querySelector(`:not(${plain})`))) group.push(node);
    else collectGroup();
  }
  collectGroup();
  if (error) { notice(error, true); return; }
  if (!replacements.length) { notice('Разметка Markdown не найдена.'); return; }
  for (const {nodes, blocks} of replacements) {
    nodes[0].before(...blocks.map(renderMarkdownBlock));
    nodes.forEach(node => node.remove());
  }
  savedEditorRange = null;
  updateRichBlockControls();
  renderEditorInteractionStats();
  schedulePreview();
  notice('Форматирование применено.');
});
document.addEventListener('selectionchange', rememberEditorSelection);
articleEditor.addEventListener('click', event => {
  if (mutationBusy) return;
  const editInteraction=event.target.closest('[data-edit-interaction]');
  if(editInteraction){const figure=editInteraction.closest('[data-rich-type]');openInteractionDialog(figure.dataset.richType,figure);return;}
  const replace=event.target.closest('[data-replace-rich-image]');
  if(replace){openRichImage(replace.closest('.rich-media-item').querySelector('img'));return;}
  const carousel=event.target.closest('[data-edit-rich-carousel]');
  if(carousel){openRichCarousel(carousel.closest('[data-rich-type]'));if(carousel.dataset.editRichCarousel==='add')$('#rich-carousel-files').click();return;}
  const crop = event.target.closest('[data-crop-rich-image]');
  if (crop) { cropRichPhoto(crop); return; }
  const move = event.target.closest('[data-move-rich-block]');
  if (move) {
    const figure = move.closest('[data-rich-type]');
    const neighbor = move.dataset.moveRichBlock === 'up' ? figure.previousElementSibling : figure.nextElementSibling;
    if (neighbor) { if (move.dataset.moveRichBlock === 'up') neighbor.before(figure); else neighbor.after(figure); updateRichBlockControls(); updatePreview(); }
    return;
  }
  const remove = event.target.closest('[data-remove-rich-block]');
  if (remove) { remove.closest('[data-rich-type]').remove(); updateRichBlockControls(); updatePreview(); renderEditorInteractionStats(); }
});
document.querySelector('.rich-toolbar').addEventListener('pointerdown', rememberEditorSelection, true);
document.querySelectorAll('[data-rich-command]').forEach(button => {
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    if (mutationBusy) return;
    restoreEditorSelection();
    if (button.dataset.richCommand === 'unlink') {
      const selection = window.getSelection();
      const node = selection?.anchorNode;
      const link = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('a');
      if (selection?.isCollapsed && link && articleEditor.contains(link)) {
        const range = document.createRange(); range.selectNodeContents(link);
        selection.removeAllRanges(); selection.addRange(range);
      }
    }
    document.execCommand(button.dataset.richCommand, false, button.dataset.richValue || null);
    if (['insertOrderedList','insertUnorderedList'].includes(button.dataset.richCommand)) normalizeEditorLists();
    rememberEditorSelection();
    updatePreview();
  });
});
$('#rich-quote').addEventListener('mousedown', event => event.preventDefault());
$('#rich-quote').addEventListener('click', () => {
  if (mutationBusy) return;
  restoreEditorSelection();
  const node = window.getSelection()?.anchorNode;
  const quote = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('blockquote');
  document.execCommand('formatBlock', false, quote && articleEditor.contains(quote) ? 'p' : 'blockquote');
  rememberEditorSelection();
  updatePreview();
});
$('#rich-color').addEventListener('change', event => {
  restoreEditorSelection();
  if (richColors.has(event.target.value)) document.execCommand('foreColor', false, event.target.value);
  rememberEditorSelection();
  updatePreview();
});
$('#rich-insert-link').addEventListener('mousedown', event => event.preventDefault());
$('#rich-insert-link').addEventListener('click', async () => {
  restoreEditorSelection();
  if (!window.getSelection()?.toString()) { notice('Сначала выделите текст для ссылки.', true); return; }
  rememberEditorSelection();
  const value = await ask({title:'Добавить ссылку', message:'Ссылка откроется при нажатии на выделенный текст.', action:'Добавить ссылку', input:true});
  if (value === null) return;
  try {
    restoreEditorSelection();
    document.execCommand('createLink', false, httpsUrl(value));
    rememberEditorSelection();
    updatePreview();
  } catch (error) { notice(error.message, true); }
});
$('#rich-insert-image').addEventListener('mousedown', event => event.preventDefault());
$('#rich-insert-image').addEventListener('click', () => { rememberEditorSelection(); openRichImage(); });
$('#rich-insert-carousel').addEventListener('mousedown', event => event.preventDefault());
$('#rich-insert-carousel').addEventListener('click', () => { rememberEditorSelection(); openRichCarousel(); });
$('#rich-insert-video').addEventListener('mousedown', event => event.preventDefault());
for(const type of ['poll','quiz']){
  const control=$(`#rich-insert-${type}`);
  control.addEventListener('mousedown',event=>event.preventDefault());
  control.addEventListener('click',()=>{rememberEditorSelection();openInteractionDialog(type);});
}
$('#interaction-add-option').addEventListener('click',()=>addInteractionOption());
$('#interaction-confirm').addEventListener('click',confirmInteraction);
$('#playlist-video-select').addEventListener('change', event => { $('#playlist-add-video').disabled = !event.target.value; });
$('#playlist-add-video').addEventListener('click', () => {
  const id = $('#playlist-video-select').value, ids = readEpisodeIds();
  if (!id || ids.includes(id) || ids.length >= 200) return;
  contentForm.elements.episodeIds.value = JSON.stringify([...ids, id]); renderEpisodeEditor(); updatePreview();
});
$('#playlist-episode-list').addEventListener('click', event => {
  const button = event.target.closest('[data-episode-action]'); if (!button) return;
  const index = Number(button.dataset.episodeIndex), ids = readEpisodeIds(), action = button.dataset.episodeAction;
  if (action === 'remove') ids.splice(index, 1);
  else { const next = index + (action === 'up' ? -1 : 1); if (next < 0 || next >= ids.length) return; [ids[index], ids[next]] = [ids[next], ids[index]]; }
  contentForm.elements.episodeIds.value = JSON.stringify(ids); renderEpisodeEditor(); updatePreview();
});
$('#rich-insert-video').addEventListener('click', () => {
  rememberEditorSelection();
  const videos = content.items.filter(item => ['video', 'playlist', 'cartoon'].includes(item.type) && item.status === 'published' && (item.mediaUrl || item.episodeIds?.length || item.episodes?.length));
  const select = $('#rich-video-id');
  select.replaceChildren(new Option(videos.length ? 'Выберите видео' : 'Сначала опубликуйте видео', ''));
  for (const video of videos) select.add(new Option(video.title, video.id));
  $('#rich-video-confirm').disabled = true;
  syncSelects(); $('#video-dialog').showModal();
});
$('#rich-video-id').addEventListener('change', event => { $('#rich-video-confirm').disabled = !event.target.value; });
$('#rich-video-confirm').addEventListener('click', () => {
  const videoId = $('#rich-video-id').value;
  if (!content.items.some(item => item.id === videoId && ['video', 'playlist', 'cartoon'].includes(item.type) && item.status === 'published')) return;
  insertRichBlock({type:'video', videoId}); $('#video-dialog').close();
});
$('#rich-media-confirm').addEventListener('click', insertRichImage);
$('#rich-carousel-confirm').addEventListener('click', insertRichCarousel);
document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
for (const id of ['media-dialog', 'carousel-dialog']) {
  const dialog = $(`#${id}`);
  dialog.addEventListener('close', () => {
    mediaOperation++;
    if(id==='carousel-dialog'){carouselSelection.clear();richCarouselTarget=null;}else richImageTarget=null;
    dialog.querySelector('form').reset();
    dialog.querySelectorAll('button').forEach(button => { button.disabled = false; });
  });
}

const publicationWorkspace=lazyWorkspace({root:$('#publication-view'),views:['calendar','analytics'],onError:()=>notice('Не удалось загрузить раздел. Повторите открытие.',true),load:async()=>{
  const {initPublicationWorkspace}=await import('./publication-workspace.js?v=20261210-new-year-category');
  return initPublicationWorkspace({getContent:()=>content,openEditor,request,persist:persistContent,begin:beginMutation,end:endMutation,notice,canManage:item=>may('publishMaterials')&&editable(item)});
}});
const activityView=lazyWorkspace({root:$('#activity-view'),views:['activity'],onError:()=>notice('Не удалось загрузить журнал. Повторите открытие.',true),load:async()=>{
  const {initActivityView}=await import('./activity-view.js?v=20261205-actor-name1');return initActivityView({request});
}});
const accountsWorkspace=initAccounts({request,getAccount:()=>currentAccount,notice});
window.addEventListener('popstate',()=>{
  if(editorOpen())return;
  const statisticsRoute=new URLSearchParams(location.search).get('admin-view')==='analytics';
  if(statisticsRoute&&may('viewStatistics')&&typeFilter!=='analytics'){typeFilter='analytics';showList(true);}
  else if(!statisticsRoute&&typeFilter==='analytics'){typeFilter='all';showList(true);}
});

try {
  const session = await request('session');
  acceptIdentity(session);
  setView(true);
  await refreshContent();
} catch (error) {
  setView(false);
  if (error.status !== 401) notice(error.message, true);
}

initUI(updatePreview);
setInterval(() => {
  if (!$('#app-view').hidden && !editorOpen() && !mutationBusy && !selectedItems.size && !document.querySelector('dialog[open]')) refreshContent();
}, 30_000);
