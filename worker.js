/* Shape Walk background worker: plans walks, downloads and stores the local map, hides treasure routes in it.
   Everything heavy runs here so the screen stays smooth. */
importScripts('core.js');

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const HW = 'primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian|footway|path|cycleway|track|steps|bridleway';
const HALF_NEW = 5000; // local maps are 10 × 10 km (older 20 × 20 km ones still work)
const halfOf = () => (hood && hood.meta.half) || 10000;
let hood = null;    // { meta, g, P }
let dlCtrl = null, sCtrl = null, precalcToken = 0;
const post = (m, t) => self.postMessage(m, t || []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function proj(lat0, lon0) {
  const mLat = 111320, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return { lat0, lon0, fwd: (p) => [(p[1] - lon0) * mLon, (p[0] - lat0) * mLat], inv: (p) => [lat0 + p[1] / mLat, lon0 + p[0] / mLon] };
}
const round6 = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];

/* ---------- storage (IndexedDB) ---------- */
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('shapewalk', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction('kv', mode), st = tx.objectStore('kv'), rq = fn(st);
    tx.oncomplete = () => { res(rq && rq.result); d.close(); };
    tx.onerror = tx.onabort = () => { rej(tx.error); d.close(); };
  });
}
const idbGet = (k) => kv('readonly', (s) => s.get(k));
const idbSet = (k, v) => kv('readwrite', (s) => s.put(v, k));
const idbDel = (k) => kv('readwrite', (s) => s.delete(k));

/* ---------- streets, fast path: OpenFreeMap vector tiles ----------
   The same tiles the live map shows. They come from a fast CDN with no limits and already carry every
   street and footpath, so a walk needs only a handful of small files (often already loaded for the map). */
const TILEJSON = 'https://tiles.openfreemap.org/planet';
const TZ = 14; // most detailed zoom: all paths and footways
const WALKABLE = new Set(['primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'path', 'pedestrian', 'living_street', 'unclassified', 'residential', 'footway', 'cycleway', 'steps', 'bridleway', 'trunk']);
let tileTpl = null, tileTplAt = 0;
const memTiles = new Map();

/** fetch() that gives up after `ms`, and also stops when `signal` aborts. */
async function fetchT(url, opts, ms, signal) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  const stop = () => c.abort();
  if (signal) { if (signal.aborted) c.abort(); else signal.addEventListener('abort', stop, { once: true }); }
  try { return await fetch(url, { ...opts, signal: c.signal }); }
  catch (e) { if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError'); throw e; }
  finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', stop); }
}
async function tileTemplate(signal) {
  if (tileTpl && Date.now() - tileTplAt < 6 * 3600e3) return tileTpl;
  const r = await fetchT(TILEJSON, {}, 8000, signal);
  if (!r.ok) throw new Error('tilejson ' + r.status);
  const j = await r.json();
  if (!j.tiles || !j.tiles[0]) throw new Error('tilejson');
  tileTpl = j.tiles[0]; tileTplAt = Date.now();
  return tileTpl;
}
async function getTile(x, y, signal, store = true) {
  const key = `${TZ}/${x}/${y}`;
  if (memTiles.has(key)) return memTiles.get(key);
  if (!store) { /* neighbourhood: don't keep 170 tiles twice */ }
  const url = (await tileTemplate(signal)).replace('{z}', TZ).replace('{x}', x).replace('{y}', y);
  let cache = null;
  try { cache = await caches.open('shapewalk-tiles'); const hit = await cache.match(url); if (hit) return keep(key, await unzipMaybe(new Uint8Array(await hit.arrayBuffer()))); } catch {}
  let last;
  for (let a = 0; a < 2; a++) {
    try {
      const r = await fetchT(url, {}, 12000, signal);
      if (r.status === 204 || r.status === 404) return keep(key, new Uint8Array(0)); // empty sea or desert tile
      if (!r.ok) throw new Error('tile ' + r.status);
      const buf = new Uint8Array(await r.arrayBuffer());
      if (cache && store) cache.put(url, new Response(buf, { headers: { 'Content-Type': 'application/x-protobuf' } })).catch(() => {});
      return keep(key, await unzipMaybe(buf));
    } catch (e) { if (e.name === 'AbortError' && signal && signal.aborted) throw e; last = e; }
  }
  throw last;
}
function keep(key, buf) { if (buf.length > 400000) return buf; memTiles.set(key, buf); if (memTiles.size > 120) memTiles.delete(memTiles.keys().next().value); return buf; }
async function unzipMaybe(b) {
  if (b.length < 2 || b[0] !== 0x1f || b[1] !== 0x8b) return b;
  const ds = new DecompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(ds)).arrayBuffer());
}

