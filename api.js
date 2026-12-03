/* Shape Walk accounts.
   Built in: every registration is kept in a database inside the app on this phone (IndexedDB "shapewalk-accounts"),
   with salted PBKDF2 password hashes. Works on any host, with no server and no separate sign-in service.
   Optional: if the app is hosted together with server.py, accounts and data are also kept in shapewalk.db
   on the server, so they follow you to another phone and the community works. */
(() => {
  'use strict';
  const session = () => { try { return JSON.parse(localStorage.getItem('sw.session')); } catch { return null; } };
  class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

  /* ---------- server (optional) ---------- */
  async function call(method, path, body, ms = 15000) {
    const s = session();
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (s && s.token) headers.Authorization = 'Bearer ' + s.token;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    let r;
    try {
      r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', signal: ctrl.signal, cache: 'no-store' });
    } catch (e) {
      throw new ApiError(0, navigator.onLine ? "Couldn't reach the Shape Walk server." : "You're offline.");
    } finally { clearTimeout(t); }
    let data = null;
    const json = (r.headers.get('content-type') || '').includes('json');
    if (json) { try { data = await r.json(); } catch {} }
    // A static host answers /api/ with its own 404 page or with index.html: there's no account server there.
    if (!json) throw new ApiError(404, 'no-server');
    if (!r.ok) throw new ApiError(r.status, (data && data.error) || (r.status === 404 ? 'no-server' : 'Something went wrong.'));
    return data;
  }
  let probed = null;
  /** Is server.py behind this address? 'yes' | 'no' | 'offline' (remembered for this page load) */
  function probe() {
    if (!probed) probed = call('GET', '/api/me', undefined, 6000).then(() => 'yes', (e) =>
      (e.status === 401 ? 'yes' : e.status === 503 && e.message === 'storage-missing' ? 'unconfigured' : e.status === 0 ? 'offline' : 'no'));
    return probed;
  }

  /* ---------- the built-in account database on this phone ---------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const q = indexedDB.open('shapewalk-accounts', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('users', { keyPath: 'username' });
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('users', mode), st = t.objectStore('users');
      const r = fn(st);
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  async function hash(password, saltHex) {
    const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, key, 256));
  }
  const USER_RE = /^[a-z0-9_.-]{3,24}$/;
  const clean = (n) => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30);
  const pub = (u) => ({ id: 'p-' + u.id, username: u.username, name: u.name });
  const local = {
    async register(username, password, name) {
      username = String(username || '').trim().toLowerCase();
      if (!USER_RE.test(username)) throw new ApiError(400, 'Usernames are 3–24 letters, numbers, dots, dashes or underscores.');
      if (String(password || '').length < 8) throw new ApiError(400, 'Use a password of at least 8 characters.');
      if (await tx('readonly', (s) => s.get(username))) throw new ApiError(409, 'That username is taken on this phone. Pick another, or sign in.');
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const u = { username, name: clean(name) || username, salt, hash: await hash(password, salt), id: Date.now().toString(36) + hex(crypto.getRandomValues(new Uint8Array(3))), created: Date.now(), fails: 0, lockedUntil: 0 };
      await tx('readwrite', (s) => s.add(u));
      return { user: pub(u), token: null, local: true };
    },
    async login(username, password) {
      username = String(username || '').trim().toLowerCase();
      const u = await tx('readonly', (s) => s.get(username));
      if (!u) throw new ApiError(401, "There's no account with that username on this phone. Create one first.");
      if (u.lockedUntil > Date.now()) throw new ApiError(429, 'Too many tries. Wait 10 minutes, then sign in again.');
      if ((await hash(password, u.salt)) !== u.hash) {
        u.fails = (u.fails || 0) + 1; if (u.fails >= 10) { u.fails = 0; u.lockedUntil = Date.now() + 600e3; }
        await tx('readwrite', (s) => s.put(u));
        throw new ApiError(401, "That username and password don't match.");
      }
      if (u.fails) { u.fails = 0; await tx('readwrite', (s) => s.put(u)); }
      return { user: pub(u), token: null, local: true };
    },
    async rename(username, name) { const u = await tx('readonly', (s) => s.get(username)); if (u) { u.name = clean(name) || u.name; await tx('readwrite', (s) => s.put(u)); } },
    async remove(username, password) {
      const u = await tx('readonly', (s) => s.get(username));
      if (!u || (await hash(password, u.salt)) !== u.hash) throw new ApiError(401, "That password isn't right.");
      await tx('readwrite', (s) => s.delete(username));
      const pre = 'sw.u.p-' + u.id + '.';
      for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith(pre)) localStorage.removeItem(k); }
    },
    count: () => tx('readonly', (s) => s.count()),
  };

  window.ShapeAPI = {
    ApiError, probe, local,
    /** Sign in: the server when there is one (works on every phone), otherwise the account database on this phone. */
    async register(username, password, name) {
      if ((await probe()) === 'yes') { const r = await call('POST', '/api/register', { username, password, name }); return { ...r, local: false }; }
      return local.register(username, password, name);
    },
    async login(username, password) {
      if ((await probe()) === 'yes') {
        try { const r = await call('POST', '/api/login', { username, password }); return { ...r, local: false }; }
        catch (e) {
          if (e.status !== 401) throw e;
          // An account made on this phone before the server was connected: move it onto the server.
          let l; try { l = await local.login(username, password); } catch { throw e; }
          try {
            const r = await call('POST', '/api/register', { username, password, name: l.user.name });
            return { ...r, local: false, migrateFrom: l.user.id };
          } catch (e2) { return l; } // username already taken on the server: keep using the phone account
        }
      }
      return local.login(username, password);
    },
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
