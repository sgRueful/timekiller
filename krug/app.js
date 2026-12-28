import { api } from './api.js?v=14';
import { conn, connect, findHome } from './conn.js?v=14';
import { needsInstall, showInstall } from './install.js?v=14';
import { startLive } from './live.js?v=14';
import { createOutbox } from './outbox.js?v=14';
import { sortByTaken } from './taken.js?v=14';
import { previewOf } from './preview.js?v=14';
import { setupPeople } from './people.js?v=14';
import { startPush, stopPush } from './push.js?v=14';
import { viewer } from './viewer.js?v=14';
import { call, canCall, openCall, receiveCall, setupContacts, startCalls, stopCalls } from './call.js?v=14';
import { isVideo, mediaLabel } from './video.js?v=14';

const $ = id => document.getElementById(id);
const GRID_LIMIT = 15; // больше фото в ленте не показываем, остальные — в просмотре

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
  $('files').accept = me.videos ? 'image/*,video/*' : 'image/*'; // программа на компьютере может быть старой
  $('attach').title = me.videos ? 'Добавить фото или видео' : 'Добавить фото';
  $('attach').firstElementChild.textContent = me.videos ? 'Медиа' : 'Фото';
  startCalls(me, loadCalls); loadCalls();
  showPage(page);
  stopLive = startLive({
    after: page.seq, onEvent: receive, onCall: receiveCall,
    onState: s => {
      $('connection').textContent = { connecting: 'Подключение…', reconnecting: 'Нет связи, переподключаемся…' }[s] ?? '';
      if (s === 'online') outbox.retryOffline();
    },
    onDenied: () => { closeDialogs(); stopCalls(); stopPush(); conn.logout(); noAccess(); },
    onMoved: () => { rendered.clear(); renderFeed(); viewer.refresh(); } // у фото сменился адрес
  });
  startPush();
  const link = new URLSearchParams(location.hash.slice(1)), post = link.get('post');
  if (link.get('call')) { clearHash(); openCall(link.get('call'), link.get('do')); }
  if (post) { clearHash(); wantedPost = Number(post); }
  if (wantedPost) goTo(wantedPost);
}
// Нажали на уведомление: страница могла быть закрыта (номер в адресе) или уже открыта (сообщение от sw.js).
// Сюда же ведёт нажатие на цитату. Если сообщение старое, догружаем ленту до него.
async function goTo(id) {
  wantedPost = null;
  closeDialogs();
  try {
    if (!messages.has(id)) {
      const target = await api('GET', '/api/messages/' + id); // удалено — скажет сервер
      if (!matches(target) || loading) await setFilter(null);
      const shown = filter;
      while (filter === shown && !loading && !messages.has(id) && hasMore && id < Math.min(...messages.keys())) await loadOlder(100);
    }
    const node = rendered.get(id)?.node;
    if (!node?.isConnected) return;
    stuck = false; // иначе лента вернётся вниз
    node.scrollIntoView({ block: 'center' });
    node.classList.remove('found'); void node.offsetWidth; node.classList.add('found');
  } catch (e) { alert(e.message); }
}
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.call) return openCall(e.data.call, e.data.action);
  if (!e.data?.post) return;
  if (me) goTo(e.data.post); else wantedPost = e.data.post;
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
  if (id === (loading ? loading.id : filter)) return loading?.done;
  const mine = loading = { id, events: [] };
  mine.done = loadFilter(mine);
  renderAuthors();
  return mine.done;
}
async function loadFilter(mine) {
  const { id } = mine;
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
  if (loading) { loading.events.push(m); return; }
  if (m.deleted) forget(m.id); else updateQuotes(m);
  const isNew = m.id > newest && !m.deleted;
  if (isNew) { newest = m.id; authors.set(m.authorId, m.author); countUnread(m); }
  if (!matches(m)) {
    if (isNew && m.authorId !== me.id) fresh = true;
    return m.deleted || m.edited ? renderFeed() : renderAuthors(); // цитаты этого сообщения могут быть на экране
  }
  const known = messages.has(m.id);
  if (!known && (m.deleted || (hasMore && m.id < Math.min(...messages.keys())))) return; // старое, ещё не загружено
  const bottom = atBottom();
  if (m.deleted) messages.delete(m.id); else { messages.set(m.id, m); viewer.update(m); }
  renderFeed();
  if (known || m.deleted) { if (bottom) toBottom(); return; } // после правки высота могла измениться
  if (bottom || m.authorId === me.id) toBottom(); else $('to-bottom').hidden = false;
}
function forget(id) { // сообщение удалено: закрыть его фото, снять начатые правку и ответ, поправить цитаты
  expanded.delete(id);
  if (viewer.postId === id) viewer.close();
  if (editing?.post.id === id) {
    const lost = editChanged();
    endEdit();
    if (lost) setTimeout(() => alert('Сообщение удалено, правка не сохранена.')); // сначала лента обновится
  }
  if (editing?.draft.reply?.id === id) editing.draft.reply = null;
  if (reply?.id === id) setReply(null);
  for (const m of messages.values())
    if (m.reply?.id === id) messages.set(m.id, { ...m, reply: { ...m.reply, deleted: true, text: '', photoId: null, photoCount: 0, videoCount: 0 } });
}
function updateQuotes(m) { // подпись изменили: цитаты в ответах и над полем ввода
  for (const r of messages.values())
    if (r.reply?.id === m.id && r.reply.text !== m.text) messages.set(r.id, { ...r, reply: { ...r.reply, text: m.text } });
  if (editing?.draft.reply?.id === m.id) editing.draft.reply.text = m.text;
  if (reply?.id === m.id) { reply.text = m.text; renderReply(); }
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
  const newDay = at => { const d = day(at); if (d !== last) nodes.push(el('li', { className: 'day', textContent: last = d })); };
  const list = [...messages.values()].sort((a, b) => a.id - b.id);
  const between = calls.filter(c => (filter === null || filter === peerOf(c).id) && (!hasMore || c.createdAt >= list[0]?.createdAt));
  const callsBefore = at => { while (between[0]?.createdAt < at) { newDay(between[0].createdAt); nodes.push(callNode(between.shift())); } };
  for (const m of list) {
    callsBefore(m.createdAt);
    newDay(m.createdAt);
    if (rendered.get(m.id)?.source !== m) rendered.set(m.id, { source: m, node: messageNode(m) });
    nodes.push(rendered.get(m.id).node);
  }
  callsBefore(Infinity);
  $('feed').replaceChildren(...nodes);
  renderAuthors();
  $('older').hidden = !hasMore;
  $('empty').hidden = messages.size + calls.length > 0 || outbox.items.length > 0;
}
// Прошедшие звонки: их видят только двое, поэтому это не сообщения, а строки между ними.
let calls = [];
const peerOf = c => c.caller.id === me.id ? c.callee : c.caller;
async function loadCalls() {
  if (!me.calls) return; // программа на компьютере может быть старой
  try { calls = await api('GET', '/api/calls'); } catch { return; } // появятся после следующего звонка или входа
  const bottom = atBottom();
  renderFeed();
  if (bottom) toBottom();
}
function callNode(c) {
  const out = c.caller.id === me.id, missed = !out && (c.end === 'missed' || c.end === 'cancelled'), s = c.seconds;
  const what = s !== null ? `звонок, ${s < 60 ? `${s} с` : s < 3600 ? `${Math.round(s / 60)} мин` : `${Math.floor(s / 3600)} ч ${Math.floor(s % 3600 / 60)} мин`}`
    : missed ? 'пропущенный звонок' : c.end === 'declined' ? out ? 'звонок отклонён' : 'вы отклонили звонок' : c.end === 'cancelled' ? 'вы отменили звонок' : 'не отвечает';
  const text = `${peerOf(c).name}: ${what}, ${time(c.createdAt)}`;
  return el('li', { className: `call-note ${missed ? 'missed' : ''}` }, el('button', { textContent: text, title: 'Позвонить', disabled: !canCall(),
    onclick: () => { if (confirm(`Позвонить: ${peerOf(c).name}?`)) call(peerOf(c)); } }));
}
function messageNode(m) {
  const mine = m.authorId === me.id;
  return el('li', { className: `msg ${mine ? 'mine' : ''} ${m.photos.length ? 'has-photos' : ''}` },
    !mine && el('button', { className: 'author', title: `Показать только: ${m.author}`, textContent: m.author, onclick: () => setFilter(m.authorId) }),
    m.reply && quoteNode(m.reply, () => goTo(m.reply.id)),
    m.photos.length > 0 && photoGrid(m),
    m.photos.length > GRID_LIMIT && expandButton(m),
    m.text && el('div', { className: 'text', textContent: m.text }),
    el('div', { className: 'meta' }, el('button', { textContent: 'Ответить', onclick: () => setReply(m) }), editButton(m), deleteButton(m),
      el('time', { textContent: (m.edited ? 'изменено ' : '') + time(m.createdAt) })));
}
/** Цитата: в сообщении — кнопка к исходному, над полем ввода — просто текст. */
function quoteNode(r, onclick) {
  const text = r.deleted ? 'Сообщение удалено' : r.text || mediaLabel(r.photoCount, r.videoCount);
  return el(onclick ? 'button' : 'div', { className: 'quote', ...(onclick && { onclick, disabled: r.deleted }) },
    r.photoId && el('img', { src: conn.photo(r.photoId, 'thumb'), alt: '' }),
    el('span', {}, !r.deleted && el('b', { textContent: r.author }), el('i', { textContent: text })));
}
const videosIn = m => m.photos.filter(p => p.video).length;
const expanded = new Set(); // id сообщений, у которых показаны все фото; остальные свёрнуты до GRID_LIMIT
function expandButton(m) {
  const open = expanded.has(m.id);
  return el('button', { className: 'expand', ariaExpanded: String(open), textContent: open ? 'Скрыть' : videosIn(m) ? `Показать все: ${mediaLabel(m.photos.length, videosIn(m))}` : `Показать все ${m.photos.length} фото`, onclick: e => {
    if (open) expanded.delete(m.id); else expanded.add(m.id);
    // Развернули — на месте остаются плитки, свернули — сама кнопка: лента под пальцем не прыгает.
    const mark = node => node.querySelector(open ? '.expand' : '.photos').getBoundingClientRect().top;
    const before = mark(e.target.closest('.msg'));
    rendered.delete(m.id); renderFeed();
    const { node } = rendered.get(m.id);
    node.querySelector('.expand').focus({ preventScroll: true });
    scroll.scrollTop += mark(node) - before;
  } });
}
function photoGrid(m) {
  const all = expanded.has(m.id), hidden = all ? 0 : Math.max(0, m.photos.length - GRID_LIMIT);
  const shown = hidden ? m.photos.slice(0, GRID_LIMIT) : m.photos;
  const grid = el('div', { className: m.photos.length > 10 ? `photos many ${all ? 'all' : ''}` : 'photos' }, ...shown.map((p, i) => {
    const more = hidden > 0 && i === GRID_LIMIT - 1;
    return el('button', {
      ariaLabel: more ? `Ещё ${hidden}` : `Открыть ${p.video ? 'видео' : 'фото'} ${i + 1} из ${m.photos.length}${p.processing ? ', готовится' : ''}`, onclick: () => openViewer(m, i)
    }, el('img', { src: conn.photo(p.id, 'thumb'), loading: 'lazy', alt: '' }), p.video && !more && (p.processing ? el('span', { className: 'wait', textContent: 'Готовится' }) : el('i', { className: 'play' })), more && el('b', { textContent: `+${hidden}` }));
  }));
  grid.style.setProperty('--ratio', `${m.photos[0].width} / ${m.photos[0].height}`);
  return grid;
}
function editButton(m) {
  if (m.authorId !== me.id || m.edited === undefined) return null; // undefined — программа на компьютере ещё старая
  return el('button', { textContent: 'Изменить', onclick: () => startEdit(m) });
}
function deleteButton(m) {
  if (m.authorId !== me.id && !me.isOwner) return null;
  return el('button', { textContent: 'Удалить', onclick: async e => {
    const what = !m.photos.length ? 'сообщение' : videosIn(m) ? 'сообщение вместе с видео' : 'сообщение вместе с фото';
    if (!confirm(`Удалить ${what}? Восстановить не получится.`)) return;
    e.target.disabled = true;
    try { await api('DELETE', '/api/messages/' + m.id); } // исчезнет, когда придёт событие
    catch (error) { e.target.disabled = false; alert(error.message); }
  } });
}

