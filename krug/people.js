// Окно владельца: приглашения и участники.
import { api } from './api.js?v=1';
const $ = id => document.getElementById(id);

export function setupPeople(el, linkBase) {
  const act = async (button, action) => {
    button.disabled = true; $('people-error').textContent = '';
    try { await action(); await refresh(); } catch (e) { $('people-error').textContent = e.message; }
    finally { button.disabled = false; }
  };
  const button = (text, action) => el('button', { textContent: text, onclick: e => act(e.target, action) });

  async function createLink(body, name) {
    const { token } = await api('POST', '/api/invites', body);
    $('link').value = linkBase() + token;
    $('link-note').textContent = `Одноразовая ссылка${name ? ` для «${name}»` : ''}. Отправьте её лично: войдёт тот, кто откроет первым. Позже показать её снова нельзя.`;
    $('copy').textContent = 'Скопировать';
    $('link-box').hidden = false;
  }
  async function refresh() {
    const { members, invites } = await api('GET', '/api/people');
    $('members').replaceChildren(...members.map(m => el('li', {},
      el('span', { textContent: m.name }, (m.isOwner || m.blocked) && el('small', { textContent: m.isOwner ? 'владелец' : 'доступ закрыт' })),
      !m.blocked && button('Ссылка для входа', () => createLink({ userId: m.id }, m.name)),
      !m.isOwner && button(m.blocked ? 'Вернуть доступ' : 'Закрыть доступ', async () => {
        if (!m.blocked && !confirm(`Закрыть доступ для «${m.name}»? Чат сразу закроется на всех устройствах участника.`)) return;
        await api('POST', `/api/people/${m.id}/block`, { blocked: !m.blocked });
      }))));
    $('invites-title').hidden = !invites.length;
    $('invites').replaceChildren(...invites.map(i => el('li', {},
      el('span', { textContent: i.name || 'Без имени' }, el('small', {
        textContent: i.status === 'expired' ? 'срок истёк' : `${i.isLogin ? 'вход на новом устройстве, ' : ''}до ${new Date(i.expiresAt).toLocaleDateString('ru')}` })),
      button('Отозвать', () => api('DELETE', `/api/invites/${i.id}`)))));
  }

  $('people-open').onclick = e => { $('link-box').hidden = true; $('people').showModal(); act(e.target, async () => {}); };
  $('people-close').onclick = () => $('people').close();
  $('invite-form').onsubmit = e => {
    e.preventDefault();
    const name = $('invite-name').value.trim();
    act(e.submitter, async () => { await createLink({ name }, name); $('invite-name').value = ''; });
  };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Скопировано'; }
    catch { $('link').select(); $('copy').textContent = 'Нажмите Ctrl+C'; } // по http буфер недоступен
  };
}
