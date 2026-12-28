// Звуки звонка: мелодия вызова и гудки. Рисуем сами, без файлов.
// Браузер разрешает звук только после первого касания страницы, поэтому unlockSound() вызываем на каждое нажатие.
let audio = null, timer = null, playing = null, sounds = [];

export function unlockSound() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  if (!audio) { audio = new Context(); if (!playing) audio.suspend(); }
  if (playing && audio.state !== 'running') audio.resume().catch(() => {});
}
function tone(at, frequency, length, volume) {
  const o = audio.createOscillator(), g = audio.createGain(), from = audio.currentTime + at;
  o.frequency.value = frequency; o.type = 'sine';
  g.gain.setValueAtTime(0, from);
  g.gain.linearRampToValueAtTime(volume, from + .02);
  g.gain.setValueAtTime(volume, from + length - .06);
  g.gain.linearRampToValueAtTime(0, from + length);
  o.connect(g).connect(audio.destination);
  o.start(from); o.stop(from + length);
  sounds.push(o);
}
const MELODY = [[0, 659], [.18, 784], [.36, 988], [.54, 784], [.9, 659], [1.08, 784], [1.26, 988], [1.44, 1175]];
function round(kind) {
  sounds = [];
  if (audio?.state === 'running')
    if (kind === 'in') MELODY.forEach(([at, f]) => { tone(at, f, .22, .25); tone(at, f * 2, .22, .06); }); else tone(0, 425, 1, .08);
  if (kind === 'in') navigator.vibrate?.([400, 200, 400]);
}
/** in — мелодия входящего, out — гудки. */
export function startRing(kind) {
  if (playing === kind) return;
  stopRing();
  playing = kind;
  Promise.resolve(audio?.resume()).catch(() => {}).then(() => { if (playing === kind) round(kind); });
  timer = setInterval(() => round(kind), kind === 'in' ? 3000 : 4000);
}
export function stopRing() {
  if (!playing) return;
  if (playing === 'in') navigator.vibrate?.(0);
  playing = null; clearInterval(timer);
  sounds.forEach(o => { try { o.stop(); } catch { /* уже отзвучал */ } }); sounds = [];
  audio?.suspend(); // иначе телефон считает, что страница играет музыку
}
