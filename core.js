/* Shape Walk routing core: shape library, street graph, shape fitting. */
/* ---------- Shape library (closed outlines, roughly in [-1,1], y up) ---------- */
function _heart() {
  const p = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    p.push([16 * Math.sin(t) ** 3 / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]);
  }
  return p;
}
function _star(points, rIn) {
  const p = [];
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / points, r = i % 2 ? rIn : 1;
    p.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return p;
}
function _moon() {
  const p = [];
  for (let i = 0; i <= 18; i++) { const a = (50 + (260 * i) / 18) * Math.PI / 180; p.push([Math.cos(a), Math.sin(a)]); }
  for (let i = 1; i < 14; i++) { const a = (310 - (260 * i) / 14) * Math.PI / 180; p.push([0.45 + 0.75 * Math.cos(a), 0.75 * Math.sin(a)]); }
  return p;
}
const _DRAGON_SVG = [[20,240],[60,240],[60,200],[80,200],[80,180],[100,180],[100,160],[120,160],[120,180],[140,180],[140,160],[160,160],[160,180],[180,180],[180,120],[200,120],[200,80],[220,80],[220,60],[240,60],[240,80],[280,80],[280,120],[240,120],[240,140],[280,140],[280,160],[220,160],[220,260],[200,260],[200,220],[140,220],[140,260],[120,260],[120,220],[80,220],[80,260],[20,260]];
const SHAPES = {
  Dragon: _DRAGON_SVG.map(([x, y]) => [(x - 150) / 120, -(y - 160) / 120]),
  Heart: _heart(),
  Star: _star(5, 0.42),
  Sun: _star(9, 0.68),
  Fish: [[1, 0], [0.5, 0.4], [0, 0.48], [-0.45, 0.28], [-0.65, 0], [-1, 0.45], [-1, -0.45], [-0.65, 0], [-0.45, -0.28], [0, -0.48], [0.5, -0.4]],
  Cat: [[0, -0.85], [0.6, -0.65], [0.85, -0.1], [0.8, 0.35], [0.85, 1], [0.42, 0.6], [0, 0.66], [-0.42, 0.6], [-0.85, 1], [-0.8, 0.35], [-0.85, -0.1], [-0.6, -0.65]],
  House: [[-0.7, -0.9], [0.7, -0.9], [0.7, 0.2], [0, 0.95], [-0.7, 0.2]],
  Lightning: [[-0.1, 1], [0.5, 1], [0.15, 0.25], [0.55, 0.25], [-0.35, -1], [-0.05, -0.1], [-0.45, -0.1]],
  Tree: [[0, 1], [0.45, 0.45], [0.2, 0.45], [0.6, -0.1], [0.3, -0.1], [0.75, -0.65], [0.12, -0.65], [0.12, -1], [-0.12, -1], [-0.12, -0.65], [-0.75, -0.65], [-0.3, -0.1], [-0.6, -0.1], [-0.2, 0.45], [-0.45, 0.45]],
  Rocket: [[0, 1], [0.3, 0.5], [0.3, -0.45], [0.6, -0.95], [0.15, -0.75], [-0.15, -0.75], [-0.6, -0.95], [-0.3, -0.45], [-0.3, 0.5]],
  Moon: _moon(),
  Arrow: [[-1, -0.25], [0.2, -0.25], [0.2, -0.6], [1, 0], [0.2, 0.6], [0.2, 0.25], [-1, 0.25]],
};

