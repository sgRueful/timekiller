// Звонок один на один. Звук идёт между телефонами напрямую (WebRTC) или, если не вышло, через «Круг».
// Состояния: idle → calling (зовём) | incoming (зовут) → connecting → talking ⇄ reconnecting → over (показываем, чем кончилось) → idle.
// Правда о звонке — снимок с сервера (CallDto): receive() приводит страницу к нему, поэтому пропущенные события не страшны.
// Соединение заново (сменилась сеть) всегда предлагает звонивший: round растёт, старые ответы и кандидаты отбрасываются.
import { api, newId } from './api.js?v=14';
import { startRing, stopRing, unlockSound } from './ring.js?v=14';
const $ = id => document.getElementById(id);
const device = newId(); // эта страница; у участника их может быть несколько
const ALIVE_MS = 15_000, GIVE_UP_MS = 30_000, SHAKY_MS = 3_000, OVER_MS = 1_800, RING_MS = 50_000;

export const canCall = () => !!(navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection && window.isSecureContext);
const wait = ms => new Promise(done => setTimeout(done, ms));
const live = c => c === current && c.phase !== 'over';

/** Первое соединение браузер готовит до трёх секунд: делаем это заранее, пока человек выбирает, кому звонить, или слышит вызов. */
let warm = false;
async function warmUp() {
  if (warm) return;
  warm = true;
  try { const pc = new RTCPeerConnection(); pc.addTransceiver('audio'); await pc.createOffer(); pc.close(); } catch { /* скажет сам звонок */ }
}

let me = null, current = null, wanted = null, onOver = () => {};

function show(c, phase, note) {
  c.phase = phase;
  const text = { calling: 'Звоним…', incoming: 'Входящий звонок', connecting: 'Соединяем…', talking: '', reconnecting: 'Связь прервалась, соединяем заново…' };
  $('call-name').textContent = c.name; $('call-letter').textContent = c.name.trim()[0]?.toUpperCase() ?? '';
  $('call-status').textContent = note ?? text[phase];
  $('call').dataset.phase = phase;
  $('call-answer').hidden = phase !== 'incoming' || c.busy;
  $('call-mute').hidden = !c.mic || phase === 'over';
  $('call-end').hidden = phase === 'over';
  $('call-end').querySelector('span').textContent = phase === 'incoming' && !c.busy ? 'Отклонить' : phase === 'calling' ? 'Отменить' : 'Завершить';
  if (phase === 'incoming' && !c.busy) startRing('in'); else if (phase === 'calling' && c.id) startRing('out'); else stopRing();
  if (!$('call').open) $('call').showModal();
}
function create(name, caller, id = null) {
  if (current) close(current);
  const c = { id, name, caller, phase: 'idle', round: 0, answered: -1, synced: -1, added: 0, found: [], timers: new Set(), queue: Promise.resolve() };
  $('call-time').textContent = '';
  setMute(c, false);
  return current = c;
}
/** Действия со звонком — строго по очереди: снимки приходят быстрее, чем браузер успевает их применить. */
const enqueue = (c, action) => c.queue = c.queue.then(() => live(c) && action()).catch(e => { if (live(c)) finish(c, explain(e), true); });
function later(c, ms, action) {
  const timer = setTimeout(() => { c.timers.delete(timer); if (live(c)) action(); }, ms);
  c.timers.add(timer);
  return timer;
}
const cancel = (c, timer) => { clearTimeout(timer); c.timers.delete(timer); };

