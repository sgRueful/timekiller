import { api } from './api.js?v=3';
import { conn, connect, findHome } from './conn.js?v=3';
import { needsInstall, showInstall } from './install.js?v=3';
import { startLive } from './live.js?v=3';
import { createOutbox } from './outbox.js?v=3';
import { sortByTaken } from './taken.js?v=3';
import { setupPeople } from './people.js?v=3';
import { startPush, stopPush } from './push.js?v=3';

const $ = id => document.getElementById(id);
const GRID_LIMIT = 9; // больше фото в ленте не показываем, остальные — в просмотре

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c != null && c !== false));
  return node;
}

// Экран: загрузка → приглашение | нет доступа | нет связи | приложение.
function gate({ title, text = '', form = false, askName = false, name = '', retry = null, paste = false }) {
  $('app').hidden = $('install').hidden = true; $('gate').hidden = false;
  $('gate-title').textContent = title; $('gate-text').textContent = text;
  $('link-form').hidden = !paste;
  $('gate-form').hidden = !form; $('gate-name-row').hidden = !askName;
  $('gate-name').value = name; $('gate-name').required = askName;
  $('gate-retry').hidden = !retry; $('gate-retry').onclick = retry;
}
function noAccess() {
  if (conn.mode !== 'local' && needsInstall()) return install(null);
  gate({ title: 'Круг', text: 'Это закрытый чат. Чтобы войти, введите код, который прислал владелец.', paste: true });
}
function install(token) {
  $('app').hidden = $('gate').hidden = true;
  showInstall({ code: asCode(token)?.replace(/^(.{4})(.{4})/, '$1-$2-'), onSkip: () => token ? boot() : noAccess() });
}

