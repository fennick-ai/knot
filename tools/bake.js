// node tools/bake.js  -> writes baked.js with start ropes for every level (random smooth curves; descending heights = unknot)
global.window = global;
const fs = require('fs'), path = require('path');
require('../levels.js'); const K = require('../core.js'); const L = window.LEVELS;
const out = {}, r6 = v => Math.round(v * 1e6) / 1e6;
const wantId = (tab, l) => tab === 'untie' ? '0_1' : l.knot;
function search(tab, l) {
  const want = wantId(tab, l), knotted = want !== '0_1';
  const t0 = Date.now();
  for (let tries = 0; tries < 400000 && Date.now() - t0 < 60000; tries++) {
    const seed = l.seed * 100003 + tries;
    const modes = [3, 4, 5, 6][tries % 4], decay = [1, 0.7, 0.5][Math.floor(tries / 4) % 3];
    const c = K.fourier(seed, 96, modes, knotted, decay);
    const S = K.state(c), n = S.info.cr.length;
    if (n < l.lo || n > l.hi || K.aspect(c) < 0.6) continue;
    const st = K.stats(S);
    if (!st.id || !st.id.e || st.id.e.id !== want) continue;
    // a knot must not be trivially minimal
    return { S, st, tries };
  }
  return null;
}
for (const tab of ['untie', 'simplify', 'mystery']) for (const l of L[tab]) {
  let r = search(tab, l), how = 'fourier';
  if (!r) {
    how = 'scramble';
    const base = tab === 'untie' ? K.circle(64, 0.55, K.rng(l.seed)) : K.catalogRope(l.knot, 64);
    const S = K.scramble(base, l.seed, l.lo, l.hi, 1500); r = { S, st: K.stats(S) };
    if (!r.st.id || !r.st.id.e || r.st.id.e.id !== wantId(tab, l)) throw new Error('knot type changed in ' + l.id);
  }
  const { S, st } = r;
  out[l.id] = { c: S.ctrl.map(p => [r6(p.x), r6(p.y), r6(p.z)]), len: S.prm.L0 * S.ctrl.length, n: st.n };
  console.log(l.id, st.n, 'crossings via', how, r.tries || '');
}
fs.writeFileSync(path.join(__dirname, '..', 'baked.js'), 'window.BAKED=' + JSON.stringify(out) + ';\n');
