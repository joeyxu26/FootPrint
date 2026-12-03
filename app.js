/* Shape Walk app: screens, planning, live GPS guidance, results and sharing.
   Depends on core.js (shape library, street graph, fitting). */
(() => {
'use strict';

/* =========================================================
   Basics
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tick = () => new Promise((r) => setTimeout(r, 0));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const aOrAn = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* Storage on the phone. Each account gets its own space, so two people can share one phone.
   A few things belong to the phone itself (its settings, last position, the downloaded local map). */
const DEVICE_KEYS = new Set(['session', 'settings', 'lastHere', 'hood', 'cityName']);
const PERSONAL_KEYS = ['plan2', 'route', 'saved', 'last', 'recentShapes', 'pool', 'log', 'badges', 'social', 'scores', 'active', 'notified', 'seen'];
const APP_VERSION = 'v8';
const SESSION = (() => {
  try {
    const s = JSON.parse(localStorage.getItem('sw.session'));
    if (!s || !s.user || s.user.id === 'local') return null; // "phone only" from v6 had no account: sign in now
    return s;
  } catch { return null; }
})();
const UID = SESSION && SESSION.user ? String(SESSION.user.id) : null;
const lsKey = (k) => 'sw.' + (DEVICE_KEYS.has(k) || !UID ? '' : 'u.' + UID + '.') + k;
const LS = {
  get(k, d) { try { const v = localStorage.getItem(lsKey(k)); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(lsKey(k), JSON.stringify(v)); } catch { toast('Your phone is out of storage for Shape Walk. Delete some saved drawings.'); } },
  del(k) { try { localStorage.removeItem(lsKey(k)); } catch {} },
};
// Walks made before accounts existed go to the first person who signs in on this phone.
(function adoptLegacy() {
  if (!UID) return;
  try {
    if (localStorage.getItem('sw.u.' + UID + '.adopted')) return;
    for (const k of PERSONAL_KEYS) {
      for (const from of ['sw.' + k, 'sw.u.local.' + k]) { // before accounts, and v6's "this phone only"
        const old = localStorage.getItem(from);
        if (old != null && localStorage.getItem('sw.u.' + UID + '.' + k) == null) localStorage.setItem('sw.u.' + UID + '.' + k, old);
        localStorage.removeItem(from);
      }
    }
    localStorage.setItem('sw.u.' + UID + '.adopted', '1');
  } catch {}
})();

const C = {
  ink: '#13231C', muted: '#4D5B54', line: '#D5DBD4', chip: '#E3E8E1', card: '#FFFFFF',
  streetBg: '#DDE3DC', park: '#BFD8BE', water: '#B9D3E6', accent: '#D9480F', you: '#1D4ED8', warn: '#B93A0A', pale: '#C9D3CC',
};

const fmtKm = (m) => (m / 1000).toFixed(1) + ' km';
const fmtDist = (m) => (m >= 950 ? (m / 1000).toFixed(1) + ' km' : (m >= 100 ? Math.round(m / 10) * 10 : Math.max(5, Math.round(m / 5) * 5)) + ' m');
const fmtDur = (min) => (min >= 60 ? Math.floor(min / 60) + ' h ' + Math.round(min % 60) + ' min' : Math.max(1, Math.round(min)) + ' min');
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const fmtDateLong = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const modeWord = (m) => (m === 'bike' ? 'by bike' : 'on foot');

/* =========================================================
   Icons (inline stroke SVG)
   ========================================================= */
const I = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px;flex:none;color:#4D5B54"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3L2.5 10h11z" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13L2.5 6h11z" fill="currentColor"/></svg>',
  mvUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mvDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" fill="none" stroke="#13231C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  spin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#D5DBD4" stroke-width="2.4"/><path class="spin" d="M12 4a8 8 0 018 8" fill="none" stroke="#D9480F" stroke-width="2.4" stroke-linecap="round"/></svg>',
  todo: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="#D5DBD4" stroke-width="2.4"/></svg>',
  warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3zM12 10v4M12 17v.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  locate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3M12 19v3M2 12h3M19 12h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="#D9480F"/></svg>',
  voice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  arrow: '<svg id="arrow" viewBox="0 0 100 100" role="img" aria-label="Direction to walk"><path d="M50 8L82 84L50 68L18 84Z" fill="#D9480F" stroke="#D9480F" stroke-width="4" stroke-linejoin="round"/></svg>',
  east: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shorter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bike: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="16" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="16" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 16l4-8h5l3 8M10 8H8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tool: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5h18V19a1 1 0 01-1 1H4a1 1 0 01-1-1zM8.5 9.5V6.5a1.5 1.5 0 011.5-1.5h4a1.5 1.5 0 011.5 1.5v3M3 14h7M14 14h7M10 12.5h4v3h-4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  mapI: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  starO: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 7h7l-5.5 4.5 2 7.5L12 17l-6.5 4 2-7.5L2 9h7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M18 14.5a6.5 6.5 0 013.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 21h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  walker: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4.5" r="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 21l2-6-3-3 1-4 4 2 3 1M12 15l3 6M9 12l-3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
function starsSvg(n, { w = 168, h = 48, fill = C.ink, label = true } = {}) {
  const star = (x) => `M${x + 12} 2l3 7h7l-5.5 4.5 2 7.5L${x + 12} 17l-6.5 4 2-7.5L${x + 2} 9h7z`;
  return `<svg class="stars" viewBox="0 0 84 24" ${label ? `role="img" aria-label="${n} of 3 stars"` : 'aria-hidden="true"'} style="width:${w}px;height:${h}px">` +
    [0, 30, 60].map((x, i) => `<path d="${star(x)}" fill="${i < n ? fill : 'none'}" stroke="${fill}" stroke-width="1.5" stroke-linejoin="round"/>`).join('') + '</svg>';
}

/* =========================================================
   State
   ========================================================= */
const S = {
  plan: Object.assign({ km: 4.5, loop: true }, LS.get('plan2', {})),
  route: LS.get('route', null),          // the current surprise route
  saved: LS.get('saved', []),
  settings: Object.assign({ voice: true, hideEnds: true, streets: true, hideInstall: false, walkView: 'arrow' }, LS.get('settings', {})),
  last: LS.get('last', null),
  recentShapes: LS.get('recentShapes', []),
  ui: LS.get('route', null) ? 'ready' : 'plan', // plan | working | ready | error
  work: null,
  err: null,
  graph: null,
  here: null, hereAcc: null, locErr: null,
  lastHere: LS.get('lastHere', null),
  pool: LS.get('pool', []),            // retired (mystery drawings from earlier versions)
  hood: LS.get('hood', null),          // the saved neighbourhood's details (the map itself lives in IndexedDB)
  hoodJob: null, precalc: false, newCount: 0, areaCenter: null,
  cityName: LS.get('cityName', null),
  log: LS.get('log', null),            // every finished walk (drives the calendar, streaks and milestones)
  badges: LS.get('badges', {}),        // milestone id -> date earned
  calMonth: null, calDay: null,
  account: SESSION ? SESSION.user : null, // signed-in person
  social: Object.assign({ share: false, name: '' }, LS.get('social', {})),
  scores: LS.get('scores', {}),        // treasure id -> { best, stars, runs, first, last }
  treasures: [],                       // treasure routes in the local map (from the worker)
  treasureJob: null, selT: null,
  notified: LS.get('notified', {}),    // treasure id -> when we last said "you're near"
  seen: Object.assign({ drawings: true }, LS.get('seen', {})),
};
function persist(...keys) { for (const k of keys) LS.set(k === 'plan' ? 'plan2' : k, S[k]); }

/* =========================================================
   Geometry helpers
   ========================================================= */
function proj(lat0, lon0) {
  const mLat = 111320, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return {
    lat0, lon0,
    fwd: (p) => [(p[1] - lon0) * mLon, (p[0] - lat0) * mLat],
    inv: (p) => [lat0 + p[1] / mLat, lon0 + p[0] / mLon],
  };
}
const distLL = (a, b) => { const P = proj(a[0], a[1]); const q = P.fwd(b); return Math.hypot(q[0], q[1]); };
const bearingXY = (a, b) => ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;

const geomCache = new Map();
function geomOf(ll, key) {
  if (key && geomCache.has(key)) return geomCache.get(key);
  const P = proj(ll[0][0], ll[0][1]);
  const xy = [];
  for (const p of ll) { const q = P.fwd(p); const l = xy[xy.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.5) xy.push(q); }
  const cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  const G = { P, xy, cum, total: cum[cum.length - 1] };
  G.turns = computeTurns(G);
  if (key) geomCache.set(key, G);
  return G;
}
function idxAt(G, s) {
  let lo = 0, hi = G.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (G.cum[m] <= s) lo = m; else hi = m; }
  return lo;
}
function pointAt(G, s) {
  s = clamp(s, 0, G.total);
  const i = idxAt(G, s), j = Math.min(i + 1, G.xy.length - 1);
  const seg = G.cum[j] - G.cum[i] || 1, f = (s - G.cum[i]) / seg;
  return [G.xy[i][0] + (G.xy[j][0] - G.xy[i][0]) * f, G.xy[i][1] + (G.xy[j][1] - G.xy[i][1]) * f];
}
function computeTurns(G) {
  const turns = []; let lastS = -1e9;
  for (let i = 1; i < G.xy.length - 1; i++) {
    const s = G.cum[i];
    if (s - lastS < 14 || s < 8 || G.total - s < 8) continue;
    const a = pointAt(G, s - 14), b = G.xy[i], c = pointAt(G, s + 14);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 5 || Math.hypot(c[0] - b[0], c[1] - b[1]) < 5) continue;
    const d = ((bearingXY(b, c) - bearingXY(a, b) + 540) % 360) - 180;
    if (Math.abs(d) >= 38) { turns.push({ s, d, x: b[0], y: b[1] }); lastS = s; }
  }
  return turns;
}
function turnText(t) {
  const a = Math.abs(t.d), side = t.d > 0 ? 'right' : 'left';
  if (a > 150) return 'turn back the way you came';
  if (a < 60) return 'bear ' + side;
  if (a > 125) return 'turn sharp ' + side;
  return 'turn ' + side;
}
function projectOnRoute(G, p, s0, s1) {
  const i0 = idxAt(G, Math.max(0, s0)), i1 = Math.min(G.xy.length - 2, idxAt(G, Math.min(G.total, s1)) + 1);
  let best = null;
  for (let i = i0; i <= i1; i++) {
    const a = G.xy[i], b = G.xy[i + 1]; if (!b) break;
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
    let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0; t = clamp(t, 0, 1);
    const x = a[0] + t * dx, y = a[1] + t * dy, d = Math.hypot(p[0] - x, p[1] - y);
    if (!best || d < best.d - 0.5) best = { d, x, y, s: G.cum[i] + t * Math.sqrt(L) };
  }
  return best;
}
function slicePath(G, s0, s1) {
  const out = [pointAt(G, s0)];
  for (let i = idxAt(G, s0) + 1; i < G.xy.length && G.cum[i] < s1; i++) out.push(G.xy[i]);
  out.push(pointAt(G, s1));
  return out.map(G.P.inv);
}
function simplifyLL(ll, max) {
  if (ll.length <= max) return ll;
  const out = [], st = (ll.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(ll[Math.round(i * st)]);
  return out;
}
const round6 = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];
function rotateToNearest(ll, here) {
  if (distLL(ll[0], ll[ll.length - 1]) > 2) return ll;
  const ring = ll.slice(0, -1);
  let k = 0, bd = Infinity;
  ring.forEach((p, i) => { const d = distLL(p, here); if (d < bd) { bd = d; k = i; } });
  const out = ring.slice(k).concat(ring.slice(0, k)); out.push(out[0]);
  return out;
}
function trimEnds(ll, m) {
  if (ll.length < 3) return ll;
  const G = geomOf(ll);
  if (G.total < m * 3) return ll;
  return slicePath(G, m, G.total - m);
}
function trackLen(track) {
  let s = 0;
  for (let i = 1; i < track.length; i++) s += distLL(track[i - 1], track[i]);
  return s;
}

/* =========================================================
   Map drawing (canvas, in the sketch's street style)
   ========================================================= */