// Код: 10 символов; дефисы, строчные буквы и путаница O/0, I/L/1 прощаются (то же правило в Directory.cs).
function asCode(text) {
  const clean = (text ?? '').replace(/[^0-9a-z]/gi, '').toUpperCase();
  return clean.length === 10 ? clean.replaceAll('O', '0').replace(/[IL]/g, '1') : null;
}
$('link-form').onsubmit = async e => {
  e.preventDefault();
  const text = $('link-paste').value, fail = message => { $('link-error').textContent = message; };
  let hash = text.match(/#(\S*invite=[0-9a-z-]+)/i)?.[1];
  if (!hash) {
    const code = asCode(text);
    if (!code) return fail('В коде 10 букв и цифр. Проверьте, всё ли введено.');
    hash = 'invite=' + code;
    if (conn.mode !== 'local') {
      const button = e.submitter; button.disabled = true; fail('');
      try {
        const home = await findHome(code);
        if (!home) return fail('Такого кода нет или его срок истёк. Проверьте символы или попросите новый.');
        hash = `h=${home.replaceAll('-', '')}&${hash}`;
      } catch { return fail('Нет связи. Проверьте интернет и попробуйте ещё раз.'); }
      finally { button.disabled = false; }
    }
  }
  history.replaceState(null, '', '#' + hash);
  location.reload();
};

const INVITE_TEXT = {
  used: 'По этому коду уже вошли. Каждый код работает один раз, попросите новый.',
  expired: 'Срок действия кода истёк. Попросите новый.',
  revoked: 'Приглашение отозвано. Попросите новый код.',
  notFound: 'Код неверный. Проверьте, всё ли скопировано.'
};

const RETRY_MS = 15_000;
let retryTimer;
async function boot() {
  clearTimeout(retryTimer);
  const link = new URLSearchParams(location.hash.slice(1));
  await connect(link.get('h'));
  if (conn.mode === 'none') return noAccess();
  try {
    if (link.get('invite')) return await showInvite(link.get('invite'));
    if (!conn.hasLogin()) return noAccess();
    start(await api('GET', '/api/me'));
  } catch (e) { cannotOpen(e); }
}
function cannotOpen(e) {
  if (e.status === 401) return noAccess();
  let text = e.message;
  if (e.status === 0 && conn.mode === 'remote') {
    const seen = conn.seen && new Date(conn.seen).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    text = `Компьютер, где хранится «Круг», сейчас недоступен${seen ? `. Он был на связи ${seen}` : ''}. Попробуем снова сами.`;
  }
  gate({ title: 'Не получилось открыть чат', text, retry: boot });
  if (e.status === 0) retryTimer = setTimeout(boot, RETRY_MS);
}
const clearHash = () => history.replaceState(null, '', location.pathname);
async function showInvite(token) {
  const invite = await api('POST', '/api/invites/info', { token });
  if (invite.status !== 'active') {
    const me = await api('GET', '/api/me').catch(() => null);
    if (me) { clearHash(); return start(me); } // свою же старую ссылку открыли повторно
    return gate({ title: 'Войти не получится', text: INVITE_TEXT[invite.status], paste: true });
  }
  if (conn.mode === 'remote' && needsInstall()) return install(token);
  gate({
    title: invite.isLogin ? `С возвращением${invite.name ? ', ' + invite.name : ''}` : 'Вас пригласили в «Круг»',
    text: invite.isLogin ? 'Этот код откроет вход на этом устройстве.' : 'Фото и разговоры только для своих. Имя увидят остальные участники.',
    form: true, askName: !invite.isLogin, name: invite.name
  });
  $('gate-form').onsubmit = async e => {
    e.preventDefault();
    const button = e.submitter; button.disabled = true; $('gate-error').textContent = '';
    try {
      const device = await api('POST', '/api/invites/accept', { token, name: $('gate-name').value, device: conn.mode === 'remote' });
      if (device) conn.login(device);
      clearHash();
      start(await api('GET', '/api/me'));
    } catch (error) { $('gate-error').textContent = error.message; }
    finally { button.disabled = false; }
  };
}
addEventListener('hashchange', () => { if (location.hash.includes('invite=')) location.reload(); });

// ---------- Чат ----------
let me, hasMore = false, unread = 0, stopLive, wantedPost = null;
const messages = new Map(); // id → сообщение ленты
const scroll = $('scroll');
const time = ms => new Date(ms).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
const day = ms => new Date(ms).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const atBottom = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 120;
const toBottom = () => { scroll.scrollTop = scroll.scrollHeight; $('to-bottom').hidden = true; };

async function start(user) {
  me = user;
  let page;
  try {
    [page] = await Promise.all([api('GET', '/api/messages'),
      api('GET', '/api/authors').then(list => list.forEach(a => authors.set(a.id, a.name)), () => {})]); // без списка имён чат тоже работает
  } catch (e) { return cannotOpen(e); }
  // Игры живут на сайте: страница, открытая с компьютера с данными, ведёт туда же.
  const games = conn.mode === 'local' ? me.linkBase && new URL('../', me.linkBase.split('#')[0]).href : '../';
  $('to-games').hidden = !games;
  if (games) $('to-games').href = games;
  $('gate').hidden = $('install').hidden = true; $('app').hidden = false; $('people-open').hidden = !me.isOwner;
  showPage(page);
  stopLive = startLive({
    after: page.seq, onEvent: receive,
    onState: s => {
      $('connection').textContent = { connecting: 'Подключение…', reconnecting: 'Нет связи, переподключаемся…' }[s] ?? '';
      if (s === 'online') outbox.retryOffline();
    },
    onDenied: () => { closeDialogs(); stopPush(); conn.logout(); noAccess(); },
    onMoved: () => { rendered.clear(); renderFeed(); if (viewer.post) renderViewer(); } // у фото сменился адрес
  });
  startPush();
  const post = new URLSearchParams(location.hash.slice(1)).get('post');
  if (post) { clearHash(); wantedPost = Number(post); }
  if (wantedPost) openPost(wantedPost);
}
// Нажали на уведомление: страница могла быть закрыта (номер в адресе) или уже открыта (сообщение от sw.js).
async function openPost(id) {
  wantedPost = null;
  try {
    const post = messages.get(id) ?? await api('GET', '/api/messages/' + id);
    $('people').close();
    openViewer(post);
  } catch (e) { alert(e.message); }
}
navigator.serviceWorker?.addEventListener('message', e => {
  if (!e.data?.post) return;
  if (me) openPost(e.data.post); else wantedPost = e.data.post;
});
function showPage(page) {
  messages.clear();
  page.items.forEach(m => messages.set(m.id, m));
  hasMore = page.hasMore;
  newest = Math.max(newest, ...messages.keys());
  renderFeed(); toBottom();
}

// ---------- Отбор по участнику: все (null) ⇄ один. Отбирает сервер, поэтому видна вся история ----------
let filter = null, loading = null; // loading — { id, events }: ждём страницу, обновления копим
let newest = 0, fresh = false;     // fresh — пока смотрим одного, написал кто-то другой
const authors = new Map();         // id → имя
const matches = m => filter === null || m.authorId === filter;

async function setFilter(id) {
  if (id === (loading ? loading.id : filter)) return;
  const mine = loading = { id, events: [] };
  renderAuthors();
  try {
    const page = await api('GET', '/api/messages' + (id === null ? '' : '?author=' + id));
    if (loading !== mine) return; // успели нажать другое имя
    filter = id; loading = null;
    if (id === null) fresh = false;
    $('to-bottom').hidden = true;
    showPage(page);
    mine.events.forEach(receive);
  } catch (e) {
    if (loading !== mine) return;
    loading = null;
    mine.events.forEach(receive);
    renderAuthors();
    alert(e.message);
  }
}
function renderAuthors() {
  const current = loading ? loading.id : filter;
  const chip = (id, name) => el('button', { textContent: name, className: id === null && fresh ? 'fresh' : '', ariaPressed: String(id === current),
    ariaLabel: id === null && fresh ? 'Все, есть новое' : name, onclick: () => setFilter(id) });
  const others = [...authors].filter(([id]) => id !== me.id);
  $('authors').hidden = !others.length || authors.size < 2 && current === null; // выбирать не из кого
  const left = $('authors').scrollLeft, focused = [...$('authors').children].indexOf(document.activeElement);
  $('authors').replaceChildren(chip(null, 'Все'), ...others.map(([id, name]) => chip(id, name)), ...(authors.has(me.id) ? [chip(me.id, 'Мои')] : []));
  $('authors').scrollLeft = left;
  $('authors').children[focused]?.focus();
}
const closeDialogs = () => { $('viewer').close(); $('people').close(); };

function receive(m) {
  if (m.parentId) return receiveComment(m);
  if (loading) { loading.events.push(m); return; }
  if (viewer.post?.id === m.id) { if (m.deleted) $('viewer').close(); else viewer.post = m; }
  const isNew = m.id > newest && !m.deleted;
  if (isNew) { newest = m.id; authors.set(m.authorId, m.author); countUnread(m); }
  if (!matches(m)) {
    if (isNew && m.authorId !== me.id) fresh = true;
    return renderAuthors();
  }
  const known = messages.has(m.id);
  if (!known && (m.deleted || (hasMore && m.id < Math.min(...messages.keys())))) return; // старое, ещё не загружено
  const stick = atBottom() || m.authorId === me.id;
  if (m.deleted) messages.delete(m.id); else messages.set(m.id, m);
  renderFeed();
  if (known || m.deleted) return;
  if (stick) toBottom(); else $('to-bottom').hidden = false;
}
function countUnread(m) {
  if (!document.hidden || m.authorId === me.id) return;
  document.title = `(${++unread}) Круг`;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { unread = 0; document.title = 'Круг'; } });

