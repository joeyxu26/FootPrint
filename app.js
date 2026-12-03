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

const LS = {
  get(k, d) { try { const v = localStorage.getItem('sw.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sw.' + k, JSON.stringify(v)); } catch { toast('Your phone is out of storage for Shape Walk. Delete some saved drawings.'); } },
  del(k) { try { localStorage.removeItem('sw.' + k); } catch {} },
};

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
  pool: LS.get('pool', []),            // walks ready to go: mystery drawings and walks saved for later
  hood: LS.get('hood', null),          // the saved neighbourhood's details (the map itself lives in IndexedDB)
  hoodJob: null, precalc: false, newCount: 0, areaCenter: null,
  cityName: LS.get('cityName', null),
  log: LS.get('log', null),            // every finished walk (drives the calendar, streaks and milestones)
  badges: LS.get('badges', {}),        // milestone id -> date earned
  calMonth: null, calDay: null,
  account: null,                       // signed-in person, when sign-in is set up
  social: Object.assign({ share: false, name: '' }, LS.get('social', {})),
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
const HOOD_HALF = 10000;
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
  return Math.abs(x) < HOOD_HALF - margin && Math.abs(y) < HOOD_HALF - margin;
}
function onBg(m) {
  switch (m.type) {
    case 'hoodReady': S.hood = m.meta; persist('hood'); prunePool(); maybePrecalc(); refreshHome(); if (S.route && !S.graph) requestClip(); break;
    case 'noHood': S.hood = null; persist('hood'); refreshHome(); break;
    case 'dlProgress': S.hoodJob = { ...m }; updateHoodJob(); break;
    case 'downloaded':
      S.hood = m.meta; persist('hood'); S.hoodJob = null; S.ui = S.route ? 'ready' : 'plan'; exitArea();
      toast('Neighbourhood saved. Mystery drawings will be ready each time you open Shape Walk.');
      refreshHome(true); maybePrecalc(); break;
    case 'sProgress': if (S.ui === 'working' && S.work) { S.work.label = m.label; S.work.pct = m.pct; updateWork(); } break;
    case 'surprise': gotSurprise(m); break;
    case 'drawing': gotDrawing(m.route); break;
    case 'precalcDone':
      S.precalc = false;
      if (m.made === 0 && m.tried > 0) S.precalcMiss = { km: S.plan.km, loop: S.plan.loop, here: S.here };
      refreshPoolLine(); break;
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
  } else if (m.job === 'precalc') { S.precalc = false; refreshPoolLine(); }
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
  maybePrecalc(800);
}
function requestClip() {
  if (bg && S.hood && S.route && insideHood(S.route.latlngs[0], 0)) bg.postMessage({ type: 'clip', id: S.route.id, latlngs: S.route.latlngs });
}

