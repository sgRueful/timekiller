// Видео перед отправкой: кадр для ленты и миниатюры. Сам ролик уходит как есть, без сжатия.
// Кадр: читается → готов | заглушка (этот браузер не умеет показывать такой формат; отправить всё равно можно).
const SIDE = 800, WAIT_MS = 10_000;
const cache = new WeakMap(); // File → Promise<{ canvas, blob, size }>

export const isVideo = file => file.type.startsWith('video/') || !file.type && /\.(mp4|m4v|mov|webm|mkv|3gp)$/i.test(file.name);

/** Подпись к вложениям: «3 фото», «Видео», «2 фото и 1 видео». */
export function mediaLabel(total, videos) {
  if (!videos) return total === 1 ? 'Фото' : `${total} фото`;
  if (videos === total) return total === 1 ? 'Видео' : `${total} видео`;
  return `${total - videos} фото и ${videos} видео`;
}

export function posterOf(file) {
  if (!cache.has(file)) cache.set(file, makePoster(file));
  return cache.get(file);
}

async function makePoster(file) {
  const url = URL.createObjectURL(file);
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
  const event = name => new Promise((resolve, reject) => {
    video.addEventListener(name, resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('video')), { once: true });
    setTimeout(() => reject(new Error('timeout')), WAIT_MS);
  });
  let drawn = false;
  try {
    const loaded = event('loadedmetadata');
    video.src = url;
    await loaded;
    video.play().catch(() => {}); // iPhone без этого не готовит кадр
    const seeked = event('seeked');
    video.currentTime = Math.min(.5, (video.duration || 0) / 2); // самый первый кадр часто чёрный
    await seeked;
    if (video.readyState < 2) await event('loadeddata');
    drawn = video.videoWidth > 0;
  } catch { /* заглушка ниже */ }
  const width = video.videoWidth || 1280, height = video.videoHeight || 720;
  const k = Math.min(1, SIDE / Math.max(width, height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#333'; g.fillRect(0, 0, canvas.width, canvas.height);
  if (drawn) g.drawImage(video, 0, 0, canvas.width, canvas.height);
  video.pause(); video.removeAttribute('src'); video.load();
  URL.revokeObjectURL(url);
  const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', .8));
  return { canvas, blob, size: `${width}x${height}` };
}
