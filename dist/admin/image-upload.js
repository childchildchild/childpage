// Normalize new still photos before upload; existing WebP/AVIF and animations stay intact.
function animatedPng(bytes) {
  const view = new DataView(bytes);
  for (let offset = 8; offset + 12 <= bytes.byteLength;) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...new Uint8Array(bytes, offset + 4, 4));
    if (type === 'acTL') return true;
    if (type === 'IDAT' || type === 'IEND') return false;
    offset += length + 12;
  }
  return false;
}

export async function prepareImageUpload(file) {
  if (!['image/jpeg', 'image/png'].includes(file.type)) return file;
  let bitmap;
  try {
    if (file.type === 'image/png' && animatedPng(await file.arrayBuffer())) return file;
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', file.type === 'image/png' ? 1 : .85));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    if (file.type === 'image/png') {
      // Browser encoders vary: accept PNG conversion only when every RGBA pixel matches.
      const original = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const decoded = await createImageBitmap(blob);
      try { context.clearRect(0, 0, canvas.width, canvas.height); context.drawImage(decoded, 0, 0); }
      finally { decoded.close(); }
      const encoded = context.getImageData(0, 0, canvas.width, canvas.height).data;
      if (original.some((value, index) => value !== encoded[index])) return file;
    }
    return new File([blob], file.name.replace(/\.(jpe?g|png)$/i, '') + '.webp', {type:'image/webp',lastModified:file.lastModified});
  } catch { return file; }
  finally { bitmap?.close(); }
}
