// Просмотр фото на весь экран. Все касания обрабатываем сами: браузер иначе прокручивает и масштабирует страницу.
// Жест: idle → tap? (палец стоит) → swipe (листаем) | close (тянем строго вниз, на четверть экрана) | pan (двигаем увеличенное) | pinch (два пальца) → rest → idle.
// Видео: его кнопками управляет браузер, поэтому касания самого ролика не трогаем; листаем и закрываем по полям вокруг него.
// rest: после щипка один палец ещё на экране. Он только двигает увеличенное фото, не листает и не закрывает.
import { conn } from './conn.js?v=14';
const $ = id => document.getElementById(id);
const MAX_ZOOM = 5, TAP_ZOOM = 2.5, MOVE = 8, DOUBLE_TAP_MS = 280;

const dialog = $('viewer'), track = $('viewer-track');
let post = null, index = 0, onReply;
let zoom = { s: 1, x: 0, y: 0 };
const fingers = new Map(); // pointerId → { x, y }
let gesture = null, lastTap = null, tapTimer;

export const viewer = {
  get postId() { return post?.id ?? null; },
  open(opened, at, reply) {
    post = opened; index = at; onReply = reply;
    dialog.classList.remove('bare');
    if (!dialog.open) dialog.showModal();
    build();
    if (post.photos[index].video && !post.photos[index].processing) track.children[index].firstChild.play().catch(() => {}); // сами включаем только то, что нажали
  },
  close: () => dialog.close(),
  /** Сообщение обновилось: меняем только те видео, что стали готовы, остальное не трогаем — его могут смотреть. */
  update(m) {
    if (post?.id !== m.id) return;
    const old = post.photos;
    post = m;
    m.photos.forEach((p, i) => {
      if (!p.video || !old[i]?.processing || p.processing) return;
      track.children[i].replaceWith(slideOf(p, i));
      if (Math.abs(i - index) < 2) load(i);
    });
  },
  refresh() { if (post) build(); } // у фото сменился адрес
};

function build() {
  stopVideos();
  track.replaceChildren(...post.photos.map(slideOf));
  show();
}
function slideOf(p, i) {
  const slide = document.createElement('div'), img = document.createElement('img');
  slide.style.left = i * 100 + '%';
  if (p.video && !p.processing) { slide.append(videoNode(p, i, slide)); return slide; }
  img.alt = p.video ? 'Кадр из видео' : `Фото ${i + 1} из ${post.photos.length}`; img.draggable = false;
  slide.append(img);
  if (p.video) slide.append(Object.assign(document.createElement('p'), { textContent: 'Видео готовится, скоро его можно будет посмотреть.' }));
  return slide;
}
function videoNode(p, i, slide) {
  const video = Object.assign(document.createElement('video'), { controls: true, playsInline: true, preload: 'metadata', ariaLabel: `Видео ${i + 1} из ${post.photos.length}` });
  video.style.setProperty('--ratio', p.width / p.height);
  const fail = () => {
    if (!video.getAttribute('src') || slide.querySelector('p')) return;
    const note = document.createElement('p'), link = document.createElement('a');
    note.textContent = 'Видео не открылось: нет связи или это устройство не знает такой формат. ';
    Object.assign(link, { href: conn.video(p, true), target: '_blank', rel: 'noopener', textContent: 'Скачать' });
    note.append(link); slide.append(note);
  };
  video.onerror = fail;
  video.onloadedmetadata = () => { if (!video.videoWidth) fail(); }; // звук есть, а картинку браузер не понимает
  return video;
}
function stopVideos() { // без этого убранное видео продолжает скачиваться
  for (const video of track.querySelectorAll('video')) { video.pause(); video.removeAttribute('src'); video.load(); }
}
function show() {
  resetZoom();
  track.querySelectorAll('video').forEach(v => v.pause());
  if (post.photos[index].video) dialog.classList.remove('bare');
  for (const i of [index, index + 1, index - 1]) load(i); // соседние — заранее, чтобы листалось без ожидания
  $('counter').hidden = post.photos.length < 2;
  $('counter').textContent = `${index + 1} из ${post.photos.length}`;
  $('prev').disabled = index === 0;
  $('next').disabled = index === post.photos.length - 1;
  settle();
}
function load(i) {
  const slide = track.children[i], img = slide?.firstChild;
  if (!img || img.getAttribute('src')) return;
  if (post.photos[i].processing) { img.src = conn.photo(post.photos[i].id, 'thumb'); return; }
  if (post.photos[i].video) {
    img.poster = conn.photo(post.photos[i].id, 'thumb');
    if (i === index) img.src = conn.video(post.photos[i]); // соседнее видео заранее не качаем
    return;
  }
  slide.style.backgroundImage = `url("${conn.photo(post.photos[i].id, 'thumb')}")`; // пока грузится полное
  img.onload = () => { slide.style.backgroundImage = ''; };
  img.src = conn.photo(post.photos[i].id, 'full');
}
function step(delta) {
  if (!post?.photos[index + delta]) return settle(); // на первом и последнем фото останавливаемся
  index += delta;
  show();
}

function place(dx, dy, animate) {
  track.classList.toggle('animate', animate);
  track.style.transform = `translate(calc(${-index * 100}% + ${dx}px), ${dy}px)`;
  dialog.style.setProperty('--shade', 1 - .7 * Math.min(1, dy / closeDistance())); // фон светлеет: видно, когда отпускание закроет
}
const closeDistance = () => Math.max(140, track.clientHeight / 4); // быстрый рывок не считается: так закрывали случайно
const settle = () => place(0, 0, true);