function explain(e) {
  if (e.name === 'NotAllowedError') return 'Нет доступа к микрофону. Разрешите его для «Круга» в настройках браузера.';
  if (e.name === 'NotFoundError' || e.name === 'NotReadableError') return 'Микрофон не найден или занят другой программой.';
  return e.status !== undefined ? e.message : 'Соединиться не получилось.';
}
async function prepare(c) {
  c.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  if (!live(c)) return c.mic.getTracks().forEach(t => t.stop());
  const { iceServers } = await api('GET', '/api/calls/setup');
  if (!live(c)) return;
  const pc = c.pc = new RTCPeerConnection({ iceServers: iceServers.map(s => s.username ? s : { urls: s.urls }) });
  c.mic.getTracks().forEach(t => pc.addTrack(t, c.mic));
  pc.ontrack = e => { $('call-audio').srcObject = e.streams[0] ?? new MediaStream([e.track]); $('call-audio').play().catch(() => {}); };
  pc.onicecandidate = e => { if (e.candidate && live(c)) { c.found.push(JSON.stringify(e.candidate)); later(c, 100, () => sendCandidates(c)); } };
  pc.onconnectionstatechange = () => live(c) && connectionChanged(c);
  setMute(c, c.muted);
}
function sendCandidates(c) {
  if (c.synced !== c.round || !c.found.length) return; // сервер ещё не знает об этом круге
  const candidates = c.found.splice(0);
  const send = tries => api('POST', `/api/calls/${c.id}/candidates`, { device, round: c.round, candidates })
    .catch(async e => { if (e.status === 0 && tries && live(c)) { await wait(1000); return send(tries - 1); } });
  send(5);
}
function synced(c, dto) { c.synced = c.round; sendCandidates(c); return apply(c, dto); }

function connectionChanged(c) {
  const state = c.pc.connectionState;
  if (state === 'connected') {
    cancel(c, c.shaky); cancel(c, c.giveUp); c.giveUp = null;
    if (!c.since) { c.since = Date.now(); tick(c); heartbeat(c); }
    show(c, 'talking');
  } else if (state === 'disconnected') { cancel(c, c.shaky); c.shaky = later(c, SHAKY_MS, () => lost(c)); }
  else if (state === 'failed' || state === 'closed') lost(c);
}
function lost(c) {
  if (c.pc.connectionState === 'connected') return;
  show(c, c.since ? 'reconnecting' : 'connecting');
  c.giveUp ??= later(c, GIVE_UP_MS, () => { api('POST', `/api/calls/${c.id}/end?lost=true`).catch(() => {}); finish(c, 'Связь прервалась', true); });
  if (c.caller) enqueue(c, () => restart(c));
}
async function restart(c) {
  if (c.pc.connectionState === 'connected') return;
  await c.pc.setLocalDescription(await c.pc.createOffer({ iceRestart: true }));
  c.found = []; c.synced = -1; // прежние кандидаты больше не нужны
  try {
    const dto = await api('POST', `/api/calls/${c.id}/restart`, { device, sdp: c.pc.localDescription.sdp });
    c.round = dto.round; c.added = 0;
    await synced(c, dto);
  } catch (e) { if (e.status !== 0) throw e; } // нет интернета: попробуем ещё, пока не выйдет время
  later(c, 8000, () => { if (c.pc.connectionState !== 'connected') enqueue(c, () => restart(c)); });
}

/** Привести звонок к снимку с сервера. */
async function apply(c, dto) {
  if (dto.id !== c.id || c.phase === 'over') return;
  if (dto.state === 'ended') return finish(c, outcome(c, dto));
  if (dto.state !== 'active') return addCandidates(c, dto);
  if (dto[c.caller ? 'callerDevice' : 'calleeDevice'] !== device) return c.busy ? undefined : finish(c, 'Ответили на другом устройстве');
  if (dto.round < c.round) return; // запоздавший снимок
  if (c.caller && dto.answer && c.answered !== dto.round && c.pc.signalingState === 'have-local-offer') {
    c.answered = dto.round;
    if (c.phase === 'calling') { show(c, 'connecting'); c.giveUp ??= later(c, GIVE_UP_MS, () => lostForGood(c)); }
    await c.pc.setRemoteDescription({ type: 'answer', sdp: dto.answer });
  }
  if (!c.caller && dto.round > c.round && c.pc) await answerRound(c, dto);
  await addCandidates(c, dto);
}
const lostForGood = c => { api('POST', `/api/calls/${c.id}/end?lost=true`).catch(() => {}); finish(c, 'Соединиться не получилось', true); };
async function answerRound(c, dto) {
  c.round = dto.round; c.added = 0; c.found = []; c.synced = -1;
  await c.pc.setRemoteDescription({ type: 'offer', sdp: dto.offer });
  await c.pc.setLocalDescription(await c.pc.createAnswer());
  let next;
  try { next = await api('POST', `/api/calls/${c.id}/answer`, { device, round: c.round, sdp: c.pc.localDescription.sdp }); }
  catch (e) { if (e.code === 'call_round') return; throw e; } // уже идёт следующий круг, его снимок придёт следом
  await synced(c, next);
}
async function addCandidates(c, dto) {
  if (!c.pc?.remoteDescription || dto.round !== c.round || c.caller && c.answered !== c.round) return;
  const list = c.caller ? dto.calleeCandidates : dto.callerCandidates;
  while (c.added < list.length) await c.pc.addIceCandidate(JSON.parse(list[c.added++])).catch(() => {}); // негодный адрес не мешает остальным
}
function outcome(c, dto) {
  if (dto.end === 'missed') return c.caller ? 'Не отвечает' : 'Пропущенный звонок';
  if (dto.end === 'declined') return c.caller ? 'Звонок отклонён' : 'Вы отклонили звонок';
  if (dto.end === 'cancelled') return c.caller ? 'Звонок отменён' : 'Пропущенный звонок';
  return dto.end === 'lost' ? 'Связь прервалась' : 'Звонок завершён';
}

