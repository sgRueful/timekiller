const CACHE = 'solitaire-v58';
const FILES = ['./', 'index.html', 'spider.html', 'freecell.html', 'mines.html', 'sokoban.html', 'sokoban-art.js', 'runner.html', 'runner-engine.js', 'runner-levels.js', 'runner-art.js', 'bukvograd.html', 'bukvo-engine.js', 'bukvo-net.js', 'bukvo-new.js', 'bukvograd-words.txt', 'krug/', 'krug/index.html', 'krug/app.css', 'krug/app.js', 'krug/api.js', 'krug/conn.js', 'krug/live.js', 'krug/install.js', 'krug/push.js', 'krug/viewer.js', 'krug/outbox.js', 'krug/people.js', 'krug/taken.js', 'krug/preview.js', 'krug/video.js', 'krug/encode.js', 'krug/manifest.webmanifest', 'krug/icon-192.png', 'common.js', 'common.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png',
  'sections/solitaire.webp', 'sections/solo.webp', 'sections/friends.webp',
  'alice/back.webp', 'alice/ca.webp', 'alice/cj.webp', 'alice/ck.webp', 'alice/cq.webp', 'alice/da.webp', 'alice/dj.webp', 'alice/dk.webp', 'alice/dq.webp', 'alice/ha.webp', 'alice/hj.webp', 'alice/hk.webp', 'alice/hq.webp', 'alice/sa.webp', 'alice/sj.webp', 'alice/sk.webp', 'alice/sq.webp'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Сначала сеть (чтобы обновления приходили), без сети — из кэша.
// no-cache: браузер обязан сверить файл с сервером, а не брать старую копию из своего кэша
// (иначе может прийти новая страница со старым common.js).
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request.mode === 'navigate' ? e.request.url : e.request, {cache: 'no-cache'}).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./')))
  );
});
// Уведомления «Круга»: их шлёт компьютер владельца, содержимое расшифровал браузер.
self.addEventListener('push', e => {
  const m = e.data?.json() ?? {title: 'Круг', body: 'Есть новое'};
  e.waitUntil(krugPages().then(pages => {
    // Чат уже перед глазами: не дублируем. Safari молчания не прощает и отписывает, ему показываем всегда.
    if (pages.some(p => p.focused) && /Chrome|Firefox/.test(navigator.userAgent)) return;
    return self.registration.showNotification(m.title, {body: m.body, icon: 'krug/icon-192.png', lang: 'ru',
      tag: 'krug-p' + m.post, data: {post: m.post}});
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const post = e.notification.data?.post;
  e.waitUntil(krugPages().then(async pages => {
    const page = pages.find(p => p.focused) ?? pages[0];
    if (!page) return clients.openWindow('krug/' + (post ? '#post=' + post : ''));
    await page.focus().catch(() => {});
    page.postMessage({post});
  }));
});
const krugPages = () => clients.matchAll({type: 'window', includeUncontrolled: true})
  .then(all => all.filter(p => new URL(p.url).pathname.startsWith(new URL('krug/', self.registration.scope).pathname)));
