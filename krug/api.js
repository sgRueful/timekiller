import { conn } from './conn.js?v=14';

// Обращения к серверу. Ошибка всегда ApiError: status = 0 — нет связи, иначе код HTTP.
export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const toError = (status, body) => {
  let data = {};
  try { data = JSON.parse(body); } catch { /* не JSON: ответ прокси */ }
  return new ApiError(status, data.code ?? 'http_' + status, data.error ?? `Ошибка сервера (${status}).`);
};
const noConnection = () => new ApiError(0, 'offline', 'Нет связи с сервером.');

/** last — страница закрывается, запрос должен уйти и без неё. */
export async function api(method, path, body, last = false) {
  let response, text;
  try {
    response = await fetch(conn.base + path, {
      method, headers: { 'X-Krug': '1', ...conn.headers(), ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body), keepalive: last
    });
    text = await response.text();
  } catch { throw noConnection(); }
  if (!response.ok) throw toError(response.status, text);
  return text ? JSON.parse(text) : null;
}

// XMLHttpRequest вместо fetch: он сообщает ход отправки.
export const upload = (path, form, onProgress) => new Promise((resolve, reject) => {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', conn.base + path);
  for (const [name, value] of Object.entries(conn.headers())) xhr.setRequestHeader(name, value);
  xhr.setRequestHeader('X-Krug', '1');
  xhr.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
  xhr.onload = () => xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(toError(xhr.status, xhr.responseText));
  xhr.onerror = xhr.onabort = () => reject(noConnection());
  xhr.send(form); // форма или часть файла
});

// randomUUID недоступен по http в домашней сети, поэтому getRandomValues.
export const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