$('older').onclick = async e => {
  e.target.disabled = true;
  try { await loadOlder(40); } catch (error) { alert(error.message); }
  finally { e.target.disabled = false; }
};
async function loadOlder(limit) {
  const from = filter;
  const page = await api('GET', `/api/messages?limit=${limit}&before=${Math.min(...messages.keys())}${from === null ? '' : '&author=' + from}`);
  if (loading || filter !== from) return; // за это время выбрали другого участника
  const fromEnd = scroll.scrollHeight - scroll.scrollTop;
  page.items.forEach(m => messages.set(m.id, m));
  hasMore = page.hasMore;
  renderFeed();
  scroll.scrollTop = scroll.scrollHeight - fromEnd; // читаемое место не прыгает
}
$('to-bottom').onclick = toBottom;
let stuck = true; // лента прижата к низу: держим её там, когда меняется высота (плашка, клавиатура, поле ввода)
scroll.addEventListener('scroll', () => { if (stuck = atBottom()) $('to-bottom').hidden = true; });
new ResizeObserver(() => { if (stuck) toBottom(); }).observe(scroll);

// ---------- Отправка ----------
const outbox = createOutbox({
  onChange: renderOutbox,
  onProgress: renderProgress,
  onSent: receive
});
const mb = bytes => (bytes / 1048576).toLocaleString('ru', { maximumFractionDigits: bytes < 10485760 ? 1 : 0 });
const filesLabel = files => mediaLabel(files.length, files.filter(isVideo).length);
function sendingLabel(item) {
  const now = `${Math.min(item.photoIds.length + 1, item.files.length)} из ${item.files.length}`;
  if (!item.bytes) return `Отправляем ${item.files.some(isVideo) ? '' : 'фото'}: ${now}`.replace(' :', ':');
  return `Отправляем видео${item.files.length > 1 ? ' ' + now : ''}: ${mb(item.bytes.sent)} из ${mb(item.bytes.total)} МБ`;
}
function renderProgress(item) { // приходит десятки раз в секунду: меняем только полоску и подпись, не весь список
  const node = $('outbox').children[outbox.items.indexOf(item)], bar = node?.querySelector('progress');
  if (!bar) return;
  bar.value = item.progress;
  node.querySelector('.meta').textContent = sendingLabel(item);
}
function outgoingNode(item) {
  const total = item.files.length;
  const label = {
    queued: 'Ждёт отправки…', failed: item.error,
    sending: total ? sendingLabel(item) : 'Отправляем…'
  }[item.state];
  return el('li', { className: 'msg mine' },
    item.reply && quoteNode(item.reply),
    total > 0 && el('div', { textContent: item.files.some(isVideo) ? filesLabel(item.files) : `Фото: ${total}` }),
    item.text && el('div', { className: 'text', textContent: item.text }),
    item.state === 'sending' && total > 0 && el('progress', { max: total, value: item.progress }),
    el('div', { className: item.state === 'failed' ? 'error' : 'meta', textContent: label }),
    item.lane === 'video' && item.state !== 'failed' && el('div', { className: 'meta' },
      el('button', { textContent: 'Отменить', onclick: () => { if (confirm('Отменить отправку?')) outbox.cancel(item); } })),
    item.state === 'failed' && el('div', { className: 'meta' },
      el('button', { textContent: 'Повторить', onclick: () => outbox.retry(item) }),
      el('button', { textContent: 'Изменить', onclick: () => editFailed(item) }),
      el('button', { textContent: 'Убрать', onclick: () => outbox.discard(item) })));
}
function editFailed(item) { // вернуть в поле ввода, не теряя уже набранного
  if (!leaveEdit()) return;
  outbox.discard(item);
  setText([item.text, $('text').value].filter(Boolean).join('\n'));
  pick(item.files);
  if (item.reply) { reply = item.reply; renderReply(); }
  $('text').focus();
}
const setText = value => { $('text').value = value; $('text').dispatchEvent(new Event('input')); }; // input подгоняет высоту поля
function renderOutbox() {
  const stick = atBottom();
  $('outbox').replaceChildren(...outbox.items.map(outgoingNode));
  $('empty').hidden = messages.size + calls.length > 0 || outbox.items.length > 0;
  if (stick) toBottom();
}
addEventListener('beforeunload', e => { if (outbox.items.length) e.preventDefault(); });