function sizeCanvas(cv, fixed) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  let w, h;
  if (fixed) { w = fixed[0]; h = fixed[1]; } else { const r = cv.getBoundingClientRect(); w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height)); }
  cv.width = Math.round(w * (fixed ? 1 : dpr)); cv.height = Math.round(h * (fixed ? 1 : dpr));
  const ctx = cv.getContext('2d'); ctx.setTransform(fixed ? 1 : dpr, 0, 0, fixed ? 1 : dpr, 0, 0);
  return { ctx, w, h };
}
function drawMap(cv, o) {
  const { ctx, w, h } = sizeCanvas(cv, o.fixed);
  let P, cx, cy, scale;
  if (o.fit && o.fit.length) {
    P = proj(o.fit[0][0], o.fit[0][1]);
    const pts = o.fit.map(P.fwd);
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    const pad = o.pad || 1.15, bw = Math.max(c - a, o.minSpan || 60), bh = Math.max(d - b, o.minSpan || 60);
    scale = Math.min(w / (bw * pad), h / (bh * pad));
    cx = (a + c) / 2; cy = (b + d) / 2;
  } else {
    P = proj(o.center[0], o.center[1]); cx = 0; cy = 0; scale = w / o.span;
  }
  const X = (x) => (x - cx) * scale + w / 2, Y = (y) => h / 2 - (y - cy) * scale;
  ctx.fillStyle = o.dark ? C.ink : C.streetBg; ctx.fillRect(0, 0, w, h);

  const g = S.graph;
  let useGraph = false, ox = 0, oy = 0;
  const wantGraph = o.streets === undefined || o.streets === true;
  if (wantGraph && g) {
    [ox, oy] = P.fwd([g.lat0, g.lon0]);
    useGraph = Math.hypot(cx - ox, cy - oy) < g.R;
  }
  if (useGraph) {
    const minX = cx - w / 2 / scale - ox, maxX = cx + w / 2 / scale - ox, minY = cy - h / 2 / scale - oy, maxY = cy + h / 2 / scale - oy;
    const poly = (list, fill) => {
      ctx.fillStyle = fill;
      for (const pl of list) {
        if (pl.maxX < minX || pl.minX > maxX || pl.maxY < minY || pl.minY > maxY) continue;
        ctx.beginPath(); pl.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x + ox), Y(y + oy)) : ctx.moveTo(X(x + ox), Y(y + oy)))); ctx.closePath(); ctx.fill();
      }
    };
    if (!o.dark) { poly(g.areas.park, C.park); poly(g.areas.water, C.water); }
    else { poly(g.areas.water, 'rgba(185,211,230,.10)'); }
    ctx.strokeStyle = o.dark ? 'rgba(255,255,255,.13)' : '#FFFFFF';
    ctx.lineWidth = clamp(9 * scale, 1, o.dark ? 3 : 4.5); ctx.lineCap = 'round';
    ctx.beginPath();
    const E = g.edges;
    for (let i = 0; i < E.length; i += 4) {
      if ((E[i] < minX && E[i + 2] < minX) || (E[i] > maxX && E[i + 2] > maxX) || (E[i + 1] < minY && E[i + 3] < minY) || (E[i + 1] > maxY && E[i + 3] > maxY)) continue;
      ctx.moveTo(X(E[i] + ox), Y(E[i + 1] + oy)); ctx.lineTo(X(E[i + 2] + ox), Y(E[i + 3] + oy));
    }
    ctx.stroke();
  } else if (o.streets !== 'none') {
    const step = o.grid || 16;
    ctx.strokeStyle = o.dark ? 'rgba(255,255,255,.07)' : '#FFFFFF'; ctx.lineWidth = o.dark ? Math.max(2, step / 8) : 2.5;
    ctx.beginPath();
    for (let x = step / 2; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = step / 2; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  }
  for (const Lr of o.layers || []) {
    if (!Lr.ll || Lr.ll.length < 2) continue;
    ctx.save();
    ctx.globalAlpha = Lr.alpha ?? 1; ctx.strokeStyle = Lr.color; ctx.lineWidth = Lr.width;
    ctx.setLineDash(Lr.dash || []); ctx.lineJoin = 'round'; ctx.lineCap = Lr.dash ? 'butt' : 'round';
    ctx.beginPath();
    Lr.ll.forEach((p, i) => { const [x, y] = P.fwd(p); i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)); });
    ctx.stroke(); ctx.restore();
  }
  for (const hd of o.hide || []) {
    const [x, y] = P.fwd(hd.ll), r = Math.max(hd.minPx || 18, hd.m * scale);
    ctx.save(); ctx.fillStyle = 'rgba(19,35,28,.92)'; ctx.beginPath(); ctx.arc(X(x), Y(y), r, 0, 7); ctx.fill();
    ctx.setLineDash([r / 5, r / 4]); ctx.strokeStyle = C.pale; ctx.lineWidth = Math.max(1.5, r / 40); ctx.stroke(); ctx.restore();
  }
  for (const m of o.marks || []) {
    const [x, y] = P.fwd(m.ll), px = X(x), py = Y(y);
    ctx.save();
    if (m.kind === 'start') { ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = C.you; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fill(); ctx.stroke(); }
    else if (m.kind === 'you') { ctx.fillStyle = 'rgba(29,78,216,.15)'; ctx.beginPath(); ctx.arc(px, py, Math.max(10, (m.acc || 0) * scale), 0, 7); ctx.fill(); ctx.fillStyle = C.you; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill(); ctx.stroke(); }
    else if (m.kind === 'join') { ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  for (const r of o.rings || []) {
    const [x, y] = P.fwd(r.ll);
    ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(X(x), Y(y), r.m * scale, 0, 7); ctx.stroke(); ctx.restore();
  }
  return { P, X, Y, scale, w, h };
}
function drawThumb(cv, r, opt = {}) {
  drawMap(cv, { fit: r.latlngs, pad: opt.pad || 1.22, streets: opt.streets, layers: [{ ll: r.latlngs, color: C.accent, width: opt.width || 2.6 }] });
}

/* =========================================================
   Network
   ========================================================= */
async function reverseGeocode(lat, lon) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${lat}&lon=${lon}`, { headers: { Accept: 'application/json' } });
    const j = await r.json();
    const a = j.address || {};
    return a.suburb || a.neighbourhood || a.city || a.town || a.village || 'Near you';
  } catch { return 'Near you'; }
}
/* =========================================================
   Background worker: surprise walks, neighbourhood, drawings
   ========================================================= */
const SPEED_WALK = 4.4; // km/h
const NOUN = { Dragon: 'dragon', Heart: 'heart', Star: 'star', Sun: 'sun', Fish: 'fish', Cat: 'cat', House: 'house', Lightning: 'lightning bolt', Tree: 'tree', Rocket: 'rocket', Moon: 'moon', Arrow: 'arrow',
  Mountains: 'mountain range', Heartbeat: 'heartbeat', Snake: 'snake', Spiral: 'spiral', Wave: 'wave', Bird: 'bird', 'Question mark': 'question mark',
  Owl: 'owl', Crown: 'crown', Whale: 'whale', Butterfly: 'butterfly', Diamond: 'diamond' };
const routeMins = (km) => (km / SPEED_WALK) * 60;
const AREA_HALF = 5000; // new local maps are 10 × 10 km
const hoodHalf = () => (S.hood && S.hood.half) || 10000; // maps saved by older versions are 20 × 20 km
let bg = null;

function startWorker() {
  if (bg || typeof Worker === 'undefined' || !location.protocol.startsWith('http')) return;
  try { bg = new Worker('worker.js'); } catch { bg = null; return; }
  bg.onmessage = (e) => onBg(e.data);
  bg.onerror = (e) => console.error('worker', e.message);
  bg.postMessage({ type: 'loadHood' });
}
function insideHood(here, margin = 300) {
  if (!S.hood || !here) return false;
  const P = proj(S.hood.center[0], S.hood.center[1]), [x, y] = P.fwd(here);
  return Math.abs(x) < hoodHalf() - margin && Math.abs(y) < hoodHalf() - margin;
}
function onBg(m) {
  switch (m.type) {
    case 'hoodReady': S.hood = m.meta; persist('hood'); refreshHome(); if (S.route && !S.graph) requestClip(); break;
    case 'noHood': S.hood = null; persist('hood'); S.treasures = []; S.treasureJob = null; drawPins(); refreshHome(); break;
    case 'treasures': S.treasures = m.list; if (m.done) S.treasureJob = null; treasuresChanged(); if (m.done) ensureSpecialTreasures(); break;
    case 'treasureJob': S.treasureJob = { made: m.made, want: m.want }; refreshPoolLine(); break;
    case 'treasure':
      if (!S.treasures.some((t) => t.id === m.t.id)) S.treasures.push(m.t);
      S.treasureJob = { made: m.made, want: m.want }; treasuresChanged(); break;
    case 'treasuresDone':
      S.treasureJob = null; treasuresChanged();
      if (S.announceT) { S.announceT = false; toast(`${m.count} treasure routes are hidden in your local map. Look for the pins!`); }
      ensureSpecialTreasures(); break;
    case 'dlProgress': S.hoodJob = { ...m }; updateHoodJob(); break;
    case 'downloaded':
      S.hood = m.meta; persist('hood'); S.hoodJob = null; S.ui = S.route ? 'ready' : 'plan'; exitArea();
      S.treasures = []; S.announceT = true; drawPins();
      toast('Local map saved. Now hiding treasure routes in it…');
      refreshHome(true); break;
    case 'sProgress': if (S.ui === 'working' && S.work) { S.work.label = m.label; S.work.pct = m.pct; updateWork(); } break;
    case 'surprise': gotSurprise(m); break;
    case 'clip': if (S.route && m.id === S.route.id) S.graph = m.clip; break;
    case 'error': onBgError(m); break;
  }
}
function onBgError(m) {
  const aborted = m.name === 'AbortError';
  if (m.job === 'surprise') {
    if (aborted || S.ui !== 'working') return;
    S.ui = 'error'; S.work = null;
    S.err = !navigator.onLine ? "You're offline. Download your neighbourhood to plan walks without signal."
      : m.message === 'nostreets' ? 'There are almost no mapped paths around you. Try again from somewhere with more streets.'
      : m.message === 'noroute' ? "Couldn't find a walk that length from here. Try a different length."
      : "The street map servers didn't answer. They get busy at times. Wait a minute and try again.";
    sheet();
  } else if (m.job === 'download') {
    if (aborted) { S.hoodJob = null; S.ui = 'area'; toast('Download cancelled.'); refreshHome(true); return; }
    S.hoodJob = { error: m.message === 'nostreets' ? 'There are no mapped paths in that square. Move it over streets and try again.'
      : "The street map servers didn't answer partway through. They get busy at times. Try again in a few minutes, ideally on Wi‑Fi." };
    updateHoodJob(true);
  } else if (m.job === 'treasures') { S.treasureJob = null; refreshPoolLine(); }
}
async function placeName(c) {
  const n = await Promise.race([reverseGeocode(c[0], c[1]), new Promise((r) => setTimeout(() => r('Near you'), 3500))]);
  return n === 'Near you' ? null : n;
}

/* ---------- plain surprise walk ---------- */
function surprise() {
  if (S.ui === 'working') return;
  if (!S.here) { toast('Still finding you…'); return; }
  if (!bg) { S.ui = 'error'; S.err = 'Planning needs Shape Walk to be opened from its web address (https), not as a file.'; sheet(); return; }
  if (!navigator.onLine && !insideHood(S.here, 1500)) { S.ui = 'error'; S.err = "You're offline. Download your neighbourhood to plan walks without signal."; sheet(); return; }
  if (S.precalc) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; }
  S.ui = 'working'; S.err = null;
  S.work = { label: insideHood(S.here, 1500) ? 'Picking a route…' : 'Finding a surprise walk…', pct: 8 };
  sheet();
  bg.postMessage({ type: 'surprise', here: S.here, km: S.plan.km, loop: S.plan.loop });
}
async function gotSurprise(m) {
  if (S.ui !== 'working') return; // cancelled meanwhile
  const r = m.route;
  S.graph = m.clip;
  S.route = { id: uid(), kind: 'walk', name: r.closed ? 'Surprise loop' : 'Surprise walk', like: null, closed: r.closed, km: r.km,
    latlngs: r.latlngs, city: S.cityName || 'your streets', mode: 'foot', created: Date.now() };
  S.ui = 'ready'; S.work = null; persist('route');
  sheet(); showStartOnMap();
}
function requestClip() {
  if (bg && S.hood && S.route && insideHood(S.route.latlngs[0], 0)) bg.postMessage({ type: 'clip', id: S.route.id, latlngs: S.route.latlngs });
}

/* ---------- treasure routes hidden in the local map ----------
   The worker fits special pictures to the streets of the downloaded 10 × 10 km map.
   Each one's starting point is a pin on the map; walk it to reveal the picture and score points. */
// The mystery-drawing pre-calculation of earlier versions is retired; these stay as no-ops for older call sites.
function maybePrecalc() {}
function restartPrecalc() {}
function prunePool() {}
const unfoundCount = () => S.treasures.filter((t) => !S.scores[t.id]).length;
function updateBadge() {
  const n = unfoundCount();
  try { if ('setAppBadge' in navigator) { n ? navigator.setAppBadge(n).catch(() => {}) : navigator.clearAppBadge().catch(() => {}); } } catch {}
  const dot = $('#toolDot'); if (dot) dot.hidden = !toolDot();
}
const toolDot = () => !S.seen.drawings;
function treasuresChanged() {
  drawPins();
  refreshPoolLine();
  checkNear(true);
  if (current === 'drawings') views.drawings();
}
const specialAsked = new Set();
/** Make sure every unlocked special drawing has a treasure route of its own in the local map. */
function ensureSpecialTreasures() {
  if (!bg || !S.hood || S.treasureJob) return;
  const missing = unlockedSpecials().filter((n) => !S.treasures.some((t) => t.name === n) && !specialAsked.has(n));
  if (!missing.length) return;
  missing.forEach((n) => specialAsked.add(n));
  S.treasureJob = { made: S.treasures.length, want: S.treasures.length + missing.length };
  bg.postMessage({ type: 'treasures', specials: missing });
}
function treasureRoute(t) {
  return { id: t.id, kind: 'treasure', name: t.name, like: NOUN[t.name] || t.name.toLowerCase(), closed: true, km: t.km, latlngs: t.latlngs,
    city: S.cityName || 'your streets', mode: 'foot', created: Date.now(), special: !!t.special };
}
const findT = (id) => S.treasures.find((t) => t.id === id);

/* pins on the live map */
const pins = new Map();
function pinHtml(t) {
  const sc = S.scores[t.id];
  return `<svg viewBox="0 0 40 50" width="40" height="50" aria-hidden="true">
    <path d="M20 48C20 48 4 30 4 18a16 16 0 0132 0c0 12-16 30-16 30z" fill="${sc ? C.ink : C.accent}" stroke="#FFFFFF" stroke-width="3"/>
    ${sc ? `<path transform="translate(9 7) scale(.92)" d="${STAR_PATH}" fill="#F2C14E"/>` : `<text x="20" y="25" text-anchor="middle" font-family="Space Grotesk, system-ui, sans-serif" font-weight="700" font-size="18" fill="#FFFFFF">?</text>`}
  </svg>`;
}
function drawPins() {
  if (!map) { pins.clear(); return; }
  const want = new Set(S.treasures.map((t) => t.id));
  for (const [id, mk] of pins) if (!want.has(id)) { mk.remove(); pins.delete(id); }
  const hide = S.ui === 'area' || S.ui === 'hoodDl';
  for (const t of S.treasures) {
    let mk = pins.get(t.id);
    if (!mk) {
      const wrap = document.createElement('div');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tpin';
      b.addEventListener('click', (e) => { e.stopPropagation(); selectTreasure(t.id); });
      wrap.appendChild(b);
      mk = new maplibregl.Marker({ element: wrap, anchor: 'bottom' }).setLngLat([t.latlngs[0][1], t.latlngs[0][0]]).addTo(map);
      pins.set(t.id, mk);
    }
    const b = mk.getElement().querySelector('.tpin');
    const sc = S.scores[t.id];
    b.innerHTML = pinHtml(t);
    b.classList.toggle('found', !!sc);
    b.classList.toggle('sel', S.selT === t.id && S.ui === 'treasure');
    b.hidden = hide;
    b.setAttribute('aria-label', sc ? `${cap(NOUN[t.name] || t.name)} treasure route, best ${sc.best} points` : `Hidden treasure route, ${t.km.toFixed(1)} km`);
  }
}
function selectTreasure(id) {
  if (S.ui === 'working' || S.ui === 'hoodDl' || S.ui === 'area') return;
  const t = findT(id); if (!t) return;
  closeTools();
  S.selT = id; S.ui = 'treasure';
  if (startMark) { startMark.remove(); startMark = null; }
  sheet(); drawPins();
  if (map) map.easeTo({ center: [t.latlngs[0][1], t.latlngs[0][0]], zoom: Math.max(map.getZoom(), 14.5), padding: mapPadding(), duration: 500 });
}
function nearestTreasure() {
  if (!S.here || !S.treasures.length) return null;
  let best = null, bd = Infinity;
  for (const t of S.treasures) { const d = distLL(S.here, t.latlngs[0]); if (d < bd) { bd = d; best = t; } }
  return best ? { t: best, d: bd } : null;
}

/* "You're just 120 m away from a treasure route!" */
const NEAR_M = 300, NEAR_AGAIN = 6 * 3600e3;
let nearAt = 0;
function checkNear(force) {
  if (!S.here || !S.treasures.length || S.settings.alerts === false) return;
  if (W && !W.done) return; // not while walking
  if (!force && Date.now() - nearAt < 8000) return;
  nearAt = Date.now();
  const n = nearestTreasure();
  if (!n || n.d > NEAR_M) return;
  if (Date.now() - (S.notified[n.t.id] || 0) < NEAR_AGAIN) return;
  S.notified[n.t.id] = Date.now(); persist('notified');
  const msg = `You're just ${fmtDist(n.d)} away from a treasure route!`;
  toast(msg);
  notifyPhone(msg, n.t.id);
}
function notifyPhone(body, id) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = { body, tag: 'treasure-' + id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './#treasure/' + id } };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then((r) => r.showNotification('Shape Walk', opts)).catch(() => {});
    else new Notification('Shape Walk', opts);
  } catch {}
}
async function askAlerts() {
  if (!('Notification' in window)) { toast("This browser can't show notifications. You'll still see alerts while Shape Walk is open."); return; }
  if (Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} }
  toast(Notification.permission === 'granted' ? "Treasure alerts are on. We'll tell you when you're near one." : "Notifications are blocked for Shape Walk. You'll still see alerts while it's open.");
}

/* Scoring a treasure run: up to 700 for staying on the line, up to 300 for pace, minus 40 per wrong turn (at most 200). */
function treasureScore(rec) {
  const expectMs = (rec.plannedKm / SPEED_WALK) * 3600e3;
  const pace = rec.durationMs > 0 ? expectMs / rec.durationMs : 0; // 1 = 4.4 km/h
  const paceBonus = Math.round(300 * clamp((pace - 0.6) / 0.6, 0, 1));
  const line = Math.round(rec.pct * 700);
  const penalty = Math.min(200, rec.wrong * 40);
  return { score: clamp(line + paceBonus - penalty, 0, 1000), line, pace: paceBonus, penalty };
}

/* =========================================================
   GPX and files
   ========================================================= */
function gpxXml(tracks) {
  const t = tracks.map(({ name, ll }) => `<trk><name>${esc(name)}</name><trkseg>\n${ll.map(([a, b]) => `<trkpt lat="${a.toFixed(6)}" lon="${b.toFixed(6)}"></trkpt>`).join('\n')}\n</trkseg></trk>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Shape Walk" xmlns="http://www.topografix.com/GPX/1/1">\n${t}\n</gpx>\n`;
}
const slug = (s) => String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'shape-walk';
async function shareOrSave(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function exportGpx(tracks, filename) {
  shareOrSave(new Blob([gpxXml(tracks)], { type: 'application/gpx+xml' }), filename, 'Shape Walk route');
}

/* =========================================================
   Location and compass
   ========================================================= */
function getPosition(timeout = 15000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('nogeo'));
    navigator.geolocation.getCurrentPosition((p) => res(p), (e) => rej(e), { enableHighAccuracy: true, timeout, maximumAge: 20000 });
  });
}
async function locationGranted() {
  try { const p = await navigator.permissions.query({ name: 'geolocation' }); return p.state === 'granted'; } catch { return false; }
}
let heading = null, compassOn = false;
function onOrient(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) h = (360 - e.alpha) % 360;
  if (h == null) return;
  const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  heading = (h + so + 360) % 360;
  updateArrow();
}
const compassNeedsTap = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
async function enableCompass() {
  if (compassOn) return true;
  try {
    if (compassNeedsTap()) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return false; }
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onOrient);
    else window.addEventListener('deviceorientation', onOrient);
    compassOn = true; return true;
  } catch { return false; }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
function say(text) {
  if (!W || W.paused) return;
  if (!S.settings.voice) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1; speechSynthesis.speak(u); } catch {}
}

/* =========================================================
   The walk engine
   ========================================================= */