/* Minimal Mapbox Vector Tile reader: just the 'transportation' lines and their class. */
function mvtLines(buf, onLine) {
  let p = 0;
  const end0 = buf.length;
  const varint = () => { let r = 0, s = 1, b; do { b = buf[p++]; r += (b & 0x7f) * s; s *= 128; } while (b >= 0x80); return r; };
  const skip = (wt) => { if (wt === 0) varint(); else if (wt === 1) p += 8; else if (wt === 2) p += varint(); else if (wt === 5) p += 4; else throw new Error('mvt'); };
  const str = (len) => new TextDecoder().decode(buf.subarray(p, p + len));
  while (p < end0) {
    const tag = varint(), f = tag >> 3, wt = tag & 7;
    if (f !== 3 || wt !== 2) { skip(wt); continue; }
    const len = varint(), lend = p + len;
    let name = '', extent = 4096; const keys = [], vals = [], feats = [];
    while (p < lend) {
      const t2 = varint(), f2 = t2 >> 3, w2 = t2 & 7;
      if (f2 === 1 && w2 === 2) { const l = varint(); name = str(l); p += l; }
      else if (f2 === 3 && w2 === 2) { const l = varint(); keys.push(str(l)); p += l; }
      else if (f2 === 4 && w2 === 2) {
        const l = varint(), vend = p + l; let v = null;
        while (p < vend) { const t3 = varint(), f3 = t3 >> 3, w3 = t3 & 7; if (f3 === 1 && w3 === 2) { const l3 = varint(); v = str(l3); p += l3; } else skip(w3); }
        vals.push(v);
      } else if (f2 === 5 && w2 === 0) extent = varint();
      else if (f2 === 2 && w2 === 2) { const l = varint(); feats.push([p, p + l]); p += l; }
      else skip(w2);
    }
    p = lend;
    if (name !== 'transportation') continue;
    const save = p;
    for (const [fs, fe] of feats) {
      p = fs; let type = 0, tags = null, geom = null;
      while (p < fe) {
        const t4 = varint(), f4 = t4 >> 3, w4 = t4 & 7;
        if (f4 === 3 && w4 === 0) type = varint();
        else if (f4 === 2 && w4 === 2) { const l = varint(), e = p + l; tags = []; while (p < e) tags.push(varint()); }
        else if (f4 === 4 && w4 === 2) { const l = varint(); geom = [p, p + l]; p += l; }
        else skip(w4);
      }
      if (type !== 2 || !geom || !tags) continue;
      let cls = null;
      for (let k = 0; k < tags.length; k += 2) if (keys[tags[k]] === 'class') { cls = vals[tags[k + 1]]; break; }
      if (!cls || !WALKABLE.has(cls)) continue;
      p = geom[0];
      let x = 0, y = 0, line = null;
      while (p < geom[1]) {
        const cmd = varint(), id = cmd & 7, n = cmd >> 3;
        if (id === 7) continue;
        for (let k = 0; k < n; k++) {
          const dx = varint(), dy = varint();
          x += (dx >>> 1) ^ -(dx & 1); y += (dy >>> 1) ^ -(dy & 1);
          if (id === 1) { if (line && line.length > 1) onLine(line, extent); line = [x, y]; } else if (line) line.push(x, y);
        }
      }
      if (line && line.length > 3) onLine(line, extent);
    }
    p = save;
  }
}
const KEYM = 67200000; // > 4096 * 2^14 + buffer, so (gx, gy) packs into one safe integer
function tileRange(box) {
  const n = 2 ** TZ;
  const tx = (lon) => Math.floor(((lon + 180) / 360) * n);
  const ty = (lat) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
  return { x0: tx(box.w), x1: tx(box.e), y0: ty(box.n), y1: ty(box.s) };
}
/** Build the walking network for a box from vector tiles. Shared vertices (same spot on the global tile grid) join streets. */
async function streetsFromTiles(box, P, signal, onProgress, store = true) {
  const { x0, x1, y0, y1 } = tileRange(box);
  const list = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) list.push([x, y]);
  if (list.length > 600) throw new Error('toobig');
  const nodes = new Map(), ways = [];
  let done = 0, bytes = 0;
  const worldN = 2 ** TZ;
  const work = async ([tx, ty]) => {
    const buf = await getTile(tx, ty, signal, store);
    bytes += buf.length;
    mvtLines(buf, (line, ext) => {
      const ids = [];
      for (let k = 0; k < line.length; k += 2) {
        const gx = tx * ext + line[k] + 128, gy = ty * ext + line[k + 1] + 128;
        const id = gx * KEYM + gy;
        if (!nodes.has(id)) {
          const lon = ((gx - 128) / (ext * worldN)) * 360 - 180;
          const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (gy - 128)) / (ext * worldN)))) * 180) / Math.PI;
          nodes.set(id, P.fwd([lat, lon]));
        }
        if (ids[ids.length - 1] !== id) ids.push(id);
      }
      if (ids.length > 1) ways.push(ids);
    });
    done++;
    onProgress && onProgress(done, list.length, bytes);
  };
  let next = 0;
  const lane = async () => { while (next < list.length) { const t = list[next++]; await work(t); } };
  await Promise.all([lane(), lane(), lane(), lane()]); // 4 at a time, as OpenFreeMap asks
  if (!ways.length) throw new Error('nostreets');
  const nl = [];
  for (const [id, [x, y]] of nodes) nl.push({ id, x, y });
  const g = buildGraph(nl, ways);
  if (g.n < 30) throw new Error('nostreets');
  return { g, tiles: list.length, mb: bytes / 1e6 };
}