const rendered = new Map(); // id → { source, node }: перерисовываем только изменившееся
function renderFeed() {
  const nodes = [];
  let last = '';
  for (const m of [...messages.values()].sort((a, b) => a.id - b.id)) {
    const d = day(m.createdAt);
    if (d !== last) nodes.push(el('li', { className: 'day', textContent: last = d }));
    if (rendered.get(m.id)?.source !== m) rendered.set(m.id, { source: m, node: messageNode(m) });
    nodes.push(rendered.get(m.id).node);
  }
  $('feed').replaceChildren(...nodes);
  renderAuthors();
  $('older').hidden = !hasMore;
  $('empty').hidden = messages.size > 0 || outbox.items.length > 0;
}
function messageNode(m) {
  const mine = m.authorId === me.id;
  const comments = el('button', { textContent: m.commentCount ? `Комментарии: ${m.commentCount}` : 'Комментировать', onclick: () => openViewer(m) });
  return el('li', { className: `msg ${mine ? 'mine' : ''} ${m.photos.length ? 'has-photos' : ''}` },
    !mine && el('button', { className: 'author', title: `Показать только: ${m.author}`, textContent: m.author, onclick: () => setFilter(m.authorId) }),
    m.photos.length > 0 && photoGrid(m),
    m.text && el('div', { className: 'text', textContent: m.text }),
    el('div', { className: 'meta' }, comments, deleteButton(m), el('time', { textContent: time(m.createdAt) })));
}
function photoGrid(m) {
  const hidden = m.photos.length > GRID_LIMIT + 1 ? m.photos.length - GRID_LIMIT : 0; // «+1» не прячем: место то же
  const shown = hidden ? m.photos.slice(0, GRID_LIMIT) : m.photos;
  const grid = el('div', { className: hidden ? 'photos many' : 'photos' }, ...shown.map((p, i) => {
    const more = hidden > 0 && i === GRID_LIMIT - 1;
    return el('button', {
      ariaLabel: more ? `Ещё ${hidden} фото` : `Открыть фото ${i + 1} из ${m.photos.length}`, onclick: () => openViewer(m, i)
    }, el('img', { src: conn.photo(p.id, 'thumb'), loading: 'lazy', alt: '' }), more && el('b', { textContent: `+${hidden}` }));
  }));
  grid.style.setProperty('--ratio', `${m.photos[0].width} / ${m.photos[0].height}`);
  return grid;
}
function deleteButton(m) {
  if (m.authorId !== me.id && !me.isOwner) return null;
  return el('button', { textContent: 'Удалить', onclick: async e => {
    const what = m.parentId ? 'комментарий' : m.photos.length ? 'публикацию с фото и комментариями' : 'сообщение';
    if (!confirm(`Удалить ${what}? Восстановить не получится.`)) return;
    e.target.disabled = true;
    try { await api('DELETE', '/api/messages/' + m.id); } // исчезнет, когда придёт событие
    catch (error) { e.target.disabled = false; alert(error.message); }
  } });
}