let W = null, G = null, simTimer = null, lastSave = 0;
function newWalk(r, ll, sim) {
  return { id: uid(), routeId: r.id, name: r.name, kind: r.kind, like: r.like || null, closed: !!r.closed, city: r.city, mode: r.mode, ll, sim: !!sim,
    startedAt: Date.now(), pausedAt: null, pausedMs: 0, paused: false, s: 0, onLen: 0, skipped: 0, wrong: 0, off: false, offStreak: 0,
    detour: null, d: 0, proj: null, track: [], said: {}, fix: null, acc: null, weak: false, denied: false, done: false };
}
function saveActive(force) {
  const t = Date.now();
  if (!force && t - lastSave < 4000) return;
  lastSave = t;
  if (W && !W.done) LS.set('active', { ...W, savedAt: t });
}
async function startWalk(sim) {
  const r = S.route; if (!r) return;
  const compassP = enableCompass(); // must start inside the tap on iPhone
  if (!compassOn) heading = null;
  let ll = r.latlngs;
  if (!sim) {
    try {
      const p = await getPosition();
      S.here = [p.coords.latitude, p.coords.longitude];
      if (r.closed && r.kind !== 'treasure') ll = rotateToNearest(ll, S.here); // treasure routes always start at their pin
    } catch (e) {
      toast(e && e.code === 1 ? "Location is off for Shape Walk. Turn it on in your phone's settings, then try again." : "Couldn't get your location yet. Step outside and try again.");
      return;
    }
  }
  await compassP;
  W = newWalk(r, ll, sim); G = geomOf(ll);
  if (!sim && S.here && distLL(S.here, ll[0]) > 20) W.detour = { s: 0, x: G.xy[0][0], y: G.xy[0][1], approach: true };
  saveActive(true);
  go('walk');
}
function startTracking() {
  if (!W || W.done) return;
  keepAwake(true);
  if (W.sim) {
    if (!simTimer) simTimer = setInterval(simStep, 700);
    return;
  }
  locStart(); // the app-wide watcher feeds the walk (see Location below)
  if (LOC.denied) { W.denied = true; locAskAgain(); }
}
function stopTracking() {
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
  keepAwake(false);
}
// Preview mode: walks the route by itself, with one wrong turn a third of the way in.
function simStep() {
  if (!W || W.paused || W.done) return;
  W.simS = (W.simS || 0) + 16;
  const total = G.total, s = Math.min(W.simS, total);
  let p = pointAt(G, s);
  const a = pointAt(G, Math.max(0, s - 3)), b = pointAt(G, Math.min(total, s + 3));
  const brg = bearingXY(a, b);
  const w0 = total * 0.33;
  if (s > w0 && s < w0 + 160 && !W.simDone) {
    const k = s - w0, off = k < 80 ? k * 0.6 : (160 - k) * 0.6;
    const nx = Math.cos((brg * Math.PI) / 180), ny = -Math.sin((brg * Math.PI) / 180);
    p = [p[0] + nx * off, p[1] + ny * off];
    if (k > 150) W.simDone = true;
  }
  p = [p[0] + (Math.random() - 0.5) * 4, p[1] + (Math.random() - 0.5) * 4];
  const ll = G.P.inv(p);
  heading = compassOn && heading != null && !W.sim ? heading : brg;
  onFix(ll[0], ll[1], 6, brg, 4);
}
function onFix(lat, lon, acc, gpsHeading, speed) {
  if (!W || W.done) return;
  W.fix = [lat, lon]; W.acc = acc; W.denied = false;
  if (W.paused) { updateWalk(); return; }
  if (acc > 60) { W.weak = true; updateWalk(); return; }
  W.weak = false;
  if (!compassOn || heading == null || W.sim) { if (gpsHeading != null && !isNaN(gpsHeading) && (speed ?? 0) > 0.6) heading = gpsHeading; }
  const p = G.P.fwd([lat, lon]);
  const moved = W.lastP ? Math.hypot(p[0] - W.lastP[0], p[1] - W.lastP[1]) : 0;
  W.lastP = p;
  const reach = W.s + Math.min(400, moved * 1.5 + 40);
  const lt = W.track[W.track.length - 1];
  if (!lt || distLL(lt, [lat, lon]) > 4) W.track.push(round6([lat, lon]));

  if (W.detour) {
    const pr = projectOnRoute(G, p, W.s - 10, W.s + (W.detour.approach ? 60 : 400));
    if (pr && pr.d < 20) {
      const ap = W.detour.approach; W.detour = null; W.s = Math.max(W.s, pr.s); W.d = pr.d;
      if (ap) { W.startedAt = Date.now(); W.pausedMs = 0; W.track = [round6([lat, lon])]; } // the clock and the trace start at the start
      say(ap ? (W.kind === 'treasure' ? 'You are at the treasure. The clock is running. Follow the arrow.' : 'You are at the start. Follow the arrow.') : 'Back on the drawing.');
    }
    else W.d = pr ? pr.d : 0;
  } else {
    let pr = projectOnRoute(G, p, W.s - 40, reach);
    if (!pr || pr.d > 45) {
      const ahead = projectOnRoute(G, p, W.s + 400, G.total);
      if (ahead && ahead.d < 20) { W.skipped += ahead.s - W.s; W.s = ahead.s; pr = ahead; }
    }
    if (pr) {
      if (pr.s > W.s) { const ds = pr.s - W.s; if (pr.d <= 25 && ds < 150 && !W.off) W.onLen += ds; else W.skipped += ds; W.s = pr.s; }
      W.d = pr.d; W.proj = [pr.x, pr.y];
      if (pr.d > 30) {
        W.offStreak++;
        if (!W.off && W.offStreak >= 2) { W.off = true; W.wrong++; say(`You missed the turn. You are ${Math.round(pr.d / 5) * 5} metres off the line.`); }
      } else {
        W.offStreak = 0;
        if (W.off && pr.d < 18) { W.off = false; say('Back on the line.'); }
      }
    }
  }
  // turn announcements
  const nt = nextTurn();
  if (nt && !W.off && !W.detour) {
    const dist = nt.t.s - W.s, key = nt.i;
    if (dist < 60 && dist > 20 && !W.said[key + 'f']) { W.said[key + 'f'] = 1; say(`In ${Math.round(dist / 10) * 10} metres, ${turnText(nt.t)}.`); }
    if (dist <= 15 && !W.said[key + 'n']) { W.said[key + 'n'] = 1; W.said[key + 'f'] = 1; say(cap(turnText(nt.t)) + '.'); }
  }
  if (G.total - W.s < 25 && !W.detour) { finishWalk(false); return; }
  saveActive();
  updateWalk();
}
function nextTurn() {
  for (let i = 0; i < G.turns.length; i++) if (G.turns[i].s > W.s + 3) return { t: G.turns[i], i };
  return null;
}
function skipStretch() {
  if (!W || !W.fix) return;
  const p = G.P.fwd(W.fix);
  const pr = projectOnRoute(G, p, W.s + 20, Math.min(G.total, W.s + 1200));
  if (!pr) return;
  W.skipped += Math.max(0, pr.s - W.s);
  W.detour = { s: pr.s, x: pr.x, y: pr.y, blocked: false };
  W.s = pr.s; W.off = false; W.offStreak = 0;
  say('Head for the line where the arrow points.');
  saveActive(true); updateWalk();
}
function pathBlocked() {
  if (!W) return;
  const nt = nextTurn();
  const target = Math.min(G.total - 5, nt && nt.t.s - W.s > 25 ? nt.t.s + 10 : W.s + 150);
  const p = pointAt(G, target);
  W.onLen += Math.max(0, target - W.s);
  W.detour = { s: target, x: p[0], y: p[1], blocked: true };
  W.s = target; W.off = false; W.offStreak = 0;
  say('Find a way around. The arrow points to where the drawing carries on.');
  toast("Find your way around. Blocked stretches don't cost stars.");
  saveActive(true); updateWalk();
}
function togglePause() {
  if (!W) return;
  if (W.paused) { W.pausedMs += Date.now() - W.pausedAt; W.paused = false; W.pausedAt = null; }
  else { W.paused = true; W.pausedAt = Date.now(); try { speechSynthesis.cancel(); } catch {} }
  saveActive(true); updateWalk();
}
/** After a plain walk: does the loop you walked happen to look like something? Only said when it clearly does. */
function looksLikeShape(ll) {
  if (ll.length < 20 || distLL(ll[0], ll[ll.length - 1]) > 200) return null;
  const P = proj(ll[0][0], ll[0][1]), pts = simplifyLL(ll, 200).map(P.fwd);
  const circ = shapeSimilarity(pts, CIRCLE).sim;
  let best = null, bs = 0;
  for (const [n, sh] of Object.entries(SHAPES)) { const m = shapeSimilarity(pts, sh); if (m.sim > bs) { bs = m.sim; best = n; } }
  const match = 1 - Math.sqrt(Math.max(0, 2 - 2 * bs)) / 0.6;
  return bs - circ > 0.03 && match > 0.55 ? NOUN[best] : null;
}
function finishWalk(partial) {
  if (!W || W.done) return;
  W.done = true; stopTracking();
  if (W.paused) W.pausedMs += Date.now() - W.pausedAt;
  const total = G.total;
  const pct = clamp(W.onLen / total, 0, 1);
  const stars = pct >= 0.95 && W.wrong <= 1 ? 3 : pct >= 0.8 ? 2 : pct >= 0.4 ? 1 : 0;
  const track = W.track.length > 1 ? W.track : [];
  const rec = {
    id: W.id, routeId: W.routeId, name: W.name, kind: W.kind, like: W.like, closed: !!W.closed, city: W.city, mode: W.mode, date: Date.now(),
    plannedKm: +(total / 1000).toFixed(2), walkedKm: +(trackLen(track) / 1000).toFixed(2), pct: +pct.toFixed(3), wrong: W.wrong,
    durationMs: Date.now() - W.startedAt - W.pausedMs, stars, partial: partial && pct < 0.97, sim: W.sim,
    planned: simplifyLL(W.ll, 600), track: simplifyLL(track, 900), saved: false,
  };
  if (W.kind === 'walk') rec.looksLike = looksLikeShape(track);
  if (W.kind === 'treasure') {
    Object.assign(rec, treasureScore(rec), { special: !!SPECIAL_SHAPES[W.name] });
    const prev = S.scores[W.routeId];
    rec.prevBest = prev ? prev.best : null;
    if (!W.sim && rec.pct >= 0.5) {
      rec.firstFind = !prev; rec.newBest = !!prev && rec.score > prev.best;
      const now = Date.now();
      S.scores[W.routeId] = prev
        ? { ...prev, best: Math.max(prev.best, rec.score), stars: Math.max(prev.stars, stars), runs: prev.runs + 1, last: now }
        : { name: W.name, best: rec.score, stars, runs: 1, first: now, last: now };
      persist('scores');
      if (rec.firstFind) { S.seen.drawings = false; persist('seen'); }
    }
  }
  if (!W.sim && rec.pct >= 0.5) {
    migrateLog();
    S.log.push(logEntry(rec)); persist('log');
    rec.newBadges = checkMilestones();
    rec.streak = progressStats().cur;
    if (rec.newBadges.some((id) => id.startsWith('special-'))) { S.seen.drawings = false; persist('seen'); setTimeout(ensureSpecialTreasures, 500); }
    pushMine();
    shareEvents(rec.newBadges, rec);
  }
  S.last = rec; persist('last');
  LS.del('active');
  S.pool = S.pool.filter((p) => p.id !== W.routeId); persist('pool');
  if (W.kind === 'shape') { S.recentShapes = [W.name, ...S.recentShapes.filter((n) => n !== W.name)].slice(0, 4); persist('recentShapes'); }
  S.route = null; S.graph = null; S.ui = 'plan'; S.selT = null; persist('route');
  say(stars === 3 ? 'Finished. Three stars!' : 'Finished. Well walked.');
  W = null; G = null;
  go('result/last');
}

/* =========================================================
   Router and actions
   ========================================================= */
let current = null;
let ACT = {}, INPUT = {};
const views = {};
function go(hash) {
  if (location.hash === '#' + hash) render(); else location.hash = hash;
}
function render() {
  const [name, ...rest] = (location.hash.slice(1) || 'home').split('/');
  const arg = rest.length ? decodeURIComponent(rest.join('/')) : undefined;
  if (current === 'walk' && name !== 'walk') stopTracking();
  if (current === 'home' && name !== 'home') leaveHome();
  const v = !SESSION ? 'login' : views[name] ? name : 'home';
  current = v; ACT = {}; INPUT = {};
  views[v](arg);
  if (v !== 'walk') window.scrollTo(0, 0);
}
app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !app.contains(el)) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
app.addEventListener('input', (e) => { const fn = INPUT[e.target.dataset.in]; if (fn) fn(e.target, e); });
app.addEventListener('change', (e) => { const fn = INPUT[e.target.dataset.in + ':change']; if (fn) fn(e.target, e); });
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input[type=text], input[type=search]')) { const fn = ACT[e.target.dataset.enter]; if (fn) { e.preventDefault(); e.target.blur(); fn(e.target, e); } }
});
window.addEventListener('hashchange', render);

let toastTimer = null;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  t.classList.toggle('top', current === 'home');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3600);
}
const backLink = (href, label) => `<a class="back" href="#${href}">${I.back}${esc(label)}</a>`;

/* ---------- Home: live map, length, loop, surprise ---------- */
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let map = null, youMarker = null, startMark = null, firstFix = true, lastHereSaved = 0, mapFailed = false;

function leaveHome() {
  if (map) { try { map.remove(); } catch {} map = null; }
  youMarker = startMark = null; pins.clear(); closeTools();
}
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
function mapPadding() {
  const sh = $('#sheet');
  return { top: 70, left: 16, right: 16, bottom: (sh ? sh.offsetHeight : 300) + 16 };
}
// Accuracy circle as a polygon in metres, so it scales with the map.
function circlePoly(c, m) {
  const P = proj(c[0], c[1]), ring = [];
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; const q = P.inv([Math.cos(a) * m, Math.sin(a) * m]); ring.push([q[1], q[0]]); }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} };
}
function initMap() {
  const el = $('#map');
  const c = S.here || S.lastHere;
  firstFix = !S.here;
  if (!window.maplibregl || !webglOK() || mapFailed) { useFallback(); return; }
  try {
    map = new maplibregl.Map({
      container: el,
      style: 'map-style.json',
      center: c ? [c[1], c[0]] : [0, 30],
      zoom: c ? 15.5 : 1.5,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
      touchPitch: false,
    });
  } catch { useFallback(); return; }
  map.touchZoomRotate.disableRotation();
  drawPins();
  let tileErrors = 0, loaded = false;
  const fail = () => { if (!mapFailed && map) { mapFailed = true; toast("The map couldn't load. You can still plan and walk."); setTimeout(useFallback, 0); } };
  // If the map hasn't started within 12 s (no connection, server down), use the app's own drawn map instead.
  const startTimer = setTimeout(() => { if (!loaded) fail(); }, 12000);
  map.on('error', (e) => {
    const msg = String((e && e.error && e.error.message) || '');
    if (/sprite|glyph/i.test(msg)) return; // icons and label fonts are optional
    if (e.tile) { if (++tileErrors > 12) fail(); return; } // a few missing tiles are fine
    if (!loaded) fail(); // the style or the tile index itself didn't load
  });
  map.on('load', () => {
    loaded = true; clearTimeout(startTimer);
    map.addSource('acc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': C.you, 'fill-opacity': 0.12 } });
    updateYou();
  });
  updateYou();
}
function useFallback() {
  if (map) { try { map.remove(); } catch {} map = null; }
  youMarker = startMark = null; pins.clear();
  const el = $('#map'); if (!el) return;
  el.innerHTML = '<canvas id="fallbackMap" style="width:100%;height:100%;display:block"></canvas>';
  drawFallback();
}
function drawFallback() {
  const cv = $('#fallbackMap'); if (!cv) return;
  const c = S.here || S.lastHere || [0, 0];
  const marks = S.here ? [{ ll: S.here, kind: 'you', acc: S.hereAcc }] : [];
  if (S.ui === 'ready' && S.route) marks.unshift({ ll: S.route.latlngs[0], kind: 'start' });
  drawMap(cv, { center: c, span: 900, marks });
}
function dotEl(cls) { const d = document.createElement('div'); d.className = cls; return d; }
function updateYou() {
  if (!map) { drawFallback(); return; }
  if (!S.here) return;
  const ll = [S.here[1], S.here[0]];
  if (!youMarker) youMarker = new maplibregl.Marker({ element: dotEl('you-dot') }).setLngLat(ll).addTo(map);
  else youMarker.setLngLat(ll);
  const src = map.getSource && map.isStyleLoaded() && map.getSource('acc');
  if (src) src.setData(circlePoly(S.here, Math.min(S.hereAcc || 30, 300)));
  if (firstFix) { firstFix = false; if (S.ui === 'ready') showStartOnMap(); else map.jumpTo({ center: ll, zoom: 15.5 }); }
}
/* ---------- Location: one app-wide watch that keeps itself alive ----------
   Runs on every screen. Restarts if the GPS goes quiet (common after the phone sleeps),
   retries with growing pauses when there's no signal, and if location was refused,
   asks again when you come back to the app, tap Try again, or change the permission. */
const LOC = { id: null, last: 0, denied: false, retryT: null, backoff: 1500, dog: null, lastTry: 0 };
function locStart() {
  if (!navigator.geolocation) { if (S.locErr !== 2) { S.locErr = 2; locChanged(); } return; }
  if (LOC.id != null) return;
  clearTimeout(LOC.retryT); LOC.retryT = null;
  LOC.lastTry = Date.now();
  LOC.id = navigator.geolocation.watchPosition(locOk, locErr, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  if (!LOC.dog) LOC.dog = setInterval(locWatchdog, 10000);
}
function locStop() { if (LOC.id != null) { navigator.geolocation.clearWatch(LOC.id); LOC.id = null; } }
function locRestart() { locStop(); locStart(); }
function locAskAgain() { LOC.denied = false; LOC.backoff = 1500; if (S.locErr === 1) { S.locErr = null; locChanged(); } locRestart(); }
function locChanged() { if (current === 'home') sheet(); }
function permState() {
  try { return navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state, () => 'unknown'); } catch { return Promise.resolve('unknown'); }
}
function locOk(p) {
  const c = p.coords, had = !!S.here, wasOff = S.locErr === 1;
  LOC.last = Date.now(); LOC.backoff = 1500; LOC.denied = false; clearTimeout(LOC.retryT);
  S.here = [c.latitude, c.longitude]; S.hereAcc = c.accuracy; S.locErr = null;
  if (Date.now() - lastHereSaved > 30000) { LS.set('lastHere', S.here); lastHereSaved = Date.now(); }
  if (W && !W.done && !W.sim) onFix(c.latitude, c.longitude, c.accuracy, c.heading, c.speed);
  else checkNear();
  if (current === 'home') {
    updateYou();
    if (wasOff) { sheet(); toast('Location is on. Thanks!'); }
    if (!had || wasOff) located();
  }
}
function locErr(e) {
  if (e.code === 1) { // refused
    LOC.denied = true; locStop();
    if (W && !W.sim) { W.denied = true; updateWalk(); }
    if (S.locErr !== 1) { S.locErr = 1; locChanged(); }
    return;
  }
  // No fix yet (indoors, weak signal) or position unavailable: try again after a growing pause.
  if (W && !W.sim && W.fix) { W.weak = true; updateWalk(); }
  locStop();
  clearTimeout(LOC.retryT);
  LOC.retryT = setTimeout(locStart, LOC.backoff);
  LOC.backoff = Math.min(30000, LOC.backoff * 2);
}
function locWatchdog() {
  if (document.visibilityState !== 'visible') return;
  checkNear();
  if (LOC.denied) {
    // If you've switched location back on in Settings, pick it up without a reload.
    permState().then((st) => {
      if (st === 'granted') locAskAgain();
      else if (st === 'denied' && Date.now() - LOC.lastTry > 15000) { LOC.lastTry = Date.now(); locStart(); } // silent check, no pop-up
    });
    return;
  }
  if (LOC.id == null && !LOC.retryT) { locStart(); return; }
  if (LOC.id != null && Date.now() - Math.max(LOC.last, LOC.lastTry) > 30000) locRestart(); // watch went quiet
}
function startHomeWatch() { locStart(); }
function located() {
  const b = $('[data-act=surprise]');
  if (b) { b.disabled = false; b.textContent = 'Surprise me'; }
  const l = $('#locLine'); if (l) l.hidden = true;
  if (S.ui === 'ready') sheet();
  refreshPoolLine(); checkNear(true);
  placeName(S.here).then((n) => { if (n) { S.cityName = n; persist('cityName'); } });
}
function maxReach(r) { let m = 0; for (const p of r.latlngs) m = Math.max(m, distLL(r.latlngs[0], p)); return m; }
function showStartOnMap() {
  if (!S.route) return;
  if (!map) { drawFallback(); return; }
  const st = S.route.latlngs[0];
  if (startMark) startMark.remove();
  startMark = new maplibregl.Marker({ element: dotEl('start-ring') }).setLngLat([st[1], st[0]]).addTo(map);
  // Frame the area the walk covers, without drawing the shape itself.
  const r = Math.max(200, maxReach(S.route));
  const P = proj(st[0], st[1]), sw = P.inv([-r, -r]), ne = P.inv([r, r]);
  map.fitBounds([[sw[1], sw[0]], [ne[1], ne[0]]], { padding: mapPadding(), maxZoom: 16, duration: 600 });
}
views.home = () => {
  app.innerHTML = `
  <div class="home">
    <div id="map" class="livemap" role="region" aria-label="Map of where you are"></div>
    <div class="home-top">
      <span class="brand">Shape Walk</span>
      <button type="button" class="toolbtn" id="toolBtn" data-act="tools" aria-label="Toolkit" aria-haspopup="true" aria-expanded="false" aria-controls="toolMenu">${I.tool}<i class="dot" id="toolDot" ${toolDot() ? '' : 'hidden'}></i></button>
    </div>
    <div class="toolmenu" id="toolMenu" hidden></div>
    <button type="button" class="recenter" data-act="recenter" aria-label="Centre the map on you">${I.locate}</button>
    <section class="sheet" id="sheet"></section>
  </div>`;
  ACT.recenter = () => {
    if (!S.here) { toast('Still finding you…'); return; }
    if (map) map.easeTo({ center: [S.here[1], S.here[0]], zoom: 16, padding: mapPadding() });
    else drawFallback();
  };
  ACT.tools = () => { const m = $('#toolMenu'); if (m && !m.hidden) closeTools(); else openTools(); };
  ACT.nearT = (b) => selectTreasure(b.dataset.id);
  ACT.newMap = () => enterArea();
  if (S.ui === 'treasure' && !findT(S.selT)) S.ui = S.route ? 'ready' : 'plan';
  if (S.ui === 'pool' || S.ui === 'hood' && !S.hood) S.ui = S.route ? 'ready' : 'plan';
  initMap();
  sheet();
  updateBadge();
  startHomeWatch();
  if (S.ui === 'ready') showStartOnMap();
  if (S.ui === 'treasure') { const t = findT(S.selT); if (t && map) map.jumpTo({ center: [t.latlngs[0][1], t.latlngs[0][0]], zoom: 14.5 }); }
  if ((S.ui === 'area' || S.ui === 'hoodDl') && S.areaCenter && map) map.once('load', () => { drawArea(); fitArea(); });
};

