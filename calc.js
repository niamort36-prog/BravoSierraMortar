/* ════════════════════════════════════════════════════════════
   B.S.M. — Calculs partagés : balistique du jeu et météo
   Le tir (app.js) et le Kestrel (kestrel.js) utilisent la même
   formule : le calculateur ne peut pas diverger de la simulation.
   Test : node calc.test.js
   ════════════════════════════════════════════════════════════ */

const BSM_G = 9.81;

/**
 * @param {number} deltaAlt - Altitude cible - Altitude mortier (en mètres).
 *                            Positif = cible plus haute, Négatif = cible plus basse.
 */
function flight(v0, elDeg, shellW, windS, tempC, weatherOn, deltaAlt = 0) {
    const rad = elDeg * Math.PI / 180;
    const tf = weatherOn ? 1 + (tempC - 15) * 0.001 : 1;
    const vx = v0 * Math.cos(rad);
    const vy = v0 * Math.sin(rad);
    const hMax = (vy * vy) / (2 * BSM_G);

    // Discriminant pour savoir si le projectile atteint l'altitude deltaAlt
    const disc = vy * vy - 2 * BSM_G * deltaAlt;
    if (disc < 0) {
        return { dist: 0, time: 0, hMax: hMax, drift: 0 };
    }

    // Temps de vol jusqu'à l'impact à deltaAlt (branche descendante : signe +)
    const time = (vy + Math.sqrt(disc)) / BSM_G;

    return {
        dist: vx * time * tf,
        time: time,
        hMax: hMax,
        drift: weatherOn ? windS * time * (3 / (shellW || 3)) : 0
    };
}

/**
 * Solution de tir en angle haut : hausse et azimut qui amènent
 * l'impact (portée + dérive du vent) sur la cible. null = hors de portée.
 * @param {number} deltaAlt - Altitude cible - Altitude mortier (en mètres).
 */
function solveShot(v0, shellW, range, dofDeg, windS, windFromDeg, tempC, weatherOn, deltaAlt = 0) {
    if (!(v0 > 0) || !(range > 0)) return null;
    const rd = Math.PI / 180;
    const tx = range * Math.sin(dofDeg * rd), ty = range * Math.cos(dofDeg * rd);
    const dx = Math.sin((windFromDeg + 180) * rd), dy = Math.cos((windFromDeg + 180) * rd);
    const tf = weatherOn ? 1 + (tempC - 15) * 0.001 : 1;
    const v2 = v0 * v0;
    const v4 = v2 * v2;

    let el = 90, ax = tx, ay = ty;
    for (let i = 0; i < 60; i++) {
        // Portée horizontale effective (divisée par tf pour rester cohérent avec flight)
        const rEff = Math.hypot(ax, ay) / tf;
        const disc = v4 - BSM_G * (BSM_G * rEff * rEff + 2 * deltaAlt * v2);
        if (disc < 0) return null; // Hors de portée

        // Angle haut (+)
        const tanEl = (v2 + Math.sqrt(disc)) / (BSM_G * rEff);
        el = Math.atan(tanEl) / rd;

        const drift = flight(v0, el, shellW, windS, tempC, weatherOn, deltaAlt).drift;
        ax = (ax + tx - drift * dx) / 2;   // amorti : converge aussi près de la portée maxi
        ay = (ay + ty - drift * dy) / 2;
    }

    const f = flight(v0, el, shellW, windS, tempC, weatherOn, deltaAlt);
    const az = (Math.atan2(ax, ay) / rd + 360) % 360;
    return { el: el, az: az, corr: ((az - dofDeg + 540) % 360) - 180, time: f.time, drift: f.drift };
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

if (typeof module !== 'undefined') module.exports = { flight, solveShot, atmos };