$('older').onclick = async e => {
  e.target.disabled = true;
  const from = filter;
  try {
    const page = await api('GET', `/api/messages?before=${Math.min(...messages.keys())}${from === null ? '' : '&author=' + from}`);
    if (loading || filter !== from) return; // за это время выбрали другого участника
    const fromEnd = scroll.scrollHeight - scroll.scrollTop;
    page.items.forEach(m => messages.set(m.id, m));
    hasMore = page.hasMore;
    renderFeed();
    scroll.scrollTop = scroll.scrollHeight - fromEnd; // читаемое место не прыгает
  } catch (error) { alert(error.message); }
  finally { e.target.disabled = false; }
};
$('to-bottom').onclick = toBottom;
let stuck = true; // лента прижата к низу: держим её там, когда меняется высота (плашка, клавиатура, поле ввода)
scroll.addEventListener('scroll', () => { if (stuck = atBottom()) $('to-bottom').hidden = true; });
new ResizeObserver(() => { if (stuck) toBottom(); }).observe(scroll);

// ---------- Отправка ----------
const outbox = createOutbox({
  onChange: item => item.parentId ? renderComments() : renderOutbox(),
  onSent: receive
});
function outgoingNode(item) {
  const total = item.files.length;
  const label = {
    queued: 'Ждёт отправки…', failed: item.error,
    sending: total ? `Отправляем фото: ${Math.min(item.photoIds.length + 1, total)} из ${total}` : 'Отправляем…'
  }[item.state];
  return el('li', { className: 'msg mine' },
    total > 0 && el('div', { textContent: `Фото: ${total}` }),
    item.text && el('div', { className: 'text', textContent: item.text }),
    item.state === 'sending' && total > 0 && el('progress', { max: total, value: item.progress }),
    el('div', { className: item.state === 'failed' ? 'error' : 'meta', textContent: label }),
    item.state === 'failed' && el('div', { className: 'meta' },
      el('button', { textContent: 'Повторить', onclick: () => outbox.retry(item) }),
      !item.parentId && el('button', { textContent: 'Изменить', onclick: () => editFailed(item) }),
      el('button', { textContent: 'Убрать', onclick: () => outbox.discard(item) })));
}
function editFailed(item) { // вернуть в поле ввода, не теряя уже набранного
  outbox.discard(item);
  $('text').value = [item.text, $('text').value].filter(Boolean).join('\n');
  pick(item.files);
  $('text').dispatchEvent(new Event('input'));
  $('text').focus();
}
function renderOutbox() {
  const stick = atBottom();
  $('outbox').replaceChildren(...outbox.items.filter(i => !i.parentId).map(outgoingNode));
  $('empty').hidden = messages.size > 0 || outbox.items.length > 0;
  if (stick) toBottom();
}
addEventListener('beforeunload', e => { if (outbox.items.length) e.preventDefault(); });