/* ---------- Block letters: one continuous stroke each (retrace allowed), 2 wide x 3 tall ---------- */
const LETTERS = {
  A: [[0,0],[0,3],[2,3],[2,1.5],[0,1.5],[2,1.5],[2,0]],
  B: [[0,0],[0,3],[1.6,3],[2,2.6],[2,1.9],[1.6,1.5],[0,1.5],[1.6,1.5],[2,1.1],[2,0.4],[1.6,0],[0,0]],
  C: [[2,3],[0,3],[0,0],[2,0]],
  D: [[0,0],[0,3],[1.3,3],[2,2.3],[2,0.7],[1.3,0],[0,0]],
  E: [[2,3],[0,3],[0,1.5],[1.5,1.5],[0,1.5],[0,0],[2,0]],
  F: [[2,3],[0,3],[0,1.5],[1.5,1.5],[0,1.5],[0,0]],
  G: [[2,3],[0,3],[0,0],[2,0],[2,1.4],[1,1.4]],
  H: [[0,3],[0,0],[0,1.5],[2,1.5],[2,3],[2,0]],
  I: [[0,3],[2,3],[1,3],[1,0],[0,0],[2,0]],
  J: [[0,3],[2,3],[2,0],[0,0],[0,1]],
  K: [[0,3],[0,0],[0,1.5],[2,3],[0,1.5],[2,0]],
  L: [[0,3],[0,0],[2,0]],
  M: [[0,0],[0,3],[1,1.5],[2,3],[2,0]],
  N: [[0,0],[0,3],[2,0],[2,3]],
  O: [[0,0],[0,3],[2,3],[2,0],[0,0]],
  P: [[0,0],[0,3],[2,3],[2,1.5],[0,1.5]],
  Q: [[1.2,0.8],[2,0],[0,0],[0,3],[2,3],[2,0],[2.4,-0.4]],
  R: [[0,0],[0,3],[2,3],[2,1.5],[0,1.5],[2,0]],
  S: [[2,3],[0,3],[0,1.5],[2,1.5],[2,0],[0,0]],
  T: [[1,0],[1,3],[0,3],[2,3]],
  U: [[0,3],[0,0],[2,0],[2,3]],
  V: [[0,3],[1,0],[2,3]],
  W: [[0,3],[0.5,0],[1,1.8],[1.5,0],[2,3]],
  X: [[0,0],[2,3],[1,1.5],[0,3],[2,0]],
  Y: [[0,3],[1,1.5],[2,3],[1,1.5],[1,0]],
  Z: [[0,3],[2,3],[0,0],[2,0]],
  0: [[0,0],[0,3],[2,3],[2,0],[0,0],[2,3]],
  1: [[0.4,2.4],[1,3],[1,0],[0,0],[2,0]],
  2: [[0,3],[2,3],[2,1.5],[0,1.5],[0,0],[2,0]],
  3: [[0,3],[2,3],[2,1.5],[0.6,1.5],[2,1.5],[2,0],[0,0]],
  4: [[0,3],[0,1.5],[2,1.5],[2,3],[2,0]],
  5: [[2,3],[0,3],[0,1.5],[2,1.5],[2,0],[0,0]],
  6: [[2,3],[0,3],[0,0],[2,0],[2,1.5],[0,1.5]],
  7: [[0,3],[2,3],[0.8,0]],
  8: [[0,1.5],[0,3],[2,3],[2,0],[0,0],[0,1.5],[2,1.5]],
  9: [[2,1.5],[0,1.5],[0,3],[2,3],[2,0],[0,0]],
};
/** Word -> one continuous open path, centred on (0,0), height 2 (so scale works like the shapes). */
function wordPath(word) {
  const pts = [];
  let x = 0;
  for (const ch of word.toUpperCase()) {
    if (ch === ' ') { x += 2; continue; }
    const L = LETTERS[ch];
    if (!L) continue;
    for (const [lx, ly] of L) pts.push([x + lx, ly]);
    x += 3;
  }
  if (!pts.length) return null;
  let minX = Infinity, maxX = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
  const cx = (minX + maxX) / 2;
  return pts.map(([a, b]) => [(a - cx) / 1.5, (b - 1.5) / 1.5]);
}