/* ---------- mystery drawings prepared in the background ---------- */
function gotDrawing(r) {
  const d = { id: uid(), kind: 'shape', name: r.name, like: NOUN[r.name] || r.name.toLowerCase(), closed: r.closed, km: r.km, fid: r.fid,
    latlngs: r.latlngs, city: S.cityName || 'your streets', mode: 'foot', created: Date.now(), pooled: true, special: !!r.special };
  S.pool.push(d); persist('pool');
  S.newCount = (S.newCount || 0) + 1;
  toast(`+${S.newCount} mystery drawing${S.newCount > 1 ? 's' : ''} ready near you${r.special ? '. One is special!' : ''}`);
  updateBadge(true);
  refreshPoolLine();
}
const drawingCount = () => S.pool.filter((p) => p.kind === 'shape').length;
function updateBadge(bump) {
  const n = drawingCount();
  const pill = $('#poolPill');
  if (pill) {
    pill.hidden = !S.pool.length;
    pill.textContent = n ? '+' + n : 'Saved ' + S.pool.length;
    pill.setAttribute('aria-label', n ? `${n} mystery drawing${n > 1 ? 's' : ''} ready` : 'Walks saved for later');
    if (bump) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
  }
  try { if ('setAppBadge' in navigator) { n ? navigator.setAppBadge(n).catch(() => {}) : navigator.clearAppBadge().catch(() => {}); } } catch {}
}
function prunePool() {
  if (!S.here) return;
  const before = S.pool.length;
  S.pool = S.pool.filter((p) => distLL(p.latlngs[0], S.here) < 5000);
  if (S.pool.length !== before) { persist('pool'); updateBadge(); }
}
let precalcTimer = null;
function maybePrecalc(delay = 0, force = false) {
  clearTimeout(precalcTimer);
  precalcTimer = setTimeout(() => {
    if (!bg || !S.hood || !S.here || S.precalc || W || S.ui === 'working' || S.ui === 'hoodDl') return;
    if (!insideHood(S.here, 300)) { refreshPoolLine(); return; }
    const near = S.pool.filter((p) => p.kind === 'shape' && distLL(p.latlngs[0], S.here) < 1500 && p.closed === S.plan.loop && Math.abs(p.km / S.plan.km - 1) < 0.25).length;
    const want = Math.min(3 - near, 9 - S.pool.length);
    if (want <= 0) return;
    if (!force && S.precalcMiss && S.precalcMiss.km === S.plan.km && S.precalcMiss.loop === S.plan.loop && distLL(S.precalcMiss.here, S.here) < 300) { refreshPoolLine(); return; }
    S.precalc = true; S.precalcMiss = null; refreshPoolLine();
    bg.postMessage({ type: 'precalc', here: S.here, km: S.plan.km, loop: S.plan.loop, want, ms: 12000, maxTries: 150,
      specials: unlockedSpecials(), exclude: [...S.recentShapes, ...S.pool.map((p) => p.name)] });
  }, delay);
}
function restartPrecalc() {
  if (S.precalc && bg) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; }
  maybePrecalc(1500);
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
      if (r.closed) ll = rotateToNearest(ll, S.here);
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
    if (pr && pr.d < 20) { const ap = W.detour.approach; W.detour = null; W.s = Math.max(W.s, pr.s); W.d = pr.d; say(ap ? 'You are at the start. Follow the arrow.' : 'Back on the drawing.'); }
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
  if (!W.sim && rec.pct >= 0.5) {
    migrateLog();
    S.log.push(logEntry(rec)); persist('log');
    rec.newBadges = checkMilestones();
    rec.streak = progressStats().cur;
    pushMine();
    shareEvents(rec.newBadges, rec);
  }
  S.last = rec; persist('last');
  LS.del('active');
  S.pool = S.pool.filter((p) => p.id !== W.routeId); persist('pool');
  if (W.kind === 'shape') { S.recentShapes = [W.name, ...S.recentShapes.filter((n) => n !== W.name)].slice(0, 4); persist('recentShapes'); }
  S.route = null; S.graph = null; S.ui = 'plan'; persist('route');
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
  const v = views[name] ? name : 'home';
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
  youMarker = startMark = null;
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
  youMarker = startMark = null;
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
  prunePool(); refreshPoolLine(); maybePrecalc(300);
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
      <span class="row" style="gap:6px">
        <button type="button" class="pillbtn new" id="poolPill" data-act="pool" hidden>+0</button>
        <a class="pillbtn streakpill${progressStats().cur ? ' lit' : ''}" href="#progress" aria-label="Your progress">${FLAME}<span>${progressStats().cur ? progressStats().cur + '-day streak' : 'Progress'}</span></a>
      </span>
    </div>
    <button type="button" class="recenter" data-act="recenter" aria-label="Centre the map on you">${I.locate}</button>
    <section class="sheet" id="sheet"></section>
  </div>`;
  ACT.recenter = () => {
    if (!S.here) { toast('Still finding you…'); return; }
    if (map) map.easeTo({ center: [S.here[1], S.here[0]], zoom: 16, padding: mapPadding() });
    else drawFallback();
  };
  ACT.lookAgain = () => { S.precalcMiss = null; maybePrecalc(0, true); };
  ACT.pool = () => { if (S.ui === 'working' || S.ui === 'hoodDl') return; exitArea(); S.ui = 'pool'; S.newCount = 0; sheet(); };
  initMap();
  sheet();
  updateBadge();
  startHomeWatch();
  if (S.ui === 'ready') showStartOnMap();
  if ((S.ui === 'area' || S.ui === 'hoodDl') && S.areaCenter && map) map.once('load', () => { drawArea(); fitArea(); });
  maybePrecalc(400);
};
function refreshHome(full) {
  if (current !== 'home') return;
  if (full || ['plan', 'pool', 'error'].includes(S.ui)) sheet();
  updateBadge();
}
function refreshPoolLine() {
  const el = $('#poolLine'); if (!el) { updateBadge(); return; }
  el.innerHTML = poolLineHtml();
  updateBadge();
}
function streakNudge() {
  const st = progressStats();
  if (st.cur && !st.walkedToday) return `<div class="nudge">${FLAME}<span>Walk today to keep your ${st.cur}-day streak going.</span></div>`;
  if (st.walkedToday) return `<div class="nudge done">${FLAME}<span>You walked today${st.cur > 1 ? ` · ${st.cur}-day streak` : ''}. Another one counts too.</span></div>`;
  return '';
}
function poolLineHtml() {
  const n = drawingCount();
  if (S.pool.length) return `<button type="button" class="ready-chip" data-act="pool"><span class="count">+${n || S.pool.length}</span><span class="grow">${n ? `mystery drawing${n > 1 ? 's' : ''} ready near you` : `walk${S.pool.length > 1 ? 's' : ''} saved for later`}</span>${I.chev}</button>`;
  if (S.hood && S.precalc) return `<div class="small row">${I.spin.replace('<svg', '<svg style="width:18px;height:18px"')}<span>Looking for mystery drawings in your neighbourhood…</span></div>`;
  if (S.hood && S.here && insideHood(S.here, 300) && S.precalcMiss) return `<div class="lookagain"><span class="grow small">No drawing fit ${S.plan.km.toFixed(1)} km ${S.plan.loop ? 'loops' : 'routes'} from here this time. Try another length, or look again.</span><button type="button" class="mini" data-act="lookAgain">Look again</button></div>`;
  if (S.hood && S.here && insideHood(S.here, 300) && bg) return `<button type="button" class="hoodbtn" data-act="lookAgain" style="border-style:solid"><span class="stack" style="gap:2px;text-align:left"><b>Find mystery drawings</b><span class="small">Pictures fitted to your streets, from your neighbourhood map</span></span>${I.chev}</button>`;
  if (S.hood && S.here && !insideHood(S.here, 300)) return `<div class="small">You're outside your neighbourhood (${esc(S.hood.name)}), so no drawings are being prepared.</div>`;
  return '';
}

