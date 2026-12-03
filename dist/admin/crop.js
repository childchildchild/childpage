const dialog = document.querySelector('#crop-dialog');
const stage = document.querySelector('#crop-stage');
const frame = document.querySelector('#crop-frame');
const preview = document.querySelector('#crop-image');
const ratioSelect = document.querySelector('#crop-ratio');
const circleOption = new Option('Кружок', 'circle');
ratioSelect.add(circleOption, ratioSelect.querySelector('[value="story"]'));
const zoomInput = document.querySelector('#crop-zoom');
const zoomControl = document.createElement('div'); zoomControl.className = 'crop-zoom';
const zoomHeading = document.createElement('div'); zoomHeading.className = 'crop-zoom-heading';
const zoomTitle = document.createElement('label'); zoomTitle.htmlFor = 'crop-zoom'; zoomTitle.textContent = 'Масштаб';
const zoomValue = document.createElement('output'); zoomValue.htmlFor = 'crop-zoom';
zoomHeading.append(zoomTitle, zoomValue);
const zoomRow = document.createElement('div'); zoomRow.className = 'crop-zoom-row';
const zoomButton = (icon, label) => { const button = document.createElement('button'); button.type = 'button'; button.className = 'crop-zoom-step'; button.setAttribute('aria-label', label); button.innerHTML = `<i class="ph-bold ph-${icon}" aria-hidden="true"></i>`; return button; };
const zoomOut = zoomButton('minus', 'Уменьшить масштаб');
const zoomIn = zoomButton('plus', 'Увеличить масштаб');
zoomInput.classList.add('crop-zoom-track');
zoomInput.closest('label').replaceWith(zoomControl);
zoomRow.append(zoomOut, zoomInput, zoomIn); zoomControl.append(zoomHeading, zoomRow);
const customWidth = document.querySelector('#crop-custom-width');
const customHeight = document.querySelector('#crop-custom-height');
let current = null;
let drag = null;

