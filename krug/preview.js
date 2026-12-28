// Миниатюры выбранных фото. Оригинал раскрывается один раз и сразу уменьшается: сотня полных снимков
// в <img> занимает гигабайты памяти и рисуется минутами.
// Миниатюра: ждёт → рисуется → готова | не читается. Готовая живёт, пока жив File, поэтому перерисовка списка бесплатна.
import { isVideo, posterOf } from './video.js?v=12';
const SIDE = 160, WORKERS = 3;
const cache = new WeakMap(); // File → canvas
const waiting = new Map();   // canvas → File
let busy = 0;

export function previewOf(file) {
  let canvas = cache.get(file);
  if (!canvas) {
    canvas = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE, role: 'img', ariaLabel: file.name });
    cache.set(file, canvas);
    waiting.set(canvas, file);
  }
  queueMicrotask(pump); // сначала миниатюры встанут на страницу
  return canvas;
}

function pump() {
  while (busy < WORKERS) {
    const canvas = next();
    if (!canvas) return;
    const file = waiting.get(canvas);
    waiting.delete(canvas); busy++;
    draw(canvas, file).catch(() => canvas.classList.add('broken')).finally(() => { busy--; pump(); });
  }
}
// Первыми — те, что сейчас на экране. Убранные из выбора не рисуем: вернутся — продолжим.
function next() {
  let first = null, box = null;
  for (const canvas of waiting.keys()) {
    if (!canvas.isConnected) continue;
    first ??= canvas;
    box ??= canvas.closest('ul').getBoundingClientRect();
    const r = canvas.getBoundingClientRect();
    if (r.bottom > box.top && r.top < box.bottom) return canvas;
  }
  return first;
}
async function draw(canvas, file) {
  const bitmap = isVideo(file) ? (await posterOf(file)).canvas : await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(bitmap.width, bitmap.height);
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'medium';
  g.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  bitmap.close?.();
}
