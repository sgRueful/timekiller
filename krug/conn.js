// Где лежат данные «Круга».
//   local  — страницу отдал сам компьютер с данными: вход по cookie, адрес тот же;
//   remote — страница на сайте: адрес компьютера узнаём в Supabase по номеру «Круга», вход по токену;
//   none   — приглашения не было.
// В Supabase хранится только адрес. Фото и сообщения идут с компьютера напрямую.
const SUPA = { url: 'https://wfqnlssvxtpenboyuiqb.supabase.co', key: 'sb_publishable_RXr0_ubNcTTry2xy-PUmmQ_72w5QWUe' }; // как в common.js
const SECURE = /^https:\/\//;
const STORE = 'krug-v1'; // {home, base, token, mediaKey}

let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* испорченная запись = входа нет */ }
const keep = change => { Object.assign(saved, change); localStorage.setItem(STORE, JSON.stringify(saved)); };

export const conn = {
  mode: 'none', seen: null,
  get base() { return this.mode === 'remote' ? saved.base ?? '' : ''; },
  headers: () => conn.mode === 'remote' && saved.token ? { Authorization: 'Bearer ' + saved.token } : {},
  photo: (id, size) => `${conn.base}/media/${id}/${size}${conn.mode === 'remote' ? '?k=' + saved.mediaKey : ''}`,
  /** Сжатое видео отдаётся по другому адресу: браузер хранит файл по адресу год, и части старого и нового смешались бы. */
  video: ({ id, light }, download) => {
    const u = conn.photo(id, 'video'), extra = [light && 'light=1', download && 'download=true'].filter(Boolean).join('&');
    return extra ? `${u}${u.includes('?') ? '&' : '?'}${extra}` : u;
  },
  hasLogin: () => conn.mode === 'local' || !!saved.token,
  login: device => keep({ token: device.token, mediaKey: device.mediaKey }),
  logout: () => keep({ token: undefined, mediaKey: undefined })
};

export async function connect(homeFromLink) {
  if (homeFromLink && homeFromLink !== saved.home) keep({ home: homeFromLink, base: undefined, token: undefined, mediaKey: undefined });
  const own = await fetch('/health').then(r => r.ok && r.json()).catch(() => null);
  conn.mode = own?.status === 'ok' ? 'local' : saved.home ? 'remote' : 'none';
  if (conn.mode === 'remote') await locate();
}

// Страница с сайта сначала узнаёт по коду, чей это «Круг». null — кода нет; без связи бросает ошибку.
export async function findHome(code) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('krug:' + code)); // та же формула в Directory.cs
  const code_hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  return await rpc('krug_find_home', { code_hash });
}
async function rpc(name, body) {
  const response = await fetch(`${SUPA.url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(10_000) /* iOS до 16: без предела ожидания */
  });
  if (!response.ok) throw new Error(`Supabase: ${response.status}`);
  return response.json();
}

/** Узнаёт адрес компьютера заново: домашний адрес может смениться. true — адрес стал другим. */
export async function locate() {
  if (conn.mode !== 'remote') return false;
  try {
    const [row] = await rpc('krug_get_addr', { home: saved.home });
    if (!row || !SECURE.test(row.url)) return false;
    conn.seen = row.seen;
    if (row.url === saved.base) return false;
    keep({ base: row.url });
    return true;
  } catch { return false; } // Supabase недоступен: пробуем прежний адрес
}