function aspect() {
  if (!current) return 1;
  if (ratioSelect.value === 'card') return 1.18;
  if (ratioSelect.value === 'square' || ratioSelect.value === 'circle') return 1;
  if (ratioSelect.value === 'story') return 9 / 16;
  if (ratioSelect.value === 'landscape') return 16 / 9;
  if (ratioSelect.value === 'custom') return Math.max(1, Number(customWidth.value)) / Math.max(1, Number(customHeight.value));
  return current.width / current.height;
}
function draw() {
  if (!current) return;
  zoomValue.textContent = `${Math.round(current.zoom * 100)}%`;
  zoomInput.style.setProperty('--zoom-progress', `${(current.zoom - Number(zoomInput.min)) / (Number(zoomInput.max) - Number(zoomInput.min)) * 100}%`);
  zoomOut.disabled = current.zoom <= Number(zoomInput.min);
  zoomIn.disabled = current.zoom >= Number(zoomInput.max);
  const maxWidth = Math.max(100, stage.clientWidth - 24);
  const maxHeight = Math.max(100, stage.clientHeight - 24);
  const ratio = aspect();
  current.frameWidth = Math.min(maxWidth, maxHeight * ratio);
  current.frameHeight = current.frameWidth / ratio;
  frame.style.width = `${current.frameWidth}px`;
  frame.style.height = `${current.frameHeight}px`;
  frame.classList.toggle('crop-frame-circle', ratioSelect.value === 'circle');
  current.scale = Math.max(current.frameWidth / current.width, current.frameHeight / current.height) * current.zoom;
  const shownWidth = current.width * current.scale;
  const shownHeight = current.height * current.scale;
  const maxX = Math.max(0, (shownWidth - current.frameWidth) / 2);
  const maxY = Math.max(0, (shownHeight - current.frameHeight) / 2);
  current.offsetX = Math.max(-maxX, Math.min(maxX, current.offsetX));
  current.offsetY = Math.max(-maxY, Math.min(maxY, current.offsetY));
  preview.style.width = `${shownWidth}px`;
  preview.style.height = `${shownHeight}px`;
  preview.style.transform = `translate(calc(-50% + ${current.offsetX}px), calc(-50% + ${current.offsetY}px))`;
}
function finish(value) {
  if (!current) return;
  const session = current;
  current = null;
  drag = null;
  dialog.close();
  ratioSelect.disabled = false;
  ratioSelect.parentElement.hidden = false;
  for (const option of ratioSelect.options) { option.hidden = false; option.disabled = false; }
  preview.removeAttribute('src');
  if (session.ownsUrl) URL.revokeObjectURL(session.url);
  session.resolve(value);
}
function toBlob(canvas, quality) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
}
function cropGeometry(state) {
  const width = state.frameWidth / state.scale;
  const height = state.frameHeight / state.scale;
  return {
    width, height,
    x: Math.max(0, Math.min(state.width - width, (state.width - width) / 2 - state.offsetX / state.scale)),
    y: Math.max(0, Math.min(state.height - height, (state.height - height) / 2 - state.offsetY / state.scale)),
  };
}
async function decodeWithTimeout(image, milliseconds) {
  let timer;
  try {
    await Promise.race([
      image.decode(),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('Фото загружается слишком долго.')), milliseconds); }),
    ]);
  } finally { clearTimeout(timer); }
}
async function loadImageBlob(source) {
  if (source instanceof Blob) return source;
  const url = new URL(source, document.baseURI);
  if (url.protocol === 'https:' && url.origin !== location.origin) {
    const response = await fetch('/api/admin?action=image-source', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'image-source', url: url.href }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Не удалось получить фото по ссылке.');
    const bytes = Uint8Array.from(atob(data.base64), character => character.charCodeAt(0));
    return new Blob([bytes], { type: data.mime });
  }
  const response = await fetch(url.href);
  if (!response.ok) throw new Error('Не удалось загрузить изображение для кадрирования.');
  return response.blob();
}
async function makeCroppedFile() {
  const state = current;
  if (state.isGif) return makeCroppedGif(state);
  const crop = cropGeometry(state);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Не удалось подготовить фото.');
  let blob;
  for (const [limit, quality] of [[2200, .9], [1700, .8], [1200, .7]]) {
    const scale = Math.min(1, limit / Math.max(crop.width, crop.height));
    canvas.width = Math.max(1, Math.round(crop.width * scale));
    canvas.height = Math.max(1, Math.round(crop.height * scale));
    context.drawImage(state.image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    blob = await toBlob(canvas, quality);
    if (blob && blob.size <= 2_500_000) break;
  }
  if (!blob || blob.size > 2_500_000) throw new Error('Фото после кадрирования слишком большое.');
  return new File([blob], `photo-${Date.now()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`, { type: blob.type || 'image/png' });
}
async function makeCroppedGif(state) {
  const {parseGIF,decompressFrames,GIFEncoder,quantize,applyPalette} = await import('./gif-codec.js?v=20261127-1');
  const source = state.sourceBlob || (state.sourceBlob = await loadImageBlob(state.source));
  const parsed = parseGIF(await source.arrayBuffer());
  const frames = decompressFrames(parsed, true);
  if (!frames.length || frames.length > 200) throw new Error('Этот GIF слишком длинный для кадрирования на телефоне. Оставьте его без изменений.');
  const crop = cropGeometry(state);
  const full = document.createElement('canvas'); full.width = parsed.lsd.width; full.height = parsed.lsd.height;
  const fullContext = full.getContext('2d', {willReadFrequently:true});
  const patch = document.createElement('canvas'); const patchContext = patch.getContext('2d');
  const output = document.createElement('canvas'); const outputContext = output.getContext('2d', {willReadFrequently:true});
  if (!fullContext || !patchContext || !outputContext) throw new Error('Не удалось обработать GIF на этом устройстве.');
  for (const [limit, colors] of [[480,128],[360,96],[260,64]]) {
    const scale = Math.min(1, limit / Math.max(crop.width,crop.height));
    output.width = Math.max(1, Math.round(crop.width * scale));
    output.height = Math.max(1, Math.round(crop.height * scale));
    fullContext.clearRect(0,0,full.width,full.height);
    const gif = GIFEncoder();
    let previous, snapshot;
    for (const [index, frame] of frames.entries()) {
      if (previous?.disposalType === 2) fullContext.clearRect(previous.dims.left,previous.dims.top,previous.dims.width,previous.dims.height);
      else if (previous?.disposalType === 3 && snapshot) fullContext.putImageData(snapshot,0,0);
      snapshot = frame.disposalType === 3 ? fullContext.getImageData(0,0,full.width,full.height) : null;
      patch.width = frame.dims.width; patch.height = frame.dims.height;
      patchContext.putImageData(new ImageData(frame.patch,patch.width,patch.height),0,0);
      fullContext.drawImage(patch,frame.dims.left,frame.dims.top);
      outputContext.clearRect(0,0,output.width,output.height);
      outputContext.drawImage(full,crop.x,crop.y,crop.width,crop.height,0,0,output.width,output.height);
      const rgba = outputContext.getImageData(0,0,output.width,output.height).data;
      const palette = quantize(rgba,colors,{format:'rgba4444',oneBitAlpha:true});
      const indexed = applyPalette(rgba,palette,'rgba4444');
      const transparentIndex = palette.findIndex(color => color[3] === 0);
      gif.writeFrame(indexed,output.width,output.height,{palette,delay:Math.max(20,frame.delay||100),transparent:transparentIndex>=0,transparentIndex:Math.max(0,transparentIndex),dispose:2});
      previous = frame;
      if (index % 5 === 0) await new Promise(resolve => setTimeout(resolve,0));
    }
    gif.finish();
    const bytes = gif.bytes();
    if (bytes.length <= 7_000_000) return new File([bytes],`animation-${Date.now()}.gif`,{type:'image/gif'});
  }
  throw new Error('Кадрированный GIF получился больше 7 МБ. Попробуйте меньшую область или оставьте исходный файл.');
}

export async function cropImage(source, options = {}) {
  if (current) throw new Error('Закройте предыдущее кадрирование.');
  let sourceBlob = source instanceof Blob ? source : null;
  let ownsUrl = source instanceof Blob;
  let url = ownsUrl ? URL.createObjectURL(source) : source;
  const image = new Image();
  if (/^https:\/\//.test(url)) image.crossOrigin = 'anonymous';
  image.src = url;
  try { await decodeWithTimeout(image, /^https:\/\//.test(url) ? 2500 : 8000); }
  catch {
    if (!/^https:\/\//.test(source)) {
      if (ownsUrl) URL.revokeObjectURL(url);
      throw new Error('Не удалось открыть фото для кадрирования. Попробуйте выбрать файл заново.');
    }
    try {
      sourceBlob = await loadImageBlob(source);
      url = URL.createObjectURL(sourceBlob);
      ownsUrl = true;
      image.removeAttribute('crossorigin');
      image.src = url;
      await decodeWithTimeout(image, 8000);
    } catch (error) {
      if (ownsUrl) URL.revokeObjectURL(url);
      throw new Error(`${error.message} Сохраните фото на устройство и загрузите файлом.`);
    }
  }
  if (!image.naturalWidth || !image.naturalHeight) {
    if (ownsUrl) URL.revokeObjectURL(url);
    throw new Error('Файл не похож на фотографию.');
  }
  return new Promise(resolve => {
    const isGif = Boolean(options.animated || source instanceof File && source.type === 'image/gif' || /\.gif(?:$|[?#])/i.test(String(source)));
    current = { source, sourceBlob, url, ownsUrl, image, isGif, width: image.naturalWidth, height: image.naturalHeight, frameWidth: 0, frameHeight: 0, scale: 1, zoom: 1, offsetX: 0, offsetY: 0, resolve };
    document.querySelector('#crop-caption').textContent = options.caption || 'Перемещайте фото пальцем. Масштаб меняется ползунком.';
    document.querySelector('#crop-warning').hidden = !isGif;
    const formats = options.formats || ['original','card','square','story','landscape','custom'];
    for (const option of ratioSelect.options) {
      option.hidden = !formats.includes(option.value);
      option.disabled = option.hidden;
    }
    ratioSelect.value = formats.includes(options.ratio) ? options.ratio : formats[0];
    ratioSelect.parentElement.hidden = formats.length === 1;
    ratioSelect.disabled = formats.length === 1 || Boolean(options.lockRatio);
    document.querySelector('#crop-custom').hidden = ratioSelect.value !== 'custom';
    zoomInput.value = '1';
    preview.src = url;
    dialog.showModal();
    draw();
  });
}

frame.addEventListener('pointerdown', event => {
  if (!current) return;
  event.preventDefault();
  frame.setPointerCapture(event.pointerId);
  drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, offsetX: current.offsetX, offsetY: current.offsetY };
});
frame.addEventListener('pointermove', event => {
  if (!current || !drag || drag.pointerId !== event.pointerId) return;
  current.offsetX = drag.offsetX + event.clientX - drag.x;
  current.offsetY = drag.offsetY + event.clientY - drag.y;
  draw();
});
frame.addEventListener('pointerup', () => { drag = null; });
frame.addEventListener('pointercancel', () => { drag = null; });
zoomInput.addEventListener('input', () => { if (current) { current.zoom = Number(zoomInput.value); draw(); } });
for (const [button, direction] of [[zoomOut,-1],[zoomIn,1]]) button.addEventListener('click', () => {
  zoomInput.value = String(Math.max(Number(zoomInput.min), Math.min(Number(zoomInput.max), Number(zoomInput.value) + direction * 0.1)));
  zoomInput.dispatchEvent(new Event('input', {bubbles:true}));
});
ratioSelect.addEventListener('change', () => {
  if (!current) return;
  document.querySelector('#crop-custom').hidden = ratioSelect.value !== 'custom';
  current.zoom = 1; current.offsetX = 0; current.offsetY = 0; zoomInput.value = '1'; draw();
});
for (const input of [customWidth, customHeight]) input.addEventListener('input', draw);
window.addEventListener('resize', draw);
document.querySelector('#crop-close').addEventListener('click', () => finish(null));
document.querySelector('#crop-skip').addEventListener('click', () => finish(current?.source));
document.querySelector('#crop-apply').addEventListener('click', async event => {
  if (!current) return;
  const button = event.currentTarget;
  button.disabled = true;
  try { finish(await makeCroppedFile()); }
  catch (error) { document.querySelector('#crop-caption').textContent = error.message; }
  finally { button.disabled = false; }
});
dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
dialog.addEventListener('click', event => { if (event.target === dialog) finish(null); });