/* ---------- Geometry helpers ---------- */
const hyp = Math.hypot;
function polyLen(p, closed) {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  if (closed && p.length > 1) s += hyp(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]);
  return s;
}
function bbox(p) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return { minX: a, minY: b, maxX: c, maxY: d, w: c - a, h: d - b };
}
function transform(pts, { cx, cy, scale, rot, flip }) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return pts.map(([x, y]) => { x *= flip ? -1 : 1; return [cx + scale * (x * c - y * s), cy + scale * (x * s + y * c)]; });
}
/** Insert points so that no gap is longer than sp. Keeps every original vertex. */
function densify(pts, sp, closed) {
  const out = [];
  const n = pts.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const d = hyp(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(d / sp));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
function pointSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return hyp(px - ax - t * dx, py - ay - t * dy);
}
function distToPoly(px, py, poly, closed) {
  let best = Infinity;
  const n = poly.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const d = pointSegDist(px, py, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}
function subsample(arr, max) {
  if (arr.length <= max) return arr;
  const out = [], step = arr.length / max;
  for (let i = 0; i < max; i++) out.push(arr[Math.floor(i * step)]);
  return out;
}

/* ---------- Street graph ---------- */
/** nodes: [{id, x, y}], ways: [[id, id, ...]] in metres. Keeps only the largest connected piece. */
function buildGraph(nodes, ways) {
  const idx = new Map();
  const X = [], Y = [], adj = [];
  const nodeById = new Map();
  for (const nd of nodes) nodeById.set(nd.id, nd);
  const get = (id) => {
    let i = idx.get(id);
    if (i === undefined) {
      const nd = nodeById.get(id);
      if (!nd) return -1;
      i = X.length; idx.set(id, i); X.push(nd.x); Y.push(nd.y); adj.push([]);
    }
    return i;
  };
  for (const w of ways) {
    for (let k = 1; k < w.length; k++) {
      const a = get(w[k - 1]), b = get(w[k]);
      if (a < 0 || b < 0 || a === b) continue;
      const L = hyp(X[a] - X[b], Y[a] - Y[b]);
      adj[a].push(b, L); adj[b].push(a, L);
    }
  }
  // largest connected component
  const n0 = X.length, comp = new Int32Array(n0).fill(-1);
  let best = -1, bestSize = 0, c = 0;
  for (let s = 0; s < n0; s++) {
    if (comp[s] >= 0) continue;
    let size = 0; const st = [s]; comp[s] = c;
    while (st.length) { const u = st.pop(); size++; const A = adj[u]; for (let j = 0; j < A.length; j += 2) if (comp[A[j]] < 0) { comp[A[j]] = c; st.push(A[j]); } }
    if (size > bestSize) { bestSize = size; best = c; }
    c++;
  }
  const remap = new Int32Array(n0).fill(-1);
  const gx = [], gy = [];
  for (let i = 0; i < n0; i++) if (comp[i] === best) { remap[i] = gx.length; gx.push(X[i]); gy.push(Y[i]); }
  const n = gx.length, start = new Int32Array(n + 1);
  for (let i = 0; i < n0; i++) if (remap[i] >= 0) start[remap[i] + 1] = adj[i].length / 2;
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const to = new Int32Array(start[n]), len = new Float32Array(start[n]);
  const edges = [];
  for (let i = 0; i < n0; i++) {
    const u = remap[i]; if (u < 0) continue;
    const A = adj[i]; let o = start[u];
    for (let j = 0; j < A.length; j += 2) {
      const v = remap[A[j]]; to[o] = v; len[o] = A[j + 1]; o++;
      if (u < v) edges.push(gx[u], gy[u], gx[v], gy[v]);
    }
  }
  const g = { n, X: Float64Array.from(gx), Y: Float64Array.from(gy), start, to, len, edges: Float32Array.from(edges) };
  g.grid = makeGrid(g, 120);
  g.search = makeSearch(g);
  return g;
}
function makeGrid(g, cell) {
  const cells = new Map();
  for (let i = 0; i < g.n; i++) {
    const k = Math.floor(g.X[i] / cell) + ',' + Math.floor(g.Y[i] / cell);
    let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(i);
  }
  return {
    nearest(x, y, maxR = 2000) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      let best = -1, bd = Infinity;
      for (let r = 0; r * cell <= maxR + cell; r++) {
        for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const a = cells.get(cx + i + ',' + (cy + j)); if (!a) continue;
          for (const k of a) { const d = hyp(g.X[k] - x, g.Y[k] - y); if (d < bd) { bd = d; best = k; } }
        }
        if (best >= 0 && bd <= r * cell) break;
      }
      return bd <= maxR ? { i: best, d: bd } : null;
    },
  };
}
/** A* whose edge cost grows when the edge strays from the ideal segment A->B (keeps the trace on the drawing). */
function makeSearch(g) {
  const n = g.n, gs = new Float64Array(n), prev = new Int32Array(n), stamp = new Int32Array(n), done = new Int32Array(n);
  let run = 0;
  return function (s, t, ax, ay, bx, by, tol, maxExp = 250000) {
    if (s === t) return { path: [s], len: 0 };
    run++;
    const hI = [s], hP = [0];
    const push = (i, p) => { hI.push(i); hP.push(p); let k = hI.length - 1; while (k > 0) { const q = (k - 1) >> 1; if (hP[q] <= hP[k]) break; [hI[q], hI[k]] = [hI[k], hI[q]]; [hP[q], hP[k]] = [hP[k], hP[q]]; k = q; } };
    const pop = () => { const top = hI[0]; const li = hI.pop(), lp = hP.pop(); if (hI.length) { hI[0] = li; hP[0] = lp; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hI.length && hP[l] < hP[m]) m = l; if (r < hI.length && hP[r] < hP[m]) m = r; if (m === k) break; [hI[m], hI[k]] = [hI[k], hI[m]]; [hP[m], hP[k]] = [hP[k], hP[m]]; k = m; } } return top; };
    stamp[s] = run; gs[s] = 0; prev[s] = -1;
    const tx = g.X[t], ty = g.Y[t];
    let exp = 0;
    const penal = isFinite(tol);
    while (hI.length) {
      const u = pop();
      if (done[u] === run) continue;
      done[u] = run;
      if (u === t) break;
      if (++exp > maxExp) return null;
      const ux = g.X[u], uy = g.Y[u];
      for (let o = g.start[u]; o < g.start[u + 1]; o++) {
        const v = g.to[o];
        if (done[v] === run) continue;
        let c = g.len[o];
        if (penal) {
          const d = pointSegDist((ux + g.X[v]) / 2, (uy + g.Y[v]) / 2, ax, ay, bx, by) / tol;
          c *= 1 + Math.min(12, d * d);
        }
        const ng = gs[u] + c;
        if (stamp[v] !== run || ng < gs[v]) {
          stamp[v] = run; gs[v] = ng; prev[v] = u;
          push(v, ng + hyp(g.X[v] - tx, g.Y[v] - ty));
        }
      }
    }
    if (done[t] !== run) return null;
    const path = []; for (let v = t; v !== -1; v = prev[v]) path.push(v);
    path.reverse();
    return { path };
  };
}
function nodesLen(g, seq) {
  let s = 0;
  for (let i = 1; i < seq.length; i++) s += hyp(g.X[seq[i]] - g.X[seq[i - 1]], g.Y[seq[i]] - g.Y[seq[i - 1]]);
  return s;
}
/** Route through a list of ideal waypoints. Small out-and-back spurs created by snapping are trimmed. */
function routeWaypoints(g, wps, tol, closed, maxSpur) {
  const snapped = [];
  for (const [x, y] of wps) {
    const r = g.grid.nearest(x, y, Math.max(400, tol * 6));
    if (!r) continue;
    if (snapped.length && snapped[snapped.length - 1].i === r.i) continue;
    snapped.push({ i: r.i, x, y });
  }
  if (closed && snapped.length > 2) snapped.push(snapped[0]);
  if (snapped.length < 2) return null;
  const route = [snapped[0].i];
  let k = 0;
  while (k < snapped.length - 1) {
    const a = snapped[k];
    let j = k + 1, leg = null;
    // if a leg fails, try skipping ahead to the next waypoint
    while (j < snapped.length && !(leg = g.search(a.i, snapped[j].i, a.x, a.y, snapped[j].x, snapped[j].y, tol))) j++;
    if (!leg) break;
    appendLeg(g, route, leg.path, maxSpur);
    k = j;
  }
  if (closed) {
    let spur = 0;
    while (route.length > 4 && route[1] === route[route.length - 2]) {
      const d = hyp(g.X[route[0]] - g.X[route[1]], g.Y[route[0]] - g.Y[route[1]]);
      if (spur + d > maxSpur) break;
      spur += d; route.shift(); route.pop();
    }
  }
  return route.length > 1 ? route : null;
}
function appendLeg(g, route, leg, maxSpur) {
  let i = 1, spur = 0;
  while (route.length >= 2 && i < leg.length && leg[i] === route[route.length - 2]) {
    const a = route[route.length - 1], b = route[route.length - 2];
    const d = hyp(g.X[a] - g.X[b], g.Y[a] - g.Y[b]);
    if (spur + d > maxSpur) break;
    spur += d; route.pop(); i++;
  }
  for (; i < leg.length; i++) route.push(leg[i]);
}
/** 0..1: how closely the street trace follows the ideal drawing. */
function fidelity(g, seq, ideal, closed, size) {
  const rp = subsample(seq.map((i) => [g.X[i], g.Y[i]]), 400);
  const sp = subsample(densify(ideal, size / 60, closed), 200);
  let a = 0, b = 0;
  for (const [x, y] of rp) a += distToPoly(x, y, ideal, closed);
  for (const [x, y] of sp) b += distToPoly(x, y, rp, false);
  const sym = (a / rp.length + b / sp.length) / 2;
  return Math.max(0, Math.min(1, 1 - sym / (0.12 * size)));
}
/** Share of route length that runs over the same street twice (out-and-back). */
function overlapShare(g, seq) {
  const seen = new Map(); let rep = 0, tot = 0;
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1], b = seq[i], k = a < b ? a + ':' + b : b + ':' + a;
    const d = hyp(g.X[a] - g.X[b], g.Y[a] - g.Y[b]);
    tot += d; if (seen.has(k)) rep += d; else seen.set(k, 1);
  }
  return tot ? rep / tot : 0;
}

