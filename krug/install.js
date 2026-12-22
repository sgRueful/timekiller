// Экран установки: показывается на телефоне, если страница открыта в браузере.
// У значка на экране «Домой» своя память (на iPhone всегда), поэтому сначала ставим, потом вводим код.
// Состояния: не нужен (компьютер, значок, «Войти без установки») | шаги | кнопка Android | установлено.
const $ = id => document.getElementById(id);
const SKIP = 'krug-no-install';

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/.test(navigator.userAgent);
const fromIcon = () => navigator.standalone === true || !matchMedia('(display-mode: browser)').matches;
export const needsInstall = () => (isIos() || isAndroid()) && !fromIcon() && !sessionStorage.getItem(SKIP);

let promptEvent = null; // Chrome присылает его, когда готов показать свою установку; может прийти позже экрана
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvent = e; showButton(); });
addEventListener('appinstalled', () => { promptEvent = null; installed(); });

function showButton() {
  $('install-button').hidden = !promptEvent;
  $('install-android').hidden = !isAndroid() || !!promptEvent;
  $('install-ios').hidden = !isIos();
}
function installed() {
  for (const id of ['install-button', 'install-android', 'install-ios']) $(id).hidden = true;
  $('install-text').textContent = 'Готово. Откройте «Круг» с экрана телефона и введите код там.';
}

/** @param code код из открытой ссылки, он пригодится после установки. onSkip — продолжить в браузере. */
export function showInstall({ code, onSkip }) {
  $('install').hidden = false;
  $('install-text').textContent = 'Установите «Круг» на телефон, а код введите уже там: открывайте его с нового значка.';
  $('install-code').hidden = !code;
  $('install-code-value').textContent = code ?? '';
  $('install-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); $('install-copy').textContent = 'Скопировано'; }
    catch { $('install-copy').textContent = 'Запишите код'; }
  };
  $('install-button').onclick = async () => {
    const event = promptEvent;
    promptEvent = null; // событие одноразовое
    await event.prompt();
    if ((await event.userChoice).outcome === 'accepted') installed(); else showButton();
  };
  $('install-skip').onclick = () => { sessionStorage.setItem(SKIP, '1'); $('install').hidden = true; onSkip(); };
  showButton();
}