/* ---------- streets, backup: Overpass (all mirrors at once, short timeouts) ---------- */
async function fetchBox(box, signal, onBytes, timeoutS = 25) {
  const bb = `(${box.s.toFixed(5)},${box.w.toFixed(5)},${box.n.toFixed(5)},${box.e.toFixed(5)})`;
  const q = `[out:json][timeout:${timeoutS}];way["highway"~"^(${HW})$"]["access"!~"^(private|no)$"]["area"!="yes"]["footway"!~"^(sidewalk|crossing)$"]${bb};(._;>;);out skel qt;`;
  const race = new AbortController();
  const stop = () => race.abort();
  if (signal) signal.addEventListener('abort', stop, { once: true });
  try {
    return await Promise.any(OVERPASS.map(async (ep) => {
      const r = await fetchT(ep, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, (timeoutS + 10) * 1000, race.signal);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const reader = r.body.getReader(), chunks = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onBytes && onBytes(got); }
      const data = JSON.parse(new TextDecoder().decode(await new Blob(chunks).arrayBuffer()));
      race.abort(); // first good answer wins; stop the others
      return data;
    }));
  } catch (e) {
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
    throw Object.assign(new Error('streets'), { cause: e });
  } finally { if (signal) signal.removeEventListener('abort', stop); }
}
/** Streets for a box: vector tiles first, Overpass only if the tiles can't be had. */
async function streetsFor(box, P, signal, onProgress) {
  try { return (await streetsFromTiles(box, P, signal, (d, t, b) => onProgress('tiles', d, t, b))).g; }
  catch (e) {
    if (e.name === 'AbortError') throw e;
    if (e.message === 'nostreets') throw e;
    onProgress('overpass', 0, 1, 0);
    const data = await fetchBox(box, signal, (b) => onProgress('overpass', 0, 1, b));
    return graphFrom(data.elements, P);
  }
}
function graphFrom(elements, P) {
  const nodes = [], ways = [];
  for (const el of elements) {
    if (el.type === 'node') { const [x, y] = P.fwd([el.lat, el.lon]); nodes.push({ id: el.id, x, y }); }
    else if (el.type === 'way') ways.push(el.nodes);
  }
  if (!ways.length) throw new Error('nostreets');
  const g = buildGraph(nodes, ways);
  if (g.n < 30) throw new Error('nostreets');
  return g;
}
function clipFor(g, P, ll, pad = 350) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of ll) { const [x, y] = P.fwd(p); minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
  const edges = clipEdges(g, minX - pad, minY - pad, maxX + pad, maxY + pad);
  return { lat0: P.lat0, lon0: P.lon0, R: 1e9, edges, areas: { park: [], water: [] } };
}
const inHood = (here, margin) => {
  if (!hood) return false;
  const [x, y] = hood.P.fwd(here);
  return Math.abs(x) < halfOf() - margin && Math.abs(y) < halfOf() - margin;
};

