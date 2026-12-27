/* node calc.test.js — la solution du Kestrel, rejouée dans la formule du jeu, doit tomber sur la cible. */
const assert = require('assert');
const { flight, solveShot, atmos, gustWind } = require('./calc.js');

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

// Rafales : entre le vent moyen et la rafale, sans à-coup, les mêmes pour tous ; sans rafale, le vent moyen
const t0 = 1766800000000, vent = []; for (let i = 0; i < 36000; i++) vent.push(gustWind(5, 12, t0 + i * 100));
assert(vent.every(x => x >= 5 && x <= 12) && Math.max(...vent) > 11.5, 'bornes');
assert(vent.every((x, i) => !i || Math.abs(x - vent[i - 1]) < 0.6), 'sans à-coup');
const calme = vent.filter(x => x === 5).length / vent.length; assert(calme > 0.4 && calme < 0.7, 'accalmies ' + calme);
assert.strictEqual(gustWind(5, 12, t0 + 4321), gustWind(5, 12, t0 + 4321));
[undefined, 0, 3, 5, NaN].forEach(g => assert.strictEqual(gustWind(5, g, t0 + 4000), 5));

console.log('OK —', n, 'solutions de tir vérifiées');
