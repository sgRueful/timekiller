// Готовит фото к отправке: полное и маленькое. Один файл работает и на странице, и в отдельном потоке (Worker).
// Поток нужен для скорости: на странице браузер откладывает сжатие до простоя, и при длинной ленте
// каждое фото ждало лишние 2 секунды. Старый браузер без OffscreenCanvas сжимает на странице.
const FULL = 2560, THUMB = 800;
const isWorker = typeof document === 'undefined';

// Перекодирование уменьшает файл и убирает метаданные, включая координаты съёмки.
async function shrink(bitmap, side, quality) {
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * k)), height = Math.max(1, Math.round(bitmap.height * k));
  const canvas = isWorker ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height });
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, width, height); // прозрачный PNG
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, width, height);
  const blob = isWorker ? await canvas.convertToBlob({ type: 'image/jpeg', quality }) : await new Promise(done => canvas.toBlob(done, 'image/jpeg', quality));
  if (!blob) throw new Error('encode');
  return { blob, size: `${width}x${height}` };
}
async function encodeHere(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const full = await shrink(bitmap, FULL, .88), thumb = await shrink(bitmap, THUMB, .8);
    return { full: full.blob, thumb: thumb.blob, size: full.size };
  } finally { bitmap.close(); }
}

// Поток: не запускался → работает | недоступен (тогда всегда сжимаем на странице).
let worker = null, broken = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined';
function encodeInWorker(file) {
  worker ??= new Worker(import.meta.url, { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = e => e.data ? resolve(e.data) : reject(new Error('encode'));
    worker.onerror = worker.onmessageerror = () => reject(new Error('worker'));
    worker.postMessage(file);
  });
}
/** Вызывать по одному: outbox отправляет фото по очереди. */
export async function encode(file) {
  if (!broken) {
    try { return await encodeInWorker(file); }
    catch { /* поток не справился: пробуем на странице, она и скажет, читается ли файл */ }
    const photo = await encodeHere(file);
    broken = true; worker?.terminate(); // на странице получилось — дело в потоке, больше его не зовём
    return photo;
  }
  return encodeHere(file);
}
if (isWorker) onmessage = async e => postMessage(await encodeHere(e.data).catch(() => null));