/* ---------- choosing the neighbourhood square ---------- */
function areaPoly(c) {
  const P = proj(c[0], c[1]), h = HOOD_HALF;
  const ring = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map((q) => { const ll = P.inv(q); return [ll[1], ll[0]]; });
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} };
}
function areaBox(c) {
  const P = proj(c[0], c[1]), sw = P.inv([-HOOD_HALF, -HOOD_HALF]), ne = P.inv([HOOD_HALF, HOOD_HALF]);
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
  S.ui = 'area';
  sheet();
  if (map) { if (map.isStyleLoaded()) { drawArea(); fitArea(); } else map.once('load', () => { drawArea(); fitArea(); }); }
}
async function downloadArea() {
  if (!bg) { toast('Downloading needs Shape Walk to be opened from its web address (https).'); return; }
  if (!navigator.onLine) { toast("You're offline. Connect to download your neighbourhood."); return; }
  if (S.precalc) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; }
  const c = S.areaCenter.slice();
  S.ui = 'hoodDl'; S.hoodJob = { part: 0, total: 16, mb: 0, phase: 'download' };
  sheet();
  const name = (await placeName(c)) || 'Your neighbourhood';
  bg.postMessage({ type: 'download', box: areaBox(c), name });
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
}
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
      <h1>Download your neighbourhood</h1>
      <p class="sub">${map ? 'Drag the orange square over the area where you walk.' : 'The square is centred on where you are.'} It covers 20 × 20 km.</p>
      <div class="note">${I.info}<span>Saved on this phone, usually 20–80 MB to download, so use Wi‑Fi. Once it's saved, Shape Walk prepares mystery drawings each time you open it, and plans walks there without signal.</span></div>
      <button type="button" class="btn" data-act="dlArea">Download this area</button>
      <button type="button" class="btn text" data-act="cancelArea">Cancel</button>`;
    ACT.dlArea = () => downloadArea();
    ACT.cancelArea = () => { exitArea(); S.ui = S.route ? 'ready' : 'plan'; sheet(); if (S.ui === 'ready') showStartOnMap(); };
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
      ACT.cancelArea = () => { S.hoodJob = null; exitArea(); S.ui = S.route ? 'ready' : 'plan'; sheet(); };
      return;
    }
    el.innerHTML = `${grab}
      <h1>Downloading your neighbourhood</h1>
      <div class="stack-8">
        <div class="progress"><i id="hjBar" style="width:${hoodPct(j)}%"></i></div>
        <div style="font-size:14px;font-weight:600" id="hjLabel" data-phase="${j.phase}">${esc(hoodLabel(j))}</div>
      </div>
      <p class="sub">Keep Shape Walk open until this finishes. You can look around the map meanwhile.</p>
      <button type="button" class="btn secondary" data-act="cancelDl">Cancel</button>`;
    ACT.cancelDl = () => { if (bg) bg.postMessage({ type: 'cancelDownload' }); };
    return;
  }

  if (S.ui === 'pool') {
    const items = S.pool.slice().sort((a, b) => (S.here ? distLL(S.here, a.latlngs[0]) - distLL(S.here, b.latlngs[0]) : 0));
    el.innerHTML = `${grab}
      <button type="button" class="back" data-act="poolBack" style="align-self:flex-start;min-height:36px">${I.back}Back</button>
      <h1>Ready to walk</h1>
      <p class="sub">${drawingCount() ? 'Mystery drawings are pictures fitted to your streets. You find out what each one is when you finish.' : 'Walks you saved for later.'}</p>
      ${items.length ? `<ol class="list">${items.map((r, i) => {
        const d = S.here ? distLL(S.here, r.latlngs[0]) : null;
        const turns = geomOf(r.latlngs, r.id).turns.length;
        return `<li class="pcard">
          <span class="pnum${r.kind === 'shape' ? ' mystery' : ''}" aria-hidden="true">${r.kind === 'shape' ? '?' : i + 1}</span>
          <span class="txt"><b>${r.kind === 'shape' ? (r.special ? 'Special mystery drawing' : 'Mystery drawing') : 'Saved walk'}</b><span>${r.km.toFixed(1)} km ${r.closed ? 'loop' : 'one-way'} · ${turns} turns${d == null ? '' : ' · starts ' + fmtDist(d) + ' away'}</span></span>
          <button type="button" class="mini fill" data-act="pick" data-id="${r.id}">Walk</button>
        </li>`; }).join('')}</ol>
      <button type="button" class="btn text" data-act="clearPool" style="min-height:40px;font-size:14px">Clear the list</button>` : '<p class="small">Nothing here yet.</p>'}`;
    ACT.poolBack = () => { S.ui = S.route ? 'ready' : 'plan'; sheet(); if (S.ui === 'ready') showStartOnMap(); };
    ACT.pick = (b) => {
      const r = S.pool.find((x) => x.id === b.dataset.id); if (!r) return;
      S.route = r; S.graph = null; persist('route'); requestClip();
      S.ui = 'ready'; sheet(); showStartOnMap();
    };
    ACT.clearPool = (b) => {
      if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Tap again to clear'; return; }
      S.pool = []; persist('pool'); updateBadge(); S.ui = 'plan'; sheet(); maybePrecalc(500);
    };
    return;
  }

  if (S.ui === 'ready' && S.route) {
    const r = S.route, G0 = geomOf(r.latlngs, r.id);
    const dStart = S.here ? distLL(S.here, r.latlngs[0]) : null;
    const endD = distLL(r.latlngs[0], r.latlngs[r.latlngs.length - 1]);
    const pooled = S.pool.some((x) => x.id === r.id);
    el.innerHTML = `${grab}
      <div class="eyebrow">${r.kind === 'shape' ? 'Mystery drawing' : 'Your surprise walk'}</div>
      <h1>Ready when you are</h1>
      <div class="stats">
        <div class="stat"><b>${r.km.toFixed(1)} km</b><span>distance</span></div>
        <div class="stat"><b>${fmtDur(routeMins(r.km))}</b><span>at walking pace</span></div>
        <div class="stat"><b>${G0.turns.length}</b><span>turns</span></div>
      </div>
      <ul class="facts">
        <li>${dStart == null ? 'Starts near where you are' : dStart < 40 ? 'Starts right where you are' : `Starts ${fmtDist(dStart)} from you`}</li>
        <li>${r.closed ? 'Ends where you started' : `Ends about ${fmtDist(endD)} from the start`}</li>
        ${r.kind === 'shape' ? '<li>Draws a picture. You find out what it is at the end.</li>' : `<li>Stays within ${fmtDist(maxReach(r))} of the start</li>`}
      </ul>
      ${dStart != null && dStart > 1500 ? `<div class="alert" role="alert">${I.warn}<span>This starts ${fmtDist(dStart)} away. Plan a new one from here?</span></div>` : ''}
      <button type="button" class="btn" data-act="start">Start walking</button>
      <div class="btn-row">
        <button type="button" class="btn secondary short" data-act="again">Another surprise</button>
        ${pooled ? '<button type="button" class="btn secondary short" data-act="preview">Preview the walk</button>'
          : '<button type="button" class="btn secondary short" data-act="keep">Save for later</button>'}
      </div>
      <div class="btn-row">
        ${pooled ? '' : '<button type="button" class="btn text" data-act="preview" style="min-height:40px;font-size:14px">Preview the walk</button>'}
        <button type="button" class="btn text" data-act="settings" style="min-height:40px;font-size:14px">${pooled ? 'Back to the list' : 'Change length or loop'}</button>
      </div>`;
    ACT.start = () => { if (bg && S.precalc) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; } startWalk(false); };
    ACT.preview = () => { if (bg && S.precalc) { bg.postMessage({ type: 'stopPrecalc' }); S.precalc = false; } startWalk(true); };
    ACT.again = () => surprise();
    ACT.keep = () => { if (!S.pool.some((x) => x.id === r.id)) { S.pool.push(r); persist('pool'); updateBadge(); } toast('Saved for later. Find it under the button at the top.'); sheet(); };
    ACT.settings = () => { S.ui = pooled ? 'pool' : 'plan'; sheet(); if (startMark) { startMark.remove(); startMark = null; } if (!map) drawFallback(); };
    return;
  }

  const showInstall = !isStandalone() && !S.settings.hideInstall && (installPrompt || isIOS());
  el.innerHTML = `${grab}
    <h1>Walk a surprise</h1>
    <p class="sub">Pick a length. We plan a walk from where you are, and you can save any walk you finish.</p>
    ${streakNudge()}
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
      : `<button type="button" class="btn" data-act="surprise" ${S.here ? '' : 'disabled'}>${S.here ? (S.ui === 'error' ? 'Try again' : 'Surprise me') : 'Finding you…'}</button>`}
    ${S.hood ? `<div class="hoodrow">
        <span class="grow stack" style="gap:2px"><b>${esc(S.hood.name)}</b><span class="small">Neighbourhood map · 20 × 20 km · saved ${fmtDate(S.hood.created)}</span></span>
        <button type="button" class="mini" data-act="area">Move</button>
        <button type="button" class="mini" data-act="delHood">Remove</button>
      </div>`
      : `<button type="button" class="hoodbtn" data-act="area"><span class="stack" style="gap:2px;text-align:left"><b>Download local map</b><span class="small">Mystery drawings ready each time you open the app, and walks without signal</span></span>${I.chev}</button>`}`;
  ACT.surprise = () => surprise();
  ACT.area = () => enterArea();
  ACT.delHood = (b) => {
    if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Tap to confirm'; return; }
    if (bg) bg.postMessage({ type: 'deleteHood' });
    S.hood = null; persist('hood'); S.precalc = false; sheet(); toast('Neighbourhood map removed from this phone.');
  };
  ACT.retryLoc = () => { toast('Asking for your location…'); locAskAgain(); };
  ACT.install = async () => { if (!installPrompt) return; installPrompt.prompt(); try { await installPrompt.userChoice; } catch {} installPrompt = null; sheet(); };
  ACT.hideInstall = () => { S.settings.hideInstall = true; persist('settings'); sheet(); };
  INPUT.len = (inp) => { S.plan.km = +inp.value; $('#kmVal').textContent = S.plan.km.toFixed(1) + ' km'; $('#kmTime').textContent = `About ${fmtDur(routeMins(S.plan.km))} at walking pace.`; persist('plan'); restartPrecalc(); };
  INPUT['loop:change'] = (inp) => { S.plan.loop = inp.checked; $('#loopSub').textContent = S.plan.loop ? 'The route comes back to you.' : 'The route ends somewhere else, so plan your way home.'; persist('plan'); restartPrecalc(); };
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
  $('#wHead').textContent = `${W.kind === 'walk' ? 'Surprise walk' : 'Mystery'} · ${W.detour && W.detour.approach ? 'head to the start' : nt ? `turn ${passed + 1} of ${nTurns}` : 'last stretch'}${W.sim ? ' · preview' : ''}`;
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
    then = W.detour.approach ? 'to the start of the drawing' : W.detour.blocked ? 'find a way around to where the drawing carries on' : 'to where you rejoin the drawing';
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
  return { id: r.id, date: r.date, km: +(r.walkedKm > 0.05 ? r.walkedKm : r.plannedKm).toFixed(2), kind: r.kind, name: r.name, like: r.like || null, stars: r.stars, closed: !!r.closed };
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
  const shapes = new Set(L.filter((e) => e.kind === 'shape').map((e) => e.name));
  const regular = new Set(ALL_SHAPES());
  return {
    walks: L.length,
    surprise: L.filter((e) => e.kind === 'walk').length,
    mystery: L.filter((e) => e.kind === 'shape').length,
    collected: [...shapes].filter((n) => regular.has(n)).length, shapes,
    mystery3: L.filter((e) => e.kind === 'shape' && e.stars === 3).length,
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
  { id: 'mystery-1', face: '?', title: 'Mystery solved', desc: 'Reveal your first mystery drawing.', goal: (s) => [s.mystery, 1] },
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
// Special drawings: each unlocked by a milestone, then it can turn up as a mystery drawing (loops only).
const SPECIALS = [
  { name: 'Owl', rule: 'Walk 3 days in a row.', test: (s) => [s.best, 3] },
  { name: 'Crown', rule: 'Finish 10 walks.', test: (s) => [s.walks, 10] },
  { name: 'Whale', rule: 'Walk 7 days in a row.', test: (s) => [s.best, 7] },
  { name: 'Butterfly', rule: 'Finish 10 surprise walks.', test: (s) => [s.surprise, 10] },
  { name: 'Diamond', rule: 'Get three stars on 5 mystery drawings.', test: (s) => [s.mystery3, 5] },
];
const unlockedSpecials = () => SPECIALS.filter((x) => S.badges['special-' + x.name]).map((x) => x.name);
function badgeInfo(id) {
  if (id.startsWith('special-')) { const n = id.slice(8); return { id, face: '★', special: n, title: `${cap(NOUN[n] || n)} unlocked`, desc: 'A special drawing. It can now turn up in your mystery drawings on loop walks.' }; }
  const m = MILESTONES.find((x) => x.id === id);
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
    const unit = m.id.startsWith('km') ? 'km' : m.id.startsWith('streak') ? 'day' : m.id.startsWith('collect') ? 'drawing' : m.id.startsWith('surprise') ? 'surprise walk' : m.id === 'perfect' ? 'three-star walk' : 'walk';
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

/* ---------- Progress screen: calendar, streak, milestones, collection ---------- */
views.progress = () => {
  migrateLog();
  const s = progressStats();
  const now = new Date();
  const m = S.calMonth || [now.getFullYear(), now.getMonth()];
  const first = new Date(m[0], m[1], 1), dim = new Date(m[0], m[1] + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // weeks start on Monday
  const todayK = dayKey(now);
  const monthWalks = [...s.days.entries()].filter(([k]) => k.startsWith(`${m[0]}-${String(m[1] + 1).padStart(2, '0')}`));
  const sel = S.calDay && S.calDay.startsWith(`${m[0]}-${String(m[1] + 1).padStart(2, '0')}`) ? S.calDay : null;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cday empty" aria-hidden="true"></span>');
  for (let d = 1; d <= dim; d++) {
    const k = `${m[0]}-${String(m[1] + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const n = s.days.get(k) || 0, future = k > todayK;
    const label = new Date(m[0], m[1], d).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }) + (n ? `, ${n} walk${n > 1 ? 's' : ''}` : ', no walk');
    cells.push(`<button type="button" class="cday${n ? ' on' : ''}${k === todayK ? ' today' : ''}${future ? ' future' : ''}${k === sel ? ' sel' : ''}" data-act="day" data-k="${k}" aria-label="${esc(label)}" ${future ? 'disabled' : ''}>${d}${n > 1 ? `<i>${n}</i>` : ''}</button>`);
  }
  const dayList = sel ? (S.log || []).filter((e) => dayKey(e.date) === sel) : [];
  const nx = nextUp(s);
  const earned = Object.keys(S.badges).filter((k) => k.startsWith('walk-')).map((k) => +k.split('-')[1]).sort((a, b) => a - b);
  const canPrev = true, canNext = m[0] < now.getFullYear() || (m[0] === now.getFullYear() && m[1] < now.getMonth());
  app.innerHTML = `
  <div class="screen roomy" style="gap:18px">
    <div class="topbar" style="min-height:0"><div class="eyebrow">Shape Walk</div><a href="#home" style="font-size:15px;font-weight:500;min-height:44px;display:inline-flex;align-items:center">Map</a></div>
    <div class="stack" style="margin-top:-12px">
      <h1>Your progress</h1>
      <p class="sub">${s.walks ? `${s.walks} walk${s.walks > 1 ? 's' : ''}, ${s.km.toFixed(1)} km, ${s.collected} of ${ALL_SHAPES().length} drawings collected.` : 'Finish a walk and it starts filling in here.'}</p>
    </div>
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
        <button type="button" class="calnav" data-act="mon" data-d="-1" aria-label="Previous month" ${canPrev ? '' : 'disabled'}>${I.back}</button>
        <h2 id="calH" style="font:700 17px var(--f-display)">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button type="button" class="calnav" data-act="mon" data-d="1" aria-label="Next month" ${canNext ? '' : 'disabled'} style="transform:scaleX(-1)">${I.back}</button>
      </div>
      <div class="cgrid wk" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="cgrid">${cells.join('')}</div>
      <p class="small" style="margin:0">${monthWalks.length ? `Walked on ${monthWalks.length} day${monthWalks.length > 1 ? 's' : ''} this month.` : 'No walks this month yet.'} Tap a day to see its walks.</p>
      ${sel ? `<div class="daylist"><b>${new Date(sel + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</b>
        ${dayList.length ? dayList.map((e) => { const saved = S.saved.some((r) => r.id === e.id); const t = e.kind === 'walk' ? `${e.km.toFixed(1)} km ${e.closed ? 'loop' : 'walk'}` : cap(e.like || e.name); return `<${saved ? `a href="#result/${e.id}"` : 'div'} class="drow"><span>${esc(t)}</span>${starsSvg(e.stars, { w: 56, h: 16 })}</${saved ? 'a' : 'div'}>`; }).join('') : '<span class="small">No walk that day.</span>'}</div>` : ''}
    </section>
    <section class="stack-8" aria-labelledby="msH">
      <h2 id="msH">Milestones</h2>
      <div class="badges">
        <div class="badge${earned.length ? ' on' : ''}">${badgeSvg(earned.length ? String(earned[earned.length - 1]) : '10', !!earned.length)}<b>Every 10th walk</b><span>${earned.length ? `${earned.length} so far · next at ${(Math.floor(s.walks / 10) + 1) * 10}` : `${10 - s.walks} to go`}</span></div>
        ${MILESTONES.map((mm) => { const on = !!S.badges[mm.id]; const [v, g] = mm.goal(s); return `<div class="badge${on ? ' on' : ''}">${badgeSvg(mm.face, on)}<b>${esc(mm.title)}</b><span>${on ? 'Earned ' + fmtDate(S.badges[mm.id]) : esc(mm.desc)}</span>${on ? '' : `<span class="progress tiny"><i style="width:${Math.round(Math.min(1, v / g) * 100)}%"></i></span>`}</div>`; }).join('')}
      </div>
    </section>
    <section class="stack-8" aria-labelledby="colH">
      <h2 id="colH">Drawing collection · ${s.collected} of ${ALL_SHAPES().length}</h2>
      <p class="small" style="margin:0">Walk mystery drawings to fill it in. Download your local map to get them.</p>
      <div class="collection">${ALL_SHAPES().map((n) => `<div class="cshape${s.shapes.has(n) ? ' on' : ''}">${shapeSvg(n, s.shapes.has(n))}<span>${s.shapes.has(n) ? esc(cap(NOUN[n] || n)) : '???'}</span></div>`).join('')}</div>
    </section>
    <section class="stack-8" aria-labelledby="spH">
      <h2 id="spH">Special drawings · ${unlockedSpecials().length} of ${SPECIALS.length} unlocked</h2>
      <p class="small" style="margin:0">Unlock one with a milestone, then find it as a mystery drawing on a loop walk.</p>
      <div class="collection specials">${SPECIALS.map((sp) => { const on = !!S.badges['special-' + sp.name], walked = s.shapes.has(sp.name); const [v, g] = sp.test(s);
        return `<div class="cshape special${on ? ' on' : ''}">${on ? shapeSvg(sp.name, true) : `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><rect x="20" y="28" width="24" height="20" rx="4" fill="${C.line}"/><path d="M25 28v-5a7 7 0 0114 0v5" fill="none" stroke="${C.line}" stroke-width="4"/></svg>`}
          <span>${on ? esc(cap(NOUN[sp.name])) + (walked ? ' · drawn' : ' · not drawn yet') : esc(sp.rule)}</span>${on ? '' : `<span class="progress tiny"><i style="width:${Math.round(Math.min(1, v / g) * 100)}%"></i></span>`}</div>`; }).join('')}</div>
    </section>
    ${accountCardHtml()}
    <a class="btn secondary" href="#saved">Your saved drawings${S.saved.length ? ' · ' + S.saved.length : ''}</a>
    <a class="btn" href="#home">Walk a new surprise</a>
  </div>`;
  ACT.mon = (b) => { const d = +b.dataset.d; const t = new Date(m[0], m[1] + d, 1); S.calMonth = [t.getFullYear(), t.getMonth()]; views.progress(); };
  ACT.day = (b) => { S.calDay = S.calDay === b.dataset.k ? null : b.dataset.k; views.progress(); };
  ACT.signGoogle = () => doSignIn('google'); ACT.signApple = () => doSignIn('apple');
};

/* =========================================================
   Account (optional): sign in, keep your data, community
   ========================================================= */
const Cloud = window.ShapeCloud || { configured: () => false, appleEnabled: () => false };
let syncT = null;
const cloudOn = () => !!(Cloud.configured() && S.account);
function initAccount() {
  if (!Cloud.configured()) return;
  Cloud.onUser(async (u) => {
    const was = S.account && S.account.uid;
    S.account = u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', provider: ((u.providerData || [])[0] || {}).providerId || '' } : null;
    if (u && u.uid !== was) await pullAndMerge();
    refreshAccountViews();
  });
  Cloud.init().then(() => { const e = Cloud.takeRedirectError && Cloud.takeRedirectError(); if (e) toast(signInError(e)); }).catch(() => {});
}
/** Combine what this phone has with what the account has. Nothing is thrown away on either side. */
async function pullAndMerge() {
  const uid = S.account.uid;
  S.syncing = true; S.syncError = false; refreshAccountViews();
  try {
    migrateLog();
    const { data, walks } = await Cloud.loadMine(uid);
    const byId = new Map((S.log || []).map((e) => [e.id, e]));
    for (const e of (data && data.log) || []) if (!byId.has(e.id)) byId.set(e.id, e);
    S.log = [...byId.values()].sort((a, b) => a.date - b.date);
    for (const [k, v] of Object.entries((data && data.badges) || {})) if (!S.badges[k] || v < S.badges[k]) S.badges[k] = v;
    const have = new Set(S.saved.map((r) => r.id));
    for (const r of walks) if (!have.has(r.id)) S.saved.push(r);
    S.saved.sort((a, b) => b.date - a.date);
    if (data && data.social) S.social = { ...S.social, ...data.social };
    if (!S.social.name) S.social.name = cleanName((S.account.name || '').split(' ')[0]) || 'Walker';
    persist('log', 'badges', 'saved', 'social');
    checkMilestones(true);
    const inCloud = new Set(walks.map((r) => r.id));
    await Promise.all(S.saved.filter((r) => !inCloud.has(r.id)).map((r) => Cloud.saveWalk(uid, r).catch(() => {})));
    await pushMine(true);
    S.lastSync = Date.now();
  } catch (e) { console.error(e); S.syncError = true; }
  S.syncing = false;
}
function pushMine(now) {
  if (!cloudOn()) return Promise.resolve();
  clearTimeout(syncT);
  const run = async () => {
    try {
      await Cloud.saveMine(S.account.uid, { log: S.log || [], badges: S.badges, social: S.social });
      if (S.social.share) await Cloud.setProfile(S.account.uid, publicProfile());
      S.lastSync = Date.now();
    } catch (e) { console.error(e); }
  };
  if (now) return run();
  syncT = setTimeout(run, 1500);
  return Promise.resolve();
}
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30);
function publicProfile() {
  const s = progressStats(), lastE = (S.log || [])[S.log.length - 1];
  return { name: S.social.name, walks: s.walks, km: Math.round(s.km * 10) / 10, streak: s.cur, best: s.best, collected: s.collected,
    specials: unlockedSpecials().length, badges: Object.keys(S.badges).length, last: lastE ? dayKey(lastE.date) : '' };
}
/** Tell the community about new milestones (only when you've switched sharing on). Never places or routes. */
function shareEvents(ids, rec) {
  if (!cloudOn() || !S.social.share) return;
  const evs = (ids || []).map(badgeInfo).map((b) => ({
    kind: b.special ? 'special' : b.tenth ? 'tenth' : 'milestone',
    title: b.special ? `unlocked the special ${NOUN[b.special]}` : b.tenth ? `finished walk number ${b.tenth}` : `earned “${b.title}”`,
    face: b.special ? '' : b.face, special: b.special || '' }));
  if (rec && rec.kind === 'shape' && SPECIAL_SHAPES[rec.name]) evs.push({ kind: 'drew', title: `drew the special ${NOUN[rec.name]}`, face: '', special: rec.name });
  for (const ev of evs) Cloud.post(S.account.uid, { ...ev, name: S.social.name }).catch((e) => console.error(e));
}
function signInError(e) {
  const c = (e && e.code) || '';
  if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'Sign-in cancelled.';
  if (c === 'auth/unauthorized-domain') return "This web address isn't on the Firebase project's list of allowed domains yet (SETUP-LOGIN.md, step 5).";
  if (c === 'auth/operation-not-allowed') return "That sign-in method isn't switched on in the Firebase project yet (SETUP-LOGIN.md, step 3).";
  if (c === 'auth/network-request-failed' || (e && e.message === 'sdk')) return "Couldn't reach the sign-in service. Check your connection and try again.";
  if (c === 'auth/account-exists-with-different-credential') return 'You already signed in with the other button using this email. Use that one.';
  return "Sign-in didn't work. Please try again.";
}
async function doSignIn(which) {
  try { const u = await Cloud.signIn(which); if (u) toast('Signed in. Your walks are now kept with your account.'); }
  catch (e) { const m = signInError(e); if (m !== 'Sign-in cancelled.') toast(m); }
}
function refreshAccountViews() { if (current === 'progress') views.progress(); else if (current === 'community') views.community(); }
const timeAgo = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 7 * 86400) return Math.floor(s / 86400) + ' d ago'; return fmtDate(t); };
const GOOGLE_G = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 01-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0012 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 010-4.6V6.6h-4a12 12 0 000 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 001.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>';
const APPLE_A = '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9-.1 0-2.7-1-2.7-4.1zM13.9 5c.7-.9 1.2-2 1.1-3.2-1 0-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.1.1 2.3-.6 3-1.5z"/></svg>';
function signInButtons() {
  return `<button type="button" class="btn secondary authbtn" data-act="signGoogle">${GOOGLE_G}Continue with Google</button>
    ${Cloud.appleEnabled() ? `<button type="button" class="btn authbtn apple" data-act="signApple">${APPLE_A}Continue with Apple</button>` : ''}`;
}
/** Small card on the Progress screen. */
function accountCardHtml() {
  if (!Cloud.configured()) return `<a class="hoodbtn" href="#community" style="border-style:solid"><span class="stack" style="gap:2px;text-align:left"><b>Community</b><span class="small">See what other walkers unlock</span></span>${I.chev}</a>`;
  if (!S.account) return `<div class="card acct"><b>Keep your walks with an account</b><span class="small">Sign in to keep your calendar, milestones and saved drawings safe across phones, and to see what other walkers unlock.</span>${signInButtons()}</div>`;
  return `<a class="hoodbtn" href="#community" style="border-style:solid"><span class="stack" style="gap:2px;text-align:left"><b>Community</b><span class="small">${S.syncing ? 'Syncing your walks…' : `Signed in as ${esc(S.social.name || S.account.email)}${S.social.share ? ' · sharing on' : ''}`}</span></span>${I.chev}</a>`;
}

