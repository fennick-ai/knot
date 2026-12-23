(function () {
  const $ = s => document.querySelector(s), LV = window.LEVELS, N = 64, prm = K.params(N);
  const cv = $('#cv'), ctx = cv.getContext('2d');
  let tab = 'untie', lvl = null, S = null, hist = [], moves = 0, mode = 'slide', hintOn = false, colourOn = false;
  let flips = 0, sugg = null, st = null, solved = false, startN = 0, grab = -1, target = null, jam = 0, dragMoved = 0, before = null, sbKnot = '3_1', sbLo = 5, sbHi = 8;
  let myst = { col: false, det: false, jones: false, tries: 0 };
  let save = {}; try { save = JSON.parse(localStorage.getItem('knot1') || '{}'); } catch (e) { }
  const stars = id => save[id] || 0;
  const setStars = (id, n) => { if (n > stars(id)) { save[id] = n; try { localStorage.setItem('knot1', JSON.stringify(save)); } catch (e) { } } };
  let W = 0, H = 0, DPR = 1;

  // ---------- audio
  let ac = null, muted = false;
  function A() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } return ac; }
  function tone(f, d, type, v, when) {
    if (muted || !A()) return; const t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v || 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(d, v, f) {
    if (muted || !A()) return; const len = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, len, ac.sampleRate), c = b.getChannelData(0);
    for (let i = 0; i < len; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); fl.type = 'bandpass'; fl.frequency.value = f || 900; g.gain.value = v || 0.1;
    s.buffer = b; s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start();
  }
  const sfx = {
    grab: () => noise(0.06, 0.08, 500), drop: () => tone(150, 0.12, 'sine', 0.12),
    less: () => { tone(660, 0.18, 'triangle', 0.09); tone(880, 0.22, 'triangle', 0.07, 0.07); },
    more: () => tone(330, 0.12, 'triangle', 0.06),
    jam: () => { noise(0.1, 0.12, 250); tone(90, 0.12, 'square', 0.04); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, i * 0.1)),
    bad: () => { tone(200, 0.25, 'sawtooth', 0.06); tone(150, 0.3, 'sawtooth', 0.06, 0.12); }
  };
  let lastJam = 0;
  $('#mute').onclick = e => { muted = !muted; e.target.classList.toggle('off', muted); };

  function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), ms || 2600); }

  // ---------- view
  function resize() {
    const r = $('#stage').getBoundingClientRect(); DPR = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (tab === 'atlas' || tab === 'learn') drawSide();
  }
  window.addEventListener('resize', resize);
  const view = () => { const sc = Math.min(W, H) / 2.08; return { sc, ox: W / 2, oy: H / 2 }; };
  const toPx = (p, v) => [v.ox + p.x * v.sc, v.oy + p.y * v.sc];

  // ---------- painting (also used for thumbnails)
  function paint(c, w, h, state, o) {
    o = o || {};
    const sc = Math.min(w, h) / (o.span || 2.08), ox = w / 2, oy = h / 2;
    const C = state.info.C, m = C.m, X = new Float64Array(m), Y = new Float64Array(m);
    for (let i = 0; i < m; i++) { X[i] = ox + C.x[i] * sc; Y[i] = oy + C.y[i] * sc; }
    const wp = Math.max(o.minw || 8, sc * 0.03);
    let segCol = null;
    if (o.colours) {
      const dg = K.diagram(state.info), tc = K.tricolor(dg);
      if (tc.colors) {
        segCol = new Array(m); const pal = ['#e8604a', '#6ccf8a', '#6aa7f0']; let e = 0; const ev = dg.ev;
        for (let s = 0; s < m; s++) { const mid = s + 0.5; while (e + 1 < ev.length && ev[e + 1].pos <= mid) e++; let k = ev[e].pos <= mid ? e : ev.length - 1; segCol[s] = pal[tc.colors[tc.arcOf[k]]]; }
      }
    }
    const base = s => segCol ? segCol[s % m] : `hsl(${30 + 170 * (0.5 - 0.5 * Math.cos(2 * Math.PI * s / m))},${jam > 0 ? 80 : 52}%,${jam > 0 ? 58 : 63}%)`;
    c.lineJoin = 'round'; c.lineCap = 'round';
    function strand(a, b, grow) {
      const pts = []; for (let s = a; s <= b; s++) pts.push((s % m + m) % m);
      c.beginPath(); pts.forEach((i, k) => k ? c.lineTo(X[i], Y[i]) : c.moveTo(X[i], Y[i]));
      c.strokeStyle = jam > 0 ? '#ff6a50' : '#0b0f15'; c.lineWidth = wp + 3 + grow; c.stroke();
      c.lineWidth = wp + grow * 0.3;
      for (let k = 0; k + 1 < pts.length; k++) { c.beginPath(); c.moveTo(X[pts[k]], Y[pts[k]]); c.lineTo(X[pts[k + 1]], Y[pts[k + 1]]); c.strokeStyle = base(pts[k]); c.stroke(); }
      c.beginPath(); pts.forEach((i, k) => k ? c.lineTo(X[i], Y[i]) : c.moveTo(X[i], Y[i]));
      c.setLineDash([1.5, wp * 0.5]); c.lineCap = 'butt'; c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = wp * 0.95; c.stroke(); c.setLineDash([]); c.lineCap = 'round';
      c.beginPath(); pts.forEach((i, k) => k ? c.lineTo(X[i] - wp * 0.14, Y[i] - wp * 0.18) : c.moveTo(X[i] - wp * 0.14, Y[i] - wp * 0.18));
      c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = wp * 0.22; c.stroke();
    }
    strand(0, m, 0);
    const cr = state.info.cr.slice().sort((p, q) => Math.abs(p.dz) - Math.abs(q.dz));
    const R = Math.min(30, Math.max(3, Math.ceil(wp * 1.5 / (Math.hypot(X[1] - X[0], Y[1] - Y[0]) + 1e-6))));
    const bg = o.bg || '#0f1822';
    for (const q of cr) {
      const so = q.dz > 0 ? q.i : q.j, a = so - R;
      c.beginPath(); for (let s = a; s <= so + R + 1; s++) { const i = (s % m + m) % m; s === a ? c.moveTo(X[i], Y[i]) : c.lineTo(X[i], Y[i]); }
      c.strokeStyle = bg; c.lineWidth = wp + 7; c.stroke();
      strand(a - 2, so + R + 3, 0);
    }
    return { X, Y, sc, ox, oy };
  }

  function draw() {
    const v = view(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const g = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, Math.max(W, H) * 0.7); g.addColorStop(0, '#1b2c3f'); g.addColorStop(1, '#0c141d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!S || tab === 'atlas' || tab === 'learn') return;
    // faint box
    ctx.strokeStyle = 'rgba(120,160,200,.12)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1;
    ctx.strokeRect(v.ox - prm.bound * v.sc, v.oy - prm.bound * v.sc, 2 * prm.bound * v.sc, 2 * prm.bound * v.sc); ctx.setLineDash([]);
    const bgc = '#101a26';
    paint(ctx, W, H, S, { colours: colourOn, bg: bgc });
    const now = performance.now();
    if (hintOn) {
      const hs = K.hints(S);
      ctx.lineWidth = 3;
      for (const h of hs) for (const ci of h.cs) {
        const c = S.info.cr[ci]; const rr = v.sc * 0.06 * (1 + 0.15 * Math.sin(now / 200));
        ctx.strokeStyle = h.kind === 'R1' ? '#e8b85a' : '#6aa7f0'; ctx.beginPath(); ctx.arc(v.ox + c.x * v.sc, v.oy + c.y * v.sc, rr, 0, 7); ctx.stroke();
      }
      if (!hs.length) { ctx.fillStyle = '#9fb0c2'; ctx.font = '13px Georgia'; ctx.fillText('No simple Reidemeister I or II move is visible. Try a type III, or open a gap first.', 14, H - 16); }
    }
    if (sugg) {
      const p = S.ctrl[sugg.idx], [px, py] = toPx(p, v), [qx, qy] = toPx({ x: sugg.tx, y: sugg.ty }, v);
      ctx.strokeStyle = '#6ccf8a'; ctx.fillStyle = '#6ccf8a'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -now / 40;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke(); ctx.setLineDash([]);
      const ang = Math.atan2(qy - py, qx - px); ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx - 14 * Math.cos(ang - 0.4), qy - 14 * Math.sin(ang - 0.4)); ctx.lineTo(qx - 14 * Math.cos(ang + 0.4), qy - 14 * Math.sin(ang + 0.4)); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 12 + 3 * Math.sin(now / 150), 0, 7); ctx.stroke();
    }
    if (mode === 'flip') {
      ctx.strokeStyle = '#e8b85a'; ctx.lineWidth = 2.5;
      for (const c of S.info.cr) { ctx.beginPath(); ctx.arc(v.ox + c.x * v.sc, v.oy + c.y * v.sc, v.sc * 0.05 * (1 + 0.1 * Math.sin(now / 180)), 0, 7); ctx.stroke(); }
    }
    if (grab >= 0) {
      const p = S.ctrl[grab], [px, py] = toPx(p, v);
      ctx.strokeStyle = '#e8b85a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 14, 0, 7); ctx.stroke();
      if (target) { const [tx, ty] = toPx(target, v); if (Math.hypot(tx - px, ty - py) > 10) { ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]); } }
    }
    if (jam > 0) jam -= 1;
  }
  (function loop() { draw(); requestAnimationFrame(loop); })();

  // ---------- input
  function worldOf(e) { const r = cv.getBoundingClientRect(), v = view(); return { x: (e.clientX - r.left - v.ox) / v.sc, y: (e.clientY - r.top - v.oy) / v.sc }; }
  cv.addEventListener('pointerdown', e => {
    if (!S || tab === 'atlas' || tab === 'learn') return;
    const p = worldOf(e); let bi = -1, bd = 1e9;
    if (mode === 'flip') {
      let ci = -1, cd = 0.09; S.info.cr.forEach((c, i) => { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < cd) { cd = d; ci = i; } });
      if (ci >= 0) { const snap = S.ctrl.map(q => ({ ...q })); K.flip(S, ci); hist.push(snap); flips++; moves++; sfx.drop(); refresh(true); }
      return;
    }
    S.ctrl.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; bi = i; } });
    if (bd > 0.13) return;
    cv.setPointerCapture(e.pointerId); grab = bi; target = p; dragMoved = 0; before = S.ctrl.map(q => ({ ...q }));
    const md = e.shiftKey ? 'over' : (e.altKey || e.ctrlKey) ? 'under' : mode;
    if (md === 'over') K.lift(S, grab, 1); else if (md === 'under') K.lift(S, grab, -1);
    sugg = null; sfx.grab(); cv.style.cursor = 'grabbing';
  });
  cv.addEventListener('pointermove', e => {
    if (grab < 0) return;
    const p = worldOf(e); target = { x: Math.max(-0.95, Math.min(0.95, p.x)), y: Math.max(-0.95, Math.min(0.95, p.y)) };
    const n0 = S.info.cr.length, q = S.ctrl[grab], x0 = q.x, y0 = q.y;
    const r = K.dragTo(S, grab, target.x, target.y, prm, 0.014);
    dragMoved += Math.hypot(S.ctrl[grab].x - x0, S.ctrl[grab].y - y0);
    if (r.blocked) { jam = 8; if (performance.now() - lastJam > 350) { sfx.jam(); lastJam = performance.now(); } }
    const n1 = S.info.cr.length; if (n1 < n0) sfx.less(); else if (n1 > n0) sfx.more();
    if (n1 !== n0) renderStatsLive();
  });
  function release() {
    if (grab < 0) return; grab = -1; target = null; cv.style.cursor = 'grab';
    const changed = before && before.some((q, i) => Math.hypot(q.x - S.ctrl[i].x, q.y - S.ctrl[i].y) > 1e-6 || q.z !== S.ctrl[i].z);
    if (changed) { hist.push(before); if (dragMoved > 0.05 || before.some((q, i) => q.z !== S.ctrl[i].z)) moves++; sfx.drop(); }
    before = null; refresh(true);
  }
  cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
  document.addEventListener('keydown', e => {
    if (e.key === '1') setMode('slide'); else if (e.key === '2') setMode('over'); else if (e.key === '3') setMode('under'); else if (e.key === '4') setMode('flip');
    else if (e.key === 'z' && (e.ctrlKey || e.metaKey || true) && !e.shiftKey && tab !== 'learn') undo();
    else if (e.key === 'h') { hintOn = !hintOn; renderRight(); }
  });

  // ---------- state & stats
  function loadState(ctrl, pr) { flips = 0; sugg = null; S = K.state(ctrl, pr); hist = []; moves = 0; solved = false; grab = -1; startN = S.info.cr.length; myst = { col: false, det: false, jones: false, tries: 0 }; colourOn = false; hintOn = false; refresh(false); }
  function undo() { if (!hist.length || solved) return; S.ctrl = hist.pop(); S.info = K.analyse(S.ctrl); refresh(false); }
  function renderStatsLive() { const n = S.info.cr.length; const e = $('#nn'); if (e) e.textContent = n; $('#hud').innerHTML = hudText(n); }
  let stT = 0;
  function refresh(check) {
    const n = S.info.cr.length;
    st = n <= 18 ? K.stats(S) : { n, dg: null, V: null, w: null, det: null, id: null };
    renderRight(); $('#hud').innerHTML = hudText(n);
    if (check && !solved) checkWin();
  }
  function hudText(n) {
    if (!lvl && tab !== 'sandbox') return '';
    let g = '';
    if (tab === 'untie') g = 'Goal: 0 crossings';
    else if (tab === 'simplify') g = `Goal: ${lvl.goal} crossings, still a ${K.CATALOG.find(c => c.id === lvl.knot).name.toLowerCase()}`;
    else if (tab === 'tie') g = lvl.cross != null ? `Goal: exactly ${lvl.cross} crossing${lvl.cross > 1 ? 's' : ''}` : `Goal: tie a ${K.CATALOG.find(c => c.id === lvl.goal).name.toLowerCase()}${flips ? ' · ' + flips + ' swap' + (flips > 1 ? 's' : '') : ''}`;
    else if (tab === 'mystery') g = 'Is it knotted?';
    return `<b>${n} crossing${n === 1 ? '' : 's'}</b>${g}${moves ? ` · ${moves} move${moves === 1 ? '' : 's'}` : ''}`;
  }
  function checkWin() {
    let ok = false;
    const n = S.info.cr.length;
    if (tab === 'untie') ok = n === 0;
    else if (tab === 'simplify') ok = n === lvl.goal && st.id && st.id.e && st.id.e.id === lvl.knot;
    else if (tab === 'tie') ok = lvl.cross != null ? n === lvl.cross : !!(st.id && st.id.e && st.id.e.id === lvl.goal);
    if (!ok) return;
    solved = true; sfx.win();
    let s = 1;
    if (tab === 'tie') s = flips <= 2 ? 3 : flips <= 4 ? 2 : 1; else s = moves <= startN ? 3 : moves <= startN * 2 ? 2 : 1;
    setStars(lvl.id, s); showWin(s); renderLeft(); renderRight();
  }
  function showWin(s) {
    const e = $('#toast'); const nm = st.id && st.id.e ? st.id.e.name : 'unknot';
    toast(`${'●'.repeat(s)}${'○'.repeat(3 - s)}  Done in ${moves} moves — it is ${nm === 'Unknot' ? 'the unknot' : 'a ' + nm.toLowerCase()}.`, 6000);
  }

  // ---------- panels
  const TABS = { untie: 'u', simplify: 's', tie: 't', mystery: 'm' };
  function list() { return LV[tab] || []; }
  function renderLeft() {
    const L = $('#left');
    if (tab === 'sandbox') {
      L.innerHTML = '<h2>Knot</h2>' + K.CATALOG.map(c => `<button class="lv ${sbKnot === c.id ? 'on' : ''}" data-k="${c.id}"><b>${c.name}</b><span class="no">${c.c}</span></button>`).join('') +
        `<h2>Scramble</h2><div class="small">crossings ${sbLo}–${sbHi}</div><input type="range" min="0" max="16" value="${sbHi}" id="sbr" style="width:100%"><div class="row"><button class="btn" id="sbs">Scramble</button><button class="btn" id="sbc">Clean</button></div>`;
      L.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { sbKnot = b.dataset.k; sandboxLoad(false); renderLeft(); });
      $('#sbr').oninput = e => { sbHi = +e.target.value; sbLo = Math.max(0, sbHi - 3); renderLeft(); };
      $('#sbs').onclick = () => sandboxLoad(true); $('#sbc').onclick = () => sandboxLoad(false);
      return;
    }
    if (!TABS[tab]) { L.innerHTML = ''; return; }
    L.innerHTML = '<h2>' + { untie: 'Unknots in disguise', simplify: 'Real knots, tangled', tie: 'Tie it yourself', mystery: 'Knotted or not?' }[tab] + '</h2>' +
      list().map((l, i) => `<button class="lv ${lvl && lvl.id === l.id ? 'on' : ''}" data-i="${i}"><span class="no">${i + 1}</span><b>${l.t}</b><span class="st">${'●'.repeat(stars(l.id))}${'○'.repeat(3 - stars(l.id))}</span></button>`).join('');
    L.querySelectorAll('[data-i]').forEach(b => b.onclick = () => openLevel(list()[+b.dataset.i]));
  }
  function sandboxLoad(scr) {
    const base = K.catalogRope(sbKnot, N);
    const seed = Math.floor(Math.random() * 1e6);
    let ctrl = base;
    let pr; if (scr && sbHi > 0) { const R = K.scramble(base, seed, sbLo, sbHi, 500); ctrl = R.ctrl; pr = R.prm; }
    loadState(ctrl, pr);
  }
  function openLevel(l) {
    lvl = l; const sd = K.rng(l.seed);
    let ctrl, pr;
    const B = BAKED[l.id];
    if (B) { ctrl = B.c.map(p => ({ x: p[0], y: p[1], z: p[2] })); pr = K.params(ctrl.length, B.len); }
    else ctrl = K.circle(N, 0.55, sd);
    loadState(ctrl, pr); renderLeft();
  }
  function setMode(m) { if (m === 'flip' && !(tab === 'tie' || tab === 'sandbox')) return; mode = m; document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); }
  $('#modes').innerHTML = '<button data-m="slide" class="on" title="1">Slide</button><button data-m="over" title="2 / hold Shift">Lift over</button><button data-m="under" title="3 / hold Alt">Tuck under</button><button data-m="flip" id="mflip" title="4: click a crossing to swap which strand is on top">Swap crossing</button>';
  $('#modes').querySelectorAll('button').forEach(b => b.onclick = () => setMode(b.dataset.m));

  function renderRight() {
    const R = $('#right'); if (tab === 'atlas' || tab === 'learn') { R.innerHTML = ''; return; }
    if (!S || !st) return;
    const n = st.n, hid = tab === 'mystery' && !solved;
    let h = '';
    if (lvl && tab !== 'sandbox') {
      h += `<div class="levelchips">${list().map((l, i) => `<button class="tog ${l.id === lvl.id ? 'on' : ''}" data-c="${i}">${i + 1}</button>`).join('')}</div>`;
      h += `<h3>${lvl.t}</h3>`;
      if (lvl.b) h += `<p class="small">${lvl.b}</p>`;
      if (tab === 'mystery') h += '<p class="small">Untie it, or prove it can’t be untied. Instruments cost stars: using none for a correct answer is worth three.</p>';
    }
    if (tab === 'tie' && lvl.goal) h += '<div class="card"><div class="small">Target diagram</div><canvas id="tgt" width="260" height="150" style="width:100%;background:#0f1822;border-radius:6px"></canvas></div>';
    if (solved) h += `<div class="card"><p class="good"><b>Solved</b> in ${moves} moves. ${'●'.repeat(stars(lvl.id))}</p>${lvl.id && tab !== 'sandbox' && list().indexOf(lvl) < list().length - 1 ? '<button class="btn pri" id="nextl">Next →</button>' : ''}</div>`;
    h += `<div class="card"><div class="big" id="nn">${n}</div><div class="small">crossings</div>`;
    h += '<div class="kv">';
    h += `<span>writhe</span><span>${st.w == null ? '…' : st.w}</span>`;
    const show = !hid;
    if (show) {
      h += `<span>determinant</span><span>${st.det == null ? (n > 18 ? 'too tangled' : '…') : st.det}</span>`;
      const tc = st.dg ? K.tricolor(st.dg) : null;
      h += `<span>3-colourable</span><span>${tc ? (n === 0 ? 'no' : tc.colors ? '<span class="good">yes</span>' : 'no') : '…'}</span>`;
      h += `<span>Jones</span><span>${st.V ? K.jonesStr(st.V, 1) : '…'}</span>`;
      h += `<span>this is</span><span>${st.id ? (st.id.e ? `<b>${st.id.name.toLowerCase()}</b>${st.id.mir ? ' (mirror)' : ''}` : st.id.name) : (st.V ? 'not in my atlas' : '…')}</span>`;
    }
    h += '</div></div>';
    if (show) {
      h += `<div class="row"><button class="tog ${colourOn ? 'on' : ''}" id="tcol">Show 3-colouring</button></div>`;
    }
    if (hid) {
      h += '<h2>Instruments</h2><div class="card">';
      h += `<div class="row"><button class="btn" id="icol" ${myst.col ? 'disabled' : ''}>3-colour test</button><span class="small">${myst.col ? (st.dg && K.tricolor(st.dg).colors ? 'colourable → it is knotted' : 'not colourable (no verdict)') : '−1 star'}</span></div>`;
      h += `<div class="row"><button class="btn" id="idet" ${myst.det ? 'disabled' : ''}>Determinant</button><span class="small">${myst.det ? (st.det === 1 ? 'det = 1 (no verdict)' : 'det = ' + st.det + ' ≠ 1 → knotted') : '−1 star'}</span></div>`;
      h += `<div class="row"><button class="btn" id="ijon" ${myst.jones ? 'disabled' : ''}>Jones polynomial</button><span class="small">${myst.jones ? (st.V && K.jonesKey(st.V) === K.jonesKey({ 0: 1 }) ? 'V = 1 (no verdict: unknot, or a knot that fools it)' : 'V = ' + K.jonesStr(st.V, 1) + ' ≠ 1 → knotted') : '−2 stars'}</span></div></div>`;
      h += '<h2>Your verdict</h2><div class="row"><button class="btn pri" id="vun">It’s an unknot</button><button class="btn pri" id="vkn">It’s knotted</button></div>';
    }
    h += '<h2>Tools</h2><div class="row"><button class="btn" id="bundo">Undo</button><button class="btn" id="breset">Reset</button><button class="btn" id="btidy" title="Pull the rope taut: loops shrink, bends straighten. Never adds crossings.">Pull taut</button><button class="tog ' + (hintOn ? 'on' : '') + '" id="bhint">Hint</button><button class="btn" id="bsug">Suggest a move</button></div>';
    h += '<p class="small">Drag any point on the rope. It can’t pass through itself. Hold Shift (or choose Lift over) to put the grabbed strand on top; Alt (Tuck under) to tuck it below. Keys: 1 2 3 modes, Z undo, H hint.</p>';
    R.innerHTML = h;
    const tg = $('#tgt'); if (tg) { const x = tg.getContext('2d'); paint(x, 260, 150, K.state(K.catalogRope(lvl.goal, N)), { span: 1.7, minw: 5, colours: true }); }
    R.querySelectorAll('[data-c]').forEach(b => b.onclick = () => openLevel(list()[+b.dataset.c]));
    const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
    on('nextl', () => openLevel(list()[list().indexOf(lvl) + 1]));
    on('bundo', undo); on('breset', () => tab === 'sandbox' ? sandboxLoad(false) : openLevel(lvl));
    on('bhint', () => { hintOn = !hintOn; renderRight(); });
    on('tcol', () => { colourOn = !colourOn; renderRight(); });
    on('btidy', tidy);
    on('bsug', suggest);
    on('icol', () => { myst.col = true; renderRight(); }); on('idet', () => { myst.det = true; renderRight(); }); on('ijon', () => { myst.jones = true; renderRight(); });
    on('vun', () => verdict(false)); on('vkn', () => verdict(true));
  }
  function suggest() {
    if (!S || solved) return;
    const b = $('#bsug'); b.textContent = 'Thinking…'; b.disabled = true;
    setTimeout(() => {
      const g = S.info.cr.length ? K.suggest(S, 1800) : null; sugg = g ? { ...g, t: performance.now() } : null;
      b.disabled = false; b.textContent = 'Suggest a move';
      if (!g) toast(S.info.cr.length ? 'I can’t find a single drag that removes a crossing. Maybe set one up first: lift a strand, or make room.' : 'Nothing to do.', 4000);
      else toast(['Drag the marked point to the arrow’s end.', 'First lift it over (Shift), then drag the marked point to the arrow’s end.', 'First tuck it under (Alt), then drag the marked point to the arrow’s end.'][g.mode], 6000);
    }, 30);
  }
  function tidy() {
    if (solved || grab >= 0) return;
    hist.push(S.ctrl.map(q => ({ ...q }))); moves++;
    let k = 0; const f = () => { const mv = K.tidy(S, prm, 1); k++; if (k < 40 && mv > 1e-3 && grab < 0) requestAnimationFrame(f); else refresh(true); }; f();
  }
  function verdict(knotted) {
    const truth = lvl.knot !== '0_1';
    if (knotted === truth) {
      solved = true; sfx.win();
      const pen = (myst.col ? 1 : 0) + (myst.det ? 1 : 0) + (myst.jones ? 2 : 0) + myst.tries;
      const s = pen === 0 ? 3 : pen <= 1 ? 2 : 1; setStars(lvl.id, s);
      const nm = K.CATALOG.find(c => c.id === lvl.knot).name;
      toast(`${'●'.repeat(s)}  Correct. ${LV.facts[lvl.knot] || nm}`, 7000); renderLeft(); renderRight();
    } else {
      myst.tries++; sfx.bad();
      toast(truth ? 'Wrong — it is knotted. A circle can never become a trefoil without cutting.' : 'Wrong — it was an unknot. Keep untying: the proof is a diagram with no crossings.', 5000); renderRight();
    }
  }

  // ---------- atlas & learn
  function drawSide() {
    if (tab === 'atlas') document.querySelectorAll('.atl canvas').forEach(c => {
      const id = c.dataset.id, ct = c.getContext('2d'), r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      c.width = r.width * d; c.height = r.height * d; ct.setTransform(d, 0, 0, d, 0, 0);
      paint(ct, r.width, r.height, c._S || (c._S = K.state(K.catalogRope(id, N))), { span: 1.7, minw: 5, colours: c.dataset.col === '1' });
    });
    if (tab === 'learn') document.querySelectorAll('.article canvas').forEach(c => {
      const ct = c.getContext('2d'), r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      c.width = r.width * d; c.height = r.height * d; ct.setTransform(d, 0, 0, d, 0, 0);
      paint(ct, r.width, r.height, c._S || (c._S = K.state(K.catalogRope(c.dataset.id, N))), { span: 1.7, minw: 6, colours: true });
    });
  }
  function atlas() {
    const s = $('#page');
    s.innerHTML = '<div class="atl">' + K.CATALOG.map(c => {
      K.table(); return `<div class="card" data-k="${c.id}"><canvas data-id="${c.id}" data-col="${c.tri ? 1 : 0}"></canvas><h3>${c.name}</h3><div class="small">${c.id === '0_1' ? 'no' : c.c} crossing${c.c === 1 ? '' : 's'} · det ${c.det} · ${c.tri ? 'three-colourable' : 'not three-colourable'}</div><p class="small" style="font-family:ui-monospace,monospace">${K.jonesStr(c.V, 1)}</p><p>${c.note}</p></div>`;
    }).join('') + '</div>';
    s.querySelectorAll('[data-k]').forEach(e => e.onclick = () => { sbKnot = e.dataset.k; setTab('sandbox'); });
    requestAnimationFrame(drawSide);
  }
  function learn() {
    $('#page').innerHTML = `<div class="article"><h1>Why can’t it come undone?</h1>
<p>A knot, to a mathematician, is a closed loop of rope in space. Two loops are the <i>same knot</i> if you can wiggle one into the other without cutting. Drawn flat, a knot is a diagram of crossings, and Kurt Reidemeister proved in 1927 that only three kinds of local change are ever needed to go between diagrams of the same knot.</p>
<ul><li><b>I</b> — twist or untwist a little loop (adds or removes one crossing).</li><li><b>II</b> — slide one strand over (or under) another, adding or removing two crossings.</li><li><b>III</b> — slide a strand across a crossing, with the number of crossings unchanged.</li></ul>
<p>Everything you do in this game is built from those. The rope will not let you pass it through itself, because that would be cutting.</p>
<h1>Telling knots apart</h1>
<p>To prove two diagrams are <i>different</i> knots you need an <b>invariant</b>: a number or polynomial that no Reidemeister move can change. This game computes three.</p>
<p><b>Three-colouring.</b> Colour each arc (from one undercrossing to the next) red, green or blue so that at every crossing the three arcs are either all the same or all different, and use at least two colours. Reidemeister moves never change whether that is possible. The unknot can’t be coloured. The trefoil can:</p>
<canvas data-id="3_1"></canvas>
<p><b>Determinant.</b> Count the colourings more cleverly, or equivalently |V(−1)|. The unknot has determinant 1; the trefoil 3; the figure-eight 5. A knot is three-colourable exactly when 3 divides the determinant.</p>
<p><b>Jones polynomial.</b> Vaughan Jones found it in 1984, to the surprise of the field. Replace each crossing in all possible ways by two smoothings, count the loops you get, weight each by a power of A, sum, and correct by the writhe. The trefoil and its mirror give different polynomials, so the Jones polynomial can tell left from right. Nobody knows whether any non-trivial knot has Jones polynomial 1.</p>
<canvas data-id="4_1"></canvas>
<p>The figure-eight is not three-colourable and its determinant 5 looks harmless, but its Jones polynomial is not 1, so it can never be untied.</p>
<h1>Passing the rope through itself</h1>
<p>One thing in this game <i>does</i> break the rule: <b>Swap crossing</b> in the Tie and Sandbox tabs. Changing a single crossing is the one move that can turn a knot into another knot, which is exactly what tying one is. The fewest swaps that turn a knot into the unknot is its <b>unknotting number</b>: 1 for the trefoil and figure-eight, 2 for the cinquefoil, and no known quick formula in general.</p>
<p class="small">Everything on this page is computed from the rope you drag, not looked up. The knot atlas identifies a knot by matching its Jones polynomial against the knots up to seven crossings it knows; a match is strong evidence, not proof.</p></div>`;
    requestAnimationFrame(drawSide);
  }

  // ---------- tabs
  function setTab(t) {
    tab = t; mode = 'slide'; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    const M = $('main'); M.className = (t === 'atlas' || t === 'learn') ? 'wide' : (t === 'sandbox' || TABS[t]) ? '' : '';
    // restore stage structure
    const pg = $('#page'); pg.style.display = (t === 'atlas' || t === 'learn') ? 'block' : 'none';
    if (t === 'atlas') { atlas(); $('#left').innerHTML = ''; resize(); return; }
    if (t === 'learn') { learn(); $('#left').innerHTML = ''; resize(); return; }
    $('#modes').style.display = ''; $('#mflip').style.display = (t === 'tie' || t === 'sandbox') ? '' : 'none'; setMode('slide');
    lvl = null;
    if (t === 'sandbox') { sandboxLoad(true); renderLeft(); }
    else { const L = list(), first = L.find(l => !stars(l.id)) || L[0]; openLevel(first); }
    resize();
  }
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { try { sessionStorage.setItem('knottab', b.dataset.t); } catch (e) { } setTab(b.dataset.t); });

  // title
  (function () {
    const c = $('#tcv'), x = c.getContext('2d'); const S0 = K.state(K.catalogRope('5_2', N));
    x.fillStyle = '#0f1822'; x.fillRect(0, 0, c.width, c.height); paint(x, c.width, c.height, S0, { span: 1.9, minw: 10 });
  })();
  $('#go').onclick = () => { $('#title').classList.add('gone'); A(); };
  let t0 = null; try { t0 = sessionStorage.getItem('knottab'); } catch (e) { }
  const qs = new URLSearchParams(location.search);
  if (qs.get('skip') || t0) $('#title').classList.add('gone');
  resize(); setTab(qs.get('tab') || t0 || 'untie');
  window.__knot = { load: (c, len) => { loadState(c.map(p => ({ x: p.x, y: p.y, z: p.z })), K.params(c.length, len)); }, K, get S() { return S; }, get st() { return st; }, openLevel, setTab, refresh, tab: () => tab, lvl: () => lvl, prm, verdict, sandboxLoad, get moves() { return moves; } };
})();