let picked = [];
function renderPicked() {
  $('picked').querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
  $('picked').hidden = $('picked-bar').hidden = !picked.length;
  $('picked-count').textContent = `Выбрано фото: ${picked.length} из ${me.maxPhotos}`;
  $('picked').replaceChildren(...picked.map(file => el('li', {},
    el('img', { loading: 'lazy', decoding: 'async', src: URL.createObjectURL(file), alt: file.name }),
    el('button', { type: 'button', textContent: '×', ariaLabel: `Убрать ${file.name}`, onclick: () => { pick([], picked.filter(f => f !== file)); } }))));
}
async function pick(files, base = picked) {
  const images = [...files].filter(f => f.type.startsWith('image/'));
  if (base.length + images.length > me.maxPhotos) alert(`За один раз можно отправить не больше ${me.maxPhotos} фото. Лишние не добавлены.`);
  picked = [...base, ...images].slice(0, me.maxPhotos);
  renderPicked();
  const current = picked, sorted = await sortByTaken(current);
  if (picked === current) { picked = sorted; renderPicked(); } // за это время выбор могли изменить или отправить
}
$('picked-clear').onclick = () => { picked = []; renderPicked(); };
$('files').onchange = e => { pick(e.target.files); e.target.value = ''; };
$('text').addEventListener('paste', e => { if (e.clipboardData.files.length) { e.preventDefault(); pick(e.clipboardData.files); } });
$('app').addEventListener('dragover', e => e.preventDefault());
$('app').addEventListener('drop', e => { e.preventDefault(); pick(e.dataTransfer.files); });