/* ---------- the toolkit: everything except walking lives here ---------- */
function toolMenuHtml() {
  const st = progressStats();
  const notif = 'Notification' in window ? Notification.permission : 'unsupported';
  const alertsOn = S.settings.alerts !== false;
  const who = `Signed in as <b>${esc((S.account && (S.account.name || S.account.username)) || '')}</b>${SESSION && SESSION.local ? ' · account kept on this phone' : ''}`;
  const item = (act, icon, title, sub, extra = '') => `<button type="button" class="titem" role="menuitem" data-act="${act}">${icon}<span class="grow stack" style="gap:1px;text-align:left"><b>${title}</b>${sub ? `<span class="small">${sub}</span>` : ''}</span>${extra}</button>`;
  return `<div class="tmhead small">${who}</div>
    ${item('tMap', I.mapI, S.hood ? 'Local map' : 'Download local map', S.hood ? `${esc(S.hood.name)} · ${S.treasures.length} treasure route${S.treasures.length === 1 ? '' : 's'}` : '10 × 10 km. Hides treasure routes in your streets.')}
    ${item('tCal', I.cal, 'Walk calendar', st.cur ? `${st.cur}-day streak · ${st.walks} walks` : st.walks ? `${st.walks} walk${st.walks > 1 ? 's' : ''} so far` : 'Days you walked, streaks, milestones')}
    ${item('tSaved', I.list, 'My walks', S.saved.length ? `${S.saved.length} saved` : 'Walks you saved')}
    ${item('tDraw', I.starO, 'Unlocked drawings', `${st.collected} collected · ${unlockedSpecials().length} special${S.treasures.length ? ` · ${S.treasures.filter((t) => S.scores[t.id]).length}/${S.treasures.length} treasures` : ''}`, toolDot() ? '<i class="dot inline" aria-label="New"></i>' : '')}
    ${item('tComm', I.people, 'Community', 'What other walkers unlock')}
    <button type="button" class="titem switchrow" role="menuitemcheckbox" aria-checked="${alertsOn}" data-act="tAlerts">${I.bell}<span class="grow stack" style="gap:1px;text-align:left"><b>Treasure alerts</b><span class="small">${!alertsOn ? 'Off' : notif === 'granted' ? 'On · phone notifications allowed' : notif === 'denied' ? 'On in the app · phone notifications blocked' : 'On in the app · tap to allow phone notifications'}</span></span><span class="knob" aria-hidden="true"></span></button>
    ${item('tOut', I.out, 'Log out', '')}
    <div class="tmfoot small">Shape Walk ${APP_VERSION} · 10 × 10 km local maps · treasure routes</div>`;
}
function openTools() {
  const m = $('#toolMenu'), b = $('#toolBtn'); if (!m) return;
  m.innerHTML = toolMenuHtml(); m.hidden = false; b.setAttribute('aria-expanded', 'true');
  ACT.tMap = () => { closeTools(); if (S.hood) { S.ui = 'hood'; sheet(); } else enterArea(); };
  ACT.tCal = () => go('progress');
  ACT.tSaved = () => go('saved');
  ACT.tDraw = () => go('drawings');
  ACT.tComm = () => go('community');
  ACT.tOut = () => logOut();
  ACT.tAlerts = async () => {
    const notif = 'Notification' in window ? Notification.permission : 'unsupported';
    if (S.settings.alerts === false) { S.settings.alerts = true; persist('settings'); if (notif === 'default') await askAlerts(); else toast('Treasure alerts on.'); }
    else if (notif === 'default') await askAlerts();
    else { S.settings.alerts = false; persist('settings'); toast('Treasure alerts off.'); }
    if (!m.hidden) m.innerHTML = toolMenuHtml();
  };
  const first = m.querySelector('.titem'); if (first) first.focus();
  setTimeout(() => { document.addEventListener('click', outsideTools, true); document.addEventListener('keydown', escTools); }, 0);
}
function closeTools() {
  const m = $('#toolMenu'), b = $('#toolBtn');
  if (m) m.hidden = true; if (b) b.setAttribute('aria-expanded', 'false');
  document.removeEventListener('click', outsideTools, true); document.removeEventListener('keydown', escTools);
}
function outsideTools(e) { if (!e.target.closest('#toolMenu') && !e.target.closest('#toolBtn')) closeTools(); }
function escTools(e) { if (e.key === 'Escape') { closeTools(); const b = $('#toolBtn'); if (b) b.focus(); } }

function refreshHome(full) {
  if (current !== 'home') return;
  if (full || ['plan', 'error', 'hood'].includes(S.ui)) sheet();
  updateBadge();
}
function refreshPoolLine() {
  const el = $('#poolLine'); if (el) el.innerHTML = poolLineHtml();
  updateBadge();
}
/** One line in the sheet about treasure routes: being hidden, the nearest one, or where to get them. */
function poolLineHtml() {
  const j = S.treasureJob;
  if (S.hood && !S.hood.half) return `<button type="button" class="ready-chip" data-act="newMap"><span class="count">${I.mapI.replace('<svg', '<svg style="width:20px;height:20px"')}</span><span class="grow">Get a new 10 × 10 km local map<span class="small" style="display:block">Yours is a 20 × 20 km map from an older version. The new one hides 20 treasure routes.</span></span>${I.chev}</button>`;
  if (S.hood && j) return `<div class="small row">${I.spin.replace('<svg', '<svg style="width:18px;height:18px;flex:none"')}<span>Hiding treasure routes in your local map… ${j.made} of about ${j.want}</span></div>`;
  const n = nearestTreasure();
  if (n) {
    const left = unfoundCount();
    return `<button type="button" class="ready-chip" data-act="nearT" data-id="${n.t.id}"><span class="count">${starIcon('#FFFFFF', 18)}</span><span class="grow">Nearest treasure route · ${fmtDist(n.d)}<span class="small" style="display:block">${left ? `${left} of ${S.treasures.length} still hidden` : `All ${S.treasures.length} found. Retrace them for better scores.`}</span></span>${I.chev}</button>`;
  }
  if (!S.hood) return `<div class="small">Open the toolkit ${I.tool.replace('<svg', '<svg style="width:16px;height:16px;vertical-align:-3px"')} and download a local map to find treasure routes near you.</div>`;
  return '';
}

/* ---------- choosing the neighbourhood square ---------- */
function areaPoly(c) {
  const P = proj(c[0], c[1]), h = AREA_HALF;
  const ring = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map((q) => { const ll = P.inv(q); return [ll[1], ll[0]]; });
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} };
}
function areaBox(c) {
  const P = proj(c[0], c[1]), sw = P.inv([-AREA_HALF, -AREA_HALF]), ne = P.inv([AREA_HALF, AREA_HALF]);
  return { s: sw[0], w: sw[1], n: ne[0], e: ne[1] };
}
function fitArea() {
  if (!map || !S.areaCenter) return;
  const b = areaBox(S.areaCenter);
  map.fitBounds([[b.w, b.s], [b.e, b.n]], { padding: mapPadding(), duration: 500 });
}
function drawArea() {
  if (!map || !S.areaCenter || !map.isStyleLoaded()) return;
  const data = areaPoly(S.areaCenter);
  if (map.getSource('area')) { map.getSource('area').setData(data); return; }
  map.addSource('area', { type: 'geojson', data });
  map.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': C.accent, 'fill-opacity': 0.12 } });
  map.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': C.accent, 'line-width': 3, 'line-dasharray': [2, 1] } });
  if (map._areaBound) return;
  map._areaBound = true;
  let drag = null;
  const move = (e) => {
    if (!drag) return;
    S.areaCenter = [drag.c[0] + (e.lngLat.lat - drag.start.lat), drag.c[1] + (e.lngLat.lng - drag.start.lng)];
    const src = map.getSource('area'); if (src) src.setData(areaPoly(S.areaCenter));
  };
  const up = () => { if (!drag) return; drag = null; map.dragPan.enable(); map.off('mousemove', move); map.off('touchmove', move); };
  const down = (e) => {
    if (S.ui !== 'area' || (e.points && e.points.length > 1)) return;
    e.preventDefault();
    drag = { start: e.lngLat, c: S.areaCenter.slice() };
    map.dragPan.disable();
    map.on('mousemove', move); map.on('touchmove', move);
    map.once('mouseup', up); map.once('touchend', up); map.once('touchcancel', up);
  };
  map.on('mousedown', 'area-fill', down);
  map.on('touchstart', 'area-fill', down);
  map.on('mouseenter', 'area-fill', () => { if (S.ui === 'area') map.getCanvas().style.cursor = 'move'; });
  map.on('mouseleave', 'area-fill', () => { map.getCanvas().style.cursor = ''; });
}
function exitArea() {
  if (map) { for (const id of ['area-line', 'area-fill']) if (map.getLayer && map.getLayer(id)) map.removeLayer(id); if (map.getSource && map.getSource('area')) map.removeSource('area'); }
}
function enterArea() {
  if (S.ui === 'working' || S.ui === 'hoodDl') return;
  if (startMark) { startMark.remove(); startMark = null; }
  S.areaCenter = S.hood ? S.hood.center.slice() : S.here ? S.here.slice() : map ? [map.getCenter().lat, map.getCenter().lng] : null;
  if (!S.areaCenter) { toast('Still finding you…'); return; }
  S.ui = 'area'; closeTools();
  sheet();
  if (map) { if (map.isStyleLoaded()) { drawArea(); fitArea(); } else map.once('load', () => { drawArea(); fitArea(); }); }
}
async function downloadArea() {
  if (!bg) { toast('Downloading needs Shape Walk to be opened from its web address (https).'); return; }
  if (!navigator.onLine) { toast("You're offline. Connect to download your neighbourhood."); return; }
  if (S.precalc) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; }
  const c = S.areaCenter.slice();
  S.ui = 'hoodDl'; S.hoodJob = { part: 0, total: 9, mb: 0, phase: 'download' };
  sheet();
  const name = (await placeName(c)) || 'Your neighbourhood';
  bg.postMessage({ type: 'download', box: areaBox(c), name, half: AREA_HALF, specials: unlockedSpecials() });
}
function updateHoodJob(full) {
  if (current !== 'home' || S.ui !== 'hoodDl') return;
  const j = S.hoodJob || {};
  const bar = $('#hjBar'), lab = $('#hjLabel');
  if (full || j.error || !bar || (lab && lab.dataset.phase !== j.phase)) { sheet(); return; }
  bar.style.width = hoodPct(j) + '%';
  lab.textContent = hoodLabel(j);
}
const hoodPct = (j) => Math.round(j.phase === 'download' ? 2 + ((Math.max(1, j.part) - 1) / j.total) * 86 : j.phase === 'build' ? 92 : 97);
const hoodLabel = (j) => (j.phase === 'download' ? `Part ${Math.max(1, j.part)} of ${j.total} · ${(j.mb || 0).toFixed(1)} MB` : j.phase === 'build' ? 'Building your neighbourhood map. This can take a minute.' : 'Saving it on your phone…');