const CIRCLE = Array.from({ length: 32 }, (_, i) => [Math.cos(i * Math.PI / 16), Math.sin(i * Math.PI / 16)]);
/* ---------- Shape matching for "found" loops ---------- */
function resampleClosed(pts, N) {
  const P = pts.concat([pts[0]]), cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const T = cum[cum.length - 1], out = [];
  let j = 0;
  for (let k = 0; k < N; k++) {
    const s = (T * k) / N;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([P[j][0] + f * (P[j + 1][0] - P[j][0]), P[j][1] + f * (P[j + 1][1] - P[j][1])]);
  }
  return out;
}
function normalize(pts) {
  let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x; cy += y; }
  cx /= pts.length; cy /= pts.length;
  let s = 0; for (const [x, y] of pts) s += (x - cx) ** 2 + (y - cy) ** 2;
  s = Math.sqrt(s / pts.length) || 1;
  return pts.map(([x, y]) => [(x - cx) / s, (y - cy) / s]);
}
/** Best similarity (0..1) over rotation, start point, direction and mirror. Rotation is limited to +/-40deg so shapes stay upright. */
function shapeSimilarity(A, B, N = 64) {
  const a = normalize(resampleClosed(A, N));
  let best = 0, bestRot = 0, bestMirror = false;
  for (const mirror of [false, true]) {
    const b0 = normalize(resampleClosed(mirror ? B.map(([x, y]) => [-x, y]) : B, N));
    for (const dir of [1, -1]) for (let k = 0; k < N; k++) {
      let p = 0, q = 0;
      for (let i = 0; i < N; i++) {
        const [bx, by] = b0[(((k + dir * i) % N) + N) % N];
        p += a[i][0] * bx + a[i][1] * by;
        q += a[i][0] * by - a[i][1] * bx;
      }
      const rot = Math.atan2(q, p);
      if (Math.abs(rot) > 0.7) continue;
      const sim = Math.hypot(p, q) / N;
      if (sim > best) { best = sim; bestRot = rot; bestMirror = mirror; }
    }
  }
  return { sim: best, rot: bestRot, mirror: bestMirror };
}
/* ---------- Figure fitting ---------- */
/** Try several placements of an outline near (cx,cy) and keep the one the streets follow best.
 *  base: outline in unit coords; targetM: wanted route length in metres; roam: how far from centre to wander. */
