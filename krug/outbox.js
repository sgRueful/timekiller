// Исходящие сообщения: queued → sending → (sent: запись исчезает) | failed → повтор | удаление.
// Сообщения с видео идут своей очередью (lane): большой ролик не задерживает переписку.
// Фото уходят по одному, их номера копятся в photoIds: повтор продолжает с места обрыва.
// clientId не меняется при повторах, поэтому сервер не создаст дубль, даже если ответ потерялся.
import { api, newId, upload } from './api.js?v=12';
import { sortByTaken } from './taken.js?v=12';
import { encode } from './encode.js?v=12';
import { isVideo, posterOf } from './video.js?v=12';

const PART = 8 * 1024 * 1024, MAX_FAILS = 6; // видео идёт частями: после обрыва повторяется только последняя
const pause = ms => new Promise(done => setTimeout(done, ms));
const passing = e => e.status === 0 || e.status === 408 || e.status === 429 || e.status >= 502 && e.status <= 504 || e.code === 'video_busy' || e.code === 'video_gap';

let encoding = Promise.resolve(); // encode работает по одному, а очередей две
async function prepare(file) {
  const photo = encoding.then(() => encode(file));
  encoding = photo.catch(() => {});
  try { return await photo; }
  catch { throw new Error(`Не удалось прочитать фото «${file.name}». Подойдут JPEG, PNG и WebP.`); }
}

export function createOutbox({ onChange, onProgress, onSent }) {
  const items = [];
  const running = new Set(); // очереди, которые сейчас отправляются

  async function run(lane) { // по одному: порядок сообщений в очереди сохраняется
    if (running.has(lane)) return;
    running.add(lane);
    for (let item; (item = items.find(i => i.state === 'queued' && i.lane === lane));) {
      item.state = 'sending'; onChange(item);
      try {
        if (!item.photoIds.length) item.files = await sortByTaken(item.files); // «Отправить» могли нажать до сортировки
        while (item.photoIds.length < item.files.length && !item.cancelled)
          await (isVideo(item.files[item.photoIds.length]) ? sendVideo(item) : sendPhoto(item));
        if (item.cancelled) continue;
        const message = await api('POST', '/api/messages',
          { clientId: item.clientId, text: item.text, replyTo: item.reply?.id, replyPhoto: item.reply?.chosen, photoIds: item.photoIds });
        drop(item);
        onSent(message);
      } catch (e) {
        if (item.cancelled) continue;
        if (e.code === 'photo_missing') item.photoIds = []; // сервер стёр загруженное больше суток назад
        item.state = 'failed'; item.error = e.message; item.offline = e.status === 0;
        onChange(item);
      }
    }
    running.delete(lane);
  }
  async function sendPhoto(item) {
    const done = item.photoIds.length;
    const photo = await prepare(item.files[done]);
    const form = new FormData();
    form.append('size', photo.size);
    form.append('full', photo.full, 'full.jpg');
    form.append('thumb', photo.thumb, 'thumb.jpg');
    const { id } = await upload('/api/photos', form, part => { item.progress = done + part; onProgress(item); });
    item.photoIds.push(id); item.progress = done + 1; onProgress(item);
  }
  /** Начали → части по порядку → принято целиком. Обрыв: ждём, спрашиваем у сервера, сколько дошло, и продолжаем оттуда. */
  async function sendVideo(item) {
    const done = item.photoIds.length, file = item.files[done], total = file.size;
    const show = bytes => { item.bytes = { sent: Math.min(bytes, total), total }; item.progress = done + item.bytes.sent / total; onProgress(item); };
    let lock = null, fails = 0, sent = null;
    show(0);
    try {
      if (!item.videoId) {
        const poster = await posterOf(file), form = new FormData();
        form.append('size', poster.size);
        form.append('length', total);
        form.append('thumb', poster.blob, 'thumb.jpg');
        ({ id: item.videoId } = await upload('/api/videos', form, () => {}));
        sent = 0;
      }
      const path = '/api/videos/' + item.videoId;
      while (sent !== total && !item.cancelled) {
        if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen').catch(() => null); // погасший экран остановит отправку
        try {
          sent ??= (await api('GET', path)).received;
          show(sent);
          if (sent === total) break;
          const from = sent, part = file.slice(from, from + PART, 'application/octet-stream');
          ({ received: sent } = await upload(`${path}?at=${from}`, part, share => show(from + share * part.size)));
          fails = 0;
        } catch (e) {
          if (e.code === 'video_missing') item.videoId = null;
          if (!passing(e) || ++fails > MAX_FAILS) throw e;
          sent = null;
          await pause(1000 * 2 ** fails);
        }
      }
      if (item.cancelled) return;
      item.photoIds.push(item.videoId); item.videoId = item.bytes = null; item.progress = done + 1; onProgress(item);
    } finally { lock?.release().catch(() => {}); }
  }
  function drop(item) { const i = items.indexOf(item); if (i >= 0) items.splice(i, 1); onChange(item); }
  function retry(item) { if (item.state !== 'failed') return; item.state = 'queued'; item.error = ''; onChange(item); run(item.lane); }
  function cancel(item) { item.cancelled = true; drop(item); } // часть, что уже в пути, дойдёт; брошенное сервер сотрёт сам

  return {
    items, retry, cancel, discard: drop,
    add(text, files, reply) {
      const item = { clientId: newId(), text, files, reply, photoIds: [], state: 'queued', progress: 0, error: '', lane: files.some(isVideo) ? 'video' : 'chat' };
      items.push(item); onChange(item); run(item.lane);
    },
    retryOffline() { items.filter(i => i.offline).forEach(retry); }
  };
}
