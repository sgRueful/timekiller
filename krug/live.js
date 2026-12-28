// Соединение с сервером: connecting → online ⇄ reconnecting; closed — только при потере доступа.
// Поток читаем через fetch: EventSource не умеет передавать токен входа.
// Сервер шлёт ping раз в 20 с. Тишина дольше 45 с — обрыв, который браузер не заметил.
import { conn, locate } from './conn.js?v=14';
const SILENCE_MS = 45_000;

export function startLive({ after, onEvent, onCall, onState, onDenied, onMoved }) {
  let seq = after, delay = 1000, state, stopped = false, abort, wake, silence, last = 0;
  const set = next => { if (state !== next) onState(state = next); };
  const alive = () => { last = Date.now(); delay = 1000; clearTimeout(silence); silence = setTimeout(() => abort.abort(), SILENCE_MS); set('online'); };

  async function read() {
    abort = new AbortController();
    silence = setTimeout(() => abort.abort(), SILENCE_MS);
    const response = await fetch(`${conn.base}/api/events?after=${seq}`, { headers: conn.headers(), cache: 'no-store', signal: abort.signal });
    if (response.status === 401) { stop(); set('closed'); onDenied(); return; }
    if (!response.ok) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ''; ;) {
      const { value, done } = await reader.read();
      if (done) return;
      const blocks = (rest + value).split('\n\n');
      rest = blocks.pop();
      alive();
      for (const block of blocks) {
        if (stopped) return;
        const lines = block.split('\n'), type = lines.find(l => l.startsWith('event: '))?.slice(7);
        if (type !== 'message' && type !== 'call') continue;
        const event = JSON.parse(lines.find(l => l.startsWith('data: ')).slice(6));
        if (type === 'call') { onCall(event); continue; }
        seq = event.seq;
        onEvent(event.message);
      }
    }
  }
  async function run() {
    set('connecting');
    while (!stopped) {
      try { await read(); } catch { /* обрыв: переподключимся */ }
      clearTimeout(silence);
      if (stopped) return;
      set('reconnecting');
      await new Promise(done => { wake = done; setTimeout(done, delay); });
      delay = Math.min(delay * 2, 30_000);
      if (await locate()) onMoved();
    }
  }
  function now() { delay = 1000; wake?.(); if (Date.now() - last > SILENCE_MS / 2) abort?.abort(); }
  const visible = () => { if (!document.hidden) now(); }; // телефон «усыпляет» вкладку вместе с соединением
  function stop() {
    stopped = true; clearTimeout(silence); abort?.abort(); wake?.();
    removeEventListener('online', now); document.removeEventListener('visibilitychange', visible);
  }
  addEventListener('online', now); document.addEventListener('visibilitychange', visible);
  run();
  return stop;
}