function fitFigure(g, base, closed, targetM, cx, cy, roam, rng, opts = {}) {
  const P = polyLen(base, closed);
  const bb = bbox(base);
  let scale = targetM / (P * 1.12);
  const tries = opts.tries || 8;
  const rotSpread = opts.rotSpread ?? 0.45;
  const cands = [];
  for (let t = 0; t < tries; t++) {
    const ang = rng() * Math.PI * 2, r = Math.sqrt(rng()) * roam;
    const pl = { cx: cx + r * Math.cos(ang), cy: cy + r * Math.sin(ang), scale, rot: (rng() * 2 - 1) * rotSpread, flip: !opts.noFlip && rng() < 0.3 };
    const ideal = transform(base, pl);
    const size = Math.max(bb.w, bb.h) * scale;
    const sp = Math.max(60, Math.min(320, size / 22)), tol = Math.max(30, sp * 0.45);
    // quick check: how much of the drawing sits right on top of a street node
    const pts = densify(ideal, sp, closed);
    let hit = 0;
    for (const [x, y] of pts) { const nn = g.grid.nearest(x, y, tol * 1.6); if (nn) hit++; }
    cands.push({ pl, ideal, sp, tol, size, pre: hit / pts.length });
  }
  cands.sort((a, b) => b.pre - a.pre);
  let best = null;
  const run = (c) => {
    const wps = densify(c.ideal, c.sp, closed);
    const seq = routeWaypoints(g, wps, c.tol, closed, c.sp * 0.9);
    if (!seq) return null;
    const len = nodesLen(g, seq);
    return { ...c, seq, len, fid: fidelity(g, seq, c.ideal, closed, c.size) };
  };
  for (const c of cands.slice(0, 2)) { const r = run(c); if (r && (!best || r.fid > best.fid)) best = r; }
  if (!best) return null;
  // one length correction pass
  const ratio = targetM / best.len;
  if (Math.abs(ratio - 1) > 0.12) {
    const pl = { ...best.pl, scale: best.pl.scale * ratio };
    const ideal = transform(base, pl), size = best.size * ratio;
    const sp = Math.max(60, Math.min(320, size / 22));
    const r = run({ pl, ideal, sp, tol: Math.max(30, sp * 0.45), size, pre: best.pre });
    if (r && r.fid > best.fid - 0.08 && Math.abs(r.len - targetM) < Math.abs(best.len - targetM)) best = r;
  }
  return best;
}
/** Random street loops, then ask "what does this look like?" against the shape library. */
function findLoops(g, cx, cy, roam, targetM, count, rng, shapes) {
  const out = [];
  for (let t = 0; t < count; t++) {
    const ang = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * roam;
    const ox = cx + rr * Math.cos(ang), oy = cy + rr * Math.sin(ang);
    const R = targetM / (2 * Math.PI * 1.25);
    const k = 4 + Math.floor(rng() * 4), phase = rng() * Math.PI * 2;
    const wps = [];
    for (let i = 0; i < k; i++) {
      const a = phase + (i / k) * Math.PI * 2 + (rng() - 0.5) * 0.6, r = R * (0.45 + rng() * 0.9);
      wps.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]);
    }
    const seq = routeWaypoints(g, wps, Infinity, true, R * 0.5);
    if (!seq || seq.length < 8) continue;
    if (overlapShare(g, seq) > 0.22) continue;
    const pts = seq.map((i) => [g.X[i], g.Y[i]]);
    const circ = shapeSimilarity(pts, CIRCLE).sim;
    let bestName = null, bestSim = 0;
    for (const [name, sh] of Object.entries(shapes)) {
      const m = shapeSimilarity(pts, sh);
      if (m.sim > bestSim) { bestSim = m.sim; bestName = name; }
    }
    // match: 1 at a perfect fit, 0 at a residual typical of an unrelated shape
    const match = Math.max(0, Math.min(1, 1 - Math.sqrt(Math.max(0, 2 - 2 * bestSim)) / 0.6));
    out.push({ seq, len: nodesLen(g, seq), like: bestName, sim: bestSim, match, lift: bestSim - circ, ideal: wps });
  }
  out.sort((a, b) => (b.lift + b.match * 0.02) - (a.lift + a.match * 0.02));
  return out;
}
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
if (typeof module !== 'undefined') module.exports = { fitFigure, findLoops, mulberry32, SHAPES, LETTERS, wordPath, polyLen, bbox, transform, densify, buildGraph, routeWaypoints, nodesLen, fidelity, overlapShare, shapeSimilarity, resampleClosed };