function setZoom(s, x, y, animate = false) {
  const img = track.children[index].firstChild, w = track.clientWidth, h = track.clientHeight;
  const fit = Math.min(w / (img.naturalWidth || w), h / (img.naturalHeight || h));
  const limit = (size, box) => Math.max(0, (size * fit * s - box) / 2); // за край фото не уводим
  const lx = limit(img.naturalWidth || w, w), ly = limit(img.naturalHeight || h, h);
  zoom = { s, x: Math.min(lx, Math.max(-lx, x)), y: Math.min(ly, Math.max(-ly, y)) };
  img.classList.toggle('animate', animate);
  img.style.transform = s === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${s})`;
}
function resetZoom() {
  zoom = { s: 1, x: 0, y: 0 };
  for (const slide of track.children) slide.firstChild.style.transform = '';
}
const fromCenter = p => ({ x: p.x - track.clientWidth / 2, y: p.y - track.clientHeight / 2 });
/** Масштаб s, при котором точка снимка из-под from оказывается под to. */
function zoomAt(start, s, from, to, animate) {
  const a = fromCenter(from), b = fromCenter(to), k = s / start.s;
  setZoom(s, b.x - (a.x - start.x) * k, b.y - (a.y - start.y) * k, animate);
}

function begin(afterPinch = false) {
  const [a, b] = [...fingers.values()];
  if (b && post.photos[index].video) gesture = { mode: 'rest', x: a.x, y: a.y, time: performance.now(), zoom: { ...zoom } };
  else if (b) gesture = { mode: 'pinch', from: middle(a, b), distance: distance(a, b), zoom: { ...zoom } };
  else if (a) gesture = { mode: afterPinch ? 'rest' : 'tap', x: a.x, y: a.y, time: performance.now(), zoom: { ...zoom } };
  else gesture = null;
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 1;
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

track.addEventListener('pointerdown', e => {
  if (e.button || fingers.size === 2 || e.target.closest('video, a')) return;
  track.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (fingers.size === 2 && gesture?.mode !== 'pan') settle();
  begin();
});
track.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = gesture;
  if (g.mode === 'pinch') {
    const [a, b] = [...fingers.values()];
    zoomAt(g.zoom, Math.min(MAX_ZOOM, Math.max(1, g.zoom.s * distance(a, b) / g.distance)), g.from, middle(a, b));
    return;
  }
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  if (g.mode === 'tap') {
    if (Math.hypot(dx, dy) < MOVE) return;
    g.mode = zoom.s > 1 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'swipe' : dy > 2 * Math.abs(dx) ? 'close' : 'rest'; // наискосок и вверх — ничего
  }
  if (g.mode === 'pan' || g.mode === 'rest' && zoom.s > 1) setZoom(zoom.s, g.zoom.x + dx, g.zoom.y + dy);
  else if (g.mode === 'swipe') place(post.photos[index - Math.sign(dx)] ? dx : dx / 4, 0, false); // край «упирается»
  else if (g.mode === 'close') place(0, Math.max(0, dy), false);
});
track.addEventListener('pointerup', e => {
  if (!fingers.delete(e.pointerId)) return;
  const g = gesture, dx = e.clientX - g.x, dy = e.clientY - g.y, speed = 1 / Math.max(1, performance.now() - g.time);
  begin(g.mode === 'pinch' || g.mode === 'rest');
  if (g.mode === 'pinch') { if (zoom.s < 1.05) setZoom(1, 0, 0, true); }
  else if (g.mode === 'tap') tap({ x: e.clientX, y: e.clientY });
  else if (g.mode === 'swipe') { if (Math.abs(dx) > track.clientWidth * .25 || Math.abs(dx) * speed > .4) step(-Math.sign(dx)); else settle(); }
  else if (g.mode === 'close') { if (dy > closeDistance()) dialog.close(); else settle(); }
});
track.addEventListener('pointercancel', e => { if (fingers.delete(e.pointerId)) { begin(gesture.mode === 'pinch' || gesture.mode === 'rest'); settle(); } });

function tap(point) {
  if (post.photos[index].video) return;
  clearTimeout(tapTimer);
  if (lastTap && performance.now() - lastTap.time < DOUBLE_TAP_MS && distance(lastTap, point) < 40) {
    lastTap = null;
    if (zoom.s > 1) setZoom(1, 0, 0, true); else zoomAt(zoom, TAP_ZOOM, point, point, true);
    return;
  }
  lastTap = { ...point, time: performance.now() };
  tapTimer = setTimeout(() => dialog.classList.toggle('bare'), DOUBLE_TAP_MS); // вдруг это первое из двух нажатий
}

$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('viewer-close').onclick = () => dialog.close();
$('viewer-reply').onclick = () => { const p = post, photo = post.photos[index].id; dialog.close(); onReply(p, photo); };
dialog.addEventListener('keydown', e => { if (e.target.closest('video')) return; if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });
dialog.addEventListener('close', () => { clearTimeout(tapTimer); post = gesture = lastTap = null; fingers.clear(); stopVideos(); track.replaceChildren(); });
addEventListener('resize', () => { if (post) { resetZoom(); place(0, 0, false); } });