/* ---------- jobs ---------- */
async function loadHood() {
  const rec = await idbGet('hood');
  if (!rec) { post({ type: 'noHood' }); return; }
  const P = proj(rec.meta.center[0], rec.meta.center[1]);
  hood = { meta: rec.meta, P, g: graphFromArrays(rec) };
  post({ type: 'hoodReady', meta: rec.meta });
  if (!rec.meta.half) return; // a 20 × 20 km map from an older version: the app asks for a new 10 × 10 km one
  const t = await idbGet('treasures');
  if (t && t.created === rec.meta.created && t.list.length) post({ type: 'treasures', list: t.list, done: t.done !== false && (t.v || 1) >= 2 });
  if (!t || t.created !== rec.meta.created || t.done === false || (t.v || 1) < 2) makeTreasures({ specials: [] });
}

async function download(m) {
  dlCtrl = new AbortController();
  const { box, name } = m;
  const center = [(box.s + box.n) / 2, (box.w + box.e) / 2];
  const P = proj(center[0], center[1]);
  let g, mb = 0;
  try {
    // Fast path: the map's own vector tiles, about 170 for 20 × 20 km, 4 at a time.
    const r = await streetsFromTiles(box, P, dlCtrl.signal, (done, total, bytes) => post({ type: 'dlProgress', part: done, total, mb: bytes / 1e6, phase: 'download' }), false);
    post({ type: 'dlProgress', part: r.tiles, total: r.tiles, mb: r.mb, phase: 'build' });
    g = r.g; mb = r.mb;
  } catch (e) {
    if (e.name === 'AbortError' || e.message === 'nostreets') throw e;
    g = await downloadOverpass(box, P, (v) => { mb = v; });
  }
  const meta = { box, center, half: m.half || HALF_NEW, name: name || 'Your neighbourhood', created: Date.now(), nodes: g.n, mb: +mb.toFixed(1) };
  const rec = { meta, X: Float32Array.from(g.X), Y: Float32Array.from(g.Y), start: g.start, to: g.to, len: g.len };
  post({ type: 'dlProgress', part: 1, total: 1, mb, phase: 'save' });
  await idbSet('hood', rec);
  hood = { meta, P, g: graphFromArrays(rec) };
  await idbDel('treasures');
  post({ type: 'downloaded', meta });
  makeTreasures({ specials: m.specials || [] });
}
/** Backup for the neighbourhood: 16 Overpass parts, one after another. */
async function downloadOverpass(box, P, setMb) {
  const N = 4, nodes = new Map(), ways = new Map();
  let mb = 0, partBytes = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const part = i * N + j + 1;
    const sub = { s: box.s + ((box.n - box.s) * i) / N, n: box.s + ((box.n - box.s) * (i + 1)) / N, w: box.w + ((box.e - box.w) * j) / N, e: box.w + ((box.e - box.w) * (j + 1)) / N };
    post({ type: 'dlProgress', part, total: N * N, mb, phase: 'download' });
    partBytes = 0;
    const data = await fetchBox(sub, dlCtrl.signal, (b) => { partBytes = b; post({ type: 'dlProgress', part, total: N * N, mb: mb + b / 1e6, phase: 'download' }); }, 120);
    for (const el of data.elements) {
      if (el.type === 'node') nodes.set(el.id, [el.lat, el.lon]);
      else if (el.type === 'way') ways.set(el.id, el.nodes);
    }
    mb += partBytes / 1e6; setMb(mb);
    if (part < N * N) await sleep(800);
  }
  post({ type: 'dlProgress', part: N * N, total: N * N, mb, phase: 'build' });
  const list = [];
  for (const [id, [lat, lon]] of nodes) { const [x, y] = P.fwd([lat, lon]); list.push({ id, x, y }); }
  nodes.clear();
  if (!ways.size) throw new Error('nostreets');
  return buildGraph(list, Array.from(ways.values()));
}

