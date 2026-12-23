// Уведомления на этом устройстве.
// Состояния: unsupported (нет в браузере или страница открыта с компьютера с данными) | denied (запрещены в настройках) | off ⇄ on.
// Правда — подписка в браузере; сервер хранит её копию и получает заново при каждом запуске.
import { api } from './api.js?v=10';
import { conn } from './conn.js?v=10';
const $ = id => document.getElementById(id);
const CHOICE = 'krug-push'; // on — включали, later — отложили предложение

let key = null, state = 'unsupported';
const registration = () => navigator.serviceWorker.ready;
const encode = buffer => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const decode = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));

function show(next) {
  state = next;
  $('push').hidden = state === 'unsupported';
  $('push').setAttribute('aria-pressed', state === 'on');
  $('push').title = $('push').ariaLabel = state === 'on' ? 'Уведомления включены' : 'Уведомления выключены';
  $('push-offer').hidden = state !== 'off' || localStorage.getItem(CHOICE) === 'later';
}

async function subscribe() {
  const { pushManager } = await registration();
  let subscription = await pushManager.getSubscription();
  if (subscription && encode(subscription.options.applicationServerKey) !== key) { // «Круг» сменил ключ
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decode(key) });
  await api('POST', '/api/push', { endpoint: subscription.endpoint, p256dh: encode(subscription.getKey('p256dh')), auth: encode(subscription.getKey('auth')) });
  localStorage.setItem(CHOICE, 'on');
}

/** После входа: узнать состояние и обновить подписку на сервере. */
export async function startPush() {
  show('unsupported');
  if (conn.mode !== 'remote' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
  try { ({ key } = await api('GET', '/api/push')); } catch { return; } // программа прежней версии или нет связи
  if (Notification.permission === 'denied') return show('denied');
  if (Notification.permission !== 'granted' || localStorage.getItem(CHOICE) !== 'on') return show('off');
  try { await subscribe(); show('on'); } catch { show('off'); }
}

async function enable() {
  // Разрешение спрашиваем первым: iPhone показывает вопрос только сразу после нажатия.
  const permission = await Notification.requestPermission();
  if (permission === 'denied') { show('denied'); return explainDenied(); }
  if (permission !== 'granted') return;
  try { await subscribe(); show('on'); }
  catch (e) { alert(e.status !== undefined ? e.message : 'Телефон не смог подключиться к службе уведомлений. Проверьте интернет и попробуйте ещё раз.'); }
}
async function disable() {
  if (!confirm('Выключить уведомления на этом устройстве?')) return;
  await stopPush();
  localStorage.setItem(CHOICE, 'later');
  show('off');
  api('DELETE', '/api/push').catch(() => {}); // если нет связи, сервер узнает об отписке при первой отправке
}
const explainDenied = () => alert('Уведомления для «Круга» запрещены. Разрешите их в настройках телефона или браузера, затем откройте «Круг» заново.');

/** Отписать браузер: выключение, выход, закрытый доступ. */
export async function stopPush() {
  localStorage.removeItem(CHOICE);
  if (!('serviceWorker' in navigator)) return;
  try { await (await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* подписки и так нет */ }
}

const busy = action => async e => {
  const button = e.currentTarget; button.disabled = true;
  try { await action(); } finally { button.disabled = false; }
};
$('push').onclick = busy(() => state === 'on' ? disable() : state === 'denied' ? explainDenied() : enable());
$('push-on').onclick = busy(enable);
$('push-later').onclick = () => { localStorage.setItem(CHOICE, 'later'); show(state); };