/* ---------- the bottom sheet ---------- */
function sheet() {
  sheetInner();
  const el = $('#sheet'), h = $('.home');
  if (el && h) h.style.setProperty('--sheet-h', el.offsetHeight + 'px');
  if (map) drawPins();
}
const backToPlan = () => { S.ui = S.route ? 'ready' : 'plan'; S.selT = null; sheet(); if (S.ui === 'ready') showStartOnMap(); };
function sheetInner() {
  const el = $('#sheet'); if (!el || current !== 'home') return;
  const p = S.plan;
  const grab = '<div class="grab" aria-hidden="true"></div>';

  if (S.ui === 'working') {
    el.innerHTML = `${grab}
      <h1>Finding your surprise</h1>
      <div class="stack-8">
        <div class="progress"><i id="wkBar" style="width:${S.work.pct}%"></i></div>
        <div class="row" style="justify-content:space-between;font-size:14px"><b style="font-weight:600" id="wkLabel">${esc(S.work.label)}</b></div>
      </div>
      <p class="sub">${p.km.toFixed(1)} km${p.loop ? ', back to where you are' : ', ending somewhere new'}.</p>
      <button type="button" class="btn secondary" data-act="cancel">Cancel</button>`;
    ACT.cancel = () => { if (bg) bg.postMessage({ type: 'cancelSurprise' }); S.ui = S.route ? 'ready' : 'plan'; S.work = null; sheet(); };
    return;
  }

  if (S.ui === 'area') {
    el.innerHTML = `${grab}
      <h1>Download a local map</h1>
      <p class="sub">${map ? 'Drag the orange square over the area where you walk.' : 'The square is centred on where you are.'} It covers 10 × 10 km.</p>
      <div class="note">${I.info}<span>Saved on this phone, usually 5–25 MB, so Wi‑Fi helps. Shape Walk then hides treasure routes in it, plans walks there without signal, and tells you when you're near a treasure.</span></div>
      <button type="button" class="btn" data-act="dlArea">Download this area</button>
      <button type="button" class="btn text" data-act="cancelArea">Cancel</button>`;
    ACT.dlArea = () => downloadArea();
    ACT.cancelArea = () => { exitArea(); backToPlan(); };
    return;
  }

  if (S.ui === 'hoodDl') {
    const j = S.hoodJob || {};
    if (j.error) {
      el.innerHTML = `${grab}
        <h1>Download didn't finish</h1>
        <div class="alert" role="alert">${I.warn}<span>${esc(j.error)}</span></div>
        <button type="button" class="btn" data-act="dlArea">Try again</button>
        <button type="button" class="btn text" data-act="cancelArea">Cancel</button>`;
      ACT.dlArea = () => downloadArea();
      ACT.cancelArea = () => { S.hoodJob = null; exitArea(); backToPlan(); };
      return;
    }
    el.innerHTML = `${grab}
      <h1>Downloading your local map</h1>
      <div class="stack-8">
        <div class="progress"><i id="hjBar" style="width:${hoodPct(j)}%"></i></div>
        <div style="font-size:14px;font-weight:600" id="hjLabel" data-phase="${j.phase}">${esc(hoodLabel(j))}</div>
      </div>
      <p class="sub">Keep Shape Walk open until this finishes. You can look around the map meanwhile.</p>
      <button type="button" class="btn secondary" data-act="cancelDl">Cancel</button>`;
    ACT.cancelDl = () => { if (bg) bg.postMessage({ type: 'cancelDownload' }); };
    return;
  }

  if (S.ui === 'hood' && S.hood) {
    const h = S.hood, found = S.treasures.filter((t) => S.scores[t.id]).length, km = Math.round(2 * hoodHalf() / 1000);
    el.innerHTML = `${grab}
      <button type="button" class="back" data-act="back" style="align-self:flex-start;min-height:36px">${I.back}Back</button>
      <h1>Your local map</h1>
      <div class="hoodrow"><span class="grow stack" style="gap:2px"><b>${esc(h.name)}</b><span class="small">${km} × ${km} km · saved ${fmtDate(h.created)}${h.mb ? ` · ${h.mb} MB` : ''}</span></span></div>
      <p class="sub">${S.treasureJob ? 'Hiding treasure routes in it…' : S.treasures.length ? `${S.treasures.length} treasure routes hidden in it, ${found} found.` : 'No treasure routes in it yet.'}${km > 10 ? ' This map was saved by an older version. Move it to get a 10 × 10 km map.' : ''}</p>
      <div class="btn-row">
        <button type="button" class="btn secondary short" data-act="area">Move</button>
        <button type="button" class="btn secondary short" data-act="delHood">Remove</button>
      </div>`;
    ACT.back = backToPlan;
    ACT.area = () => enterArea();
    ACT.delHood = (b) => {
      if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Tap to confirm'; return; }
      if (bg) bg.postMessage({ type: 'deleteHood' });
      S.hood = null; persist('hood'); S.treasures = []; S.treasureJob = null; drawPins(); backToPlan();
      toast('Local map and its treasure routes removed from this phone. Your scores stay.');
    };
    return;
  }

  if (S.ui === 'treasure' && findT(S.selT)) {
    const t = findT(S.selT), sc = S.scores[t.id];
    const d = S.here ? distLL(S.here, t.latlngs[0]) : null;
    const turns = geomOf(t.latlngs, t.id).turns.length;
    el.innerHTML = `${grab}
      <div class="eyebrow tr">${starIcon('#D9480F', 14)} ${t.special ? 'Special treasure route' : 'Treasure route'}</div>
      <h1>${sc ? `The ${esc(NOUN[t.name] || t.name)} treasure` : 'A hidden picture'}</h1>
      <div class="stats">
        <div class="stat"><b>${t.km.toFixed(1)} km</b><span>loop</span></div>
        <div class="stat"><b>${fmtDur(routeMins(t.km))}</b><span>at walking pace</span></div>
        <div class="stat"><b>${sc ? sc.best : '–'}</b><span>${sc ? 'your best score' : 'not found yet'}</span></div>
      </div>
      <ul class="facts">
        <li>${d == null ? 'Starts at the pin' : d < 40 ? "You're at the start" : `Starts at the pin, ${fmtDist(d)} from you`}. Ends back there.</li>
        <li>${sc ? `${sc.runs} run${sc.runs > 1 ? 's' : ''} so far, best ${sc.best} of 1000 points with ${sc.stars} star${sc.stars === 1 ? '' : 's'}. Walk it again to beat it.` : `${turns} turns. It draws a picture; you find out what at the end.`}</li>
        <li>Score: up to 700 for staying on the line, up to 300 for a brisk pace, minus 40 per wrong turn. The clock starts at the pin.</li>
      </ul>
      ${d != null && d > 3000 ? `<div class="note">${I.info}<span>The start is ${fmtDist(d)} away. The arrow guides you there first.</span></div>` : ''}
      <button type="button" class="btn" data-act="startT">${sc ? 'Retrace for a better score' : 'Walk this treasure route'}</button>
      <div class="btn-row">
        <button type="button" class="btn secondary short" data-act="previewT">Preview</button>
        <button type="button" class="btn secondary short" data-act="back">Back</button>
      </div>`;
    const take = () => { S.route = treasureRoute(t); S.graph = null; persist('route'); requestClip(); };
    ACT.startT = () => { take(); startWalk(false); };
    ACT.previewT = () => { take(); startWalk(true); };
    ACT.back = () => { S.ui = 'plan'; S.selT = null; if (S.route && S.route.kind === 'treasure') { S.route = null; persist('route'); } sheet(); };
    return;
  }

  if (S.ui === 'ready' && S.route) {
    const r = S.route, G0 = geomOf(r.latlngs, r.id);
    const dStart = S.here ? distLL(S.here, r.latlngs[0]) : null;
    const endD = distLL(r.latlngs[0], r.latlngs[r.latlngs.length - 1]);
    el.innerHTML = `${grab}
      <div class="eyebrow">Your surprise walk</div>
      <h1>Ready when you are</h1>
      <div class="stats">
        <div class="stat"><b>${r.km.toFixed(1)} km</b><span>distance</span></div>
        <div class="stat"><b>${fmtDur(routeMins(r.km))}</b><span>at walking pace</span></div>
        <div class="stat"><b>${G0.turns.length}</b><span>turns</span></div>
      </div>
      <ul class="facts">
        <li>${dStart == null ? 'Starts near where you are' : dStart < 40 ? 'Starts right where you are' : `Starts ${fmtDist(dStart)} from you`}</li>
        <li>${r.closed ? 'Ends where you started' : `Ends about ${fmtDist(endD)} from the start`}</li>
        <li>Stays within ${fmtDist(maxReach(r))} of the start</li>
      </ul>
      ${dStart != null && dStart > 1500 ? `<div class="alert" role="alert">${I.warn}<span>This starts ${fmtDist(dStart)} away. Plan a new one from here?</span></div>` : ''}
      <button type="button" class="btn" data-act="start">Start walking</button>
      <div class="btn-row">
        <button type="button" class="btn secondary short" data-act="again">Another surprise</button>
        <button type="button" class="btn secondary short" data-act="preview">Preview</button>
      </div>
      <button type="button" class="btn text" data-act="settings" style="min-height:40px;font-size:14px">Change length or loop</button>`;
    ACT.start = () => startWalk(false);
    ACT.preview = () => startWalk(true);
    ACT.again = () => surprise();
    ACT.settings = () => { S.ui = 'plan'; sheet(); if (startMark) { startMark.remove(); startMark = null; } if (!map) drawFallback(); };
    return;
  }

  const showInstall = !isStandalone() && !S.settings.hideInstall && (installPrompt || isIOS());
  el.innerHTML = `${grab}
    <h1>Walk a surprise</h1>
    <div id="poolLine">${poolLineHtml()}</div>
    ${S.ui === 'error' && S.err ? `<div class="alert" role="alert">${I.warn}<span>${esc(S.err)}</span></div>` : ''}
    <div class="stack">
      <div class="row" style="justify-content:space-between;align-items:baseline"><label class="lbl" for="len">Route length</label><span class="val" id="kmVal">${p.km.toFixed(1)} km</span></div>
      <input id="len" type="range" min="1" max="15" step="0.5" value="${p.km}" data-in="len">
      <div class="small" id="kmTime">About ${fmtDur(routeMins(p.km))} at walking pace.</div>
    </div>
    <label class="check" for="loop">
      <input type="checkbox" id="loop" data-in="loop" ${p.loop ? 'checked' : ''}>
      <span class="box" aria-hidden="true">${I.check}</span>
      <span class="stack" style="gap:2px"><span class="t">End where I started</span><span class="small" id="loopSub">${p.loop ? 'The route comes back to you.' : 'The route ends somewhere else, so plan your way home.'}</span></span>
    </label>
    ${S.locErr === 1 ? `<div class="alert" role="alert">${I.warn}<span>Shape Walk needs your location to plan from where you are. Tap Try again and choose Allow. If no question appears, turn location on for this site or app in your phone's settings; Shape Walk checks again by itself.</span></div>` : S.locErr === 2 ? `<div class="alert" role="alert">${I.warn}<span>This browser can't share your location, so Shape Walk can't plan from where you are.</span></div>` : ''}
    <div class="small" id="locLine" ${S.here || S.locErr ? 'hidden' : ''}>Finding your location…</div>
    ${showInstall ? `<div class="note">${I.info}<span class="grow">${installPrompt ? 'Pin Shape Walk to your home screen.' : 'To pin it: tap Share, then “Add to Home Screen”.'}</span>${installPrompt ? '<button type="button" class="mini fill" data-act="install">Install</button>' : ''}<button type="button" class="mini" data-act="hideInstall" aria-label="Hide this tip">OK</button></div>` : ''}
    ${S.locErr === 1 ? '<button type="button" class="btn" data-act="retryLoc">Try again</button>'
      : `<button type="button" class="btn" data-act="surprise" ${S.here ? '' : 'disabled'}>${S.here ? (S.ui === 'error' ? 'Try again' : 'Surprise me') : 'Finding you…'}</button>`}`;
  ACT.surprise = () => surprise();
  ACT.retryLoc = () => { toast('Asking for your location…'); locAskAgain(); };
  ACT.install = async () => { if (!installPrompt) return; installPrompt.prompt(); try { await installPrompt.userChoice; } catch {} installPrompt = null; sheet(); };
  ACT.hideInstall = () => { S.settings.hideInstall = true; persist('settings'); sheet(); };
  INPUT.len = (inp) => { S.plan.km = +inp.value; $('#kmVal').textContent = S.plan.km.toFixed(1) + ' km'; $('#kmTime').textContent = `About ${fmtDur(routeMins(S.plan.km))} at walking pace.`; persist('plan'); };
  INPUT['loop:change'] = (inp) => { S.plan.loop = inp.checked; $('#loopSub').textContent = S.plan.loop ? 'The route comes back to you.' : 'The route ends somewhere else, so plan your way home.'; persist('plan'); };
}
function updateWork() {
  if (current !== 'home' || S.ui !== 'working') return;
  const b = $('#wkBar'), l = $('#wkLabel');
  if (b) b.style.width = Math.round(S.work.pct) + '%';
  if (l) l.textContent = S.work.label;
}

/* ---------- Walking / Off the line ---------- */
views.walk = () => {
  if (!W) {
    const a = LS.get('active', null);
    if (a && Date.now() - a.savedAt < 6 * 3600e3) { W = a; W.paused = W.paused || false; G = geomOf(W.ll); }
    else { LS.del('active'); go('home'); return; }
  }
  app.innerHTML = `
  <div class="screen fixed" style="gap:12px">
    <div class="topbar">
      <div style="font-size:15px;font-weight:600" id="wHead"></div>
      <button type="button" class="back" data-act="end" style="font-weight:500;white-space:nowrap">End walk</button>
    </div>
    <div class="progress" id="wBar" role="img"><i></i></div>
    <div class="alert" id="wAlert" role="alert" hidden>${I.warn}<span id="wAlertText"></span></div>
    <div class="wmain" id="wMain" data-act="flip" role="button" tabindex="0" aria-label="Switch between the arrow and your trace">
      <div class="varrow" id="vArrow">
        <div class="dial" id="wDial">${I.arrow}<span class="north" id="wNorth" hidden>North up</span></div>
        <div class="stack center" style="gap:2px">
          <div class="big" id="wBig">–</div>
          <div class="then" id="wThen"></div>
        </div>
      </div>
      <div class="vtrace" id="vTrace" hidden>
        <canvas class="map trace" id="wTrace" role="img" aria-label="Your walk so far, with a short dashed line showing the way ahead"></canvas>
        <div class="tracebar">
          <span class="tarrow"><svg id="mArrow" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8L82 84L50 68L18 84Z" fill="#D9480F"/></svg></span>
          <span class="stack" style="gap:0;min-width:0"><b id="tBig">–</b><span id="tThen"></span></span>
        </div>
      </div>
      <div class="hint" id="wHint"></div>
    </div>
    <button type="button" class="mini" id="wCompass" data-act="compass" hidden style="align-self:center">Use the compass for the arrow</button>
    <div class="small center" id="wNote" style="font-size:14px" hidden>Skipping a stretch lowers your stars. Reporting a real blockage does not.</div>
    <div class="tools" id="wTools">
      <button type="button" class="tool" data-act="voice" id="wVoice"></button>
      <button type="button" class="tool" data-act="blocked">${I.warn}Path blocked</button>
      <button type="button" class="tool" data-act="pause" id="wPause"></button>
    </div>
    <div class="btn-row" id="wOffBtns" hidden>
      <button type="button" class="btn secondary" data-act="skip">Skip this stretch</button>
      <button type="button" class="btn" data-act="blocked" style="font-size:15px;border-radius:14px">The path is blocked</button>
    </div>
  </div>`;
  ACT.end = () => {
    const btn = $('[data-act=end]');
    if (btn.dataset.confirm) { finishWalk(true); return; }
    btn.dataset.confirm = '1'; btn.textContent = 'Tap again to end'; btn.style.color = C.warn;
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.confirm; btn.textContent = 'End walk'; btn.style.color = ''; } }, 3000);
  };
  ACT.flip = () => { S.settings.walkView = S.settings.walkView === 'trace' ? 'arrow' : 'trace'; persist('settings'); mapDrawnAt = 0; updateWalk(); };
  ACT.voice = () => { S.settings.voice = !S.settings.voice; persist('settings'); if (!S.settings.voice) try { speechSynthesis.cancel(); } catch {} updateWalk(); };
  ACT.pause = togglePause;
  ACT.blocked = pathBlocked;
  ACT.skip = skipStretch;
  ACT.compass = async () => { await enableCompass(); updateWalk(); };
  $('#wMain').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ACT.flip(); } });
  startTracking();
  updateWalk();
};
let mapDrawnAt = 0, mapTimer = null;
function updateWalk() {
  if (current !== 'walk' || !W || !G) return;
  const nt = nextTurn();
  const nTurns = G.turns.length, passed = nt ? nt.i : nTurns;
  $('#wHead').textContent = `${W.kind === 'walk' ? 'Surprise walk' : W.kind === 'treasure' ? 'Treasure' : 'Mystery'} · ${W.detour && W.detour.approach ? (W.kind === 'treasure' ? 'head to the pin' : 'head to the start') : nt ? `turn ${passed + 1} of ${nTurns}` : 'last stretch'}${W.sim ? ' · preview' : ''}`;
  const frac = clamp(W.s / G.total, 0, 1);
  $('#wBar i').style.width = (frac * 100).toFixed(1) + '%';
  $('#wBar').setAttribute('aria-label', Math.round(frac * 100) + ' percent of the route walked');
  const off = W.off && !W.detour;
  let big = '–', then = '', alertMsg = '';
  if (W.denied) alertMsg = "Location is off, so the walk can't follow you. Turn it on in your phone's settings; Shape Walk picks it up again by itself.";
  else if (!W.fix) { big = '…'; then = W.sim ? 'starting the preview' : 'finding you'; }
  else if (W.paused) { big = 'Paused'; then = 'tap Resume when you are ready'; }
  else if (off) {
    alertMsg = `You missed the turn. You are ${Math.round(W.d / 5) * 5} m off the line.`;
    big = fmtDist(W.d) + ' back';
    then = nt ? `head back to the line, then ${turnText(nt.t)}` : 'head back to the line';
  } else if (W.detour) {
    const p = G.P.fwd(W.fix), dd = Math.hypot(p[0] - W.detour.x, p[1] - W.detour.y);
    big = fmtDist(dd);
    then = W.detour.approach ? (W.kind === 'treasure' ? 'to the treasure pin, where the clock starts' : 'to the start of the drawing') : W.detour.blocked ? 'find a way around to where the drawing carries on' : 'to where you rejoin the drawing';
  } else if (nt) { big = fmtDist(nt.t.s - W.s); then = 'then ' + turnText(nt.t); }
  else { big = fmtDist(G.total - W.s); then = 'to the finish'; }
  if (W.weak && !alertMsg && W.fix) alertMsg = 'Weak GPS signal. Keep walking; the arrow catches up when the signal does.';
  $('#wAlert').hidden = !alertMsg; $('#wAlertText').textContent = alertMsg;
  const trace = S.settings.walkView === 'trace';
  $('#vArrow').hidden = trace; $('#vTrace').hidden = !trace;
  $('#wHint').textContent = trace ? 'Tap for the arrow only' : 'Tap to see what you have drawn so far';
  $('#wBig').textContent = big; $('#wBig').classList.toggle('off', off);
  $('#wThen').textContent = then;
  $('#tBig').textContent = big; $('#tThen').textContent = then;
  $('#wDial').classList.toggle('off', off);
  $('#wNote').hidden = !off; $('#wOffBtns').hidden = !off; $('#wTools').hidden = off;
  const vb = $('#wVoice'); vb.innerHTML = (S.settings.voice ? I.voice : I.mute) + (S.settings.voice ? 'Voice on' : 'Voice off'); vb.setAttribute('aria-pressed', S.settings.voice);
  const pb = $('#wPause'); pb.innerHTML = (W.paused ? I.play : I.pause) + (W.paused ? 'Resume' : 'Pause'); pb.setAttribute('aria-pressed', W.paused);
  $('#wCompass').hidden = !(compassNeedsTap() && !compassOn && !W.sim);
  computeTarget();
  updateArrow();
  if (trace) {
    const now = Date.now();
    clearTimeout(mapTimer);
    if (now - mapDrawnAt > 400) { mapDrawnAt = now; drawTrace(); }
    else mapTimer = setTimeout(() => { if (current === 'walk' && W) { mapDrawnAt = Date.now(); drawTrace(); } }, 420);
  }
}
function computeTarget() {
  if (!W.fix) { W.target = null; return; }
  const p = G.P.fwd(W.fix);
  let t;
  if (W.detour) t = [W.detour.x, W.detour.y];
  else if (W.off && W.proj) t = W.proj;
  else {
    const nt = nextTurn();
    const s = nt ? Math.min(nt.t.s, W.s + 25) : Math.min(G.total, W.s + 25);
    t = pointAt(G, s);
    if (Math.hypot(t[0] - p[0], t[1] - p[1]) < 4) t = pointAt(G, Math.min(G.total, W.s + 40));
  }
  W.target = bearingXY(p, t);
}
function updateArrow() {
  if (!W) return;
  const rot = W.target == null ? 0 : W.target - (heading || 0);
  for (const id of ['arrow', 'mArrow']) { const a = $('#' + id); if (a) a.style.transform = `rotate(${rot.toFixed(1)}deg)`; }
  const n = $('#wNorth'); if (n) n.hidden = heading != null || W.target == null;
}
/** Trace view: only what you've walked, plus a short dashed lead to the next turn. The shape stays a secret. */
function drawTrace() {
  const cv = $('#wTrace'); if (!cv || !W) return;
  const track = W.track.slice();
  if (W.fix) track.push(W.fix);
  const nt = nextTurn();
  const lead = W.detour || W.off ? [] : slicePath(G, W.s, Math.min(G.total, W.s + (nt ? clamp(nt.t.s - W.s + 25, 40, 180) : 120)));
  const layers = [{ ll: lead, color: C.muted, width: 3, dash: [5, 4] }, { ll: track, color: C.accent, width: 5 }];
  const marks = [];
  let fit = track.concat(lead);
  if (W.fix && (W.off || W.detour)) {
    const j = W.detour ? G.P.inv([W.detour.x, W.detour.y]) : W.proj ? G.P.inv(W.proj) : null;
    if (j) { layers.push({ ll: [W.fix, j], color: C.ink, width: 3, dash: [2, 4] }); marks.push({ ll: j, kind: W.detour && W.detour.approach ? 'start' : 'join' }); fit.push(j); }
  }
  if (W.fix) marks.push({ ll: W.fix, kind: 'you', acc: W.acc });
  if (!fit.length) fit = [G.P.inv(G.xy[0])];
  drawMap(cv, { fit, pad: 1.35, minSpan: 260, layers, marks });
}

/* =========================================================
   Progress: walk log, streaks, milestones, collection, calendar
   ========================================================= */
// Every finished walk that covered at least half its route (previews don't count).
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ALL_SHAPES = () => [...Object.keys(SHAPES), ...Object.keys(OPEN_SHAPES)];
function migrateLog() {
  if (Array.isArray(S.log)) {
    // Walks logged before milestones existed: award them quietly, once.
    if (S.log.length && !Object.keys(S.badges).length) checkMilestones(true);
    return;
  }
  // First run of this version: build the log from saved walks, and quietly award what they already earned.
  S.log = S.saved.filter((r) => !r.sim && r.pct >= 0.5).map(logEntry).sort((a, b) => a.date - b.date);
  persist('log');
  checkMilestones(true);
}
function logEntry(r) {
  const e = { id: r.id, date: r.date, km: +(r.walkedKm > 0.05 ? r.walkedKm : r.plannedKm).toFixed(2), kind: r.kind, name: r.name, like: r.like || null, stars: r.stars, closed: !!r.closed };
  if (r.kind === 'treasure') { e.tid = r.routeId; e.score = r.score || 0; }
  return e;
}
function progressStats() {
  const L = S.log || [];
  const days = new Map();
  for (const e of L) { const k = dayKey(e.date); days.set(k, (days.get(k) || 0) + 1); }
  // streaks: today counts if walked; otherwise a streak that ended yesterday is still alive today
  const has = (d) => days.has(dayKey(d));
  const today = new Date(); today.setHours(12, 0, 0, 0);
  let cur = 0; const d = new Date(today);
  if (!has(d)) d.setDate(d.getDate() - 1);
  while (has(d)) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  for (const k of [...days.keys()].sort()) {
    const t = new Date(k + 'T12:00:00');
    run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  const drawn = L.filter((e) => e.kind === 'shape' || e.kind === 'treasure');
  const shapes = new Set(drawn.map((e) => e.name));
  const tre = L.filter((e) => e.kind === 'treasure');
  const tDays = new Map();
  for (const e of tre) { const k = dayKey(e.date); tDays.set(k, Math.max(tDays.get(k) || 0, e.score || 0)); }
  const regular = new Set(ALL_SHAPES());
  return {
    walks: L.length,
    surprise: L.filter((e) => e.kind === 'walk').length,
    mystery: L.filter((e) => e.kind === 'shape').length,
    collected: [...shapes].filter((n) => regular.has(n)).length, shapes,
    mystery3: drawn.filter((e) => e.stars === 3).length,
    treasureRuns: tre.length, treasuresFound: new Set(tre.map((e) => e.tid)).size,
    topScore: tre.reduce((a, e) => Math.max(a, e.score || 0), 0), tDays,
    threeStars: L.filter((e) => e.stars === 3).length,
    km: L.reduce((a, e) => a + e.km, 0),
    days, cur, best, walkedToday: has(today),
  };
}
const MILESTONES = [
  { id: 'first', face: '1st', title: 'First steps', desc: 'Finish your first walk.', goal: (s) => [s.walks, 1] },
  { id: 'surprise-1', face: 'S1', title: 'Surprise!', desc: 'Finish a surprise walk.', goal: (s) => [s.surprise, 1] },
  { id: 'surprise-5', face: 'S5', title: 'Up for anything', desc: 'Finish 5 surprise walks.', goal: (s) => [s.surprise, 5] },
  { id: 'surprise-25', face: 'S25', title: 'Surprise regular', desc: 'Finish 25 surprise walks.', goal: (s) => [s.surprise, 25] },
  { id: 'treasure-1', face: '★', title: 'Treasure hunter', desc: 'Complete your first treasure route.', goal: (s) => [s.treasuresFound, 1] },
  { id: 'treasure-5', face: '★5', title: 'Treasure map', desc: 'Complete 5 different treasure routes.', goal: (s) => [s.treasuresFound, 5] },
  { id: 'score-900', face: '900', title: 'High scorer', desc: 'Score 900 or more on a treasure route.', goal: (s) => [s.topScore, 900] },
  { id: 'collect-5', face: '×5', title: 'Collector', desc: 'Collect 5 different drawings.', goal: (s) => [s.collected, 5] },
  { id: 'collect-all', face: 'ALL', title: 'Full set', desc: 'Collect every drawing.', goal: (s) => [s.collected, ALL_SHAPES().length] },
  { id: 'perfect', face: '3★', title: 'Right on the line', desc: 'Get three stars on a walk.', goal: (s) => [s.threeStars, 1] },
  { id: 'streak-3', face: '3d', title: 'On a roll', desc: 'Walk 3 days in a row.', goal: (s) => [s.best, 3] },
  { id: 'streak-7', face: '7d', title: 'Week strong', desc: 'Walk 7 days in a row.', goal: (s) => [s.best, 7] },
  { id: 'streak-30', face: '30d', title: 'Month of walks', desc: 'Walk 30 days in a row.', goal: (s) => [s.best, 30] },
  { id: 'km-10', face: '10K', title: 'Ten kilometres', desc: 'Walk 10 km in total.', goal: (s) => [s.km, 10] },
  { id: 'km-42', face: '42K', title: 'Marathon', desc: 'Walk 42.2 km in total.', goal: (s) => [s.km, 42.195] },
  { id: 'km-100', face: '100K', title: 'Century', desc: 'Walk 100 km in total.', goal: (s) => [s.km, 100] },
];
// Special drawings: each unlocked by a milestone; then a treasure route in its shape is hidden in your local map.
const SPECIALS = [
  { name: 'Owl', rule: 'Walk 3 days in a row.', test: (s) => [s.best, 3] },
  { name: 'Crown', rule: 'Finish 10 walks.', test: (s) => [s.walks, 10] },
  { name: 'Whale', rule: 'Walk 7 days in a row.', test: (s) => [s.best, 7] },
  { name: 'Butterfly', rule: 'Finish 10 surprise walks.', test: (s) => [s.surprise, 10] },
  { name: 'Diamond', rule: 'Get three stars on 5 treasure routes.', test: (s) => [s.mystery3, 5] },
];
const LEGACY_BADGES = { 'mystery-1': { id: 'mystery-1', face: '?', title: 'Mystery solved', desc: 'Revealed a mystery drawing.' } };
const unlockedSpecials = () => SPECIALS.filter((x) => S.badges['special-' + x.name]).map((x) => x.name);
function badgeInfo(id) {
  if (id.startsWith('special-')) { const n = id.slice(8); return { id, face: '★', special: n, title: `${cap(NOUN[n] || n)} unlocked`, desc: 'A special drawing. A treasure route in its shape is now hidden in your local map.' }; }
  const m = MILESTONES.find((x) => x.id === id) || LEGACY_BADGES[id];
  if (m) return m;
  const n = +id.split('-')[1];
  return { id, face: String(n), title: `Walk number ${n}`, desc: 'Every tenth walk gets a party.', tenth: n };
}
/** Award anything newly earned. Returns the new ones (for the celebration). */
function checkMilestones(quiet) {
  const s = progressStats(), fresh = [];
  for (const m of MILESTONES) { const [v, goal] = m.goal(s); if (v >= goal && !S.badges[m.id]) { S.badges[m.id] = Date.now(); fresh.push(m.id); } }
  for (let n = 10; n <= s.walks; n += 10) { const id = 'walk-' + n; if (!S.badges[id]) { S.badges[id] = Date.now(); fresh.push(id); } }
  for (const sp of SPECIALS) { const [v, goal] = sp.test(s); const id = 'special-' + sp.name; if (v >= goal && !S.badges[id]) { S.badges[id] = Date.now(); fresh.push(id); } }
  persist('badges');
  return quiet ? [] : fresh;
}
function nextUp(s) {
  const opts = [];
  const nextTen = (Math.floor(s.walks / 10) + 1) * 10;
  opts.push({ face: String(nextTen), title: `Walk number ${nextTen}`, left: nextTen - s.walks, unit: 'walk', frac: (s.walks % 10) / 10 });
  for (const m of MILESTONES) {
    if (S.badges[m.id]) continue;
    const [v, goal] = m.goal(s);
    const unit = m.id.startsWith('km') ? 'km' : m.id.startsWith('streak') ? 'day' : m.id.startsWith('collect') ? 'drawing' : m.id.startsWith('surprise') ? 'surprise walk' : m.id === 'perfect' ? 'three-star walk' : m.id.startsWith('treasure') ? 'treasure route' : m.id === 'score-900' ? 'point' : 'walk';
    opts.push({ face: m.face, title: m.title, left: goal - v, unit, frac: goal ? Math.min(1, v / goal) : 0 });
  }
  opts.sort((a, b) => b.frac - a.frac);
  return opts[0];
}
const leftText = (n) => { if (n.unit === 'km') return `${n.left.toFixed(1)} km to go`; const r = Math.ceil(n.left); return `${r} more ${n.unit}${r === 1 ? '' : 's'} to go`; };
function badgeSvg(face, on, size = 64) {
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="${on ? C.accent : C.chip}" stroke="${on ? C.ink : C.line}" stroke-width="3"/>
    <circle cx="32" cy="32" r="22" fill="none" stroke="${on ? '#FFFFFF' : C.line}" stroke-width="1.5" stroke-dasharray="3 3"/>
    <text x="32" y="${face.length > 3 ? 37 : 39}" text-anchor="middle" font-family="Space Grotesk, system-ui, sans-serif" font-weight="700" font-size="${face.length > 3 ? 14 : face.length > 2 ? 17 : 21}" fill="${on ? '#FFFFFF' : C.muted}">${esc(face)}</text></svg>`;
}
function shapeSvg(name, on) {
  const pts = SHAPES[name] || OPEN_SHAPES[name] || SPECIAL_SHAPES[name];
  const closed = !OPEN_SHAPES[name];
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * 26 + 32).toFixed(1)} ${(32 - y * 26).toFixed(1)}`).join('') + (closed ? 'Z' : '');
  return on
    ? `<svg viewBox="0 0 64 64" width="56" height="56" role="img" aria-label="${esc(NOUN[name] || name)}"><path d="${d}" fill="none" stroke="${C.accent}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>`
    : `<svg viewBox="0 0 64 64" width="56" height="56" role="img" aria-label="Not found yet"><text x="32" y="42" text-anchor="middle" font-family="Space Grotesk, system-ui, sans-serif" font-weight="700" font-size="28" fill="${C.line}">?</text></svg>`;
}
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 5.5 5 11a5 5 0 01-10 0c0-2.5 1.5-4 2.5-5 .2 2 1 3 2 3.5C11 9 11 5.5 12 2z" fill="currentColor"/></svg>';