/* ---------- One surprise route, anchored where the walker stands ---------- */
function _spiral() {
  const p = [];
  for (let i = 0; i <= 28; i++) { const t = (i / 28) * Math.PI * 3.5, r = 0.18 + (0.82 * i) / 28; p.push([r * Math.cos(t), r * Math.sin(t)]); }
  return p;
}
function _wave(n, amp) {
  const p = [];
  for (let i = 0; i <= 24; i++) { const x = -1 + (2 * i) / 24; p.push([x, amp * Math.sin(x * Math.PI * n)]); }
  return p;
}
/** Figures drawn in one stroke that end away from where they start (for routes that don't come back). */
const OPEN_SHAPES = {
  Lightning: [[-0.35, 1], [0.3, 0.2], [-0.2, 0.05], [0.35, -1]],
  Mountains: [[-1, -0.5], [-0.55, 0.45], [-0.25, -0.1], [0.15, 0.8], [0.55, -0.05], [0.75, 0.3], [1, -0.5]],
  Heartbeat: [[-1, 0], [-0.45, 0], [-0.3, 0.35], [-0.12, -0.9], [0.08, 0.95], [0.25, -0.3], [0.38, 0], [1, 0]],
  Snake: _wave(1, 0.45).concat([[1.08, 0.12], [1.16, -0.02]]),
  Spiral: _spiral(),
  Wave: _wave(2, 0.35),
  Bird: [[-1, 0.15], [-0.6, 0.55], [-0.2, 0.35], [0, 0], [0.2, 0.35], [0.6, 0.55], [1, 0.15]],
  'Question mark': [[-0.55, 0.45], [-0.4, 0.85], [0, 1], [0.45, 0.85], [0.55, 0.45], [0.25, 0.1], [0, -0.05], [0, -0.55], [0, -1]],
};
/** Place an outline so that vertex k sits on (ux, uy). Closed outlines are re-ordered to start there. */
function anchorPlacement(base, closed, k, ux, uy, scale, rot, flip) {
  const v = transform([base[k]], { cx: 0, cy: 0, scale, rot, flip })[0];
  const pl = { cx: ux - v[0], cy: uy - v[1], scale, rot, flip };
  let ideal = transform(base, pl);
  if (closed && k) ideal = ideal.slice(k).concat(ideal.slice(0, k));
  return { pl, ideal };
}
function idealBox(ideal) { return bbox(ideal); }
/** Fit one figure that starts where the walker is. A few small variations of one placement, best one kept. */
function fitAnchored(g, base, closed, targetM, ux, uy, rng, o) {
  const P = polyLen(base, closed), bb = bbox(base);
  const scale0 = targetM / (P * 1.12);
  const cands = [];
  for (let t = 0; t < (o.tries || 6); t++) {
    const j = t === 0 ? 0 : 1;
    const rot = o.rot + j * (rng() * 2 - 1) * 0.12;
    const scale = scale0 * (o.scaleMul || 1) * (1 + j * (rng() * 2 - 1) * 0.08);
    const { pl, ideal } = anchorPlacement(base, closed, o.k, ux, uy, scale, rot, o.flip);
    const size = Math.max(bb.w, bb.h) * scale;
    const sp = Math.max(o.spMin || 50, Math.min(280, size / (o.spDiv || 22))), tol = Math.max(30, sp * (o.tolMul || 0.45));
    const pts = densify(ideal, sp, closed);
    let hit = 0;
    for (const [x, y] of pts) if (g.grid.nearest(x, y, tol * 1.6)) hit++;
    cands.push({ pl, ideal, sp, tol, size, pre: hit / pts.length });
  }
  cands.sort((a, b) => b.pre - a.pre);
  const run = (c) => {
    const seq = routeWaypoints(g, densify(c.ideal, c.sp, closed), c.tol, closed, c.sp * (o.spurMul || 0.9));
    if (!seq) return null;
    return { ...c, seq, len: nodesLen(g, seq), fid: fidelity(g, seq, c.ideal, closed, c.size) };
  };
  let best = null;
  for (const c of cands.slice(0, 2)) { const r = run(c); if (r && (!best || r.fid > best.fid)) best = r; }
  if (!best) return null;
  // Street detours make routes longer than the outline; shrink or grow until the length is close.
  const minFid = o.minFid ?? 0.5;
  let cur = best;
  for (let i = 0; i < 4 && Math.abs(targetM / best.len - 1) > 0.08; i++) {
    const ratio = Math.pow(targetM / cur.len, 0.9);
    const scale = cur.pl.scale * ratio;
    const { pl, ideal } = anchorPlacement(base, closed, o.k, ux, uy, scale, cur.pl.rot, cur.pl.flip);
    const size = cur.size * ratio, sp = Math.max(o.spMin || 50, Math.min(280, size / (o.spDiv || 22)));
    const r = run({ pl, ideal, sp, tol: Math.max(30, sp * (o.tolMul || 0.45)), size, pre: cur.pre });
    if (!r) break;
    cur = r;
    if (r.fid >= Math.min(minFid, best.fid - 0.05) && Math.abs(r.len - targetM) < Math.abs(best.len - targetM)) best = r;
  }
  return best;
}