/* ---------- Community screen ---------- */
views.community = () => {
  const head = `<div class="topbar" style="min-height:0"><a href="#progress" class="back">${I.back}Progress</a><a href="#home" style="font-size:15px;font-weight:500;min-height:44px;display:inline-flex;align-items:center">Map</a></div>
    <div class="stack" style="margin-top:-8px"><h1>Community</h1><p class="sub">Milestones and special drawings other walkers have unlocked.</p></div>`;
  if (!Cloud.configured()) {
    app.innerHTML = `<div class="screen roomy">${head}
      <div class="note">${I.info}<span>Sign-in and the community aren't switched on for this copy of Shape Walk yet. Whoever runs it can turn them on by following SETUP-LOGIN.md. Until then, everything you do stays on this phone.</span></div>
      <a class="btn push" href="#progress">Back to your progress</a></div>`;
    return;
  }
  if (!S.account) {
    app.innerHTML = `<div class="screen roomy">${head}
      <div class="card acct"><b>Sign in to join</b>
        <span class="small">Your walks, calendar, milestones and saved drawings are kept with your account. If you choose to share, other walkers see your display name, milestones, special drawings and totals. Never your location, routes or email.</span>
        ${signInButtons()}</div></div>`;
    ACT.signGoogle = () => doSignIn('google'); ACT.signApple = () => doSignIn('apple');
    return;
  }
  const tab = S.commTab || 'feed', board = S.boardBy || 'streak';
  app.innerHTML = `<div class="screen roomy" style="gap:16px">${head}
    <div class="card acct">
      <div class="row"><span class="grow stack" style="gap:2px"><b>${esc(S.account.name || 'Signed in')}</b><span class="small">${esc(S.account.email)}${S.syncing ? ' · syncing…' : S.syncError ? ' · not synced yet' : S.lastSync ? ' · walks saved to your account' : ''}</span></span>
        <button type="button" class="mini" data-act="signOut">Sign out</button></div>
      <button type="button" class="switch" role="switch" aria-checked="${!!S.social.share}" data-act="share"><span class="stack" style="gap:2px"><span class="t">Share my achievements</span><span class="small">Others see your display name, milestones, special drawings and totals. Never your location, routes or email.</span></span><span class="knob" aria-hidden="true"></span></button>
      ${S.social.share ? `<div class="row"><label class="lbl" for="dname" style="flex:none">Display name</label><input id="dname" class="input" style="min-height:44px;font-size:15px" maxlength="30" value="${esc(S.social.name)}" data-enter="saveName"><button type="button" class="mini" data-act="saveName">Save</button></div>` : ''}
    </div>
    <div class="seg" role="tablist" aria-label="Community view">
      <button type="button" role="tab" data-act="tab" data-t="feed" aria-pressed="${tab === 'feed'}" aria-selected="${tab === 'feed'}">Latest</button>
      <button type="button" role="tab" data-act="tab" data-t="board" aria-pressed="${tab === 'board'}" aria-selected="${tab === 'board'}">Leaderboard</button>
    </div>
    ${tab === 'board' ? `<div class="chips" role="group" aria-label="Rank by">${[['streak', 'Streak'], ['walks', 'Walks'], ['km', 'Distance'], ['collected', 'Drawings']].map(([k, l]) => `<button type="button" class="chip" data-act="board" data-k="${k}" aria-pressed="${board === k}">${l}</button>`).join('')}</div>` : ''}
    <div id="commList" class="stack-8"><div class="small row">${I.spin.replace('<svg', '<svg style="width:18px;height:18px"')}<span>Loading…</span></div></div>
    <button type="button" class="btn text" data-act="delAcct" style="color:#B93A0A;font-size:14px;min-height:44px">Delete my account and its data</button>
  </div>`;
  ACT.signOut = async () => { await Cloud.signOut(); S.account = null; toast('Signed out. Your walks stay on this phone.'); views.community(); };
  ACT.share = async () => {
    S.social.share = !S.social.share; persist('social');
    if (S.social.share) { if (!S.social.name) S.social.name = cleanName((S.account.name || '').split(' ')[0]) || 'Walker'; await pushMine(true); toast('Sharing on. Your next milestones will appear in Latest.'); }
    else { await pushMine(true); Cloud.removeProfile(S.account.uid).catch(() => {}); toast('Sharing off. Your name and posts were removed from the community.'); }
    views.community();
  };
  ACT.saveName = () => { const n = cleanName($('#dname').value); if (!n) { toast('Pick a name with at least one letter.'); return; } S.social.name = n; persist('social'); pushMine(true); toast('Display name saved.'); };
  ACT.tab = (b) => { S.commTab = b.dataset.t; views.community(); };
  ACT.board = (b) => { S.boardBy = b.dataset.k; views.community(); };
  ACT.delAcct = async (b) => {
    if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Tap again to delete everything in your account'; return; }
    try { await Cloud.deleteAccount(S.account.uid); S.account = null; toast('Account deleted. Walks on this phone are untouched.'); views.community(); }
    catch (e) { if (e && e.code === 'auth/requires-recent-login') { toast('For safety, sign in once more, then delete.'); await doSignIn(S.account.provider === 'apple.com' ? 'apple' : 'google'); } else toast("Couldn't delete right now. Try again."); }
  };
  fillCommunity(tab, board);
};
async function fillCommunity(tab, board) {
  const box = $('#commList'); if (!box) return;
  try {
    if (tab === 'feed') {
      const items = await Cloud.feed(40);
      if (current !== 'community' || !$('#commList')) return;
      box.innerHTML = items.length ? items.map((ev) => `<div class="feedrow${ev.uid === S.account.uid ? ' me' : ''}">
          <span class="ficon">${ev.special ? shapeSvg(ev.special, true).replace('width="56" height="56"', 'width="40" height="40"') : badgeSvg(ev.face || '★', true, 40)}</span>
          <span class="grow stack" style="gap:1px"><span><b>${esc(ev.uid === S.account.uid ? 'You' : ev.name)}</b> ${esc(ev.title)}</span><span class="small">${timeAgo(ev.at)}</span></span></div>`).join('')
        : `<p class="small">Nothing here yet. ${S.social.share ? 'Your next milestone will be the first.' : 'Switch on sharing to post your milestones.'}</p>`;
    } else {
      let rows = await Cloud.leaders(board, 25);
      if (current !== 'community' || !$('#commList')) return;
      const today = dayKey(Date.now()), yest = dayKey(Date.now() - 864e5);
      if (board === 'streak') rows = rows.map((r) => ({ ...r, streak: r.last === today || r.last === yest ? r.streak : 0 })).sort((a, b) => b.streak - a.streak);
      const fmt = (r) => board === 'km' ? `${(r.km || 0).toFixed(1)} km` : board === 'streak' ? `${r.streak || 0} day${r.streak === 1 ? '' : 's'}` : board === 'collected' ? `${r.collected || 0} drawings${r.specials ? ` · ${r.specials}★` : ''}` : `${r.walks || 0} walks`;
      box.innerHTML = rows.length ? `<ol class="list board">${rows.map((r, i) => `<li class="brow${r.uid === S.account.uid ? ' me' : ''}"><span class="rank">${i + 1}</span><span class="grow">${esc(r.uid === S.account.uid ? r.name + ' (you)' : r.name)}</span><b>${fmt(r)}</b></li>`).join('')}</ol>`
        : `<p class="small">No one is sharing yet. ${S.social.share ? '' : 'Switch on sharing to be the first.'}</p>`;
    }
  } catch (e) {
    console.error(e);
    if ($('#commList')) $('#commList').innerHTML = `<div class="alert">${I.warn}<span>${!navigator.onLine ? "You're offline. The community needs a connection." : "Couldn't load the community right now. If you run this copy, check the security rules from firestore.rules are published (SETUP-LOGIN.md, step 4)."}</span></div>`;
  }
}