function heartbeat(c) {
  api('POST', `/api/calls/${c.id}/alive`, { device }).catch(() => {}); // «Круг» перезапустили: разговору это не мешает
  later(c, ALIVE_MS, () => heartbeat(c));
}
function tick(c) {
  const s = Math.floor((Date.now() - c.since) / 1000);
  $('call-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (c.phase === 'reconnecting' && c.pc.connectionState === 'connected') connectionChanged(c); // связь вернулась без события
  later(c, 1000 - (Date.now() - c.since) % 1000, () => tick(c));
}
async function keepScreen(c) { // экран погас — телефон может остановить разговор
  if (document.hidden || !live(c)) return;
  try { const lock = await navigator.wakeLock?.request('screen'); if (live(c)) c.lock = lock; else lock?.release(); } catch { /* не поддерживается */ }
}
document.addEventListener('visibilitychange', () => { if (current?.mic) keepScreen(current); });

function setMute(c, muted) {
  c.muted = muted;
  c.mic?.getAudioTracks().forEach(t => { t.enabled = !muted; });
  $('call-mute').setAttribute('aria-pressed', String(muted));
  $('call-mute').querySelector('span').textContent = muted ? 'Включить микрофон' : 'Выключить микрофон';
}
function release(c) {
  c.timers.forEach(clearTimeout); c.timers.clear();
  c.mic?.getTracks().forEach(t => t.stop()); c.mic = null;
  if (c.pc) { c.pc.onconnectionstatechange = c.pc.onicecandidate = c.pc.ontrack = null; c.pc.close(); }
  c.lock?.release().catch(() => {}); c.lock = null;
  $('call-audio').srcObject = null;
}
function finish(c, text, tell = false) {
  if (!live(c)) return;
  show(c, 'over', text);
  release(c);
  if (tell && c.id) api('POST', `/api/calls/${c.id}/end`).catch(() => {});
  setTimeout(() => { if (current === c) close(c); }, text.length > 40 ? 6000 : OVER_MS);
}
function close(c) { stopRing(); release(c); c.phase = 'over'; current = null; $('call').close(); }

// ---------- Действия ----------
export function call(contact) {
  if (current && current.phase !== 'over') return;
  const c = create(contact.name, true);
  show(c, 'calling', 'Готовим звонок…');
  enqueue(c, async () => {
    await prepare(c);
    if (!live(c)) return;
    keepScreen(c);
    await c.pc.setLocalDescription(await c.pc.createOffer());
    const dto = await api('POST', '/api/calls', { to: contact.id, device, offer: c.pc.localDescription.sdp });
    c.id = dto.id;
    if (!live(c)) return api('POST', `/api/calls/${c.id}/end`).catch(() => {}); // отменили, пока отправляли
    show(c, 'calling');
    await synced(c, dto);
    if (c.last?.id === c.id) await apply(c, c.last); // ответ мог прийти раньше, чем мы узнали номер звонка
  });
}
function incoming(dto) {
  const c = create(dto.caller.name, false, dto.id);
  c.round = -1; c.last = dto;
  document.querySelectorAll('video').forEach(v => v.pause());
  show(c, 'incoming'); warmUp();
  later(c, RING_MS, () => { if (c.phase === 'incoming' && !c.busy) finish(c, 'Пропущенный звонок'); }); // сервер не сказал: нет связи
  if (wanted?.id === dto.id) { const { action } = wanted; wanted = null; if (action === 'answer') answer(c); else if (action === 'decline') hangup(c); }
}
function answer(c) {
  if (c.phase !== 'incoming' || c.busy) return;
  c.busy = true;
  show(c, 'incoming', 'Соединяем…');
  enqueue(c, async () => {
    await prepare(c);
    if (!live(c)) return;
    keepScreen(c);
    await answerRound(c, c.last);
    if (!live(c)) return;
    if (c.phase === 'incoming') show(c, 'connecting');
    c.busy = false;
    if (!c.since) c.giveUp ??= later(c, GIVE_UP_MS, () => lostForGood(c));
  });
}
function hangup(c) {
  if (!live(c)) return;
  finish(c, c.phase === 'incoming' ? 'Вы отклонили звонок' : c.phase === 'calling' ? 'Звонок отменён' : 'Звонок завершён', true);
}

/** Снимок звонка из потока событий. */
export function receiveCall(dto) {
  if (!me) return;
  if (dto.state === 'ended') onOver();
  const c = current;
  if (c && c.phase !== 'over' && (!c.id || c.id === dto.id)) { c.last = dto; if (c.id) enqueue(c, () => apply(c, dto)); return; }
  if (c && c.phase !== 'over') return;
  if (dto.state === 'ringing' && dto.callee.id === me.id && canCall()) incoming(dto);
}
/** Нажали на уведомление о звонке: сам звонок придёт (или уже пришёл) потоком событий. */
export function openCall(id, action) {
  if (current?.id !== id) { wanted = { id, action }; return; }
  if (action === 'answer') answer(current); else if (action === 'decline') hangup(current);
}
export function startCalls(user, whenOver) { me = user; onOver = whenOver; $('call-open').hidden = !(user.calls && canCall()); }
export function stopCalls() { if (current) close(current); me = null; }

$('call-answer').onclick = () => current && answer(current);
$('call-end').onclick = () => current && hangup(current);
$('call-mute').onclick = () => current && setMute(current, !current.muted);
$('call').addEventListener('cancel', e => e.preventDefault()); // Esc и «Назад» не должны прятать идущий разговор
$('call').addEventListener('keydown', e => { if (e.key === 'Escape') e.preventDefault(); });
addEventListener('pointerdown', unlockSound); addEventListener('keydown', unlockSound);
addEventListener('beforeunload', e => { if (current && ['connecting', 'talking', 'reconnecting'].includes(current.phase)) e.preventDefault(); });
addEventListener('pagehide', () => { if (current?.id && current.phase !== 'over' && (current.caller || current.mic)) api('POST', `/api/calls/${current.id}/end`, undefined, true).catch(() => {}); });

// ---------- Кому позвонить ----------
export function setupContacts(el) {
  $('call-open').onclick = async () => {
    $('contacts-list').replaceChildren(); $('contacts-note').textContent = 'Загружаем…'; $('contacts').showModal(); warmUp();
    try {
      const { contacts } = await api('GET', '/api/calls/setup');
      $('contacts-note').textContent = contacts.length ? '' : 'Звонить пока некому: в «Круге» только вы.';
      $('contacts-list').replaceChildren(...contacts.map(p => el('li', {}, el('span', { textContent: p.name }),
        el('button', { textContent: 'Позвонить', ariaLabel: `Позвонить: ${p.name}`, onclick: () => { $('contacts').close(); call(p); } }))));
    } catch (e) { $('contacts-note').textContent = e.message; }
  };
  $('contacts-close').onclick = () => $('contacts').close();
}