async function surprise(m) {
  sCtrl = new AbortController();
  const { here, km, loop } = m, L = km * 1000;
  const rng = mulberry32((Math.random() * 2 ** 31) | 0);
  let g, P, ang0 = null;
  const reach = loop ? (L / (2 * Math.PI * 1.2)) * 2.4 : L / 1.3;
  if (inHood(here, Math.min(reach, 6000))) {
    post({ type: 'sProgress', label: 'Picking a route from your neighbourhood map…', pct: 50 });
    g = hood.g; P = hood.P;
  } else {
    // Only the strip of streets this walk can use: pick the direction first, load that box.
    ang0 = rng() * Math.PI * 2;
    P = proj(here[0], here[1]);
    const jit = Array.from({ length: 8 }, () => [0.5, 0.5]);
    const wps = loop ? loopWaypoints(0, 0, L, 6, ang0, jit) : lineWaypoints(0, 0, L, 5, ang0, jit);
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
    for (const [x, y] of wps) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
    const pad = Math.max(maxX - minX, maxY - minY) * 0.3 + 300;
    const sw = P.inv([minX - pad, minY - pad]), ne = P.inv([maxX + pad, maxY + pad]);
    post({ type: 'sProgress', label: 'Loading the streets around you…', pct: 15 });
    g = await streetsFor({ s: sw[0], w: sw[1], n: ne[0], e: ne[1] }, P, sCtrl.signal, (how, d, t, b) => post({ type: 'sProgress',
      label: how === 'tiles' ? `Loading the streets around you… ${d} of ${t}` : `Loading the streets around you (slower route)… ${(b / 1e6).toFixed(1)} MB`,
      pct: how === 'tiles' ? 15 + (d / t) * 70 : Math.min(85, 20 + (b / 2e6) * 50) }));
    post({ type: 'sProgress', label: 'Picking a route…', pct: 90 });
  }
  const [ux, uy] = P.fwd(here);
  const r = randomRoute(g, ux, uy, L, loop, rng, ang0 != null ? { ang0 } : {});
  if (!r) throw new Error('noroute');
  const ll = r.seq.map((i) => round6(P.inv([g.X[i], g.Y[i]])));
  const clip = clipFor(g, P, ll);
  post({ type: 'surprise', route: { latlngs: ll, km: +(r.len / 1000).toFixed(2), closed: loop }, clip }, [clip.edges.buffer]);
}