/* ---------- Stored neighbourhood graphs ---------- */
/** Rebuild a usable graph from the plain arrays saved on the phone. */
function graphFromArrays(a) {
  const g = { n: a.X.length, X: a.X, Y: a.Y, start: a.start, to: a.to, len: a.len };
  let m = 0;
  for (let u = 0; u < g.n; u++) for (let o = g.start[u]; o < g.start[u + 1]; o++) if (u < g.to[o]) m++;
  const E = new Float32Array(m * 4); let k = 0;
  for (let u = 0; u < g.n; u++) for (let o = g.start[u]; o < g.start[u + 1]; o++) {
    const v = g.to[o]; if (u >= v) continue;
    E[k++] = g.X[u]; E[k++] = g.Y[u]; E[k++] = g.X[v]; E[k++] = g.Y[v];
  }
  g.edges = E;
  g.grid = makeGrid(g, 120);
  g.search = makeSearch(g);
  return g;
}
/** Street segments inside a box, for drawing the trace map. */
function clipEdges(g, minX, minY, maxX, maxY) {
  const E = g.edges, out = [];
  for (let i = 0; i < E.length; i += 4) {
    if ((E[i] < minX && E[i + 2] < minX) || (E[i] > maxX && E[i + 2] > maxX) || (E[i + 1] < minY && E[i + 3] < minY) || (E[i + 1] > maxY && E[i + 3] > maxY)) continue;
    out.push(E[i], E[i + 1], E[i + 2], E[i + 3]);
  }
  return Float32Array.from(out);
}