/* ---------- celebration ---------- */
function celebrate(ids, rec) {
  if (!ids || !ids.length) return;
  const items = ids.map(badgeInfo);
  const tenth = items.find((b) => b.tenth);
  const s = progressStats();
  const lead = tenth ? `Walk number ${tenth.tenth}!` : items.length > 1 ? `${items.length} milestones!` : items[0].special ? `Special drawing: ${cap(NOUN[items[0].special] || items[0].special)}!` : items[0].title + '!';
  const line = tenth ? `That's ${tenth.tenth} walks and ${s.km.toFixed(1)} km so far.` : items.length > 1 ? 'You unlocked a few at once.' : items[0].desc;
  const el = document.createElement('div');
  el.className = 'party';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', lead);
  el.innerHTML = `<canvas class="confetti" aria-hidden="true"></canvas>
    <div class="party-card">
      <div class="eyebrow">Milestone reached</div>
      <div class="party-badges">${items.map((b) => `<div class="pb${b.special ? ' special' : ''}">${b.special ? shapeSvg(b.special, true).replace('width="56" height="56"', 'width="88" height="88"') : badgeSvg(b.face, true, items.length > 2 ? 64 : 88)}<span>${esc(b.title)}</span></div>`).join('')}</div>
      <h1>${esc(lead)}</h1>
      <p class="sub">${esc(line)}</p>
      <div class="btn-row"><a class="btn secondary short" href="#progress" data-close>See progress</a><button type="button" class="btn short" data-close>Keep walking</button></div>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  el.querySelector('button[data-close]').focus();
  try { navigator.vibrate && navigator.vibrate([40, 60, 40, 60, 80]); } catch {}
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) confetti(el.querySelector('canvas'));
}
function confetti(cv) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const cols = [C.accent, C.ink, C.park, C.water, C.you, '#F2C14E'];
  const bits = Array.from({ length: 140 }, () => ({ x: w / 2 + (Math.random() - 0.5) * 80, y: h * 0.35, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 12 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, c: cols[(Math.random() * cols.length) | 0] }));
  const t0 = performance.now();
  const frame = (t) => {
    if (!cv.isConnected) return;
    ctx.clearRect(0, 0, w, h);
    for (const b of bits) {
      b.vy += 0.28; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
    }
    if (t - t0 < 3200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(frame);
}

/* ---------- Walk calendar: streak, calendar (treasure days get stars), milestones ---------- */
const STAR_PATH = 'M12 2l3 7h7l-5.5 4.5 2 7.5L12 17l-6.5 4 2-7.5L2 9h7z';
const starIcon = (fill = 'currentColor', size = 14) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${STAR_PATH}" fill="${fill}" stroke="${fill}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
const screenHead = (title, sub) => `<div class="topbar" style="min-height:0"><a href="#home" class="back">${I.back}Map</a></div>
  <div class="stack" style="margin-top:-12px"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>`;
views.progress = () => {
  migrateLog();
  const s = progressStats();
  const now = new Date();
  const m = S.calMonth || [now.getFullYear(), now.getMonth()];
  const first = new Date(m[0], m[1], 1), dim = new Date(m[0], m[1] + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // weeks start on Monday
  const todayK = dayKey(now);
  const mk = `${m[0]}-${String(m[1] + 1).padStart(2, '0')}`;
  const monthWalks = [...s.days.keys()].filter((k) => k.startsWith(mk));
  const monthStars = [...s.tDays.keys()].filter((k) => k.startsWith(mk));
  const sel = S.calDay && S.calDay.startsWith(mk) ? S.calDay : null;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cday empty" aria-hidden="true"></span>');
  for (let d = 1; d <= dim; d++) {
    const k = `${mk}-${String(d).padStart(2, '0')}`;
    const n = s.days.get(k) || 0, star = s.tDays.has(k), future = k > todayK;
    const label = new Date(m[0], m[1], d).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) + (n ? `, ${n} walk${n > 1 ? 's' : ''}` : ', no walk') + (star ? `, treasure route, best ${s.tDays.get(k)} points` : '');
    cells.push(`<button type="button" class="cday${n ? ' on' : ''}${star ? ' star' : ''}${k === todayK ? ' today' : ''}${future ? ' future' : ''}${k === sel ? ' sel' : ''}" data-act="day" data-k="${k}" aria-label="${esc(label)}" ${future ? 'disabled' : ''}>${star ? `<span class="cstar">${starIcon('#F2C14E', 26)}</span>` : ''}<span class="dn">${d}</span>${n > 1 ? `<i>${n}</i>` : ''}</button>`);
  }
  const dayList = sel ? (S.log || []).filter((e) => dayKey(e.date) === sel) : [];
  const nx = nextUp(s);
  const earned = Object.keys(S.badges).filter((k) => k.startsWith('walk-')).map((k) => +k.split('-')[1]).sort((a, b) => a - b);
  const canNext = m[0] < now.getFullYear() || (m[0] === now.getFullYear() && m[1] < now.getMonth());
  const legacy = Object.keys(S.badges).filter((k) => LEGACY_BADGES[k]);
  app.innerHTML = `
  <div class="screen roomy" style="gap:18px">
    ${screenHead('Walk calendar', s.walks ? `${s.walks} walk${s.walks > 1 ? 's' : ''}, ${s.km.toFixed(1)} km${s.treasuresFound ? `, ${s.treasuresFound} treasure route${s.treasuresFound > 1 ? 's' : ''} found` : ''}.` : 'Finish a walk and it starts filling in here.')}
    <div class="streak">
      <span class="flame${s.cur ? ' lit' : ''}">${FLAME}</span>
      <span class="grow stack" style="gap:2px"><b>${s.cur ? `${s.cur}-day streak` : 'No streak yet'}</b>
        <span class="small">${s.cur ? (s.walkedToday ? 'You walked today. See you tomorrow.' : 'Walk today to keep it going.') : 'Walk two days in a row to start one.'}${s.best > 1 ? ` Best: ${s.best} days.` : ''}</span></span>
    </div>
    <div class="nextup card">
      ${badgeSvg(nx.face, false, 52)}
      <span class="grow stack" style="gap:6px">
        <span class="small" style="font-weight:600;color:#13231C">Next: ${esc(nx.title)}</span>
        <span class="progress"><i style="width:${Math.round(nx.frac * 100)}%"></i></span>
        <span class="small">${esc(leftText(nx))}</span>
      </span>
    </div>
    <section class="card cal" aria-labelledby="calH">
      <div class="row" style="justify-content:space-between">
        <button type="button" class="calnav" data-act="mon" data-d="-1" aria-label="Previous month">${I.back}</button>
        <h2 id="calH" style="font:700 17px var(--f-display)">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" class="calnav" data-act="mon" data-d="1" aria-label="Next month" ${canNext ? '' : 'disabled'} style="transform:scaleX(-1)">${I.back}</button>
      </div>
      <div class="cgrid wk" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="cgrid">${cells.join('')}</div>
      <div class="legend" aria-hidden="true"><span><i class="lg-walk"></i>Walked</span><span>${starIcon('#F2C14E', 16)}Treasure route</span></div>
      <p class="small" style="margin:0">${monthWalks.length ? `Walked on ${monthWalks.length} day${monthWalks.length > 1 ? 's' : ''} this month${monthStars.length ? `, ${monthStars.length} with a treasure route` : ''}.` : 'No walks this month yet.'} Tap a day to see its walks.</p>
      ${sel ? `<div class="daylist"><b>${new Date(sel + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</b>
        ${dayList.length ? dayList.map((e) => {
          const saved = S.saved.some((r) => r.id === e.id);
          const t = e.kind === 'treasure' ? `${cap(NOUN[e.name] || e.name)} treasure · ${e.score} pts` : e.kind === 'walk' ? `${e.km.toFixed(1)} km ${e.closed ? 'loop' : 'walk'}` : cap(e.like || e.name);
          return `<${saved ? `a href="#result/${e.id}"` : 'div'} class="drow${e.kind === 'treasure' ? ' tr' : ''}"><span>${e.kind === 'treasure' ? starIcon('#D9480F', 14) + ' ' : ''}${esc(t)}</span>${starsSvg(e.stars, { w: 56, h: 16 })}</${saved ? 'a' : 'div'}>`;
        }).join('') : '<span class="small">No walk that day.</span>'}</div>` : ''}
    </section>
    <section class="stack-8" aria-labelledby="msH">
      <h2 id="msH">Milestones</h2>
      <div class="badges">
        <div class="badge${earned.length ? ' on' : ''}">${badgeSvg(earned.length ? String(earned[earned.length - 1]) : '10', !!earned.length)}<b>Every 10th walk</b><span>${earned.length ? `${earned.length} so far · next at ${(Math.floor(s.walks / 10) + 1) * 10}` : `${10 - s.walks} to go`}</span></div>
        ${MILESTONES.map((mm) => { const on = !!S.badges[mm.id]; const [v, g] = mm.goal(s); return `<div class="badge${on ? ' on' : ''}">${badgeSvg(mm.face, on)}<b>${esc(mm.title)}</b><span>${on ? 'Earned ' + fmtDate(S.badges[mm.id]) : esc(mm.desc)}</span>${on ? '' : `<span class="progress tiny"><i style="width:${Math.round(Math.min(1, v / g) * 100)}%"></i></span>`}</div>`; }).join('')}
        ${legacy.map((id) => { const b = LEGACY_BADGES[id]; return `<div class="badge on">${badgeSvg(b.face, true)}<b>${esc(b.title)}</b><span>Earned ${fmtDate(S.badges[id])}</span></div>`; }).join('')}
      </div>
    </section>
    <a class="btn secondary" href="#drawings">Unlocked drawings</a>
    <a class="btn" href="#home">Back to the map</a>
  </div>`;
  ACT.mon = (b) => { const d = +b.dataset.d; const t = new Date(m[0], m[1] + d, 1); S.calMonth = [t.getFullYear(), t.getMonth()]; views.progress(); };
  ACT.day = (b) => { S.calDay = S.calDay === b.dataset.k ? null : b.dataset.k; views.progress(); };
};

/* ---------- Unlocked drawings: treasure routes, collection, specials ---------- */
views.drawings = () => {
  migrateLog();
  const s = progressStats();
  if (!S.seen.drawings) { S.seen.drawings = true; persist('seen'); }
  const list = S.treasures.slice().sort((a, b) => (S.here ? distLL(S.here, a.latlngs[0]) - distLL(S.here, b.latlngs[0]) : 0));
  const found = list.filter((t) => S.scores[t.id]);
  app.innerHTML = `
  <div class="screen roomy" style="gap:18px">
    ${screenHead('Unlocked drawings', `${s.collected} of ${ALL_SHAPES().length} drawings collected · ${unlockedSpecials().length} of ${SPECIALS.length} specials unlocked.`)}
    <section class="stack-8" aria-labelledby="trH">
      <h2 id="trH">Treasure routes${S.hood ? ` · ${found.length} of ${list.length} found` : ''}</h2>
      ${!S.hood ? `<p class="small" style="margin:0">Download a local map (10 × 10 km) and Shape Walk hides treasure routes in it: pictures fitted to your real streets. Their starting points show as pins on the map.</p>
          <button type="button" class="btn secondary" data-act="getMap">Download a local map</button>`
        : !list.length ? `<p class="small" style="margin:0">${S.treasureJob ? 'Hiding treasure routes in your local map…' : 'No treasure routes yet. They appear while Shape Walk is open.'}</p>`
        : `<p class="small" style="margin:0">Walk one to reveal its picture. Walk it again any time to beat your best score.</p>
          <ol class="list">${list.map((t) => {
            const sc = S.scores[t.id], d = S.here ? distLL(S.here, t.latlngs[0]) : null;
            return `<li class="tcard${sc ? ' found' : ''}">
              <span class="ticon">${sc ? shapeSvg(t.name, true).replace('width="56" height="56"', 'width="44" height="44"') : '<span class="q">?</span>'}</span>
              <span class="txt"><b>${sc ? esc(cap(NOUN[t.name] || t.name)) + ' treasure' : t.special ? 'Special treasure route' : 'Hidden treasure route'}</b>
                <span>${t.km.toFixed(1)} km loop${d == null ? '' : ' · starts ' + fmtDist(d) + ' away'}</span>
                ${sc ? `<span class="best">${starsSvg(sc.stars, { w: 48, h: 14, label: false })} Best ${sc.best} pts · ${sc.runs} run${sc.runs > 1 ? 's' : ''}</span>` : ''}</span>
              <button type="button" class="mini fill" data-act="walkT" data-id="${t.id}">${sc ? 'Retrace' : 'Walk'}</button>
            </li>`; }).join('')}</ol>`}
    </section>
    <section class="stack-8" aria-labelledby="colH">
      <h2 id="colH">Drawing collection · ${s.collected} of ${ALL_SHAPES().length}</h2>
      <p class="small" style="margin:0">Complete treasure routes to fill it in.</p>
      <div class="collection">${ALL_SHAPES().map((n) => `<div class="cshape${s.shapes.has(n) ? ' on' : ''}">${shapeSvg(n, s.shapes.has(n))}<span>${s.shapes.has(n) ? esc(cap(NOUN[n] || n)) : '???'}</span></div>`).join('')}</div>
    </section>
    <section class="stack-8" aria-labelledby="spH">
      <h2 id="spH">Special drawings · ${unlockedSpecials().length} of ${SPECIALS.length} unlocked</h2>
      <p class="small" style="margin:0">Unlock one with a milestone. A treasure route in its shape is then hidden in your local map.</p>
      <div class="collection specials">${SPECIALS.map((sp) => { const on = !!S.badges['special-' + sp.name], walked = s.shapes.has(sp.name); const [v, g] = sp.test(s);
        return `<div class="cshape special${on ? ' on' : ''}">${on ? shapeSvg(sp.name, true) : `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><rect x="20" y="28" width="24" height="20" rx="4" fill="${C.line}"/><path d="M25 28v-5a7 7 0 0114 0v5" fill="none" stroke="${C.line}" stroke-width="4"/></svg>`}
          <span>${on ? esc(cap(NOUN[sp.name])) + (walked ? ' · found' : ' · hidden on your map') : esc(sp.rule)}</span>${on ? '' : `<span class="progress tiny"><i style="width:${Math.round(Math.min(1, v / g) * 100)}%"></i></span>`}</div>`; }).join('')}</div>
    </section>
    <a class="btn" href="#home">Back to the map</a>
  </div>`;
  ACT.walkT = (b) => { S.selT = b.dataset.id; S.ui = 'treasure'; go('home'); };
  ACT.getMap = () => { go('home'); setTimeout(enterArea, 300); };
};
views.treasure = (id) => { if (S.treasures.some((t) => t.id === id)) { S.selT = id; S.ui = 'treasure'; } go('home'); };

/* =========================================================
   Accounts: built-in sign-in (server.py + shapewalk.db), sync, community
   ========================================================= */
const API = window.ShapeAPI;
let syncT = null;
const cloudOn = () => !!(S.account && API && SESSION && !SESSION.local);
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30);

function saveSession(user, token, local) {
  try { localStorage.setItem('sw.session', JSON.stringify({ user, token: token || null, local: !!local })); } catch {}
}
function signOutLocal() { try { localStorage.removeItem('sw.session'); } catch {} }

/** First screen when nobody is signed in on this phone. */
views.login = () => {
  const mode = S.loginMode || 'signin';
  app.innerHTML = `
  <div class="screen roomy login">
    <div class="login-hero">
      <svg viewBox="0 0 300 220" aria-hidden="true"><path d="M20 200H60V160H80V140H100V120H120V140H140V120H160V140H180V80H200V40H220V20H240V40H280V80H240V100H280V120H220V220" fill="none" stroke="#D9480F" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="20" cy="200" r="9" fill="#FFFFFF" stroke="#1D4ED8" stroke-width="5"/></svg>
    </div>
    <div class="stack" style="gap:6px">
      <div class="eyebrow">Shape Walk</div>
      <h1 class="xl">${mode === 'signin' ? 'Welcome back' : 'Make your walker account'}</h1>
      <p class="sub">${mode === 'signin' ? 'Sign in to open your own map, walks, calendar and treasures.' : 'Your walks, calendar, treasures and scores are kept with your account.'}</p>
    </div>
    <div class="seg" role="tablist" aria-label="Sign in or create an account">
      <button type="button" role="tab" data-act="mode" data-m="signin" aria-pressed="${mode === 'signin'}" aria-selected="${mode === 'signin'}">Sign in</button>
      <button type="button" role="tab" data-act="mode" data-m="register" aria-pressed="${mode === 'register'}" aria-selected="${mode === 'register'}">Create account</button>
    </div>
    <form class="stack-8" id="authForm" novalidate>
      <label class="lbl" for="uname">Username</label>
      <input id="uname" class="input" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. alex.walks" required>
      ${mode === 'register' ? `<label class="lbl" for="dname2">Display name <span class="opt">(shown to others if you share)</span></label>
      <input id="dname2" class="input" type="text" autocomplete="nickname" maxlength="30" placeholder="e.g. Alex">` : ''}
      <label class="lbl" for="pw">Password</label>
      <input id="pw" class="input" type="password" autocomplete="${mode === 'signin' ? 'current-password' : 'new-password'}" minlength="8" required>
      ${mode === 'register' ? '<div class="small">At least 8 characters. Usernames use letters, numbers, dots, dashes or underscores.</div>' : ''}
      <div class="alert" id="authErr" role="alert" hidden>${I.warn}<span></span></div>
      <button type="submit" class="btn" id="authGo">${mode === 'signin' ? 'Sign in' : 'Create account'}</button>
    </form>
    <div class="small" id="whereKept"></div>
  </div>`;
  const err = (m) => { const a = $('#authErr'); a.hidden = !m; a.querySelector('span').textContent = m || ''; };
  ACT.mode = (b) => { S.loginMode = b.dataset.m; views.login(); };
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('#uname').value.trim().toLowerCase(), p = $('#pw').value;
    if (!u || !p) { err('Fill in your username and password.'); return; }
    const btn = $('#authGo'); btn.disabled = true; btn.textContent = mode === 'signin' ? 'Signing in…' : 'Creating…'; err('');
    try {
      const r = mode === 'signin' ? await API.login(u, p) : await API.register(u, p, cleanName($('#dname2') && $('#dname2').value) || u);
      if (r.migrateFrom) { // copy this person's walks from their phone account into their server account
        try {
          const from = 'sw.u.' + r.migrateFrom + '.', to = 'sw.u.' + r.user.id + '.';
          for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(from) && localStorage.getItem(to + k.slice(from.length)) == null) localStorage.setItem(to + k.slice(from.length), localStorage.getItem(k)); }
        } catch {}
      }
      saveSession(r.user, r.token, r.local);
      location.hash = 'home'; location.reload(); // loads this person's own space on the phone
    } catch (ex) {
      btn.disabled = false; btn.textContent = mode === 'signin' ? 'Sign in' : 'Create account';
      err(ex.message);
    }
  });
  API.probe().then((st) => {
    const w = $('#whereKept'); if (!w || current !== 'login') return;
    w.textContent = st === 'yes' ? 'Accounts are kept on the Shape Walk server, so you can sign in on any phone and the community is on.'
      : st === 'unconfigured' ? 'The account server is here but its database isn\'t connected yet (Vercel: Storage → Upstash for Redis, see DEPLOY.md). Until then, accounts are kept on this phone.'
      : 'Accounts are kept in the app\'s own database on this phone. Passwords are stored only as scrambled hashes.';
  });
};

/** At start-up: check the saved session is still good; pull this person's data. */
function initAccount() {
  if (!cloudOn()) return;
  if (!navigator.onLine) return; // keep working offline with what's on the phone
  API.me().then((r) => {
    S.account = r.user;
    saveSession(r.user, SESSION.token, false);
    pullAndMerge();
  }).catch((e) => {
    if (e.status === 401) { toast('Please sign in again.'); signOutLocal(); setTimeout(() => location.reload(), 1200); }
  });
}
/** Combine what this phone has with what the server has. Nothing is thrown away on either side. */
async function pullAndMerge() {
  S.syncing = true; S.syncError = false;
  try {
    migrateLog();
    const { state, walks } = await API.getState();
    const byId = new Map((S.log || []).map((e) => [e.id, e]));
    for (const e of (state && state.log) || []) if (!byId.has(e.id)) byId.set(e.id, e);
    S.log = [...byId.values()].sort((a, b) => a.date - b.date);
    for (const [k, v] of Object.entries((state && state.badges) || {})) if (!S.badges[k] || v < S.badges[k]) S.badges[k] = v;
    for (const [id, sc] of Object.entries((state && state.scores) || {})) {
      const mine = S.scores[id];
      S.scores[id] = !mine ? sc : { ...mine, best: Math.max(mine.best || 0, sc.best || 0), stars: Math.max(mine.stars || 0, sc.stars || 0), runs: Math.max(mine.runs || 0, sc.runs || 0), first: Math.min(mine.first || Infinity, sc.first || Infinity) };
    }
    const have = new Set(S.saved.map((r) => r.id));
    for (const r of walks || []) if (!have.has(r.id)) S.saved.push(r);
    S.saved.sort((a, b) => b.date - a.date);
    if (state && state.social) S.social = { ...S.social, ...state.social };
    if (!S.social.name) S.social.name = S.account.name || S.account.username;
    persist('log', 'badges', 'saved', 'social', 'scores');
    checkMilestones(true);
    const inCloud = new Set((walks || []).map((r) => r.id));
    for (const r of S.saved.filter((x) => !inCloud.has(x.id))) await API.putWalk(r).catch(() => {});
    await pushMine(true);
    S.lastSync = Date.now();
  } catch (e) { console.error(e); S.syncError = true; }
  S.syncing = false;
  refreshAccountViews();
}
function pushMine(now) {
  if (!cloudOn()) return Promise.resolve();
  clearTimeout(syncT);
  const run = async () => {
    try {
      await API.putState({ log: S.log || [], badges: S.badges, social: S.social, scores: S.scores });
      if (S.social.share) await API.putProfile(publicProfile());
      S.lastSync = Date.now(); S.syncError = false;
    } catch (e) { S.syncError = true; }
  };
  if (now) return run();
  syncT = setTimeout(run, 1500);
  return Promise.resolve();
}
window.addEventListener('online', () => { if (cloudOn()) pushMine(true); });
function publicProfile() {
  const s = progressStats(), lastE = (S.log || [])[S.log.length - 1];
  return { name: S.social.name, walks: s.walks, km: Math.round(s.km * 10) / 10, streak: s.cur, best: s.best, collected: s.collected,
    treasures: s.treasuresFound, last: lastE ? dayKey(lastE.date) : '' };
}
/** Tell the community about new milestones and treasures (only with sharing on). Never places or routes. */
function shareEvents(ids, rec) {
  if (!cloudOn() || !S.social.share) return;
  const evs = (ids || []).map(badgeInfo).map((b) => ({
    kind: b.special ? 'special' : b.tenth ? 'tenth' : 'milestone',
    title: b.special ? `unlocked the special ${NOUN[b.special]}` : b.tenth ? `finished walk number ${b.tenth}` : `earned “${b.title}”`,
    face: b.special ? '' : b.face, special: b.special || '' }));
  if (rec && rec.kind === 'treasure' && rec.score != null) {
    evs.push({ kind: 'treasure', special: rec.name, face: '',
      title: rec.firstFind ? `found the ${NOUN[rec.name] || rec.name} treasure · ${rec.score} pts` : rec.newBest ? `beat their best on the ${NOUN[rec.name] || rec.name} treasure · ${rec.score} pts` : `retraced the ${NOUN[rec.name] || rec.name} treasure · ${rec.score} pts` });
  }
  for (const ev of evs) API.post({ ...ev, name: S.social.name }).catch(() => {});
}
async function logOut() {
  if (cloudOn()) { await pushMine(true).catch(() => {}); await API.logout(); }
  signOutLocal();
  location.hash = 'home'; location.reload();
}
function refreshAccountViews() { if (current === 'progress') views.progress(); else if (current === 'community') views.community(); }
const timeAgo = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 7 * 86400) return Math.floor(s / 86400) + ' d ago'; return fmtDate(t); };

/* ---------- Community screen ---------- */
views.community = () => {
  const head = `<div class="topbar" style="min-height:0"><a href="#home" class="back">${I.back}Map</a></div>
    <div class="stack" style="margin-top:-8px"><h1>Community</h1><p class="sub">Milestones, treasures and special drawings other walkers have found.</p></div>`;
  if (!cloudOn()) {
    app.innerHTML = `<div class="screen roomy">${head}
      <div class="card acct"><b>${esc(S.account.name || S.account.username)}</b><span class="small">@${esc(S.account.username)} · account kept on this phone</span></div>
      <div class="note">${I.info}<span id="commWhy">Seeing other walkers needs Shape Walk's account server (on Vercel: connect Upstash for Redis, see DEPLOY.md). Your own walks, calendar and treasures work fully without it.</span></div>
      <details class="danger"><summary>Delete my account</summary>
        <p class="small">Removes your account and all its walks, scores and calendar from this phone.</p>
        <div class="row"><input id="delPw" class="input" type="password" autocomplete="current-password" placeholder="Your password" style="min-height:44px;font-size:15px"><button type="button" class="mini" data-act="delLocal" style="border-color:#B93A0A;color:#B93A0A">Delete</button></div>
      </details></div>`;
    API.probe().then((st) => { const w = $('#commWhy'); if (w && st === 'yes') w.innerHTML = 'The account server is live now. <b>Log out and sign in again</b> with the same username and password: your account and walks move to the server and the community switches on.'; });
    ACT.delLocal = async () => {
      const pw = $('#delPw').value; if (!pw) { toast('Type your password to confirm.'); return; }
      try { await API.local.remove(S.account.username, pw); signOutLocal(); toast('Account deleted.'); setTimeout(() => { location.hash = 'home'; location.reload(); }, 900); }
      catch (e) { toast(e.message); }
    };
    return;
  }
  const tab = S.commTab || 'feed', board = S.boardBy || 'streak';
  app.innerHTML = `<div class="screen roomy" style="gap:16px">${head}
    <div class="card acct">
      <div class="row"><span class="grow stack" style="gap:2px"><b>${esc(S.account.name || S.account.username)}</b><span class="small">@${esc(S.account.username)}${S.syncing ? ' · syncing…' : S.syncError ? ' · will sync when online' : ' · saved to your account'}</span></span></div>
      <button type="button" class="switch" role="switch" aria-checked="${!!S.social.share}" data-act="share"><span class="stack" style="gap:2px"><span class="t">Share my achievements</span><span class="small">Others see your display name, milestones, treasures and totals. Never your location, routes or password.</span></span><span class="knob" aria-hidden="true"></span></button>
      ${S.social.share ? `<div class="row"><label class="lbl" for="dname" style="flex:none">Display name</label><input id="dname" class="input" style="min-height:44px;font-size:15px" maxlength="30" value="${esc(S.social.name)}" data-enter="saveName"><button type="button" class="mini" data-act="saveName">Save</button></div>` : ''}
    </div>
    <div class="seg" role="tablist" aria-label="Community view">
      <button type="button" role="tab" data-act="tab" data-t="feed" aria-pressed="${tab === 'feed'}" aria-selected="${tab === 'feed'}">Latest</button>
      <button type="button" role="tab" data-act="tab" data-t="board" aria-pressed="${tab === 'board'}" aria-selected="${tab === 'board'}">Leaderboard</button>
    </div>
    ${tab === 'board' ? `<div class="chips" role="group" aria-label="Rank by">${[['streak', 'Streak'], ['treasures', 'Treasures'], ['walks', 'Walks'], ['km', 'Distance']].map(([k, l]) => `<button type="button" class="chip" data-act="board" data-k="${k}" aria-pressed="${board === k}">${l}</button>`).join('')}</div>` : ''}
    <div id="commList" class="stack-8"><div class="small row">${I.spin.replace('<svg', '<svg style="width:18px;height:18px"')}<span>Loading…</span></div></div>
    <details class="danger"><summary>Delete my account</summary>
      <p class="small">Removes your account and everything stored with it on the server. Walks on this phone stay until you clear the app.</p>
      <div class="row"><input id="delPw" class="input" type="password" autocomplete="current-password" placeholder="Your password" style="min-height:44px;font-size:15px"><button type="button" class="mini" data-act="delAcct" style="border-color:#B93A0A;color:#B93A0A">Delete</button></div>
    </details>
  </div>`;
  ACT.share = async () => {
    S.social.share = !S.social.share; persist('social');
    if (S.social.share) { if (!S.social.name) S.social.name = S.account.name || S.account.username; await pushMine(true); toast('Sharing on. Your next milestones and treasures will appear in Latest.'); }
    else { await pushMine(true); API.removeProfile().catch(() => {}); toast('Sharing off. Your name and posts were removed from the community.'); }
    views.community();
  };
  ACT.saveName = () => { const n = cleanName($('#dname').value); if (!n) { toast('Pick a name with at least one letter.'); return; } S.social.name = n; persist('social'); pushMine(true); toast('Display name saved.'); };
  ACT.tab = (b) => { S.commTab = b.dataset.t; views.community(); };
  ACT.board = (b) => { S.boardBy = b.dataset.k; views.community(); };
  ACT.delAcct = async () => {
    const pw = $('#delPw').value;
    if (!pw) { toast('Type your password to confirm.'); return; }
    try { await API.deleteAccount(pw); signOutLocal(); toast('Account deleted.'); setTimeout(() => { location.hash = 'home'; location.reload(); }, 900); }
    catch (e) { toast(e.message); }
  };
  fillCommunity(tab, board);
};
async function fillCommunity(tab, board) {
  const box = $('#commList'); if (!box) return;
  try {
    if (tab === 'feed') {
      const items = await API.feed(40);
      if (current !== 'community' || !$('#commList')) return;
      box.innerHTML = items.length ? items.map((ev) => `<div class="feedrow${ev.me ? ' me' : ''}">
          <span class="ficon">${ev.special && (SHAPES[ev.special] || SPECIAL_SHAPES[ev.special] || OPEN_SHAPES[ev.special]) ? shapeSvg(ev.special, true).replace('width="56" height="56"', 'width="40" height="40"') : badgeSvg(ev.face || '★', true, 40)}</span>
          <span class="grow stack" style="gap:1px"><span><b>${esc(ev.me ? 'You' : ev.name)}</b> ${esc(ev.title)}</span><span class="small">${timeAgo(ev.at)}</span></span></div>`).join('')
        : `<p class="small">Nothing here yet. ${S.social.share ? 'Your next milestone will be the first.' : 'Switch on sharing to post your milestones.'}</p>`;
    } else {
      let rows = await API.leaders(board);
      if (current !== 'community' || !$('#commList')) return;
      const today = dayKey(Date.now()), yest = dayKey(Date.now() - 864e5);
      if (board === 'streak') rows = rows.map((r) => ({ ...r, streak: r.last === today || r.last === yest ? r.streak : 0 })).sort((a, b) => b.streak - a.streak);
      const fmt = (r) => board === 'km' ? `${(r.km || 0).toFixed(1)} km` : board === 'streak' ? `${r.streak || 0} day${r.streak === 1 ? '' : 's'}` : board === 'treasures' ? `${r.treasures || 0} treasure${r.treasures === 1 ? '' : 's'}` : `${r.walks || 0} walks`;
      box.innerHTML = rows.length ? `<ol class="list board">${rows.map((r, i) => `<li class="brow${r.me ? ' me' : ''}"><span class="rank">${i + 1}</span><span class="grow">${esc(r.me ? r.name + ' (you)' : r.name)}</span><b>${fmt(r)}</b></li>`).join('')}</ol>`
        : `<p class="small">No one is sharing yet. ${S.social.share ? '' : 'Switch on sharing to be the first.'}</p>`;
    }
  } catch (e) {
    if ($('#commList')) $('#commList').innerHTML = `<div class="alert">${I.warn}<span>${!navigator.onLine ? "You're offline. The community needs a connection." : "Couldn't load the community right now. Try again in a moment."}</span></div>`;
  }
}

/* ---------- 8 · Result ---------- */
function recTitle(rec, who = 'You') {
  if (rec.kind === 'walk') {
    const km = (rec.walkedKm > 0.05 ? rec.walkedKm : rec.plannedKm).toFixed(1);
    return `${who} walked ${/^(8|11|18)\./.test(km) ? 'an' : 'a'} ${km} km ${rec.closed ? 'loop' : 'route'}`;
  }
  if (rec.kind === 'treasure') {
    const like = (rec.like || rec.name).toLowerCase();
    return rec.pct >= 0.5 ? `${who} found the ${like} treasure` : `${who} walked part of the ${like} treasure`;
  }
  const verb = rec.kind === 'word' ? 'wrote' : 'drew';
  const what = rec.kind === 'word' ? `“${rec.name}”` : `${aOrAn(rec.like || rec.name)} ${(rec.like || rec.name).toLowerCase()}`;
  return `${who} ${verb} ${rec.partial ? 'part of ' : ''}${what}`;
}
function recSummary(rec) {
  const wt = rec.wrong === 0 ? 'no wrong turns' : rec.wrong === 1 ? '1 wrong turn' : `${rec.wrong} wrong turns`;
  if (rec.stars === 3) return `Three stars: on the line the whole way, with ${wt}.`;
  if (rec.stars === 2) return `Two stars: on the line almost all the way, with ${wt}.`;
  if (rec.stars === 1) return `One star: about ${Math.round(rec.pct * 100)}% of the drawing is on the line.`;
  return `No stars this time: ${Math.round(rec.pct * 100)}% of the route is on the line.`;
}
const findRec = (id) => (id === 'last' ? S.last : S.saved.find((r) => r.id === id) || (S.last && S.last.id === id ? S.last : null));
views.result = (id) => {
  const rec = findRec(id);
  if (!rec) { go('saved'); return; }
  const isSaved = S.saved.some((r) => r.id === rec.id);
  app.innerHTML = `
  <div class="screen roomy" style="gap:14px">
    <div class="stack center" style="gap:10px">
      ${starsSvg(rec.stars)}
      ${rec.streak > 1 ? `<span class="streakchip">${FLAME}${rec.streak}-day streak</span>` : ''}
      <h1 style="text-align:center;font-size:32px">${esc(recTitle(rec))}</h1>
      <p class="sub" style="text-align:center">${esc(recSummary(rec))}${rec.looksLike ? ` It looks a bit like ${aOrAn(rec.looksLike)} ${esc(rec.looksLike)}.` : ''}${rec.sim ? ' This was a preview walk.' : ''}</p>
    </div>
    ${rec.kind === 'treasure' ? `<div class="scorecard${rec.newBest || rec.firstFind ? ' hi' : ''}">
      <div class="stack" style="gap:0"><span class="eyebrow">${rec.sim ? 'Preview score (not counted)' : rec.firstFind ? 'Treasure found!' : rec.newBest ? 'New best!' : rec.pct < 0.5 ? 'Not counted: walk at least half' : 'Score'}</span>
        <b class="big">${rec.score}<span> / 1000</span></b></div>
      <div class="small scoreparts">Line ${rec.line} · Pace +${rec.pace}${rec.penalty ? ` · Wrong turns −${rec.penalty}` : ''}${rec.prevBest != null && !rec.newBest ? `<br>Your best: ${Math.max(rec.prevBest, rec.score)}` : rec.newBest ? `<br>Previous best: ${rec.prevBest}` : ''}</div>
    </div>` : ''}
    <canvas class="map" id="resMap" style="aspect-ratio:300/250" role="img" aria-label="Your walked path in colour over the planned outline"></canvas>
    <div class="stats two">
      <div class="stat"><b>${Math.round(rec.pct * 100)}%</b><span>of the route on the line</span></div>
      <div class="stat"><b>${rec.wrong}</b><span>${rec.wrong === 1 ? 'wrong turn' : 'wrong turns'}${rec.wrong && !rec.partial ? ', all corrected' : ''}</span></div>
      <div class="stat"><b>${rec.walkedKm.toFixed(1)} km</b><span>walked (route ${rec.plannedKm.toFixed(1)} km)</span></div>
      <div class="stat"><b>${fmtDur(rec.durationMs / 60000)}</b><span>start to finish</span></div>
    </div>
    <div class="stack-8 push">
      ${isSaved ? `<a class="btn" href="#saved">See my walks</a>` : `<button type="button" class="btn" data-act="save">Save my ${rec.kind === 'walk' ? 'walk' : 'drawing'}</button>`}
      <div class="btn-row">
        <a class="btn secondary short" href="#share/${rec.id === S.last?.id && !isSaved ? 'last' : rec.id}">Share</a>
        ${rec.kind === 'treasure' && findT(rec.routeId) ? '<button type="button" class="btn secondary short" data-act="again">Walk it again</button>' : '<a class="btn secondary short" href="#home">Another surprise</a>'}
      </div>
    </div>
  </div>`;
  drawMap($('#resMap'), { fit: rec.planned, pad: 1.12, layers: [
    { ll: rec.planned, color: C.ink, width: 9, alpha: 0.18 },
    { ll: rec.track, color: C.accent, width: 4 },
  ] });
  if (rec.newBadges && rec.newBadges.length && !rec.celebrated) {
    rec.celebrated = true;
    if (S.last && S.last.id === rec.id) persist('last');
    setTimeout(() => { if (current === 'result') celebrate(rec.newBadges, rec); }, 450);
  }
  ACT.again = () => { S.selT = rec.routeId; S.ui = 'treasure'; go('home'); };
  ACT.save = () => {
    rec.saved = true;
    S.saved.unshift(rec); persist('saved');
    if (cloudOn()) API.putWalk(rec).catch(() => {});
    if (S.last && S.last.id === rec.id) { S.last = rec; persist('last'); }
    toast('Saved to My walks.');
    go('saved');
  };
};

/* ---------- 9 · Your drawings ---------- */
views.saved = () => {
  const totalKm = S.saved.reduce((a, r) => a + r.walkedKm, 0);
  app.innerHTML = `
  <div class="screen roomy" style="gap:16px">
    <div class="topbar" style="min-height:0"><a href="#home" class="back">${I.back}Map</a></div>
    <div class="stack" style="margin-top:-12px">
      <h1>My walks</h1>
      <p class="sub">${S.saved.length ? `${totalKm.toFixed(1)} km walked across ${S.saved.length} drawing${S.saved.length > 1 ? 's' : ''}.` : 'Walk a surprise route and save it, and it shows up here.'}</p>
    </div>
    ${S.saved.length ? `<div class="stack-8">${S.saved.map((r) => `
      <a class="lrow plain" href="#result/${r.id}">
        <canvas data-rec="${r.id}" aria-hidden="true"></canvas>
        <span class="txt"><b style="font-size:18px">${esc(r.kind === 'walk' ? `${r.walkedKm.toFixed(1)} km ${r.closed ? 'loop' : 'walk'}` : r.kind === 'treasure' ? `${cap(r.like || r.name)} treasure · ${r.score} pts` : r.kind === 'word' ? '“' + r.name + '”' : cap(r.like || r.name))}</b><span style="font-size:13px">${esc(r.city)} · ${fmtDate(r.date)} · ${r.walkedKm.toFixed(1)} km${r.sim ? ' · preview' : ''}</span>${starsSvg(r.stars, { w: 56, h: 16 })}</span>
        ${I.chev}
      </a>`).join('')}</div>` : ''}
    <a class="btn push" href="#home">Walk a new surprise</a>
  </div>`;
  $$('canvas[data-rec]').forEach((cv) => { const r = S.saved.find((x) => x.id === cv.dataset.rec); drawMap(cv, { fit: r.planned, pad: 1.2, streets: 'grid', grid: 10, layers: [{ ll: r.track.length > 1 ? r.track : r.planned, color: C.accent, width: 2.2 }] }); });
};

/* ---------- 10 · Share a drawing ---------- */
async function drawPoster(cv, rec) {
  const size = 1080;
  cv.width = size; cv.height = size;
  try { await Promise.all([document.fonts.load('700 64px "Space Grotesk"'), document.fonts.load('600 28px Inter'), document.fonts.load('400 30px Inter')]); } catch {}
  const line = rec.track.length > 1 ? rec.track : rec.planned;
  const shown = S.settings.hideEnds ? trimEnds(line, 200) : line;
  // map area
  const map = document.createElement('canvas');
  drawMap(map, { fixed: [size, 700], fit: line, pad: 1.18, dark: true, streets: S.settings.streets ? true : 'grid', grid: 36,
    layers: [{ ll: shown, color: C.accent, width: 12 }],
    hide: S.settings.hideEnds ? [{ ll: line[0], m: 200, minPx: 34 }, { ll: line[line.length - 1], m: 200, minPx: 34 }] : [] });
  const ctx = cv.getContext('2d');
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 4;
  ctx.beginPath(); for (let x = 18; x < size; x += 36) { ctx.moveTo(x, 0); ctx.lineTo(x, size); } for (let y = 18; y < size; y += 36) { ctx.moveTo(0, y); ctx.lineTo(size, y); } ctx.stroke();
  ctx.drawImage(map, 0, 120);
  ctx.fillStyle = C.pale; ctx.font = '600 28px Inter, system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillText('SHAPE WALK', 64, 92);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  const star = (x, y, s, filled) => {
    const p = new Path2D(`M${12} 2l3 7h7l-5.5 4.5 2 7.5L12 17l-6.5 4 2-7.5L2 9h7z`);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineWidth = 1.5; ctx.strokeStyle = '#FFFFFF'; ctx.fillStyle = '#FFFFFF';
    if (filled) ctx.fill(p); ctx.stroke(p); ctx.restore();
  };
  for (let i = 0; i < 3; i++) star(size - 64 - 3 * 50 + i * 50 + 4, 58, 1.85, i < rec.stars);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '700 76px "Space Grotesk", system-ui, sans-serif';
  let title = recTitle(rec, 'I');
  while (ctx.measureText(title).width > size - 128 && ctx.font) { const m = /(\d+)px/.exec(ctx.font); const n = +m[1] - 4; ctx.font = `700 ${n}px "Space Grotesk", system-ui, sans-serif`; if (n < 40) break; }
  ctx.fillText(title, 64, 930);
  ctx.fillStyle = C.pale; ctx.font = '400 34px Inter, system-ui, sans-serif';
  ctx.fillText(`${rec.walkedKm > 0.05 ? rec.walkedKm.toFixed(1) : rec.plannedKm.toFixed(1)} km through ${rec.city} · ${fmtDateLong(rec.date)}`, 64, 990);
}
views.share = (id) => {
  const rec = findRec(id);
  if (!rec) { go('saved'); return; }
  const sw = (key, label, sub, disabled) => `<button type="button" class="switch" role="switch" aria-checked="${S.settings[key]}" data-act="toggle" data-k="${key}" ${disabled ? 'disabled' : ''}><span class="stack" style="gap:2px"><span class="t">${label}</span>${sub ? `<span class="small">${sub}</span>` : ''}</span><span class="knob" aria-hidden="true"></span></button>`;
  app.innerHTML = `
  <div class="screen">
    <div class="topbar">${backLink('result/' + id, 'Result')}</div>
    <h1>Share your ${esc(rec.kind === 'walk' ? 'walk' : rec.kind === 'word' ? 'word' : (rec.like || rec.name).toLowerCase())}</h1>
    <canvas class="poster" id="poster" role="img" aria-label="${esc(recTitle(rec, 'I'))}, drawn on a dark street grid"></canvas>
    <div>
      ${sw('hideEnds', 'Hide where I started and finished', 'Blurs 200 m around both ends. Walks often start at home.')}
      ${sw('streets', 'Show the streets underneath', S.graph ? '' : 'Shows a plain grid until the streets for this place are loaded.')}
    </div>
    <div class="stack-8 push">
      <button type="button" class="btn" data-act="share">Share image</button>
      <div class="btn-row">
        <button type="button" class="btn secondary short" data-act="png">Save image</button>
        <button type="button" class="btn secondary short" data-act="gpx">Export GPX</button>
      </div>
    </div>
  </div>`;
  const cv = $('#poster');
  drawPoster(cv, rec);
  const blob = () => new Promise((res) => cv.toBlob(res, 'image/png'));
  const fname = slug(recTitle(rec, 'I') + '-' + rec.city);
  ACT.toggle = (el) => { const k = el.dataset.k; S.settings[k] = !S.settings[k]; persist('settings'); el.setAttribute('aria-checked', S.settings[k]); drawPoster(cv, rec); };
  ACT.share = async () => shareOrSave(await blob(), fname + '.png', recTitle(rec, 'I'));
  ACT.png = async () => {
    const b = await blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname + '.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  ACT.gpx = () => {
    const line = rec.track.length > 1 ? rec.track : rec.planned;
    exportGpx([{ name: recTitle(rec, 'I'), ll: S.settings.hideEnds ? trimEnds(line, 200) : line }], fname + '.gpx');
  };
};

/* =========================================================
   Boot
   ========================================================= */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (current === 'home' && S.ui === 'plan') sheet(); });
window.addEventListener('appinstalled', () => { installPrompt = null; toast('Shape Walk is on your home screen.'); });
function onBackToApp() {
  if (LOC.denied) locAskAgain();                              // ask again after returning from Settings
  else if (Date.now() - LOC.last > 15000) locRestart();      // GPS often stops while the app was hidden
}
window.addEventListener('focus', onBackToApp);
window.addEventListener('pageshow', (e) => { if (e.persisted) onBackToApp(); });
permState().then(() => {
  try { navigator.permissions.query({ name: 'geolocation' }).then((p) => { p.onchange = () => { if (p.state !== 'denied') locAskAgain(); }; }); } catch {}
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') onBackToApp();
  if (document.visibilityState === 'visible' && current === 'walk' && W && !W.done) keepAwake(true);
});
let resizeT = null, lastW = window.innerWidth;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (Math.abs(window.innerWidth - lastW) < 2) return; // ignore the keyboard opening
    lastW = window.innerWidth;
    if (current === 'saved' || current === 'result') render();
  }, 250);
});
window.addEventListener('error', (e) => { console.error(e.error || e.message); });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {}));
  // When a new version takes over, reload once so its files are used (never in the middle of a walk).
  // Only for updates: on a first visit there was no old version, so nothing needs reloading.
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded || (W && !W.done && !W.sim)) return;
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.value;
    if (typing) return; // don't throw away what someone is typing; the new version loads next time
    reloaded = true; location.reload();
  });
}
// Resume a walk that was interrupted (app closed, phone locked for long).
const active = LS.get('active', null);
if (SESSION && active && Date.now() - active.savedAt < 6 * 3600e3 && !location.hash.startsWith('#walk')) location.hash = 'walk';
// Screens from the earlier version of the app go to the map.
if (/^#(gen|gallery|shortlist|fit|nofit)/.test(location.hash)) location.hash = 'home';
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.open) location.hash = e.data.open; });
if (SESSION) { startWorker(); migrateLog(); initAccount(); }
render();
if (SESSION) locStart(); // don't ask for location before someone has signed in
window.__shapeWalk = { S, go, near: () => checkNear(true), score: treasureScore, select: (id) => selectTreasure(id), onFix: (...a) => onFix(...a), simStep: () => simStep(), walk: () => W, surprise: () => surprise(), area: (c) => { S.areaCenter = c; drawArea(); }, finishTest: () => { if (W) W.sim = false; }, loc: () => ({ watching: LOC.id != null, denied: LOC.denied, last: LOC.last, err: S.locErr }) }; // handy for testing in the console
})();
