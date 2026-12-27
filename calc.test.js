/* node calc.test.js — la solution du Kestrel, rejouée dans la formule du jeu, doit tomber sur la cible. */
const assert = require('assert');
const { flight, solveShot, atmos, liveWind } = require('./calc.js');

const v = a => [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)];
let n = 0;
for (const [v0, w] of [[250, 4.2], [320, 3.8]])
for (const range of [300, 800, 2500, 5000, 6000])
for (const dof of [0, 135, 290])
for (const [ws, wd] of [[0, 0], [5, 45], [12, 270]]) {
    const s = solveShot(v0, w, range, dof, ws, wd, 25, true);
    assert(s, `pas de solution v0=${v0} range=${range}`);
    const f = flight(v0, s.el, w, ws, 25, true), a = v(s.az), d = v(wd + 180), t = v(dof);
    const miss = Math.hypot(f.dist * a[0] + f.drift * d[0] - range * t[0], f.dist * a[1] + f.drift * d[1] - range * t[1]);
    assert(miss < 2, `écart ${miss.toFixed(1)} m (v0=${v0} range=${range} dof=${dof} vent=${ws}/${wd})`);
    n++;
}
assert.strictEqual(solveShot(100, 4, 5000, 0, 0, 0, 15, true), null, 'hors de portée');

const a = atmos(15, 0, 1013.25, 5, 90, 0, 0, 1013.25);
assert(Math.abs(a.densAlt) < 40 && Math.abs(a.alt) < 1, 'atmosphère standard');
assert(Math.abs(a.cross - 5) < 1e-9 && Math.abs(a.head) < 1e-9, 'vent de travers');
assert(Math.abs(atmos(20, 50, 1013, 0, 0, 0, 0, 1013).dew - 9.3) < 0.2, 'point de rosée');

// Vent vivant : borné, sans à-coup d'un relevé du Kestrel au suivant, juste en moyenne, le même pour tous
const t0 = 1766800000000, ecart = (a, b) => Math.abs((a - b + 540) % 360 - 180);
for (const [s, g, d] of [[5, 12, 90], [2, 5, 355], [9, 9, 180], [3, 0, 10], [0, 4, 0]]) {
    const w = []; for (let i = 0; i < 7200; i++) w.push(liveWind(s, g, d, t0 + i * 1000));
    const v = w.map(x => x.s), moy = v.reduce((a, b) => a + b) / v.length, top = Math.max(g, s * 1.25);
    assert(v.every(x => x >= s * 0.75 - 1e-9 && x <= top + 1e-9), 'bornes ' + s + '/' + g);
    assert(moy > s * 0.97 && moy < s + 0.25 * Math.max(0, g - s) + 0.05, 'moyenne ' + moy);
    if (g > s) assert(Math.max(...v) > s + (g - s) * 0.9, 'la rafale annoncée est approchée en 2 h');
    assert(v.every((x, i) => !i || Math.abs(x - v[i - 1]) < 0.75 * Math.max(g - s, 0) + 0.15 * s + 0.01), 'sans à-coup');
    assert(w.every((x, i) => x.d >= 0 && x.d < 360 && ecart(x.d, d) <= 25.1 && (!i || ecart(x.d, w[i - 1].d) < 5)), 'direction');
    assert(new Set(v.slice(0, 60).map(x => x.toFixed(1))).size > (s ? 5 : 3), 'il bouge vraiment');
}
assert.deepStrictEqual(liveWind(5, 12, 90, t0 + 4321), liveWind(5, 12, 90, t0 + 4321));
[undefined, NaN, 'x'].forEach(g => assert(liveWind(5, g, undefined, t0).s <= 6.25));

console.log('OK —', n, 'solutions de tir vérifiées');