// Ответ: null ⇄ цитата, на которую отвечаем. Уходит вместе с сообщением.
let reply = null;
function setReply(m, photoId = null) {
  if (m && !leaveEdit()) return;
  reply = m && { id: m.id, author: m.author, text: m.text, chosen: photoId, photoId: photoId ?? m.photos[0]?.id, photoCount: m.photos.length, videoCount: videosIn(m) };
  renderReply();
  if (reply) $('text').focus();
}
function renderReply() {
  const quote = editing ? { author: 'Изменение', text: editing.post.text, photoId: editing.post.photos[0]?.id, photoCount: editing.post.photos.length, videoCount: videosIn(editing.post) } : reply;
  $('reply-bar').hidden = !quote;
  $('reply-quote').replaceChildren(...(quote ? [quoteNode(quote)] : []));
  $('reply-cancel').ariaLabel = editing ? 'Отменить изменение' : 'Не отвечать на это сообщение';
}
$('reply-cancel').onclick = () => { if (!editing) setReply(null); else if (!editing.saving) endEdit(); };

// Поле ввода: новое сообщение (editing = null) ⇄ правка → сохраняем (saving) → новое сообщение | ошибка: снова правка.
// draft — набранное до правки, вернётся после неё.
let editing = null; // { post, draft: { text, reply, picked }, saving }
const editChanged = () => $('text').value.trim() !== editing.post.text;
function startEdit(m) {
  if (editing?.post.id === m.id) return $('text').focus();
  if (!leaveEdit()) return;
  editing = { post: m, draft: { text: $('text').value, reply, picked }, saving: false };
  reply = null; picked = [];
  showEdit(m.text);
  $('text').focus();
}
function endEdit() {
  const { draft } = editing;
  editing = null;
  ({ reply, picked } = draft);
  showEdit(draft.text);
}
function showEdit(text) {
  renderReply(); renderPicked(); renderSaving(); setText(text);
  $('attach').hidden = !!editing;
  $('text').placeholder = editing?.post.photos.length ? 'Подпись' : 'Сообщение';
  $('send').textContent = editing ? 'Сохранить' : 'Отправить';
}
function renderSaving() { $('text').readOnly = $('send').disabled = $('reply-cancel').disabled = !!editing?.saving; }
/** Освобождает поле ввода от правки. false — человек решил её закончить или она уже сохраняется. */
function leaveEdit() {
  if (!editing) return true;
  if (editing.saving || editChanged() && !confirm('Правка не сохранена. Отменить её?')) return false;
  if (editing) endEdit();
  return true;
}
async function saveEdit(text) {
  const mine = editing;
  if (mine.saving) return;
  if (!editChanged()) return endEdit();
  if (!text && !mine.post.photos.length) return alert('Сообщение не может быть пустым. Чтобы убрать его совсем, нажмите «Удалить».');
  mine.saving = true; renderSaving();
  try {
    const m = await api('PATCH', '/api/messages/' + mine.post.id, { text });
    if (editing === mine) endEdit();
    if (!loading && messages.has(m.id)) receive(m); // иначе хватит события: сообщение могли тем временем удалить
  } catch (e) {
    if (editing !== mine) return; // удалили, пока сохраняли: об этом уже сказано
    mine.saving = false; renderSaving();
    alert(e.message); // текст остаётся в поле, можно нажать ещё раз
  }
}
$('text').addEventListener('keydown', e => { if (e.key === 'Escape' && editing && !e.isComposing) leaveEdit(); });

