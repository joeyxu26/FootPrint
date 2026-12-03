/* Shape Walk account client: talks to server.py, which keeps accounts in shapewalk.db.
   The session token is kept on the phone and also sent as a cookie by the server. */
(() => {
  'use strict';
  const session = () => { try { return JSON.parse(localStorage.getItem('sw.session')); } catch { return null; } };
  class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

  async function call(method, path, body, ms = 15000) {
    const s = session();
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (s && s.token) headers.Authorization = 'Bearer ' + s.token;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    let r;
    try {
      r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', signal: ctrl.signal });
    } catch (e) {
      throw new ApiError(0, navigator.onLine ? "Couldn't reach the Shape Walk server." : "You're offline.");
    } finally { clearTimeout(t); }
    let data = null;
    try { data = await r.json(); } catch {}
    if (!r.ok) throw new ApiError(r.status, (data && data.error) || (r.status === 404 ? 'no-server' : 'Something went wrong.'));
    return data;
  }

  window.ShapeAPI = {
    ApiError,
    /** Is there a Shape Walk server behind this address? 'yes' | 'no' (static hosting) | 'offline' */
    async probe() {
      try { await call('GET', '/api/me', undefined, 6000); return 'yes'; }
      catch (e) { return e.status === 401 ? 'yes' : e.status === 404 || e.status === 405 || e.status === 501 ? 'no' : 'offline'; }
    },
    register: (username, password, name) => call('POST', '/api/register', { username, password, name }),
    login: (username, password) => call('POST', '/api/login', { username, password }),
    logout: () => call('POST', '/api/logout', {}).catch(() => {}),
    me: () => call('GET', '/api/me'),
    getState: () => call('GET', '/api/state'),
    putState: (data) => call('PUT', '/api/state', data),
    putWalk: (rec) => call('PUT', '/api/walks/' + encodeURIComponent(rec.id), rec, 30000),
    putProfile: (p) => call('PUT', '/api/profile', p),
    removeProfile: () => call('DELETE', '/api/profile'),
    post: (ev) => call('POST', '/api/feed', ev),
    feed: (n = 40) => call('GET', '/api/feed?limit=' + n).then((d) => d.items),
    leaders: (by) => call('GET', '/api/leaders?by=' + encodeURIComponent(by)).then((d) => d.items),
    deleteAccount: (password) => call('POST', '/api/account/delete', { password }),
  };
})();
