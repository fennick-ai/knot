// Knot core: a rope is a closed 3D polyline (control points), smoothed by Chaikin, projected to the screen.
// Over/under comes from z. A move is legal only if no crossing changes which strand is on top (the rope never passes through itself).
(function (G) {
  const K = {};
  const TAU = Math.PI * 2;

  // ---------- rng
  K.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // ---------- curve
  K.refine = function (P, passes) {
    passes = passes == null ? 2 : passes;
    let X = P.map(p => p.x), Y = P.map(p => p.y), Z = P.map(p => p.z);
    for (let k = 0; k < passes; k++) {
      const n = X.length, nx = new Array(2 * n), ny = new Array(2 * n), nz = new Array(2 * n);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        nx[2 * i] = 0.75 * X[i] + 0.25 * X[j]; nx[2 * i + 1] = 0.25 * X[i] + 0.75 * X[j];
        ny[2 * i] = 0.75 * Y[i] + 0.25 * Y[j]; ny[2 * i + 1] = 0.25 * Y[i] + 0.75 * Y[j];
        nz[2 * i] = 0.75 * Z[i] + 0.25 * Z[j]; nz[2 * i + 1] = 0.25 * Z[i] + 0.75 * Z[j];
      }
      X = nx; Y = ny; Z = nz;
    }
    return { x: X, y: Y, z: Z, m: X.length };
  };

  // all crossings of the projected closed curve
  K.crossings = function (C) {
    const { x, y, z, m } = C, out = [];
    const minx = new Float64Array(m), maxx = new Float64Array(m), miny = new Float64Array(m), maxy = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      minx[i] = Math.min(x[i], x[j]); maxx[i] = Math.max(x[i], x[j]);
      miny[i] = Math.min(y[i], y[j]); maxy[i] = Math.max(y[i], y[j]);
    }
    for (let i = 0; i < m; i++) {
      const i2 = (i + 1) % m, rx = x[i2] - x[i], ry = y[i2] - y[i];
      for (let j = i + 2; j < m; j++) {
        if (i === 0 && j === m - 1) continue;
        if (maxx[j] < minx[i] || minx[j] > maxx[i] || maxy[j] < miny[i] || miny[j] > maxy[i]) continue;
        const j2 = (j + 1) % m, sx = x[j2] - x[j], sy = y[j2] - y[j];
        const den = rx * sy - ry * sx;
        if (den === 0) continue;
        const qx = x[j] - x[i], qy = y[j] - y[i];
        const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
        if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        const zi = z[i] + t * (z[i2] - z[i]), zj = z[j] + u * (z[j2] - z[j]);
        out.push({ i, j, t, u, x: x[i] + t * rx, y: y[i] + t * ry, dz: zi - zj });
      }
    }
    return out;
  };

  K.analyse = function (ctrl) {
    const C = K.refine(ctrl), cr = K.crossings(C), map = new Map();
    for (const c of cr) map.set(c.i * 100000 + c.j, c.dz);
    return { C, cr, map };
  };

  const EPS = 0.012;
  // is moving from info a to info b isotopy-legal?
  K.legal = function (a, b) {
    const born = [], dead = [];
    for (const [k, dz] of b.map) {
      const o = a.map.get(k);
      if (o !== undefined) {
        if ((o > 0) !== (dz > 0)) return false;
        if (Math.abs(dz) < EPS && Math.abs(dz) < Math.abs(o)) return false;
      } else {
        if (Math.abs(dz) < EPS) return false;
        born.push([Math.floor(k / 100000), k % 100000, dz > 0]);
      }
    }
    for (const [k, dz] of a.map) if (!b.map.has(k)) dead.push([Math.floor(k / 100000), k % 100000, dz > 0]);
    if (!born.length && !dead.length) return true;
    const WIN = 4, near = (p, q) => Math.abs(p[0] - q[0]) <= WIN && Math.abs(p[1] - q[1]) <= WIN;
    const bu = new Array(born.length).fill(false), du = new Array(dead.length).fill(false);
    // slides: a dead crossing continues as a nearby newborn one with the same sign
    for (let i = 0; i < dead.length; i++) {
      for (let j = 0; j < born.length; j++) if (!bu[j] && near(dead[i], born[j]) && dead[i][2] === born[j][2]) { du[i] = bu[j] = true; break; }
    }
    // remaining: must annihilate / be created in same-sign neighbour pairs
    for (const [arr, used] of [[dead, du], [born, bu]]) {
      for (let i = 0; i < arr.length; i++) {
        if (used[i]) continue;
        let ok = false;
        for (let j = 0; j < arr.length; j++) if (j !== i && !used[j] && near(arr[i], arr[j]) && arr[i][2] === arr[j][2]) { used[i] = used[j] = true; ok = true; break; }
        if (!ok) { const d = Math.abs(arr[i][1] - arr[i][0]), mm = b.C.m; if (Math.min(d, mm - d) <= 24) { used[i] = true; ok = true; } }
        if (!ok) return false;
      }
    }
    return true;
  };

  // ---------- diagram data (PD-ish) from analysis
  K.diagram = function (info) {
    const { C, cr } = info, n = cr.length, m = C.m;
    if (n === 0) return { n: 0, cr: [], ev: [], edges: 0 };
    const ev = [];
    cr.forEach((c, ci) => {
      const iOver = c.dz > 0;
      ev.push({ pos: c.i + c.t, c: ci, over: iOver });
      ev.push({ pos: c.j + c.u, c: ci, over: !iOver });
    });
    ev.sort((a, b) => a.pos - b.pos);
    const E = ev.length;
    const X = [];
    ev.forEach((e, k) => { (X[e.c] = X[e.c] || {})[e.over ? 'oe' : 'ue'] = k; });
    const dirs = (seg) => { const s2 = (seg + 1) % m; return [C.x[s2] - C.x[seg], C.y[s2] - C.y[seg]]; };
    const crs = cr.map((c, ci) => {
      const { oe, ue } = X[ci];
      const oseg = c.dz > 0 ? c.i : c.j, useg = c.dz > 0 ? c.j : c.i;
      const o = dirs(oseg), u = dirs(useg);
      const cross = o[0] * u[1] - o[1] * u[0];
      const sign = cross < 0 ? 1 : -1;
      const oin = (oe - 1 + E) % E, oout = oe, uin = (ue - 1 + E) % E, uout = ue;
      const pd = sign > 0 ? [uin, oout, uout, oin] : [uin, oin, uout, oout];
      return { oe, ue, sign, pd, oin, oout, uin, uout, x: c.x, y: c.y };
    });
    return { n, cr: crs, ev, edges: E };
  };

  // ---------- Kauffman bracket / Jones
  function pmul(a, b) { const r = {}; for (const i in a) for (const j in b) { const k = (+i) + (+j); r[k] = (r[k] || 0) + a[i] * b[j]; } return r; }
  function padd(a, b, s) { for (const k in b) a[k] = (a[k] || 0) + s * b[k]; }
  const D = { '2': -1, '-2': -1 };
  const dpow = [{ 0: 1 }];
  function dp(m) { while (dpow.length <= m) dpow.push(pmul(dpow[dpow.length - 1], D)); return dpow[m]; }

  K.jones = function (dg) {
    const n = dg.n;
    if (n === 0) return { 0: 1 };
    const E = dg.edges, par = new Int32Array(E);
    const cnt = new Map();
    const maxn = 20;
    if (n > maxn) return null;
    const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    const pd = dg.cr.map(c => c.pd);
    const total = 1 << n;
    for (let s = 0; s < total; s++) {
      for (let i = 0; i < E; i++) par[i] = i;
      let comps = E, k = 0;
      for (let c = 0; c < n; c++) {
        const p = pd[c];
        let a, b, d, e;
        if ((s >> c) & 1) { k++; a = p[0]; b = p[1]; d = p[2]; e = p[3]; } else { a = p[0]; b = p[3]; d = p[1]; e = p[2]; }
        let ra = find(a), rb = find(b); if (ra !== rb) { par[ra] = rb; comps--; }
        ra = find(d); rb = find(e); if (ra !== rb) { par[ra] = rb; comps--; }
      }
      const key = (2 * k - n) * 64 + comps;
      cnt.set(key, (cnt.get(key) || 0) + 1);
    }
    const br = {};
    for (const [key, v] of cnt) {
      const comps = ((key % 64) + 64) % 64;
      const e = (key - comps) / 64;
      const t = pmul({ [e]: v }, dp(comps - 1));
      padd(br, t, 1);
    }
    let w = 0; dg.cr.forEach(c => w += c.sign);
    const f = pmul(br, { [-3 * w]: (w % 2 ? -1 : 1) });
    const V = {};
    for (const e in f) {
      if (f[e] === 0) continue;
      if (((+e) % 4 + 4) % 4 !== 0) return { raw: f };
      const te = -(+e) / 4;
      V[te] = (V[te] || 0) + f[e];
    }
    for (const k in V) if (V[k] === 0) delete V[k];
    return V;
  };
  K.writhe = dg => dg.cr.reduce((a, c) => a + c.sign, 0);
  K.jonesStr = function (V, html) {
    if (!V) return '?';
    if (V.raw) return '(link)';
    const ks = Object.keys(V).map(Number).sort((a, b) => a - b);
    if (!ks.length) return '0';
    let out = '';
    ks.forEach((k, i) => {
      const c = V[k], a = Math.abs(c);
      out += (i ? (c < 0 ? ' − ' : ' + ') : (c < 0 ? '−' : ''));
      const co = a === 1 && k !== 0 ? '' : String(a);
      out += co + (k === 0 ? '' : k === 1 ? 't' : html ? 't<sup>' + String(k).replace('-', '−') + '</sup>' : 't' + sup(k));
    });
    return out;
  };
  function sup(k) {
    const m = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
    return String(k).split('').map(ch => m[ch]).join('');
  }
  K.jonesKey = V => V ? JSON.stringify(Object.keys(V).map(Number).sort((a, b) => a - b).map(k => [k, V[k]])) : '?';
  K.mirror = V => { const r = {}; for (const k in V) r[-k] = V[k]; return r; };
  K.determinant = function (V) {
    if (!V || V.raw) return null;
    let s = 0; for (const k in V) s += V[k] * Math.pow(-1, +k);
    return Math.abs(s);
  };

  // Fox 3-colouring
  K.tricolor = function (dg) {
    const n = dg.n;
    if (n === 0) return { arcOf: [], colors: null, arcs: 0 };
    const E = dg.edges, ev = dg.ev;
    let first = ev.findIndex(e => !e.over);
    const arcOf = new Array(E); let id = -1;
    for (let q = 0; q < E; q++) {
      const k = (first + q) % E;
      if (!ev[k].over) id++;
      arcOf[k] = id;
    }
    const A = id + 1;
    const cons = dg.cr.map(c => [arcOf[c.oout], arcOf[c.uin], arcOf[c.uout]]);
    const col = new Array(A).fill(-1);
    let res = null;
    const byArc = Array.from({ length: A }, () => []);
    cons.forEach((c, i) => c.forEach(a => byArc[a].push(i)));
    function ok(a) {
      for (const ci of byArc[a]) {
        const [o, p, q] = cons[ci];
        if (col[o] < 0 || col[p] < 0 || col[q] < 0) continue;
        if (((col[o] * 2 - col[p] - col[q]) % 3 + 3) % 3 !== 0) return false;
      }
      return true;
    }
    function go(a) {
      if (res) return;
      if (a === A) { if (new Set(col).size >= 2) res = col.slice(); return; }
      for (let c = 0; c < 3; c++) { if (a === 0 && c > 0) break; col[a] = c; if (ok(a)) go(a + 1); col[a] = -1; }
    }
    // fix arc 0 = colour 0 then search; need a nontrivial colouring: try second colour forced
    function go2(a) {
      if (res) return;
      if (a === A) { if (new Set(col).size >= 2) res = col.slice(); return; }
      for (let c = 0; c < 3; c++) { col[a] = c; if (ok(a)) go2(a + 1); col[a] = -1; if (res) return; }
    }
    col[0] = 0; go2(1);
    return { arcOf, colors: res, arcs: A };
  };

  // ---------- braids -> rope
  K.braidPoints = function (ns, word, N, opts) {
    opts = opts || {};
    const L = word.length, S = 10;
    const r = p => 0.34 + 0.34 * (ns === 1 ? 0 : p / (ns - 1));
    const h = 0.5;
    const pts = [];
    let p0 = 0, p = 0, turns = 0, guard = 0;
    do {
      for (let s = 0; s < L; s++) {
        const g = word[s], gi = Math.abs(g) - 1;
        for (let q = 0; q < S; q++) {
          const u = q / S, ease = (1 - Math.cos(Math.PI * u)) / 2;
          let rad = r(p), z = 0;
          if (p === gi || p === gi + 1) {
            const to = p === gi ? gi + 1 : gi;
            rad = r(p) + (r(to) - r(p)) * ease;
            const movingOut = to > p;
            const over = (g > 0) === movingOut;
            z = (over ? 1 : -1) * h * Math.sin(Math.PI * u);
          }
          const th = TAU * (s + u) / L + (opts.rot || 0);
          pts.push({ x: rad * Math.cos(th), y: rad * Math.sin(th), z });
        }
        if (p === gi) p = gi + 1; else if (p === gi + 1) p = gi;
      }
      turns++;
    } while (p !== p0 && ++guard < 20);
    if (turns !== ns) throw new Error('braid closure has several components');
    return K.resample(pts, N);
  };
  K.resample = function (pts, N) {
    const n = pts.length, cum = [0];
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y)); }
    const tot = cum[n], out = []; let j = 0;
    for (let k = 0; k < N; k++) {
      const s = tot * k / N;
      while (cum[j + 1] < s) j++;
      const a = pts[j], b = pts[(j + 1) % n], f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
      out.push({ x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y), z: a.z + f * (b.z - a.z) });
    }
    return out;
  };
  K.circle = function (N, R, rnd) {
    const ph = [rnd() * TAU, rnd() * TAU, rnd() * TAU], am = [0.6, 0.45, 0.3];
    const out = [];
    for (let i = 0; i < N; i++) {
      const th = TAU * i / N;
      out.push({
        x: R * Math.cos(th), y: R * Math.sin(th),
        z: am[0] * Math.sin(2 * th + ph[0]) + am[1] * Math.sin(3 * th + ph[1]) + am[2] * Math.sin(5 * th + ph[2])
      });
    }
    return out;
  };

  // catalogue by braid words (1-based generators; negative = inverse)
  K.CATALOG = [
    { id: '0_1', name: 'Unknot', c: 0, ns: 1, w: [], note: 'A plain loop. Every knot you cannot undo is measured against this one.' },
    { id: '3_1', name: 'Trefoil', c: 3, ns: 2, w: [1, 1, 1], note: 'The simplest real knot. Three crossings, three-colourable, and not equal to its mirror image.' },
    { id: '4_1', name: 'Figure-eight', c: 4, ns: 3, w: [1, -2, 1, -2], note: 'The only knot with four crossings. It is the same as its own mirror image.' },
    { id: '5_1', name: 'Cinquefoil', c: 5, ns: 2, w: [1, 1, 1, 1, 1], note: 'The torus knot T(2,5): five half-twists on two strands, closed up.' },
    { id: '5_2', name: 'Three-twist knot', c: 5, ns: 3, w: [1, 1, 1, 2, -1, 2], note: 'Five crossings, determinant 7. Its Jones polynomial is longer than the cinquefoil.' },
    { id: '6_1', name: 'Stevedore', c: 6, ns: 4, w: [1, 1, 2, -1, -3, 2, -3], note: 'Called Stevedore after the sailor’s knot. Determinant 9. It is a slice knot.' },
    { id: '6_2', name: 'Miller Institute knot', c: 6, ns: 3, w: [-1, 2, -1, 2, 2, 2], note: 'Six crossings, determinant 11.' },
    { id: '6_3', name: 'Six-three', c: 6, ns: 3, w: [-1, 2, 2, -1, -1, 2], note: 'Six crossings, determinant 13. Equal to its own mirror image.' },
    { id: '7_1', name: 'Septfoil', c: 7, ns: 2, w: [1, 1, 1, 1, 1, 1, 1], note: 'The torus knot T(2,7).' },
    { id: 'sq', name: 'Square knot', c: 6, ns: 3, w: [1, 1, 1, -2, -2, -2], note: 'A trefoil tied to its own mirror image. The reef knot sailors use, in closed form.' },
    { id: 'gr', name: 'Granny knot', c: 6, ns: 3, w: [1, 1, 1, 2, 2, 2], note: 'Two trefoils of the same handedness. It slips; the square knot does not. Their Jones polynomials differ.' }
  ];
  K.catalogRope = function (id, N) { const e = K.CATALOG.find(c => c.id === id); return e.ns === 1 ? K.circle(N, 0.5, K.rng(7)) : K.braidPoints(e.ns, e.w, N); };

  let table = null;
  K.table = function () {
    if (table) return table;
    table = new Map();
    for (const e of K.CATALOG) {
      const pts = K.catalogRope(e.id, 64);
      const info = K.analyse(pts), dg = K.diagram(info), V = K.jones(dg);
      e.V = V; e.det = K.determinant(V); e.tri = e.c === 0 ? false : (e.det % 3 === 0);
      if (e.id === '0_1') { table.set(K.jonesKey({ 0: 1 }), { e, mir: false }); continue; }
      table.set(K.jonesKey(V), { e, mir: false });
      const mk = K.jonesKey(K.mirror(V));
      if (!table.has(mk)) table.set(mk, { e, mir: true });
    }
    return table;
  };
  K.identify = function (V) {
    if (!V) return null;
    if (V.raw) return { name: 'a link', e: null };
    const t = K.table().get(K.jonesKey(V));
    return t ? { name: t.e.name, e: t.e, mir: t.mir } : null;
  };

  // ---------- moves
  K.W = 6;
  K.params = function (N, len) { const L0 = (len || TAU * 0.55 * N) / N; return { N, L0, lmax: L0 * 1.5, lmin: L0 * 0.12, bound: 0.97 }; };

  function relaxEdges(P, fixed, prm, its) {
    const N = P.length;
    for (let it = 0; it < its; it++) {
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N, a = P[i], b = P[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-9;
        let tgt = d;
        if (d > prm.lmax) tgt = prm.lmax; else if (d < prm.lmin) tgt = prm.lmin; else continue;
        const diff = (d - tgt) / d;
        const fa = fixed.has(i), fb = fixed.has(j);
        if (fa && fb) continue;
        const wa = fa ? 0 : fb ? 1 : 0.5, wb = fb ? 0 : fa ? 1 : 0.5;
        a.x += dx * diff * wa; a.y += dy * diff * wa;
        b.x -= dx * diff * wb; b.y -= dy * diff * wb;
      }
    }
  }
  function clampB(P, prm) {
    for (const p of P) { p.x = Math.max(-prm.bound, Math.min(prm.bound, p.x)); p.y = Math.max(-prm.bound, Math.min(prm.bound, p.y)); }
  }
  function renorm(P) {
    let lo = Infinity, hi = -Infinity;
    for (const p of P) { if (p.z < lo) lo = p.z; if (p.z > hi) hi = p.z; }
    const mid = (lo + hi) / 2, s = hi - lo > 1e-9 ? 2 / (hi - lo) : 1;
    for (const p of P) p.z = (p.z - mid) * s;
  }
  K.state = function (ctrl, prm) {
    const S = { ctrl: ctrl.map(p => ({ x: p.x, y: p.y, z: p.z })) }; S.info = K.analyse(S.ctrl);
    if (prm) S.prm = prm; else {
      const n = S.ctrl.length; let len = 0;
      for (let i = 0; i < n; i++) { const a = S.ctrl[i], b = S.ctrl[(i + 1) % n]; len += Math.hypot(a.x - b.x, a.y - b.y); }
      S.prm = K.params(n, Math.max(len, TAU * 0.55 * 0.9));
    }
    return S;
  };

  // try to move grabbed vertex idx by (dx,dy); returns true if applied
  K.nudge = function (S, idx, dx, dy, prm) {
    prm = S.prm || prm;
    const N = S.ctrl.length;
    const cand = S.ctrl.map(p => ({ x: p.x, y: p.y, z: p.z }));
    const fixed = new Set([idx]);
    for (let k = -K.W; k <= K.W; k++) {
      const w = (1 + Math.cos(Math.PI * k / (K.W + 1))) / 2, q = cand[(idx + k + N) % N];
      q.x += dx * w; q.y += dy * w;
    }
    relaxEdges(cand, fixed, prm, 8);
    clampB(cand, prm);
    for (let i = 0; i < N; i++) { const a = cand[i], b = cand[(i + 1) % N]; if (Math.hypot(a.x - b.x, a.y - b.y) > prm.lmax * 1.15) return false; }
    const info = K.analyse(cand);
    if (!K.legal(S.info, info)) return false;
    S.ctrl = cand; S.info = info;
    return true;
  };
  // drag vertex idx toward (tx,ty); slides along obstacles; returns {blocked}
  K.dragTo = function (S, idx, tx, ty, prm, stepMax) {
    stepMax = Math.min(stepMax || 0.01, 0.01);
    let blocked = false, guard = 0;
    for (;;) {
      const p = S.ctrl[idx], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d < 1e-4 || ++guard > 400) break;
      const f = Math.min(1, stepMax / d), sx = dx * f, sy = dy * f;
      if (K.nudge(S, idx, sx, sy, prm)) continue;
      if (K.nudge(S, idx, sx * 0.5, sy * 0.5, prm)) { blocked = true; continue; }
      blocked = true;
      if (Math.abs(sx) > 1e-5 && K.nudge(S, idx, sx, 0, prm)) continue;
      if (Math.abs(sy) > 1e-5 && K.nudge(S, idx, 0, sy, prm)) continue;
      break;
    }
    return { blocked };
  };
  // raise (dir>0) or sink (dir<0) the window around idx above/below everything it can
  K.lift = function (S, idx, dir) {
    const N = S.ctrl.length;
    for (const win of [K.W + 2, K.W, 3, 2, 1, 0]) {
      const cand = S.ctrl.map(p => ({ x: p.x, y: p.y, z: p.z }));
      let ex = dir > 0 ? -Infinity : Infinity;
      for (const p of cand) ex = dir > 0 ? Math.max(ex, p.z) : Math.min(ex, p.z);
      const target = ex + dir * 0.5;
      for (let k = -win; k <= win; k++) {
        const w = win === 0 ? 1 : (1 + Math.cos(Math.PI * k / (win + 1))) / 2, q = cand[(idx + k + N) % N];
        q.z += (target - q.z) * w;
      }
      const info = K.analyse(cand);
      if (!K.legal(S.info, info)) continue;
      renorm(cand);
      S.ctrl = cand; S.info = K.analyse(cand);
      return win;
    }
    return -1;
  };

  // crossing change: lift the under strand above the over strand (NOT an isotopy: this is the unknotting operation)
  K.flip = function (S, ci) {
    const c = S.info.cr[ci]; if (!c) return false;
    const N = S.ctrl.length, m = S.info.C.m, over = c.dz > 0;
    const seg = over ? c.j : c.i, f = over ? c.u : c.t, pos = seg + f, idx = Math.round(pos / (m / N)) % N;
    const zo = (over ? c.i : c.j), zoVal = S.info.C.z[zo] + (over ? c.t : c.u) * (S.info.C.z[(zo + 1) % m] - S.info.C.z[zo]);
    const zuVal = S.info.C.z[seg] + f * (S.info.C.z[(seg + 1) % m] - S.info.C.z[seg]);
    const target = zoVal + 0.2, delta = target - zuVal;
    const cand = S.ctrl.map(p => ({ x: p.x, y: p.y, z: p.z })), R = 1, wts = [0.5, 1, 0.5];
    const zAt = (P) => { const C2 = K.refine(P); return C2.z[seg] + f * (C2.z[(seg + 1) % m] - C2.z[seg]); };
    const probe = cand.map(p => ({ ...p })); for (let k = -R; k <= R; k++) probe[(idx + k + N) % N].z += wts[k + R];
    const gain = (zAt(probe) - zuVal) || 1;
    const dd = delta / gain;
    for (let k = -R; k <= R; k++) cand[(idx + k + N) % N].z += dd * wts[k + R];
    renorm(cand); S.ctrl = cand; S.info = K.analyse(cand);
    return true;
  };

  // one pass of gentle smoothing; every vertex move must stay legal
  K.tidy = function (S, prm, curv) {
    prm = S.prm || prm;
    curv = curv || 0;
    const N = S.ctrl.length; let moved = 0;
    for (let i = 0; i < N; i++) {
      const a = S.ctrl[(i + N - 1) % N], b = S.ctrl[(i + 1) % N], p = S.ctrl[i];
      const mx = (a.x + b.x) / 2 - p.x, my = (a.y + b.y) / 2 - p.y;
      let tx = b.x - a.x, ty = b.y - a.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const tp = mx * tx + my * ty, np = (mx - tp * tx) * curv, nq = (my - tp * ty) * curv;
      const nx = p.x + 0.5 * tp * tx + 0.4 * np, ny = p.y + 0.5 * tp * ty + 0.4 * nq;
      if (Math.hypot(nx - a.x, ny - a.y) < prm.lmin * 2.5 || Math.hypot(nx - b.x, ny - b.y) < prm.lmin * 2.5) continue;
      const cand = S.ctrl.slice(); cand[i] = { x: nx, y: ny, z: p.z };
      const info = K.analyse(cand);
      if (info.cr.length <= S.info.cr.length && K.legal(S.info, info)) { S.ctrl = cand; S.info = info; moved += Math.hypot(nx - p.x, ny - p.y); }
    }
    return moved;
  };

  K.stats = function (S) {
    const dg = K.diagram(S.info), V = K.jones(dg);
    return { dg, V, n: dg.n, w: K.writhe(dg), det: K.determinant(V), id: K.identify(V) };
  };

  // scramble by random legal drags
  K.scramble = function (ctrl, seed, lo, hi, maxSteps) {
    const rnd = K.rng(seed), N = ctrl.length, S = K.state(ctrl), prm = S.prm;
    let best = null, mx = null;
    for (let s = 0; s < (maxSteps || 400); s++) {
      const idx = Math.floor(rnd() * N);
      const a = rnd() * TAU, r = 0.1 + rnd() * 0.55;
      const p = S.ctrl[idx];
      const tx = Math.max(-0.75, Math.min(0.75, p.x + r * Math.cos(a))), ty = Math.max(-0.75, Math.min(0.75, p.y + r * Math.sin(a)));
      if (rnd() < 0.25) K.lift(S, idx, rnd() < 0.5 ? 1 : -1);
      K.dragTo(S, idx, tx, ty, prm, 0.02);
      const n = S.info.cr.length;
      if (n <= hi && (!mx || n > mx.info.cr.length)) mx = K.state(S.ctrl, S.prm);
      if (s > 12 && n >= lo && n <= hi && K.aspect(S.ctrl) > 0.62) { best = K.state(S.ctrl, S.prm); if (n >= hi - 1 || s > (maxSteps || 400) * 0.35) break; }
    }
    const R = best || mx || S, T = K.state(R.ctrl, R.prm);
    for (let k = 0; k < 8; k++) K.tidy(T, prm);
    return K.fit(T.info.cr.length === R.info.cr.length ? T : R, 0.82);
  };

  // a random closed curve (low-order Fourier series). Heights descend along the curve, so it is an unknot (one max, one min).
  K.fourier = function (seed, N, modes, knotted, decay) {
    decay = decay || 1;
    const rnd = K.rng(seed), P = [];
    const cx = [], cy = [], cz = [];
    for (let k = 1; k <= modes; k++) { const a = (k === 1 ? 1 : 0.9 / Math.pow(k, decay)) * (0.5 + rnd()), p = rnd() * TAU, q = rnd() * TAU, r = rnd() * TAU, f = rnd() * TAU; cx.push([a * (0.5 + rnd()), p]); cy.push([a * (0.5 + rnd()), q]); cz.push([(0.5 + rnd()) / k, r]); }
    for (let i = 0; i < N; i++) {
      const th = TAU * i / N; let x = 0, y = 0, z = 0;
      for (let k = 1; k <= modes; k++) { x += cx[k - 1][0] * Math.cos(k * th + cx[k - 1][1]); y += cy[k - 1][0] * Math.sin(k * th + cy[k - 1][1]); z += cz[k - 1][0] * Math.cos(k * th + cz[k - 1][1]); }
      P.push({ x, y, z: knotted ? z : (i / N) * 2 - 1 });
    }
    const R = K.resample(P, N);
    if (!knotted) R.forEach((p, i) => p.z = (i / N) * 2 - 1);
    // normalise to fit
    return K.fit(K.state(R), 0.8).ctrl;
  };
  K.aspect = function (P) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const a = x1 - x0, b = y1 - y0; return Math.min(a, b) / Math.max(a, b, 1e-9);
  };
  // uniform scale+centre to fill the board (a similarity: isotopy-safe)
  K.fit = function (S, half) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of S.ctrl) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = half / (Math.max(x1 - x0, y1 - y0) / 2);
    return K.state(S.ctrl.map(p => ({ x: (p.x - cx) * f, y: (p.y - cy) * f, z: p.z })));
  };

  // ---------- hints: R1 / R2 candidates
  K.hints = function (S) {
    const dg = K.diagram(S.info), E = dg.edges, out = [];
    if (!dg.n) return out;
    // R1: over and under events adjacent on the curve
    dg.cr.forEach((c, i) => {
      if ((c.oe + 1) % E === c.ue || (c.ue + 1) % E === c.oe) out.push({ kind: 'R1', cs: [i] });
    });
    // R2: two crossings adjacent on both strands, same strand on top at both
    for (let a = 0; a < dg.n; a++) for (let b = a + 1; b < dg.n; b++) {
      const A = dg.cr[a], B = dg.cr[b];
      const adj = (p, q) => (p + 1) % E === q || (q + 1) % E === p;
      if (adj(A.oe, B.oe) && adj(A.ue, B.ue)) out.push({ kind: 'R2', cs: [a, b] });
    }
    return out;
  };

  // find a single drag that lowers the crossing count (targeted moves around R1/R2 candidates, then random search)
  K.suggest = function (S, budget) {
    const info = S.info, C = info.C, m = C.m, N = S.ctrl.length, n0 = info.cr.length;
    if (!n0) return null;
    const dg = K.diagram(info), E = dg.edges, hs = K.hints(S), cands = [];
    const vOf = pos => Math.round((((pos % m) + m) % m) / (m / N)) % N;
    const midpos = (a, b) => { let d = b - a; if (d < 0) d += m; return a + d / 2; };
    for (const h of hs) {
      if (h.kind === 'R1') {
        const c = dg.cr[h.cs[0]], pa = dg.ev[c.oe].pos, pb = dg.ev[c.ue].pos;
        const first = (c.oe + 1) % E === c.ue ? [pa, pb] : [pb, pa];
        const idx = vOf(midpos(first[0], first[1]));
        const p = S.ctrl[idx];
        for (const f of [0.8, 1.6]) cands.push({ idx, tx: c.x + (c.x - p.x) * f, ty: c.y + (c.y - p.y) * f });
      } else {
        const A = dg.cr[h.cs[0]], B = dg.cr[h.cs[1]];
        for (const key of ['oe', 'ue']) {
          const ea = dg.ev[A[key]].pos, eb = dg.ev[B[key]].pos;
          const lo = Math.min(ea, eb), hi = Math.max(ea, eb);
          const idx = vOf(hi - lo < m / 2 ? (lo + hi) / 2 : midpos(hi, lo));
          const p = S.ctrl[idx], mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
          for (const f of [1.0, 1.8]) cands.push({ idx, tx: mx - (p.x - mx) * f, ty: my - (p.y - my) * f });
        }
      }
    }
    const tryOne = (c, md) => {
      const T = K.state(S.ctrl, S.prm);
      if (md > 0) K.lift(T, c.idx, md === 1 ? 1 : -1);
      K.dragTo(T, c.idx, c.tx, c.ty, T.prm, 0.01);
      return T.info.cr.length < n0 ? T : null;
    };
    for (const c of cands) for (const md of [0, 1, 2]) { if (tryOne(c, md)) return { idx: c.idx, tx: c.tx, ty: c.ty, mode: md }; }
    // sweep vertices near each candidate in many directions
    const t1 = Date.now(), lim = (budget || 300) * 0.6;
    for (const off of [0, 3, -3, 6, -6, 9, -9, 12, -12]) for (const c of cands) {
      const idx = ((c.idx + off) % N + N) % N, p = S.ctrl[idx];
      for (const r of [0.25, 0.45]) for (let k = 0; k < 12; k++) {
        const cc = { idx, tx: Math.max(-0.9, Math.min(0.9, p.x + r * Math.cos(k * TAU / 12))), ty: Math.max(-0.9, Math.min(0.9, p.y + r * Math.sin(k * TAU / 12))) };
        for (const md of [0, 1, 2]) if (tryOne(cc, md)) return { idx, tx: cc.tx, ty: cc.ty, mode: md };
        if (Date.now() - t1 > lim) break;
      }
      if (Date.now() - t1 > lim) break;
    }
    const rnd = K.rng(n0 * 7919 + 13), t0 = Date.now();
    while (Date.now() - t0 < (budget || 300)) {
      const idx = Math.floor(rnd() * N), p = S.ctrl[idx], a = rnd() * TAU, r = 0.1 + rnd() * 0.5;
      const c = { idx, tx: p.x + r * Math.cos(a), ty: p.y + r * Math.sin(a) };
      c.tx = Math.max(-0.9, Math.min(0.9, c.tx)); c.ty = Math.max(-0.9, Math.min(0.9, c.ty));
      const md = Math.floor(rnd() * 3); if (tryOne(c, md)) return { idx, tx: c.tx, ty: c.ty, mode: md };
    }
    return null;
  };

  G.K = K;
  if (typeof module !== 'undefined') module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
