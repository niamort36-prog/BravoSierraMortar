/* ════════════════════════════════════════════════════════════
   B.S.M. — Calculs partagés : balistique du jeu et météo
   Le tir (app.js) et le Kestrel (kestrel.js) utilisent la même
   formule : le calculateur ne peut pas diverger de la simulation.
   Test : node calc.test.js
   ════════════════════════════════════════════════════════════ */

const BSM_G = 9.81;

function flight(v0, elDeg, shellW, windS, tempC, weatherOn) {
    const rad = elDeg * Math.PI / 180;
    const tf = weatherOn ? 1 + (tempC - 15) * 0.001 : 1;
    const time = 2 * v0 * Math.sin(rad) / BSM_G;
    return {
        dist: v0 * v0 * Math.sin(2 * rad) / BSM_G * tf,
        time: time,
        hMax: Math.pow(v0 * Math.sin(rad), 2) / (2 * BSM_G),
        drift: weatherOn ? windS * time * (3 / (shellW || 3)) : 0
    };
}

/* Solution de tir en angle haut (45–90°) : hausse et azimut qui amènent
   l'impact (portée + dérive du vent) sur la cible. null = hors de portée. */
function solveShot(v0, shellW, range, dofDeg, windS, windFromDeg, tempC, weatherOn) {
    if (!(v0 > 0) || !(range > 0)) return null;
    const rd = Math.PI / 180;
    const tx = range * Math.sin(dofDeg * rd), ty = range * Math.cos(dofDeg * rd);
    const dx = Math.sin((windFromDeg + 180) * rd), dy = Math.cos((windFromDeg + 180) * rd);
    const tf = weatherOn ? 1 + (tempC - 15) * 0.001 : 1;
    let el = 90, ax = tx, ay = ty;
    for (let i = 0; i < 60; i++) {
        const s = Math.hypot(ax, ay) * BSM_G / (v0 * v0 * tf);
        if (s > 1) return null;
        el = 90 - Math.asin(s) / (2 * rd);
        const drift = flight(v0, el, shellW, windS, tempC, weatherOn).drift;
        ax = (ax + tx - drift * dx) / 2;   // amorti : converge aussi près de la portée maxi
        ay = (ay + ty - drift * dy) / 2;
    }
    const f = flight(v0, el, shellW, windS, tempC, weatherOn);
    const az = (Math.atan2(ax, ay) / rd + 360) % 360;
    return { el: el, az: az, corr: ((az - dofDeg + 540) % 360) - 180, time: f.time, drift: f.drift };
}

/* Vent vivant, à un instant (ms, heure du serveur) : autour du vent moyen, de petites variations de force et de direction, plus
   des rafales irrégulières. Tout ne dépend que de l'heure : tous les appareils ont le même vent. */
function liveWind(windS, gust, windD, ms) {
    const s = Math.max(0, +windS || 0), g = Math.max(s, +gust || 0), t = ms / 1000 % 1e7;
    const rnd = (n, k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const sway = (sec, k) => {   // ondulation douce entre -1 et 1, un nouveau cap toutes les sec secondes
        const n = Math.floor(t / sec), f = t / sec - n, u = f * f * (3 - 2 * f);
        return 2 * (rnd(n, k) * (1 - u) + rnd(n + 1, k) * u) - 1;
    };
    // Par tranche de 20 s, une rafale de 6 à 12 s qui monte vite et retombe doucement, de 30 % à toute la rafale annoncée
    const n = Math.floor(t / 20), x = (t / 20 - n - 0.4 * rnd(n, 1)) / (0.3 + 0.3 * rnd(n, 2)), up = Math.max(0, x < 0.35 ? x / 0.35 : (1 - x) / 0.65);
    const burst = (0.3 + 0.7 * rnd(n, 3)) * up * up * (3 - 2 * up);
    const turn = Math.min(2.5, Math.max(0.7, 6 / (s || 1)));   // un vent faible tourne davantage
    return {
        s: Math.min(Math.max(g, s * 1.25), s * (1 + 0.11 * sway(17, 4) + 0.09 * sway(5, 5) + 0.05 * sway(2, 8)) + (g - s) * burst),
        d: ((+windD || 0) + turn * (7 * sway(29, 6) + 3 * sway(7, 7)) + 360) % 360
    };
}

/* Grandeurs dérivées d'un relevé : température °C, humidité %, pression station hPa, vent m/s. */
function atmos(t, rh, p, ws, wd, heading, refAlt, refBaro) {
    const rd = Math.PI / 180;
    const rel = (wd - heading) * rd;
    const h = Math.max(1, Math.min(100, rh));
    const gam = Math.log(h / 100) + 17.62 * t / (243.12 + t);
    const kmh = ws * 3.6;
    const chill = (t <= 10 && kmh > 4.8)
        ? 13.12 + 0.6215 * t - 11.37 * Math.pow(kmh, 0.16) + 0.3965 * t * Math.pow(kmh, 0.16) : t;
    const f = t * 9 / 5 + 32;
    let hi = 0.5 * (f + 61 + (f - 68) * 1.2 + h * 0.094);
    if ((hi + f) / 2 >= 80) {
        hi = -42.379 + 2.04901523 * f + 10.14333127 * h - 0.22475541 * f * h - 0.00683783 * f * f
            - 0.05481717 * h * h + 0.00122874 * f * f * h + 0.00085282 * f * h * h - 0.00000199 * f * f * h * h;
    }
    const e = h / 100 * 6.112 * Math.exp(17.62 * t / (243.12 + t));
    const rho = (p - e) * 100 / (287.058 * (t + 273.15)) + e * 100 / (461.495 * (t + 273.15));
    return {
        cross: ws * Math.sin(rel),          // > 0 : vent venant de la droite
        head: ws * Math.cos(rel),           // > 0 : vent de face
        chill: chill,
        heat: (hi - 32) * 5 / 9,
        dew: 243.12 * gam / (17.62 - gam),
        wet: t * Math.atan(0.151977 * Math.sqrt(h + 8.313659)) + Math.atan(t + h) - Math.atan(h - 1.676331)
            + 0.00391838 * Math.pow(h, 1.5) * Math.atan(0.023101 * h) - 4.686035,
        baro: p / Math.pow(1 - refAlt / 44330.77, 5.25588),
        alt: 44330.77 * (1 - Math.pow(p / refBaro, 0.190263)),
        densAlt: 44330.77 * (1 - Math.pow(rho / 1.225, 0.234969))
    };
}

if (typeof module !== 'undefined') module.exports = { flight, solveShot, atmos, liveWind };