/* ---------- 8 · Result ---------- */
function recTitle(rec, who = 'You') {
  if (rec.kind === 'walk') {
    const km = (rec.walkedKm > 0.05 ? rec.walkedKm : rec.plannedKm).toFixed(1);
    return `${who} walked ${/^(8|11|18)\./.test(km) ? 'an' : 'a'} ${km} km ${rec.closed ? 'loop' : 'route'}`;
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
  return `No stars this time: ${Math.round(rec.pct * 100)}% of the drawing is on the line. The route is still on your shortlist.`;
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
    <canvas class="map" id="resMap" style="aspect-ratio:300/250" role="img" aria-label="Your walked path in colour over the planned outline"></canvas>
    <div class="stats two">
      <div class="stat"><b>${Math.round(rec.pct * 100)}%</b><span>of the route on the line</span></div>
      <div class="stat"><b>${rec.wrong}</b><span>${rec.wrong === 1 ? 'wrong turn' : 'wrong turns'}${rec.wrong && !rec.partial ? ', all corrected' : ''}</span></div>
      <div class="stat"><b>${rec.walkedKm.toFixed(1)} km</b><span>walked (route ${rec.plannedKm.toFixed(1)} km)</span></div>
      <div class="stat"><b>${fmtDur(rec.durationMs / 60000)}</b><span>start to finish</span></div>
    </div>
    <div class="stack-8 push">
      ${isSaved ? `<a class="btn" href="#saved">See your drawings</a>` : `<button type="button" class="btn" data-act="save">Save my ${rec.kind === 'walk' ? 'walk' : 'drawing'}</button>`}
      <div class="btn-row">
        <a class="btn secondary short" href="#share/${rec.id === S.last?.id && !isSaved ? 'last' : rec.id}">Share</a>
        <a class="btn secondary short" href="#home">Another surprise</a>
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
  ACT.save = () => {
    rec.saved = true;
    S.saved.unshift(rec); persist('saved');
    if (cloudOn()) Cloud.saveWalk(S.account.uid, rec).catch(() => {});
    if (S.last && S.last.id === rec.id) { S.last = rec; persist('last'); }
    toast('Saved to your drawings.');
    go('saved');
  };
};

/* ---------- 9 · Your drawings ---------- */
views.saved = () => {
  const totalKm = S.saved.reduce((a, r) => a + r.walkedKm, 0);
  app.innerHTML = `
  <div class="screen roomy" style="gap:16px">
    <div class="topbar" style="min-height:0"><a href="#progress" class="back">${I.back}Progress</a><a href="#home" style="font-size:15px;font-weight:500;min-height:44px;display:inline-flex;align-items:center">New walk</a></div>
    <div class="stack" style="margin-top:-12px">
      <h1>Your drawings</h1>
      <p class="sub">${S.saved.length ? `${totalKm.toFixed(1)} km walked across ${S.saved.length} drawing${S.saved.length > 1 ? 's' : ''}.` : 'Walk a surprise route and save it, and it shows up here.'}</p>
    </div>
    ${S.saved.length ? `<div class="stack-8"><h2>Walked</h2>${S.saved.map((r) => `
      <a class="lrow plain" href="#result/${r.id}">
        <canvas data-rec="${r.id}" aria-hidden="true"></canvas>
        <span class="txt"><b style="font-size:18px">${esc(r.kind === 'walk' ? `${r.walkedKm.toFixed(1)} km ${r.closed ? 'loop' : 'walk'}` : r.kind === 'word' ? '“' + r.name + '”' : cap(r.like || r.name))}</b><span style="font-size:13px">${esc(r.city)} · ${fmtDate(r.date)} · ${r.walkedKm.toFixed(1)} km${r.sim ? ' · preview' : ''}</span>${starsSvg(r.stars, { w: 56, h: 16 })}</span>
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
  if (document.visibilityState === 'visible' && current === 'home') maybePrecalc(600);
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
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
// Resume a walk that was interrupted (app closed, phone locked for long).
const active = LS.get('active', null);
if (active && Date.now() - active.savedAt < 6 * 3600e3 && !location.hash.startsWith('#walk')) location.hash = 'walk';
// Screens from the earlier version of the app go to the map.
if (/^#(gen|gallery|shortlist|fit|nofit)/.test(location.hash)) location.hash = 'home';
startWorker();
migrateLog();
initAccount();
render();
locStart();
window.__shapeWalk = { S, go, onFix: (...a) => onFix(...a), simStep: () => simStep(), walk: () => W, surprise: () => surprise(), area: (c) => { S.areaCenter = c; drawArea(); }, finishTest: () => { if (W) W.sim = false; }, loc: () => ({ watching: LOC.id != null, denied: LOC.denied, last: LOC.last, err: S.locErr }) }; // handy for testing in the console
})();