/* ---------- Plain surprise walks: no picture, just the right length ---------- */
function loopWaypoints(ux, uy, L, k, ang0, jit) {
  const R = L / (2 * Math.PI * 1.2);
  const cx = ux + R * Math.cos(ang0), cy = uy + R * Math.sin(ang0), back = ang0 + Math.PI;
  const pts = [[ux, uy]];
  for (let i = 1; i < k; i++) {
    const a = back + (i / k) * Math.PI * 2 + (jit[i][0] - 0.5) * 0.5, r = R * (0.8 + jit[i][1] * 0.4);
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
function lineWaypoints(ux, uy, L, k, ang0, jit) {
  const step = L / 1.3 / (k - 1), pts = [[ux, uy]];
  let a = ang0, x = ux, y = uy;
  for (let i = 1; i < k; i++) { a += (jit[i][0] - 0.5) * 1.0; x += step * Math.cos(a); y += step * Math.sin(a); pts.push([x, y]); }
  return pts;
}
/** A loop (or one-way walk) from (ux, uy) whose length lands close to targetM. Tries a few, keeps the least repetitive. */
function randomRoute(g, ux, uy, targetM, closed, rng, o = {}) {
  let best = null;
  const score = (r) => Math.abs(r.len / targetM - 1) + overlapShare(g, r.seq) * 0.8;
  for (let t = 0; t < (o.tries || 6); t++) {
    const ang0 = o.ang0 != null ? o.ang0 + (rng() - 0.5) * 0.6 : rng() * Math.PI * 2;
    const k = 4 + Math.floor(rng() * 3);
    const jit = Array.from({ length: 8 }, () => [rng(), rng()]);
    let f = 1, cand = null;
    for (let it = 0; it < 5; it++) {
      const wps = closed ? loopWaypoints(ux, uy, targetM * f, k, ang0, jit) : lineWaypoints(ux, uy, targetM * f, k, ang0, jit);
      const seq = routeWaypoints(g, wps, Infinity, closed, 250);
      if (!seq || seq.length < 3) break;
      const len = nodesLen(g, seq);
      if (!cand || Math.abs(len / targetM - 1) < Math.abs(cand.len / targetM - 1)) cand = { seq, len };
      if (Math.abs(len / targetM - 1) < 0.06) break;
      f *= Math.pow(targetM / len, 0.9);
    }
    if (cand && (!best || score(cand) < score(best))) best = cand;
    if (best && score(best) < 0.1) break;
  }
  return best;
}
if (typeof module !== 'undefined') module.exports = Object.assign(module.exports || {}, { OPEN_SHAPES, anchorPlacement, fitAnchored, graphFromArrays, clipEdges, randomRoute, loopWaypoints, lineWaypoints, CIRCLE });

/* ---------- Special drawings: unlocked by milestones, then hidden as treasure routes in the local map ---------- */
const SPECIAL_SHAPES = {
  Owl: [[-0.6, -1], [0.6, -1], [0.8, -0.2], [0.75, 0.55], [0.6, 1], [0.3, 0.65], [-0.3, 0.65], [-0.6, 1], [-0.75, 0.55], [-0.8, -0.2]],
  Crown: [[-1, -0.6], [1, -0.6], [1, 0.6], [0.5, 0.05], [0, 0.7], [-0.5, 0.05], [-1, 0.6]],
  Whale: [[-1, 0.05], [-0.85, 0.35], [-0.4, 0.5], [0.2, 0.45], [0.55, 0.2], [0.7, 0.05], [0.85, 0.35], [1, 0.45], [0.95, 0], [1, -0.45], [0.85, -0.35], [0.7, -0.05], [0.55, -0.25], [0.1, -0.45], [-0.5, -0.45], [-0.9, -0.25]],
  Butterfly: [[0, 0.35], [0.2, 0.7], [0.5, 0.95], [0.85, 0.9], [1, 0.6], [0.85, 0.25], [0.45, 0.05], [0.75, -0.15], [0.85, -0.5], [0.65, -0.85], [0.3, -0.8], [0.08, -0.45], [0, -0.6], [-0.08, -0.45], [-0.3, -0.8], [-0.65, -0.85], [-0.85, -0.5], [-0.75, -0.15], [-0.45, 0.05], [-0.85, 0.25], [-1, 0.6], [-0.85, 0.9], [-0.5, 0.95], [-0.2, 0.7]],
  Diamond: [[0, -1], [0.95, 0.25], [0.55, 0.7], [-0.55, 0.7], [-0.95, 0.25]],
};
if (typeof module !== 'undefined') module.exports.SPECIAL_SHAPES = SPECIAL_SHAPES;
