// Порядок фото по времени съёмки. Время берём из EXIF; если его нет (снимок экрана, фото из мессенджера) —
// из имени файла вида IMG_20261222_191130, затем из даты изменения файла.
const HEAD = 256 * 1024; // EXIF лежит в начале JPEG, весь файл не читаем
const cache = new WeakMap(); // File → Promise<время>

const toTime = parts => {
  const [y, mo, d, h, mi, s] = parts.map(Number);
  const time = new Date(y, mo - 1, d, h, mi, s).getTime();
  return y > 1990 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h < 24 && mi < 60 ? time : null; // камера без часов пишет нули
};

function exifTime(view) {
  if (view.getUint16(0) !== 0xFFD8) return null;
  for (let at = 2; at + 10 < view.byteLength; at += 2 + view.getUint16(at + 2)) {
    const marker = view.getUint16(at);
    if (marker < 0xFFC0 || marker === 0xFFDA) return null; // дальше идёт само изображение
    if (marker !== 0xFFE1 || view.getUint32(at + 4) !== 0x45786966) continue; // "Exif"
    const base = at + 10, little = view.getUint16(base) === 0x4949;
    const find = (dir, tag) => { // смещение значения тега
      for (let i = 0, n = view.getUint16(dir, little); i < n; i++)
        if (view.getUint16(dir + 2 + i * 12, little) === tag) return base + view.getUint32(dir + 10 + i * 12, little);
      return 0;
    };
    const exif = find(base + view.getUint32(base + 4, little), 0x8769);
    const value = exif && (find(exif, 0x9003) || find(exif, 0x9004)); // DateTimeOriginal, DateTimeDigitized
    if (!value) return null;
    const text = String.fromCharCode(...new Uint8Array(view.buffer, value, 19)); // "2026:12:22 19:11:30"
    const match = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text);
    return match && toTime(match.slice(1));
  }
  return null;
}
function nameTime(name) {
  const match = /(20\d\d)[-_.]?(\d\d)[-_.]?(\d\d)[-_. T]+(\d\d)[-_.]?(\d\d)[-_.]?(\d\d)/.exec(name);
  return match && toTime(match.slice(1));
}
async function readTime(file) {
  let time = null;
  try { time = exifTime(new DataView(await file.slice(0, HEAD).arrayBuffer())); }
  catch { /* повреждённый EXIF не мешает отправить фото */ }
  return time ?? nameTime(file.name) ?? file.lastModified;
}

/** Новый массив: от старых к новым. При равном времени — по имени, чтобы серия шла по порядку. */
export async function sortByTaken(files) {
  const keyed = await Promise.all(files.map(async file => {
    if (!cache.has(file)) cache.set(file, readTime(file));
    return { file, time: await cache.get(file) };
  }));
  return keyed.sort((a, b) => a.time - b.time || a.file.name.localeCompare(b.file.name, 'ru', { numeric: true })).map(k => k.file);
}