const SHORT_CLOSED = ['House', 'Fish', 'Rocket', 'Arrow', 'Heart', 'Moon'];
const SHORT_OPEN = ['Lightning', 'Wave', 'Bird', 'Question mark', 'Heartbeat'];
const UPRIGHT = new Set(['Dragon', 'Question mark', 'House', 'Tree', 'Rocket', 'Cat']);
// Settings tuned on real OpenStreetMap streets (central Helsinki): fewer, wider-spaced target points
// stop the route zigzagging between neighbouring streets.
const FIT = { spDiv: 8, spMin: 110, tolMul: 0.55, spurMul: 2 };
async function precalc(m) {
  const token = ++precalcToken;
  if (!hood) { post({ type: 'precalcDone', made: 0, tried: 0, reason: 'nohood' }); return; }
  const { here, km, loop, want } = m, L = km * 1000, short = km < 2.5;
  if (!inHood(here, 300)) { post({ type: 'precalcDone', made: 0, tried: 0, reason: 'outside' }); return; }
  const g = hood.g, P = hood.P, [ux, uy] = P.fwd(here);
  const lib = Object.assign({}, loop ? SHAPES : OPEN_SHAPES);
  let names = Object.keys(lib);
  if (short) names = names.filter((n) => (loop ? SHORT_CLOSED : SHORT_OPEN).includes(n));
  // Special drawings the walker has unlocked join the mix (they're loops).
  if (loop && typeof SPECIAL_SHAPES !== 'undefined') for (const n of m.specials || []) if (SPECIAL_SHAPES[n]) { lib[n] = SPECIAL_SHAPES[n]; names.push(n); }
  const skip = new Set(m.exclude || []);
  const rng = mulberry32((Math.random() * 2 ** 31) | 0);
  const deadline = Date.now() + (m.ms || 12000);
  let made = 0, tried = 0;
  // Keep trying (each try takes ~15 ms) until enough drawings pass, or time runs out.
  while (made < want && tried < (m.maxTries || 150) && Date.now() < deadline) {
    await sleep(0);
    if (token !== precalcToken) return; // cancelled or replaced
    tried++;
    const fresh = names.filter((n) => !skip.has(n));
    const pool = fresh.length ? fresh : names;
    // specials first when available, so unlocking one shows up quickly
    const sp = pool.filter((n) => !lib[n] || !(n in SHAPES || n in OPEN_SHAPES));
    const name = sp.length && rng() < 0.5 ? sp[Math.floor(rng() * sp.length)] : pool[Math.floor(rng() * pool.length)];
    const base = lib[name];
    const k = loop ? Math.floor(rng() * base.length) : 0;
    const rot = (rng() * 2 - 1) * (UPRIGHT.has(name) ? 0.15 : 0.45);
    const flip = !UPRIGHT.has(name) && rng() < 0.3;
    const { ideal } = anchorPlacement(base, loop, k, ux, uy, L / (polyLen(base, loop) * 1.12), rot, flip);
    if (ideal.some(([x, y]) => Math.abs(x) > halfOf() - 150 || Math.abs(y) > halfOf() - 150)) continue;
    const r = fitAnchored(g, base, loop, L, ux, uy, rng, { k, rot, flip, minFid: short ? 0.4 : 0.5, ...FIT });
    if (!r) continue;
    const ok = r.fid >= (short ? 0.45 : 0.55) && Math.abs(r.len / L - 1) <= 0.2 && overlapShare(g, r.seq) < 0.3;
    if (!ok) continue;
    skip.add(name); made++;
    const ll = r.seq.map((i) => round6(P.inv([g.X[i], g.Y[i]])));
    post({ type: 'drawing', route: { name, latlngs: ll, km: +(r.len / 1000).toFixed(2), closed: loop, fid: +r.fid.toFixed(3), here, special: !(name in SHAPES || name in OPEN_SHAPES) } });
  }
  post({ type: 'precalcDone', made, tried });
}


/* ---------- treasure routes: special patterns spread across the local map ----------
   The area is cut into cells about 2 km across. In each cell we try to fit one picture
   (a loop of 3–6 km) to the real streets. Its first point is the treasure's start pin. */
