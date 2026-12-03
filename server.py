#!/usr/bin/env python3
"""Shape Walk server: serves the app and keeps accounts in a built-in SQLite file (shapewalk.db).

Python standard library only. Run it locally with:

    python3 server.py            # then open http://localhost:8000

or host it anywhere that runs Python (see DEPLOY.md). `application` is a standard WSGI app.

What the database holds
  users      one row per registration: username, display name, salted password hash
  sessions   sign-in tokens (only a hash of each token is stored)
  states     each person's walk log, milestones, treasure scores and settings (JSON)
  walks      each person's saved walks, including their routes (JSON)
  profiles   public totals, only while someone has sharing switched on
  feed       community posts (milestones, treasures), only while sharing is on
"""
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import threading
import time
from http import cookies

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get('SHAPEWALK_DB', os.path.join(HERE, 'shapewalk.db'))
SESSION_DAYS = 120
PBKDF2_ROUNDS = 240_000
MAX_BODY = 8 * 1024 * 1024
STATIC_BLOCK = {'server.py', 'shapewalk.db', 'shapewalk.db-wal', 'shapewalk.db-shm', 'DEPLOY.md', 'README.md'}
USERNAME_RE = re.compile(r'^[a-z0-9_.-]{3,24}$')
mimetypes.add_type('application/manifest+json', '.webmanifest')
mimetypes.add_type('text/javascript', '.js')

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  salt BLOB NOT NULL,
  pw BLOB NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS states (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS walks (
  id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  date INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  walks INTEGER NOT NULL DEFAULT 0,
  km REAL NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  best INTEGER NOT NULL DEFAULT 0,
  collected INTEGER NOT NULL DEFAULT 0,
  treasures INTEGER NOT NULL DEFAULT 0,
  last TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS feed (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  face TEXT NOT NULL DEFAULT '',
  special TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feed_at ON feed(at DESC);
CREATE TABLE IF NOT EXISTS login_fails (
  username TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  first INTEGER NOT NULL
);
"""

_local = threading.local()
_schema_ready = False
_schema_lock = threading.Lock()


def _connect():
    con = sqlite3.connect(DB_PATH, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA foreign_keys = ON')
    return con


def ensure_schema():
    global _schema_ready
    with _schema_lock:
        if _schema_ready:
            return
        con = _connect()
        try:
            try:
                con.execute('PRAGMA journal_mode = WAL')
            except sqlite3.DatabaseError:
                pass
            con.executescript(SCHEMA)
            con.commit()
        finally:
            con.close()
        _schema_ready = True


def db():
    """One connection per request (opened on first use, closed when the request ends)."""
    con = getattr(_local, 'con', None)
    if con is None:
        ensure_schema()
        con = _local.con = _connect()
    return con


def end_request(ok):
    con = getattr(_local, 'con', None)
    if con is not None:
        try:
            if not ok:
                con.rollback()  # undo anything half-written by a failed request
        finally:
            con.close()
            _local.con = None


def now_ms():
    return int(time.time() * 1000)


def hash_pw(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode('utf-8'), salt, PBKDF2_ROUNDS)


def token_hash(token):
    return hashlib.sha256(token.encode('ascii')).hexdigest()


class HTTPError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


STATUS = {200: '200 OK', 201: '201 Created', 204: '204 No Content', 304: '304 Not Modified', 400: '400 Bad Request',
          401: '401 Unauthorized', 403: '403 Forbidden', 404: '404 Not Found', 405: '405 Method Not Allowed',
          409: '409 Conflict', 413: '413 Payload Too Large', 415: '415 Unsupported Media Type',
          429: '429 Too Many Requests', 500: '500 Internal Server Error'}


# ---------------------------------------------------------------- request helpers
class Req:
    def __init__(self, environ):
        self.env = environ
        self.method = environ.get('REQUEST_METHOD', 'GET').upper()
        self.path = environ.get('PATH_INFO', '/') or '/'
        self.query = dict(p.split('=', 1) if '=' in p else (p, '') for p in environ.get('QUERY_STRING', '').split('&') if p)
        self.out_headers = []
        self._user = None

    @property
    def secure(self):
        return self.env.get('wsgi.url_scheme') == 'https' or self.env.get('HTTP_X_FORWARDED_PROTO', '') == 'https'

    def json(self):
        ctype = self.env.get('CONTENT_TYPE', '')
        if 'application/json' not in ctype:
            raise HTTPError(415, 'Send JSON.')  # also blocks cross-site form posts
        try:
            n = int(self.env.get('CONTENT_LENGTH') or 0)
        except ValueError:
            n = 0
        if n > MAX_BODY:
            raise HTTPError(413, 'That is too much data in one go.')
        raw = self.env['wsgi.input'].read(n) if n else b''
        try:
            val = json.loads(raw.decode('utf-8') or 'null')
        except (ValueError, UnicodeDecodeError):
            raise HTTPError(400, 'Could not read that request.')
        if not isinstance(val, dict):
            raise HTTPError(400, 'Could not read that request.')
        return val

    def session_token(self):
        auth = self.env.get('HTTP_AUTHORIZATION', '')
        if auth.startswith('Bearer '):
            return auth[7:].strip()
        c = cookies.SimpleCookie(self.env.get('HTTP_COOKIE', ''))
        return c['sw_session'].value if 'sw_session' in c else None

    def user(self, required=True):
        if self._user is None:
            tok = self.session_token()
            if tok:
                row = db().execute(
                    'SELECT u.id, u.username, u.name FROM sessions s JOIN users u ON u.id = s.user_id '
                    'WHERE s.token_hash = ? AND s.expires > ?', (token_hash(tok), now_ms())).fetchone()
                if row:
                    self._user = dict(row)
        if required and self._user is None:
            raise HTTPError(401, 'Please sign in.')
        return self._user

    def set_session(self, token, days=SESSION_DAYS):
        parts = [f'sw_session={token}', 'Path=/', 'HttpOnly', 'SameSite=Lax', f'Max-Age={days * 86400}']
        if self.secure:
            parts.append('Secure')
        self.out_headers.append(('Set-Cookie', '; '.join(parts)))


def clean_name(s, n=30):
    s = re.sub(r'[\x00-\x1f<>]', '', str(s or '')).strip()
    return s[:n]


def new_session(req, user_id):
    tok = secrets.token_urlsafe(32)
    con = db()
    con.execute('DELETE FROM sessions WHERE expires < ?', (now_ms(),))
    con.execute('INSERT INTO sessions(token_hash, user_id, expires) VALUES (?,?,?)',
                (token_hash(tok), user_id, now_ms() + SESSION_DAYS * 86400_000))
    con.commit()
    req.set_session(tok)
    return tok


def public_user(u):
    return {'id': u['id'], 'username': u['username'], 'name': u['name']}


# ---------------------------------------------------------------- API
def api_register(req):
    b = req.json()
    username = str(b.get('username', '')).strip().lower()
    password = str(b.get('password', ''))
    name = clean_name(b.get('name')) or username
    if not USERNAME_RE.match(username):
        raise HTTPError(400, 'Usernames are 3–24 characters: letters, numbers, dots, dashes or underscores.')
    if len(password) < 8:
        raise HTTPError(400, 'Use a password of at least 8 characters.')
    if len(password) > 200:
        raise HTTPError(400, 'That password is too long.')
    salt = secrets.token_bytes(16)
    con = db()
    try:
        cur = con.execute('INSERT INTO users(username, name, salt, pw, created) VALUES (?,?,?,?,?)',
                          (username, name, salt, hash_pw(password, salt), now_ms()))
        con.commit()
    except sqlite3.IntegrityError:
        raise HTTPError(409, 'That username is taken. Try another.')
    user = {'id': cur.lastrowid, 'username': username, 'name': name}
    tok = new_session(req, user['id'])
    return 201, {'user': user, 'token': tok}


def api_login(req):
    b = req.json()
    username = str(b.get('username', '')).strip().lower()
    password = str(b.get('password', ''))
    con = db()
    fail = con.execute('SELECT count, first FROM login_fails WHERE username = ?', (username,)).fetchone()
    if fail and fail['count'] >= 10 and now_ms() - fail['first'] < 10 * 60_000:
        raise HTTPError(429, 'Too many tries. Wait 10 minutes, then sign in again.')
    row = con.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()
    ok = bool(row) and hmac.compare_digest(hash_pw(password, row['salt']), row['pw'])
    if not ok:
        if fail and now_ms() - fail['first'] < 10 * 60_000:
            con.execute('UPDATE login_fails SET count = count + 1 WHERE username = ?', (username,))
        else:
            con.execute('INSERT OR REPLACE INTO login_fails(username, count, first) VALUES (?,1,?)', (username, now_ms()))
        con.commit()
        raise HTTPError(401, "That username and password don't match.")
    con.execute('DELETE FROM login_fails WHERE username = ?', (username,))
    con.commit()
    tok = new_session(req, row['id'])
    return 200, {'user': public_user(row), 'token': tok}


def api_logout(req):
    tok = req.session_token()
    if tok:
        db().execute('DELETE FROM sessions WHERE token_hash = ?', (token_hash(tok),))
        db().commit()
    req.set_session('', days=0)
    return 200, {'ok': True}


def api_me(req):
    return 200, {'user': public_user(req.user())}


def api_get_state(req):
    u = req.user()
    con = db()
    st = con.execute('SELECT data, updated FROM states WHERE user_id = ?', (u['id'],)).fetchone()
    walks = [json.loads(r['data']) for r in con.execute('SELECT data FROM walks WHERE user_id = ? ORDER BY date DESC', (u['id'],))]
    return 200, {'state': json.loads(st['data']) if st else None, 'updated': st['updated'] if st else 0, 'walks': walks}


def api_put_state(req):
    u = req.user()
    b = req.json()
    data = {k: b.get(k) for k in ('log', 'badges', 'social', 'scores') if k in b}
    db().execute('INSERT INTO states(user_id, data, updated) VALUES (?,?,?) '
                 'ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated',
                 (u['id'], json.dumps(data, separators=(',', ':')), now_ms()))
    if 'social' in data and isinstance(data['social'], dict) and data['social'].get('name'):
        db().execute('UPDATE users SET name = ? WHERE id = ?', (clean_name(data['social']['name']), u['id']))
    db().commit()
    return 200, {'ok': True}


def api_put_walk(req, walk_id):
    u = req.user()
    b = req.json()
    if not re.match(r'^[A-Za-z0-9_-]{1,64}$', walk_id):
        raise HTTPError(400, 'Bad walk id.')
    b['id'] = walk_id
    db().execute('INSERT OR REPLACE INTO walks(id, user_id, data, date) VALUES (?,?,?,?)',
                 (walk_id, u['id'], json.dumps(b, separators=(',', ':')), int(b.get('date') or now_ms())))
    db().commit()
    return 200, {'ok': True}


def api_delete_walk(req, walk_id):
    u = req.user()
    db().execute('DELETE FROM walks WHERE user_id = ? AND id = ?', (u['id'], walk_id))
    db().commit()
    return 200, {'ok': True}


def api_put_profile(req):
    u = req.user()
    b = req.json()
    name = clean_name(b.get('name')) or u['name']

    def num(k, cast=int):
        try:
            return max(0, cast(b.get(k) or 0))
        except (TypeError, ValueError):
            return 0
    db().execute(
        'INSERT INTO profiles(user_id, name, walks, km, streak, best, collected, treasures, last, updated) VALUES (?,?,?,?,?,?,?,?,?,?) '
        'ON CONFLICT(user_id) DO UPDATE SET name=excluded.name, walks=excluded.walks, km=excluded.km, streak=excluded.streak, '
        'best=excluded.best, collected=excluded.collected, treasures=excluded.treasures, last=excluded.last, updated=excluded.updated',
        (u['id'], name, num('walks'), round(num('km', float), 1), num('streak'), num('best'), num('collected'), num('treasures'),
         str(b.get('last') or '')[:10], now_ms()))
    db().commit()
    return 200, {'ok': True}


def api_delete_profile(req):
    u = req.user()
    db().execute('DELETE FROM profiles WHERE user_id = ?', (u['id'],))
    db().execute('DELETE FROM feed WHERE user_id = ?', (u['id'],))
    db().commit()
    return 200, {'ok': True}


def api_post_feed(req):
    u = req.user()
    b = req.json()
    if not db().execute('SELECT 1 FROM profiles WHERE user_id = ?', (u['id'],)).fetchone():
        raise HTTPError(403, 'Switch on sharing first.')
    kind = str(b.get('kind', ''))
    if kind not in ('milestone', 'tenth', 'special', 'treasure'):
        raise HTTPError(400, 'Unknown post.')
    db().execute('INSERT INTO feed(user_id, name, kind, title, face, special, at) VALUES (?,?,?,?,?,?,?)',
                 (u['id'], clean_name(b.get('name')) or u['name'], kind, clean_name(b.get('title'), 80),
                  clean_name(b.get('face'), 6), clean_name(b.get('special'), 20), now_ms()))
    db().execute('DELETE FROM feed WHERE id IN (SELECT id FROM feed ORDER BY at DESC LIMIT -1 OFFSET 2000)')
    db().commit()
    return 201, {'ok': True}


def api_feed(req):
    me = req.user()
    try:
        n = min(100, max(1, int(req.query.get('limit', '40') or 40)))
    except ValueError:
        n = 40
    rows = db().execute('SELECT user_id, name, kind, title, face, special, at FROM feed ORDER BY at DESC LIMIT ?', (n,))
    return 200, {'items': [{**dict(r), 'me': r['user_id'] == me['id']} for r in rows]}


def api_leaders(req):
    me = req.user()
    by = req.query.get('by', 'streak')
    if by not in ('streak', 'walks', 'km', 'collected', 'treasures'):
        by = 'streak'
    rows = db().execute(f'SELECT user_id, name, walks, km, streak, best, collected, treasures, last FROM profiles ORDER BY {by} DESC LIMIT 25')
    return 200, {'items': [{**dict(r), 'me': r['user_id'] == me['id']} for r in rows]}


def api_delete_account(req):
    u = req.user()
    b = req.json()
    row = db().execute('SELECT * FROM users WHERE id = ?', (u['id'],)).fetchone()
    if not hmac.compare_digest(hash_pw(str(b.get('password', '')), row['salt']), row['pw']):
        raise HTTPError(401, "That password isn't right.")
    db().execute('DELETE FROM users WHERE id = ?', (u['id'],))  # cascades to everything else
    db().commit()
    req.set_session('', days=0)
    return 200, {'ok': True}


ROUTES = [
    ('POST', r'^/api/register$', api_register),
    ('POST', r'^/api/login$', api_login),
    ('POST', r'^/api/logout$', api_logout),
    ('GET', r'^/api/me$', api_me),
    ('GET', r'^/api/state$', api_get_state),
    ('PUT', r'^/api/state$', api_put_state),
    ('PUT', r'^/api/walks/([^/]+)$', api_put_walk),
    ('DELETE', r'^/api/walks/([^/]+)$', api_delete_walk),
    ('PUT', r'^/api/profile$', api_put_profile),
    ('DELETE', r'^/api/profile$', api_delete_profile),
    ('POST', r'^/api/feed$', api_post_feed),
    ('GET', r'^/api/feed$', api_feed),
    ('GET', r'^/api/leaders$', api_leaders),
    ('POST', r'^/api/account/delete$', api_delete_account),
]


def handle_api(req):
    for method, pattern, fn in ROUTES:
        m = re.match(pattern, req.path)
        if m:
            if req.method != method:
                continue
            return fn(req, *m.groups())
    if any(re.match(p, req.path) for _, p, _ in ROUTES):
        raise HTTPError(405, 'Not allowed.')
    raise HTTPError(404, 'Not found.')


# ---------------------------------------------------------------- static files
def serve_static(req, start_response):
    rel = req.path.lstrip('/') or 'index.html'
    rel = os.path.normpath(rel).replace('\\', '/')
    if rel.startswith('..') or rel.split('/')[0] in STATIC_BLOCK or rel.startswith('.') or '/.' in rel:
        start_response(STATUS[404], [('Content-Type', 'text/plain')])
        return [b'Not found']
    full = os.path.join(HERE, rel)
    if os.path.isdir(full):
        full = os.path.join(full, 'index.html')
    if not os.path.isfile(full):
        start_response(STATUS[404], [('Content-Type', 'text/plain')])
        return [b'Not found']
    ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
    if ctype.startswith('text/') or ctype in ('application/json', 'application/manifest+json', 'text/javascript'):
        ctype += '; charset=utf-8'
    with open(full, 'rb') as f:
        body = f.read()
    headers = [('Content-Type', ctype), ('Content-Length', str(len(body))), ('X-Content-Type-Options', 'nosniff'),
               ('Cache-Control', 'no-cache' if not full.endswith('.png') else 'public, max-age=604800')]
    start_response(STATUS[200], headers)
    return [body] if req.method != 'HEAD' else [b'']


# ---------------------------------------------------------------- WSGI entry point
def application(environ, start_response):
    req = Req(environ)
    if not req.path.startswith('/api/'):
        if req.method not in ('GET', 'HEAD'):
            start_response(STATUS[405], [('Content-Type', 'text/plain')])
            return [b'Not allowed']
        return serve_static(req, start_response)
    ok = False
    try:
        status, payload = handle_api(req)
        ok = True
    except HTTPError as e:
        status, payload = e.status, {'error': e.message}
    except Exception as e:  # keep the details in the server log, not in the reply
        print('Shape Walk server error:', repr(e))
        status, payload = 500, {'error': 'Something went wrong on the server.'}
    finally:
        end_request(ok)
    body = json.dumps(payload).encode('utf-8')
    headers = [('Content-Type', 'application/json; charset=utf-8'), ('Content-Length', str(len(body))),
               ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff')] + req.out_headers
    start_response(STATUS.get(status, f'{status} Error'), headers)
    return [body]


def init_db():
    ensure_schema()
    return DB_PATH


if __name__ == '__main__':
    from socketserver import ThreadingMixIn
    from wsgiref.simple_server import WSGIServer, WSGIRequestHandler, make_server

    class ThreadingWSGIServer(ThreadingMixIn, WSGIServer):
        daemon_threads = True

    class QuietHandler(WSGIRequestHandler):
        def log_message(self, fmt, *args):
            if os.environ.get('SHAPEWALK_LOG'):
                super().log_message(fmt, *args)

    port = int(os.environ.get('PORT', '8000'))
    host = os.environ.get('HOST', '0.0.0.0')
    print(f'Shape Walk database: {init_db()}')
    print(f'Shape Walk running on http://localhost:{port}  (Ctrl+C to stop)')
    with make_server(host, port, application, server_class=ThreadingWSGIServer, handler_class=QuietHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