function setupInput(form, input, send) {
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px'; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', e => { // на телефоне Enter — новая строка
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', e => { e.preventDefault(); if (send(input.value.trim())) { input.value = ''; grow(); } });
}
setupInput($('composer'), $('text'), text => {
  if (!text && !picked.length) return false;
  outbox.add(text, picked);
  const shown = loading ? loading.id : filter;
  if (shown !== null && shown !== me.id) setFilter(null); // иначе своё сообщение исчезнет из вида после отправки
  picked = []; renderPicked(); toBottom();
  return true;
});

// ---------- Просмотр и комментарии: closed → loading → ready | failed ----------
const viewer = { post: null, index: 0, state: 'closed', comments: new Map() };

async function openViewer(opened, index = 0) {
  Object.assign(viewer, { post: opened, index, state: 'loading', comments: new Map() });
  $('comment').value = '';
  renderViewer(); renderComments();
  if (!$('viewer').open) $('viewer').showModal();
  const { post } = viewer;
  try {
    const page = await api('GET', `/api/messages/${post.id}/comments`);
    if (viewer.post?.id !== post.id) return; // уже открыли другое
    page.items.forEach(c => viewer.comments.set(c.id, c));
    viewer.state = 'ready';
  } catch { if (viewer.post?.id === post.id) viewer.state = 'failed'; }
  renderComments(true);
}
function renderViewer() {
  const { post, index } = viewer, many = post.photos.length > 1;
  $('viewer').classList.toggle('no-photos', !post.photos.length);
  $('viewer-author').textContent = `${post.author}, ${day(post.createdAt)}`;
  $('viewer-text').textContent = post.text;
  if (post.photos.length) $('viewer-img').src = conn.photo(post.photos[index].id, 'full'); else $('viewer-img').removeAttribute('src');
  const focused = document.activeElement;
  $('prev').hidden = index === 0;
  $('next').hidden = index >= post.photos.length - 1;
  $('counter').hidden = !many;
  if (focused.hidden) $(focused.id === 'next' ? 'prev' : 'next').focus(); // иначе клавиши ← → перестанут работать
  $('counter').textContent = `${index + 1} из ${post.photos.length}`;
}
function step(delta) {
  const index = viewer.index + delta;
  if (!viewer.post?.photos[index]) return; // на первом и последнем фото останавливаемся
  viewer.index = index;
  renderViewer();
}
function receiveComment(c) {
  countUnread(c);
  if (viewer.post?.id !== c.parentId) return;
  if (c.deleted) viewer.comments.delete(c.id); else viewer.comments.set(c.id, c);
  renderComments(!c.deleted);
}
function renderComments(scrollDown = false) {
  if (!viewer.post) return;
  const waiting = outbox.items.filter(i => i.parentId === viewer.post.id);
  $('comments').replaceChildren(
    ...[...viewer.comments.values()].sort((a, b) => a.id - b.id).map(c => el('li', { className: 'msg' },
      el('div', { className: 'author', textContent: c.author }), el('div', { className: 'text', textContent: c.text }),
      el('div', { className: 'meta' }, deleteButton(c), el('time', { textContent: time(c.createdAt) })))),
    ...waiting.map(outgoingNode));
  $('comments-hint').textContent = viewer.state === 'loading' ? 'Загружаем комментарии…'
    : viewer.state === 'failed' ? 'Комментарии не загрузились. Закройте и откройте ещё раз.'
    : viewer.comments.size + waiting.length ? '' : 'Комментариев пока нет.';
  if (scrollDown || waiting.length) $('comments').scrollTop = $('comments').scrollHeight;
}
setupInput($('comment-form'), $('comment'), text => { if (!text) return false; outbox.add(text, [], viewer.post.id); return true; });
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('viewer-close').onclick = () => $('viewer').close();
$('viewer').addEventListener('close', () => { viewer.post = null; viewer.state = 'closed'; });
$('viewer').addEventListener('keydown', e => {
  if (e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1);
});

$('logout').onclick = async () => {
  if (!confirm('Выйти на этом устройстве? Чтобы вернуться, понадобится новая ссылка от владельца.')) return;
  try { await api('POST', '/api/logout'); stopLive?.(); await stopPush(); conn.logout(); location.reload(); } catch (e) { alert(e.message); }
};
setupPeople(el, () => me.linkBase ?? `${location.origin}/krug/#invite=`);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
boot();