let treasureToken = 0;
const TREASURE_SHAPES = ['Heart', 'Star', 'Fish', 'Cat', 'House', 'Tree', 'Rocket', 'Moon', 'Arrow', 'Sun', 'Lightning', 'Dragon'];
async function makeTreasures(m) {
  const token = ++treasureToken;
  if (!hood) return;
  const g = hood.g, P = hood.P, half = halfOf(), created = hood.meta.created;
  const saved = await idbGet('treasures');
  const list = saved && saved.created === created ? saved.list.slice() : [];
  const have = new Set(list.map((t) => t.name));
  const rng = mulberry32((created % 2147483647) ^ 0x5bd1e995);
  const cell = 2000, n = Math.max(2, Math.floor((2 * half) / cell));
  const cells = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cells.push([-half + (i + 0.5) * (2 * half / n), -half + (j + 0.5) * (2 * half / n)]);
  // shuffle so treasures appear all over the map, not row by row
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  const want = Math.min(cells.length, m.want || 20);
  const names = TREASURE_SHAPES.filter((x) => SHAPES[x]);
  const specials = (m.specials || []).filter((x) => SPECIAL_SHAPES[x] && !have.has(x));
  const far = (x, y) => list.every((t) => Math.hypot(t.x - x, t.y - y) > 900);
  const deadline = Date.now() + (m.ms || 60000);
  let ci = 0;
  post({ type: 'treasureJob', made: list.length, want });
  while (list.length < want + specials.length && ci < cells.length * 2 && Date.now() < deadline) {
    const [cx, cy] = cells[ci % cells.length]; ci++;
    // pick a shape: unlocked specials first, then ones not used yet
    const sp = specials.find((x) => !have.has(x));
    const pool = names.filter((x) => !have.has(x));
    const name = sp || (pool.length ? pool : names)[Math.floor(rng() * (pool.length ? pool : names).length)];
    const base = SHAPES[name] || SPECIAL_SHAPES[name];
    const L = 3000 + Math.round(rng() * 6) * 500; // 3–6 km
    let got = null;
    for (let t = 0; t < 10 && !got; t++) {
      await sleep(0);
      if (token !== treasureToken) return;
      const ax = cx + (rng() - 0.5) * cell * 0.6, ay = cy + (rng() - 0.5) * cell * 0.6;
      const near = g.grid.nearest(ax, ay, 250);
      if (!near) continue;
      const ux = g.X[near.i], uy = g.Y[near.i];
      if (!far(ux, uy)) continue;
      const k = Math.floor(rng() * base.length);
      const rot = (rng() * 2 - 1) * (UPRIGHT.has(name) ? 0.12 : 0.4), flip = !UPRIGHT.has(name) && rng() < 0.3;
      const { ideal } = anchorPlacement(base, true, k, ux, uy, L / (polyLen(base, true) * 1.12), rot, flip);
      if (ideal.some(([x, y]) => Math.abs(x) > half - 150 || Math.abs(y) > half - 150)) continue;
      const r = fitAnchored(g, base, true, L, ux, uy, rng, { k, rot, flip, minFid: 0.55, ...FIT });
      if (!r || r.fid < 0.6 || Math.abs(r.len / L - 1) > 0.2 || overlapShare(g, r.seq) > 0.3) continue;
      const ll = r.seq.map((i) => round6(P.inv([g.X[i], g.Y[i]])));
      const s0 = r.seq[0];
      got = { id: created.toString(36) + '-' + list.length, name, special: !SHAPES[name], latlngs: ll, km: +(r.len / 1000).toFixed(2),
        fid: +r.fid.toFixed(3), closed: true, x: Math.round(g.X[s0]), y: Math.round(g.Y[s0]) };
    }
    if (!got) continue;
    list.push(got); have.add(name);
    await idbSet('treasures', { created, list, done: false, v: 2 });
    post({ type: 'treasure', t: got, made: list.length, want: want + specials.length });
  }
  if (token !== treasureToken) return;
  await idbSet('treasures', { created, list, done: true, v: 2 });
  post({ type: 'treasuresDone', count: list.length });
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'loadHood') await loadHood();
    else if (m.type === 'download') await download(m);
    else if (m.type === 'cancelDownload') { if (dlCtrl) dlCtrl.abort(); }
    else if (m.type === 'surprise') await surprise(m);
    else if (m.type === 'cancelSurprise') { if (sCtrl) sCtrl.abort(); }
    else if (m.type === 'precalc') await precalc(m);
    else if (m.type === 'stopPrecalc') precalcToken++;
    else if (m.type === 'clip') { if (hood && m.latlngs && m.latlngs.length) { const c = clipFor(hood.g, hood.P, m.latlngs); post({ type: 'clip', id: m.id, clip: c }, [c.edges.buffer]); } }
    else if (m.type === 'treasures') await makeTreasures(m);
    else if (m.type === 'deleteHood') { precalcToken++; treasureToken++; hood = null; await idbDel('hood'); await idbDel('treasures'); post({ type: 'noHood' }); }
  } catch (err) {
    post({ type: 'error', job: m.type, name: err.name, message: err.message });
  }
};
