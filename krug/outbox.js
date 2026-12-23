// Исходящие сообщения: queued → sending → (sent: запись исчезает) | failed → повтор | удаление.
// Фото уходят по одному, их номера копятся в photoIds: повтор продолжает с места обрыва.
// clientId не меняется при повторах, поэтому сервер не создаст дубль, даже если ответ потерялся.
import { api, newId, upload } from './api.js?v=11';
import { sortByTaken } from './taken.js?v=11';
import { encode } from './encode.js?v=11';

async function prepare(file) {
  try { return await encode(file); }
  catch { throw new Error(`Не удалось прочитать фото «${file.name}». Подойдут JPEG, PNG и WebP.`); }
}

export function createOutbox({ onChange, onProgress, onSent }) {
  const items = [];
  let running = false;

  async function run() { // по одному: порядок сообщений сохраняется
    if (running) return;
    running = true;
    for (let item; (item = items.find(i => i.state === 'queued'));) {
      item.state = 'sending'; onChange(item);
      try {
        if (!item.photoIds.length) item.files = await sortByTaken(item.files); // «Отправить» могли нажать до сортировки
        while (item.photoIds.length < item.files.length) await sendPhoto(item);
        const message = await api('POST', '/api/messages',
          { clientId: item.clientId, text: item.text, replyTo: item.reply?.id, replyPhoto: item.reply?.chosen, photoIds: item.photoIds });
        drop(item);
        onSent(message);
      } catch (e) {
        if (e.code === 'photo_missing') item.photoIds = []; // сервер стёр загруженное больше суток назад
        item.state = 'failed'; item.error = e.message; item.offline = e.status === 0;
        onChange(item);
      }
    }
    running = false;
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
  function drop(item) { const i = items.indexOf(item); if (i >= 0) items.splice(i, 1); onChange(item); }
  function retry(item) { if (item.state !== 'failed') return; item.state = 'queued'; item.error = ''; onChange(item); run(); }

  return {
    items, retry, discard: drop,
    add(text, files, reply) {
      const item = { clientId: newId(), text, files, reply, photoIds: [], state: 'queued', progress: 0, error: '' };
      items.push(item); onChange(item); run();
    },
    retryOffline() { items.filter(i => i.offline).forEach(retry); }
  };
}