let picked = [];
function renderPicked() {
  $('picked').hidden = $('picked-bar').hidden = !picked.length;
  $('picked-count').textContent = `Выбрано ${picked.some(isVideo) ? 'файлов' : 'фото'}: ${picked.length} из ${me.maxPhotos}`;
  $('picked').replaceChildren(...picked.map(file => el('li', {},
    previewOf(file), isVideo(file) && el('i', { className: 'play' }),
    el('button', { type: 'button', textContent: '×', ariaLabel: `Убрать ${file.name}`, onclick: () => { pick([], picked.filter(f => f !== file)); } }))));
}
async function pick(files, base = picked) {
  if (editing) return; // у отправленного сообщения меняется только текст
  const images = [...files].filter(f => f.type.startsWith('image/') || me.videos && isVideo(f));
  if (base.length + images.length > me.maxPhotos) alert(`За один раз можно отправить не больше ${me.maxPhotos} ${me.videos ? 'фото и видео' : 'фото'}. Лишние не добавлены.`);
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
  if (editing) { saveEdit(text); return false; } // поле очистит сама правка
  if (!text && !picked.length) return false;
  outbox.add(text, picked, reply);
  setReply(null);
  const shown = loading ? loading.id : filter;
  if (shown !== null && shown !== me.id) setFilter(null); // иначе своё сообщение исчезнет из вида после отправки
  picked = []; renderPicked(); toBottom();
  return true;
});

// ---------- Просмотр фото ----------
const openViewer = (m, index = 0) => viewer.open(m, index, setReply);

$('logout').onclick = async () => {
  if (!confirm('Выйти на этом устройстве? Чтобы вернуться, понадобится новая ссылка от владельца.')) return;
  try { await api('POST', '/api/logout'); stopLive?.(); await stopPush(); conn.logout(); location.reload(); } catch (e) { alert(e.message); }
};
setupContacts(el);
setupPeople(el, () => me.linkBase ?? `${location.origin}/krug/#invite=`);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
boot();
