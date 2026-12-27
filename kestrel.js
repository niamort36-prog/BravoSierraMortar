/* ════════════════════════════════════════════════════════════
   B.S.M. — Matériel · Kestrel 5700 Elite (réplique jouable)
   Boutons et menus d'après le manuel du 5700. Les mesures viennent
   de la météo de la partie, la solution de tir de calc.js.
   Utilise les globales d'app.js : wData, windNow, gustMax, mortars, shells, teams, map.
   ════════════════════════════════════════════════════════════ */

const Kestrel = (function () {
    'use strict';

    const STORE = 'bsm-kestrel';
    const LOG_MAX = 200;
    const KEEP = 100;   // px du boîtier toujours à l'écran : on le range dans un coin sans le perdre
    const RATES = [2, 5, 10, 20, 30, 60, 300, 600, 1200, 1800, 3600];
    const MODE_NAME = { weather: 'Weather', ballistics: 'Ballistics', easy: 'Easy' };

    const MEAS = [
        { id: 'dir', name: 'Direction', kind: 'deg', ico: 'compass' },
        { id: 'wind', name: 'Wind Spd', kind: 'speed', ico: 'wind' },
        { id: 'cross', name: 'Crosswnd', kind: 'speed', ico: 'wind' },
        { id: 'head', name: 'Headwnd', kind: 'speed', ico: 'wind' },
        { id: 'temp', name: 'Temp', kind: 'temp', ico: 'thermo' },
        { id: 'chill', name: 'Chill', kind: 'temp', ico: 'thermo' },
        { id: 'rh', name: 'Humidity', kind: 'pct', ico: 'drop' },
        { id: 'heat', name: 'Heat Index', kind: 'temp', ico: 'thermo' },
        { id: 'dew', name: 'Dew Point', kind: 'temp', ico: 'drop' },
        { id: 'wet', name: 'Wet Bulb', kind: 'temp', ico: 'drop' },
        { id: 'baro', name: 'Baro', kind: 'press', ico: 'gauge' },
        { id: 'alt', name: 'Altitude', kind: 'alt', ico: 'mount' },
        { id: 'station', name: 'Station', kind: 'press', ico: 'gauge' },
        { id: 'da', name: 'Dens Alt', kind: 'alt', ico: 'mount' }
    ];

    const UNITS = {
        speed: { 'm/s': v => v, 'km/h': v => v * 3.6, 'mph': v => v * 2.236936, 'kt': v => v * 1.943844, 'fps': v => v * 3.28084, 'Bft': v => Math.pow(v / 0.836, 2 / 3) },
        temp: { '°C': v => v, '°F': v => v * 9 / 5 + 32 },
        press: { 'hPa': v => v, 'inHg': v => v * 0.02953, 'mmHg': v => v * 0.750062, 'psi': v => v * 0.0145038 },
        alt: { 'm': v => v, 'ft': v => v * 3.28084 },
        dist: { 'm': v => v, 'yd': v => v * 1.093613 },
        pct: { '%': v => v },
        deg: { '°': v => v }
    };
    const METRIC = { speed: 'm/s', temp: '°C', press: 'hPa', alt: 'm', dist: 'm', pct: '%', deg: '°' };
    const IMPERIAL = { speed: 'mph', temp: '°F', press: 'inHg', alt: 'ft', dist: 'yd', pct: '%', deg: '°' };
    const DECIMALS = { 'm/s': 1, 'km/h': 1, 'mph': 1, 'kt': 1, 'fps': 0, 'Bft': 0, '°C': 1, '°F': 1, 'hPa': 1, 'inHg': 2, 'mmHg': 1, 'psi': 2, 'm': 0, 'ft': 0, 'yd': 0, '%': 1, '°': 0 };

    const FR = {
        'Weather': 'Météo', 'Ballistics': 'Balistique', 'Easy': 'Facile', 'Options': 'Options', 'Data Port': 'Port data',
        'Memory Options': 'Mémoire', 'Memory': 'Mémoire', 'Graph Scale': 'Échelle', 'Display': 'Écran', 'System': 'Système', 'About': 'À propos',
        'Auto Shtdwn': 'Arrêt auto', 'Contrast': 'Contraste', 'Backlight': 'Rétroécl.', 'White': 'Blanc', 'Red': 'Rouge',
        'Time & Date': 'Heure/Date', 'Compass Cal': 'Cal. boussole', 'Measurements': 'Mesures', 'Units': 'Unités', 'Lang': 'Langue',
        'Batt': 'Pile', 'Humidity Cal': 'Cal. humidité', 'Factory Restore': 'Réinit. usine',
        'Wind Spd': 'Vent', 'Crosswnd': 'Vent travers', 'Headwnd': 'Vent face', 'Chill': 'Refroid.', 'Humidity': 'Humidité',
        'Heat Index': 'Ind. chaleur', 'Dew Point': 'Pt de rosée', 'Wet Bulb': 'Th. mouillé', 'Dens Alt': 'Alt. densité',
        'Target': 'Cible', 'Tgt': 'Cible', 'Tgt...': 'Cible...', 'Wind': 'Vent', 'Gun': 'Pièce', 'Environment': 'Environnement',
        'Manage Guns': 'Gérer pièces', 'Range': 'Portée', 'Elv': 'Hausse', 'Wnd1': 'Dérive 1', 'Wnd2': 'Dérive 2', 'Lead': 'Avance',
        'TOF': 'Temps de vol', 'Tgt Range': 'Portée', 'Wind Dir': 'Dir. vent', 'Start': 'Démarrer', 'Go': 'OK',
        'exit': 'sortir', 'select': 'choisir', 'adjust': 'régler', 'settings': 'réglages', 'start': 'démarrer', 'clear': 'effacer',
        'data': 'données', 'Avg': 'Moy', 'Out of range': 'Hors portée', 'Data stored': 'Relevé stocké',
        'Wind capture ON': 'Capture vent ON', 'Wind capture OFF': 'Capture vent OFF', 'Log cleared': 'Journal effacé',
        'Units applied': 'Unités appliquées', 'Restored': 'Réinitialisé', 'Cal complete': 'Calibré', 'Captured': 'Capturé',
        'Heading': 'Cap', 'Stop': 'Arrêter', 'Set North': 'Nord ici', 'Adjust': 'Correction', 'No compass': 'Pas de boussole', 'Start first': 'Démarrez d’abord',
        'Point back of unit': 'Dos de l’appareil', 'into the wind': 'face au vent',
        'Start Capture': 'Démarrer', 'End Capture': 'Terminer', 'Tap target': 'Touchez la cible', 'on the map': 'sur la carte',
        'Place your mortar': 'Placez d’abord', 'on the map first': 'le mortier', 'No data': 'Aucune donnée',
        'Press red key': 'Touche rouge', 'Clear log?': 'Effacer ?', 'Factory restore?': 'Réinitialiser ?', 'Delete gun?': 'Supprimer ?',
        'yes': 'oui', 'no': 'non', 'Delete Gun': 'Supprimer', 'New Gun': 'Nouvelle pièce', 'Sim Weather': 'Météo simu',
        'Stored': 'Relevés', 'Status': 'État', 'Apply': 'Appliquer', 'Time': 'Heure', 'Hour': 'Heures', 'Minute': 'Minutes',
        'Day': 'Jour', 'Month': 'Mois', 'Year': 'Année', 'Level': 'Niveau', 'Legal': 'Mentions', 'Live': 'Direct', 'Lock': 'Fixe',
        'Available': 'Disponible', 'Searching': 'Recherche', 'Hold 2s: off': 'Maintenir 2 s', 'Memory full': 'Mémoire pleine',
        'North': 'Nord', 'True': 'Vrai', 'Calibration kit': 'Kit de calibration', 'required': 'requis',
        'Set target range': 'Distance de la cible', 'Set direction of fire': 'Azimut de la cible',
        'Wind from (clock)': 'Origine du vent (h)', 'Average wind speed': 'Vitesse moyenne', 'Choose your mortar': 'Choisir le mortier'
    };

    const DEFAULTS = {
        mode: 'ballistics', lang: 'en', backlight: 'White', contrast: 7, shutdown: 0,
        bt: false, conct: 'PC/Mobile', dataPort: false,
        autoStore: false, rate: 10, overwrite: true, graphZero: false,
        hour12: false, clockOffset: 0, battery: 'Lithium',
        system: 'Metric', units: {}, off: {},
        eunit: '°', wunit: '°',
        targets: [0, 1, 2, 3, 4].map(() => ({ tr: 500, dof: 0, ts: 0, td: 'R' })), tgt: 0,
        refAlt: 0, refBaro: 1013.25,
        guns: [], gun: 0, shell: 0, log: [], north: 0
    };

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const p2 = n => String(n).padStart(2, '0');
    const pad3 = n => String(Math.round(n) % 360).padStart(3, '0');
    const cycle = (list, v, d) => list[(list.indexOf(v) + d + list.length) % list.length];
    const newHome = () => ({ id: 'home', cur: 0, top: 0 });

    let cfg = load();
    let svg = null, lcd = null, sr = null, spin = null, drag = null;
    let on = false, splashUntil = 0;   // éteint à la première ouverture
    let lightOn = false, lightAt = 0, lastLightPress = 0, lastAct = Date.now();
    let live = null, windStamp = null;
    let wind = null, env = { lock: false }, capture = null;   // capture : mesure continue du vent, ou null
    let stack = [newHome()], meas = 0, page = 0;
    let mma = {}, flashMsg = null, flashTimer = null, lastStore = 0, pick = null;
    let holdTimer = null, repeatTimer = null, battLevel = '100%';
    const sensor = { on: false, raw: null, ask: false, drawn: 0 };   // boussole du téléphone

    function load() {
        const d = JSON.parse(JSON.stringify(DEFAULTS));
        try { return Object.assign(d, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { return d; }
    }
    function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }

    /* ─────────── Données de la partie ─────────── */

    const tr = s => (cfg.lang === 'fr' && FR[s]) || s;
    const now = () => new Date(Date.now() + cfg.clockOffset);
    const weatherOn = () => document.getElementById('enable-weather').checked;
    const gunList = () => mortars.map(m => ({ name: m.name, v0: +m.v0, cal: m.cal, game: true })).concat(cfg.guns);
    const gunIndex = () => clamp(cfg.gun, 0, gunList().length - 1);
    const gun = () => gunList()[gunIndex()];
    const gunShells = () => shells.filter(s => shellFits(s, gun()));
    const shell = () => {
        const s = shells[clamp(cfg.shell, 0, shells.length - 1)], ok = gunShells();
        return ok.includes(s) ? s : ok[0] || s;
    };
    const bulletWeight = () => gun().game ? +shell().w : gun().w;
    const target = () => cfg.targets[cfg.tgt];
    const top = () => stack[stack.length - 1];
    const myTeam = () => {
        const r = myIdentity && myIdentity.role;
        if (r === 'blue' || r === 'red') return r;
        return (teams.blue.pos || !teams.red.pos) ? 'blue' : 'red';
    };

    const kindOf = id => id === 'range' ? 'dist' : MEAS.find(m => m.id === id).kind;
    const unitOf = id => cfg.units[id] || (cfg.system === 'Imperial' ? IMPERIAL : METRIC)[kindOf(id)];
    const conv = (id, v) => UNITS[kindOf(id)][unitOf(id)](v);
    const fmt = (id, v) => conv(id, v).toFixed(DECIMALS[unitOf(id)]);
    const enabled = () => MEAS.filter(m => !cfg.off[m.id]);

    /* Capteurs : exactement la météo renseignée dans la partie, rafale en cours comprise. Quand elle change, les saisies
       vent du calculateur la suivent ; une saisie manuelle tient jusqu'au changement suivant. */
    function sense() {
        const w = windNow();
        live = {
            ws: w.s, wd: w.d, t: +wData.t,
            rh: wData.h != null ? +wData.h : 50, p: wData.p != null ? +wData.p : 1013.25
        };
        if (sensor.raw != null) live.hd = heading();
        // WS1 = vent moyen, WS2 = rafales ; une rafale qui passe n'efface pas une saisie
        const stamp = wData.s + '|' + gustMax() + '|' + wData.d;
        if (stamp !== windStamp) { windStamp = stamp; wind = { wd: live.wd, ws1: +wData.s, ws2: gustMax() }; if (capture) capture = gauge(); }
        turn();
    }
    /* 0,15 tour/s par m/s ; au-delà de 3,5 tours/s l'hélice semblerait tourner à l'envers à 60 images/s */
    function turn() {
        const turns = Math.min(3.5, windNow().s * 0.15);
        if (spin && spin.playbackRate !== turns) spin.playbackRate = turns;
    }
    const envNow = () => env.lock ? env : live;

    /* ─────────── Boussole ─────────── */
    /* Le GPS ne donne une direction qu'en marchant : on lit la boussole, téléphone à plat, haut vers l'avant.
       Elle ne sert qu'aux mesures du mode Météo (cap, vent de travers, vent de face). */
    const EVENTS = ['deviceorientationabsolute', 'deviceorientation'];
    const heading = () => (sensor.raw + cfg.north) % 360;
    const aimed = r => r.hd != null ? r.hd : target().dof;   // cap de l'appareil, sinon direction de la cible

    function orient(e) {
        const raw = e.webkitCompassHeading != null ? e.webkitCompassHeading        // iPhone
            : e.absolute && e.alpha != null ? 360 - e.alpha : null;                // Android : alpha tourne à l'envers
        if (raw == null) return;
        const turned = (window.screen && window.screen.orientation && window.screen.orientation.angle) || window.orientation || 0;
        sensor.raw = (raw + turned + 360) % 360;
        if (live) live.hd = heading();
        if (Date.now() - sensor.drawn > 200 && document.getElementById('kestrel-panel').classList.contains('open')) { sensor.drawn = Date.now(); render(); }
    }
    function compassStop() {
        EVENTS.forEach(n => window.removeEventListener(n, orient));
        sensor.on = false; sensor.raw = null;
        if (live) delete live.hd;
    }
    function compassStart() {
        const D = window.DeviceOrientationEvent;
        const none = () => { compassStop(); flash('No compass'); render(); };
        const listen = () => {
            sensor.on = true;
            EVENTS.forEach(n => window.addEventListener(n, orient));
            setTimeout(() => { if (sensor.on && sensor.raw == null) none(); }, 2000);   // PC : aucun capteur ne répond
            render();
        };
        if (!D) return none();
        if (!D.requestPermission) return listen();
        D.requestPermission().then(r => r === 'granted' ? listen() : none(), none);   // iPhone
    }
    /* L'iPhone n'accorde la boussole que sur un « clic » : la demande attend la fin de l'appui. */
    function askCompass() { if (sensor.ask) { sensor.ask = false; compassStart(); } }

    function value(id, r) {
        const a = atmos(r.t, r.rh, r.p, r.ws, r.wd, aimed(r), cfg.refAlt, cfg.refBaro);
        return { dir: r.hd != null ? r.hd : r.wd, wind: r.ws, cross: Math.abs(a.cross), head: a.head, temp: r.t, chill: a.chill, rh: r.rh,
            heat: a.heat, dew: a.dew, wet: a.wet, baro: a.baro, alt: a.alt, station: r.p, da: a.densAlt }[id];
    }

    function solve(ws, range) {
        const t = target();
        return solveShot(gun().v0, bulletWeight(), range || t.tr, t.dof, ws, wind.wd, envNow().t, weatherOn());
    }
    const angle = (deg, unit, dec) => (unit === 'mil' ? deg * Math.PI * 1000 / 180 : deg).toFixed(dec);
    const elevation = s => angle(s.el, cfg.eunit, cfg.eunit === 'mil' ? 1 : 2) + (cfg.eunit === 'mil' ? '' : '°');
    function clock(wd, dof) {
        const half = Math.round(((wd - dof + 360) % 360) / 15) % 24;
        return (Math.floor(half / 2) || 12) + ':' + (half % 2 ? '30' : '00');
    }

    /* ─────────── Actions ─────────── */

    const push = (id, extra) => stack.push(Object.assign({ id: id, cur: 0, top: 0 }, extra));
    const pop = () => { if (stack.length > 1) stack.pop(); };
    const note = lines => push('note', { lines: lines });
    const ask = (msg, yes) => push('ask', { msg: msg, yes: yes });

    function flash(msg) {
        flashMsg = msg;
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => { flashMsg = null; render(); }, 1200);
    }

    function store() {
        if (cfg.log.length >= LOG_MAX) {
            if (!cfg.overwrite) return false;
            cfg.log.shift();
        }
        cfg.log.push(Object.assign({ at: now().getTime() }, live));
        return true;
    }

    /* Mesure du vent, un relevé par seconde : WS1 = moyenne, WS2 = plus forte rafale depuis le début, direction moyenne */
    const gauge = () => ({ sum: 0, n: 0, max: 0, x: 0, y: 0 });
    const feed = g => { g.sum += live.ws; g.n++; g.max = Math.max(g.max, live.ws); g.x += Math.sin(live.wd * Math.PI / 180); g.y += Math.cos(live.wd * Math.PI / 180); };
    const gauged = g => ({ wd: (Math.atan2(g.x, g.y) * 180 / Math.PI + 360) % 360, ws1: g.sum / g.n, ws2: g.max });
    function applyCapture() { feed(capture); wind = gauged(capture); }

    function adjWind(key, d, m) {
        if (key === 'wd') {
            const dof = target().dof;
            wind.wd = (dof + (Math.round(((wind.wd - dof + 360) % 360) / 15) + d) * 15 + 360) % 360;
            return;
        }
        wind[key] = clamp(+(wind[key] + d * 0.1 * (m || 1)).toFixed(1), 0, 60);
        if (key === 'ws1') wind.ws2 = Math.max(wind.ws2, wind.ws1); else wind.ws1 = Math.min(wind.ws1, wind.ws2);
    }

    function cycleMma(id) {
        if (!mma[id]) {
            const v = value(id, live);
            mma[id] = { run: true, ref: v, min: v, max: v, sum: v, n: 1 };
        } else if (mma[id].run) mma[id].run = false;
        else delete mma[id];
    }

    function bearing(a, b) {
        const r = Math.PI / 180;
        const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
        const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
        return (Math.atan2(y, x) / r + 360) % 360;
    }

    /* « Capture » de la direction de tir : on désigne la cible sur la carte (azimut + distance). */
    function mapPick() {
        const pos = teams[myTeam()].pos;
        if (!map || !pos) return note(['Place your mortar', 'on the map first']);
        cancelPick();
        push('pick');
        pick = e => {
            pick = null;
            target().tr = Math.max(10, Math.round(map.distance(pos, e.latlng)));
            target().dof = Math.round(bearing(pos, e.latlng)) % 360;
            if (top().id === 'pick') pop();
            save();
            openPanel('kestrel-panel');
            fit();
            flash('Captured');
            render();
        };
        map.once('click', pick);
        if (isMobile()) closePanel('kestrel-panel');
        toast('Kestrel : touchez la cible sur la carte');
    }
    function cancelPick() { if (pick && map) map.off('click', pick); pick = null; }

    /* ─────────── Menus ─────────── */

    const flag = (l, key) => ({ l: l, v: cfg[key] ? 'On' : 'Off', adj: () => { cfg[key] = !cfg[key]; } });
    const choice = (l, obj, key, list) => ({ l: l, v: String(obj[key]), adj: d => { obj[key] = cycle(list, obj[key], d); } });
    const num = (l, obj, key, min, max, step, shown) => ({ l: l, v: shown, adj: (d, m) => { obj[key] = clamp(+(obj[key] + d * step * (m || 1)).toFixed(3), min, max); } });
    const sub = (l, id, v, extra) => ({ l: l, sub: true, v: v || '', sel: () => push(id, extra) });
    const task = (l, fn) => ({ l: l, v: 'Go', sel: fn });
    const lock = (l, v) => ({ l: l, v: v, lock: true });
    const unitItem = (id, l) => ({ l: l, v: unitOf(id), adj: d => { cfg.units[id] = cycle(Object.keys(UNITS[kindOf(id)]), unitOf(id), d); } });

    const trItem = () => ({
        l: 'TR', v: fmt('range', target().tr) + unitOf('range'),
        adj: (d, m) => { target().tr = clamp(Math.round(target().tr) + d * (m || 1), 10, 20000); }
    });
    const dofItem = () => ({
        l: 'DoF', v: pad3(target().dof) + '°',
        adj: (d, m) => { const t = target(); t.dof = ((Math.round(t.dof) + d * (m || 1)) % 360 + 360) % 360; }
    });
    function windItem(name) {
        const key = name.toLowerCase();
        return {
            l: name, sub: true, lock: capture,
            v: key === 'wd' ? clock(wind.wd, target().dof) : fmt('wind', wind[key]) + ' ' + unitOf('wind'),
            sel: () => push('windsub', { w: name }),
            adj: capture ? null : (d, m) => adjWind(key, d, m)
        };
    }

    const TITLES = {
        options: 'Options', bt: 'Bluetooth', memory: 'Memory', display: 'Display', system: 'System', time: 'Time & Date',
        measures: 'Measurements', units: 'Units', batt: 'Batt', about: 'About', target: 'Target', dofsub: 'DoF',
        gun: 'Gun', env: 'Environment', card: 'Ballistics', guns: 'Manage Guns', compass: 'Compass Cal'
    };

    const MENUS = {
        homeB: () => {
            const t = target();
            return [
                { l: 'Tgt', sub: true, v: pad3(t.dof) + '° ' + fmt('range', t.tr) + unitOf('range'), adj: (d, m) => trItem().adj(d, m), sel: () => push('target') },
                { l: 'Wind', sub: true, mark: capture, v: clock(wind.wd, t.dof) + ' ' + fmt('wind', wind.ws1) + unitOf('wind'),
                    adj: capture ? null : (d, m) => adjWind('ws1', d, m), sel: () => push('target', { cur: 7 }) },
                sub('Gun', 'gun', gun().name),
                sub('Environment', 'env', env.lock ? 'Lock' : 'Live'),
                sub('Ballistics', 'card'),
                sub('Manage Guns', 'guns')
            ];
        },
        homeE: () => [
            Object.assign(trItem(), { l: 'Tgt Range', help: 'Set target range' }),
            Object.assign(dofItem(), { sub: true, sel: () => push('dofsub'), help: 'Set direction of fire' }),
            Object.assign(windItem('WD'), { l: 'Wind Dir', help: 'Wind from (clock)' }),
            Object.assign(windItem('WS1'), { l: 'Wind Spd', help: 'Average wind speed', mark: capture }),
            Object.assign(sub('Gun', 'gun', gun().name), { help: 'Choose your mortar' })
        ],
        options: () => [
            { l: 'Mode', v: MODE_NAME[cfg.mode], adj: d => { cfg.mode = cycle(['weather', 'ballistics', 'easy'], cfg.mode, d); stack[0] = newHome(); page = 0; } },
            sub('Bluetooth', 'bt'),
            flag('Data Port', 'dataPort'),
            sub('Memory Options', 'memory'),
            { l: 'Graph Scale', v: cfg.graphZero ? 'Zero' : 'Auto', adj: () => { cfg.graphZero = !cfg.graphZero; } },
            sub('Display', 'display'),
            sub('System', 'system'),
            sub('About', 'about')
        ],
        bt: () => [
            flag('Bluetooth', 'bt'),
            choice('Conct', cfg, 'conct', ['PC/Mobile', 'Device']),
            lock('Status', cfg.bt ? (cfg.conct === 'Device' ? 'Searching' : 'Available') : 'Off')
        ],
        memory: () => [
            task('Clear Log', () => ask('Clear log?', () => { cfg.log = []; flash('Log cleared'); })),
            flag('Auto Store', 'autoStore'),
            { l: 'Store Rate', v: cfg.rate < 60 ? cfg.rate + 's' : cfg.rate < 3600 ? cfg.rate / 60 + 'm' : '1h', adj: d => { cfg.rate = cycle(RATES, cfg.rate, d); } },
            flag('Overwrite', 'overwrite'),
            lock('Stored', cfg.log.length + '/' + LOG_MAX)
        ],
        display: () => [
            { l: 'Auto Shtdwn', v: cfg.shutdown ? cfg.shutdown + ' min' : 'Off', adj: d => { cfg.shutdown = cycle([0, 15, 30, 45, 60], cfg.shutdown, d); } },
            num('Contrast', cfg, 'contrast', 1, 9, 1, String(cfg.contrast)),
            choice('Backlight', cfg, 'backlight', ['White', 'Red'])
        ],
        system: () => [
            sub('Time & Date', 'time'),
            sub('Compass Cal', 'compass'),
            sub('Measurements', 'measures'),
            sub('Units', 'units'),
            { l: 'Lang', v: cfg.lang === 'fr' ? 'Français' : 'English', adj: () => { cfg.lang = cfg.lang === 'fr' ? 'en' : 'fr'; } },
            sub('Batt', 'batt'),
            task('Humidity Cal', () => note(['Humidity Cal', 'Calibration kit', 'required'])),
            task('Factory Restore', () => ask('Factory restore?', () => {
                try { localStorage.removeItem(STORE); } catch (e) {}
                cfg = load(); env = { lock: false }; capture = null; mma = {}; stack = [newHome()]; meas = 0; page = 0;
                flash('Restored');
            }))
        ],
        time: () => {
            const d = now();
            const shift = fn => k => { const x = now(); fn(x, k); cfg.clockOffset = x.getTime() - Date.now(); };
            return [
                lock('Time', timeText(d)),
                { l: 'Hour', v: p2(d.getHours()), adj: shift((x, k) => x.setHours(x.getHours() + k)) },
                { l: 'Minute', v: p2(d.getMinutes()), adj: shift((x, k) => x.setMinutes(x.getMinutes() + k)) },
                { l: 'Day', v: d.getDate(), adj: shift((x, k) => x.setDate(x.getDate() + k)) },
                { l: 'Month', v: d.getMonth() + 1, adj: shift((x, k) => x.setMonth(x.getMonth() + k)) },
                { l: 'Year', v: d.getFullYear(), adj: shift((x, k) => x.setFullYear(x.getFullYear() + k)) },
                { l: 'Format', v: cfg.hour12 ? '12h' : '24h', adj: () => { cfg.hour12 = !cfg.hour12; } }
            ];
        },
        measures: () => MEAS.map(m => ({
            l: m.name, v: cfg.off[m.id] ? 'Off' : 'On',
            adj: () => { cfg.off[m.id] = !cfg.off[m.id]; if (!enabled().length) cfg.off[m.id] = false; }
        })),
        units: e => {
            if (!e.global) e.global = cfg.system;
            return [
                choice('Global', e, 'global', ['Metric', 'Imperial']),
                task('Apply', () => { cfg.system = e.global; cfg.units = {}; flash('Units applied'); })
            ].concat(MEAS.filter(m => Object.keys(UNITS[m.kind]).length > 1).map(m => unitItem(m.id, m.name)), [unitItem('range', 'Range')]);
        },
        batt: () => [choice('Type', cfg, 'battery', ['Lithium', 'Alkaline']), lock('Level', battLevel)],
        about: () => [
            sub('Version', 'note', '', { lines: ['Kestrel 5700', 'Elite Ballistics', 'Simulation B.S.M.'] }),
            sub('Legal', 'note', '', { lines: ['Airsoft replica, not', 'affiliated with', 'Nielsen-Kellerman.', 'Kestrel is their', 'trademark.'] })
        ],
        mset: e => {
            const m = MEAS.find(x => x.id === e.m), items = [];
            if (Object.keys(UNITS[m.kind]).length > 1) items.push(unitItem(m.id, 'Units'));
            if (m.id === 'baro') items.push(num('Ref Alt', cfg, 'refAlt', -400, 9000, 1, fmt('alt', cfg.refAlt) + unitOf('alt')));
            if (m.id === 'alt') items.push(num('Ref Baro', cfg, 'refBaro', 850, 1100, 0.1, fmt('baro', cfg.refBaro) + unitOf('baro')));
            if (m.id === 'dir') items.push(lock('North', 'True'));
            if (m.id === 'cross' || m.id === 'head') items.push(dofItem());
            if (!items.length) items.push(lock('Units', unitOf(m.id)));
            return items;
        },
        target: () => {
            const t = target();
            return [
                { l: 'Target', v: 'ABCDE'[cfg.tgt], adj: d => { cfg.tgt = (cfg.tgt + d + 5) % 5; } },
                trItem(),
                Object.assign(dofItem(), { sub: true, sel: () => push('dofsub') }),
                lock('Ideg', '0°'),
                lock('Icos', '1.00'),
                num('TS', t, 'ts', 0, 40, 0.5, fmt('wind', t.ts) + ' ' + unitOf('wind')),
                choice('TD', t, 'td', ['R', 'L']),
                windItem('WD'), windItem('WS1'), windItem('WS2')
            ];
        },
        dofsub: () => [dofItem(), task('Capture', mapPick)],
        windsub: e => [Object.assign(windItem(e.w), { sub: false, sel: null }), task('Capture', () => push('windcap', { state: 0 }))],
        gun: () => {
            const g = gun(), list = gunList();
            const items = [
                { l: 'Gun', v: g.name, adj: d => { cfg.gun = (gunIndex() + d + list.length) % list.length; },
                    sel: g.game ? null : () => push('rename', { name: g.name.split(''), pos: 0 }) },
                g.game ? { l: 'BF', v: shell().name, adj: d => { const ok = gunShells(); cfg.shell = shells.indexOf(ok[(ok.indexOf(shell()) + d + ok.length) % ok.length]); } } : lock('BF', '--'),
                g.game ? lock('MV', g.v0 + ' m/s') : num('MV', g, 'v0', 30, 1000, 1, g.v0 + ' m/s'),
                g.game ? lock('BW', (+shell().w).toFixed(1) + ' kg') : num('BW', g, 'w', 0.5, 20, 0.1, g.w.toFixed(1) + ' kg'),
                lock('BD', (parseInt(g.name, 10) || '--') + ' mm'),
                choice('Eunit', cfg, 'eunit', ['°', 'mil']),
                choice('Wunit', cfg, 'wunit', ['°', 'mil'])
            ];
            if (!g.game) items.push(task('Delete Gun', () => ask('Delete gun?', () => { cfg.guns.splice(gunIndex() - mortars.length, 1); cfg.gun = 0; pop(); })));
            return items;
        },
        env: () => {
            const e = envNow(), pos = teams[myTeam()].pos;
            const a = atmos(e.t, e.rh, e.p, 0, 0, 0, cfg.refAlt, cfg.refBaro);
            const field = (l, key, min, max, step, shown) => env.lock ? num(l, env, key, min, max, step, shown) : lock(l, shown);
            return [
                { l: 'Enviro', v: env.lock ? 'Lock' : 'Live', adj: () => { env = env.lock ? { lock: false } : { lock: true, t: live.t, rh: live.rh, p: live.p }; } },
                lock('Lat', pos ? Math.round(pos.lat) + '°' : '--'),
                field('Temp', 't', -50, 60, 0.5, fmt('temp', e.t) + unitOf('temp')),
                field('SP', 'p', 500, 1100, 1, fmt('station', e.p) + unitOf('station')),
                field('RH', 'rh', 1, 100, 1, Math.round(e.rh) + '%'),
                lock('Dalt', fmt('da', a.densAlt) + unitOf('da')),
                lock('Sim Weather', weatherOn() ? 'On' : 'Off')
            ];
        },
        card: e => {
            if (e.range === undefined) e.range = target().tr;
            const s1 = solve(wind.ws1, e.range), s2 = solve(wind.ws2, e.range), t = target(), g = gun();
            const wnd = s => s ? angle(Math.abs(s.corr), cfg.wunit, 2) + (s.corr >= 0 ? 'R' : 'L') : '---';
            const lead = s1 ? Math.atan(t.ts * s1.time / e.range) * 180 / Math.PI : 0;
            return [
                { l: 'Range', v: fmt('range', e.range) + unitOf('range'), adj: (d, m) => { e.range = clamp(e.range + d * 50 * (m || 1), 50, 20000); } },
                lock('Elv', s1 ? elevation(s1) : '---'),
                lock('Wnd1', wnd(s1)),
                lock('Wnd2', wnd(s2)),
                lock('Lead', s1 ? angle(lead, cfg.wunit, 2) + (t.ts ? t.td : '') : '---'),
                lock('TOF', s1 ? s1.time.toFixed(1) + 's' : '---'),
                lock('RemV', Math.round(g.v0) + ' m/s'),
                lock('RemE', Math.round(0.5 * bulletWeight() * g.v0 * g.v0 / 1000) + ' kJ')
            ];
        },
        guns: () => gunList().map((g, i) => ({ l: g.name, v: i === gunIndex() ? 'On' : '', sel: () => { cfg.gun = i; } })).concat([
            task('New Gun', () => {
                cfg.guns.push({ name: 'GUN ' + (cfg.guns.length + 1), v0: gun().v0, w: bulletWeight() });
                cfg.gun = gunList().length - 1;
                push('gun');
            })
        ]),
        compass: () => [
            lock('Heading', sensor.raw == null ? '--' : pad3(heading()) + '°'),
            task(sensor.on ? 'Stop' : 'Start', () => { if (sensor.on) compassStop(); else sensor.ask = true; }),
            task('Set North', () => {
                if (sensor.raw == null) return flash('Start first');
                cfg.north = Math.round(360 - sensor.raw) % 360;
                flash('Cal complete');
            }),
            { l: 'Adjust', v: ((cfg.north + 540) % 360) - 180 + '°', adj: (d, m) => { cfg.north = (cfg.north + d * (m || 1) + 360) % 360; } }
        ]
    };

    /* ─────────── Écrans particuliers ─────────── */

    const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.';

    const SPECIAL = {
        note: {
            draw: e => e.lines.map((l, i) => text(81, 24 + i * 15, l, 12.5, 'middle')).join('') + footer(null),
            key: k => { if (k === 'sel') pop(); }
        },
        ask: {
            draw: e => text(81, 45, e.msg, 15, 'middle') + footer(['enter', 'yes'], 'no'),
            key: (k, e) => { if (k === 'sel') { pop(); e.yes(); } }
        },
        pick: {
            draw: () => text(81, 36, 'Tap target', 16, 'middle') + text(81, 58, 'on the map', 16, 'middle') + footer(null),
            key: () => {}
        },
        rename: {
            draw: e => text(81, 16, 'Gun', 13, 'middle') + e.name.map((c, i) => {
                const x = 81 - e.name.length * 7 + i * 14;
                return (i === e.pos ? '<rect class="hlbox" x="' + x + '" y="35" width="13" height="24"/>' : '')
                    + text(x + 6.5, 53, c, 17, 'middle', i === e.pos ? 'hl' : '');
            }).join('') + footer(['enter', 'select']),
            key: (k, e) => {
                const i = Math.max(0, CHARS.indexOf(e.name[e.pos].toUpperCase()));
                if (k === 'up') e.name[e.pos] = CHARS[(i + 1) % CHARS.length];
                else if (k === 'down') e.name[e.pos] = CHARS[(i + CHARS.length - 1) % CHARS.length];
                else if (k === 'left') e.pos = Math.max(0, e.pos - 1);
                else if (k === 'right') { if (e.pos === e.name.length - 1 && e.name.length < 10) e.name.push('A'); e.pos = Math.min(e.name.length - 1, e.pos + 1); }
                else if (k === 'sel') { const g = gun(); if (!g.game) g.name = e.name.join('').trim() || g.name; pop(); }
            }
        },
        windcap: {
            draw: e => {
                if (!e.state) return text(81, 34, 'Point back of unit', 13, 'middle') + text(81, 52, 'into the wind', 13, 'middle') + footer(['enter', 'Start Capture']);
                const u = ' ' + unitOf('wind');
                return text(4, 14, 'WD', 14) + text(158, 14, clock(live.wd, target().dof), 14, 'end')
                    + text(4, 34, 'WS1', 14) + text(158, 34, fmt('wind', gauged(e.g).ws1) + u, 14, 'end')
                    + text(4, 54, 'WS2', 14) + text(158, 54, fmt('wind', e.g.max) + u, 14, 'end')
                    + text(81, 75, e.g.n - 1 + ' s', 13, 'middle') + footer(['enter', 'End Capture']);
            },
            key: (k, e) => {
                if (k !== 'sel') return;
                if (!e.state) { e.state = 1; e.g = gauge(); feed(e.g); return; }
                wind = gauged(e.g);
                pop(); flash('Captured');
            }
        },
        data: {
            draw: e => {
                const m = MEAS.find(x => x.id === e.m), n = cfg.log.length;
                if (!n) return text(81, 48, 'No data', 15, 'middle') + footer(null);
                e.i = clamp(e.i, 0, n - 1);
                const rec = cfg.log[e.i], d = new Date(rec.at);
                const x = n > 1 ? 4 + e.i * 154 / (n - 1) : 81;
                return graph(m, 24, 82) + '<rect x="' + (x - 1.5) + '" y="22" width="3" height="62" class="cursor"/>'
                    + glyph(m.ico, 3, 2) + text(50, 13, fmt(m.id, value(m.id, rec)) + ' ' + unitOf(m.id), 13)
                    + text(4, 98, d.getDate() + '/' + (d.getMonth() + 1), 11.5) + text(158, 98, timeText(d), 11.5, 'end');
            },
            key: (k, e, m) => { if (k === 'left') e.i -= m; if (k === 'right') e.i += m; }
        }
    };

    /* ─────────── Dessin de l'écran LCD (162 × 102) ─────────── */

    function text(x, y, s, size, anchor, cls) {
        return '<text x="' + x + '" y="' + y + '" font-size="' + size + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '')
            + (cls ? ' class="' + cls + '"' : '') + '>' + esc(tr(String(s))) + '</text>';
    }
    function timeText(d) {
        const h = d.getHours();
        return (cfg.hour12 ? (h % 12 || 12) : p2(h)) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + (cfg.hour12 ? (h < 12 ? 'am' : 'pm') : '');
    }
    function tri(x, y, dir) {
        const p = { u: [[0, -3.5], [3.5, 2.5], [-3.5, 2.5]], d: [[0, 3.5], [3.5, -2.5], [-3.5, -2.5]], l: [[-3.5, 0], [2.5, -3.5], [2.5, 3.5]], r: [[3.5, 0], [-2.5, -3.5], [-2.5, 3.5]] }[dir];
        return '<path d="M' + p.map(q => (x + q[0]) + ' ' + (y + q[1])).join('L') + 'Z"/>';
    }
    const enterGlyph = (x, y) => '<path class="line" d="M' + (x + 12) + ' ' + (y - 9) + 'v6h-9"/><path d="M' + x + ' ' + (y - 3) + 'l5-4v8z"/>';
    const gearGlyph = (x, y) => '<circle class="line" cx="' + x + '" cy="' + y + '" r="3.2"/><circle cx="' + x + '" cy="' + y + '" r="4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="1.9 1.9"/>';
    function glyph(name, x, y) {
        const d = {
            thermo: 'M4.5 2a1.5 1.5 0 013 0v5.5a3 3 0 11-3 0z',
            wind: 'M1 4h7a2 2 0 10-2-2M1 7h10M1 10h7a2 2 0 11-2 2',
            compass: 'M6 1a5 5 0 100 10A5 5 0 006 1zM8.5 3.5L7 7l-3.5 1.5L5 5z',
            drop: 'M6 1s4 4.5 4 7a4 4 0 01-8 0c0-2.5 4-7 4-7z',
            gauge: 'M1 9a5 5 0 0110 0M6 9l3-3',
            mount: 'M0 11l4.5-8 2.5 4 1.5-2L12 11z'
        }[name];
        const stroke = name === 'wind' || name === 'gauge' || name === 'compass';
        return '<path transform="translate(' + x + ' ' + y + ')" d="' + d + '"' + (stroke ? ' class="line"' : '') + '/>';
    }

    /* right = [icône, libellé] ; left = libellé de la touche Options (défaut : exit) */
    function footer(right, left) {
        let s = '<path class="line" d="M0 85H162"/>' + gearGlyph(9, 94) + text(18, 98.5, left || 'exit', 12);
        if (!right) return s;
        const label = tr(right[1]), w = label.length * 6.6;
        s += text(158, 98.5, right[1], 12, 'end');
        const x = 158 - w - 10;
        if (right[0] === 'enter') s += enterGlyph(x - 10, 98);
        else s += tri(x - 7, 94, 'l') + tri(x + 2, 94, 'r');
        return s;
    }

    function keepVisible(e, length, rows) {
        e.cur = clamp(e.cur, 0, length - 1);
        e.top = clamp(e.top, Math.max(0, e.cur - rows + 1), Math.min(e.cur, Math.max(0, length - rows)));
    }

    function row(it, selected, y, size) {
        const label = tr(it.l) + (it.sub ? '...' : '');
        let s = selected ? '<rect class="hlbox" x="2.5" y="' + (y - size * 0.88) + '" width="' + (label.length * size * 0.55 + 4) + '" height="' + (size * 1.13) + '"/>' : '';
        s += '<text x="4" y="' + y + '" font-size="' + size + '"' + (selected ? ' class="hl"' : '') + '>' + esc(label) + '</text>';
        if (it.mark) s += tri(4 + label.length * size * 0.55 + 8, y - size * 0.35, 'r');
        if (it.v !== '' && it.v !== undefined) s += text(158, y, it.v, size, 'end', it.lock ? 'lk' : '');
        return s;
    }

    function drawMenu(items, e, title) {
        keepVisible(e, items.length, 4);
        let s = text(4, 13, title, 12.5) + '<path class="line" d="M0 17H162"/>';
        for (let i = e.top; i < Math.min(items.length, e.top + 4); i++) s += row(items[i], i === e.cur, 32 + (i - e.top) * 16, 13);
        if (e.top > 0) s += tri(154, 9, 'u');
        if (e.top + 4 < items.length) s += tri(144, 9, 'd');
        const it = items[e.cur];
        return s + footer(it.adj ? ['arrows', 'adjust'] : it.sel ? ['enter', 'select'] : null);
    }

    /* Bandeau E / W commun aux modes Balistique et Facile */
    function solutionHeader() {
        const s1 = solve(wind.ws1), s2 = solve(wind.ws2);
        let e = '---', w = 'Out of range';
        if (s1) {
            e = elevation(s1);
            w = angle(Math.abs(s1.corr), cfg.wunit, 1) + '/' + (s2 ? angle(Math.abs(s2.corr), cfg.wunit, 1) : '--')
                + ((s2 || s1).corr >= 0 ? 'R' : 'L');
        }
        let s = text(4, 22, 'E', 22) + text(32, 22, e, 22) + text(4, 51, 'W', 22) + text(32, 51, w, w.length > 10 ? 19 : 22)
            + '<path class="line" d="M139 4v19h20"/>' + text(150, 20, 'ABCDE'[cfg.tgt], 18, 'middle');
        if (cfg.bt) s += '<path class="line" d="M127 8l8 9-4 4V3l4 4-8 9"/>';
        return s + '<path class="line" d="M2 58H160" style="stroke-width:2"/>';
    }

    function graph(m, y0, y1) {
        const v = cfg.log.map(r => conv(m.id, value(m.id, r)));
        let lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
        if (cfg.graphZero) lo = Math.min(0, lo);
        else { const pad = (hi - lo) * 0.25 || 1; lo -= pad; hi += pad; }
        const span = hi - lo || 1;
        const pts = v.map((n, i) => (v.length > 1 ? i * 162 / (v.length - 1) : 0).toFixed(1) + ' ' + (y1 - (n - lo) / span * (y1 - y0)).toFixed(1));
        if (v.length === 1) pts.push('162 ' + pts[0].split(' ')[1]);
        return '<path d="M0 ' + y1 + 'L' + pts.join('L') + 'L162 ' + y1 + 'Z"/>';
    }

    function drawWeather() {
        const list = enabled();
        meas = (meas + list.length) % list.length;
        const m = list[meas], u = unitOf(m.id), stat = mma[m.id];
        let s = glyph(m.ico, 3, 2) + text(19, 13, m.name, 13) + text(158, 13, u, 13, 'end');
        if (page === 0) {
            const raw = value(m.id, live);
            let big = fmt(m.id, m.id === 'head' ? Math.abs(raw) : raw), tail = '';
            if (m.id === 'dir') { big = pad3(raw) + '°'; tail = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(raw / 45) % 8]; }
            if (m.id === 'cross') tail = atmos(live.t, live.rh, live.p, live.ws, live.wd, aimed(live), 0, 1013).cross >= 0 ? 'R' : 'L';
            if (m.id === 'head') tail = raw >= 0 ? 'H' : 'T';
            s += text(81, 60, big, big.length > 5 ? 32 : 40, 'middle') + (tail ? text(81, 79, tail, 15, 'middle') : '');
            return s + footer(['enter', 'settings']);
        }
        if (page === 1) {
            const dash = ['--', '--', '--'];
            const vals = stat ? [stat.min, stat.sum / stat.n, stat.max].map(n => fmt(m.id, m.id === 'dir' ? (n + 360) % 360 : n)) : dash;
            ['Min', 'Avg', 'Max'].forEach((l, i) => { s += text(4, 36 + i * 19, l, 16) + text(158, 36 + i * 19, vals[i], 16, 'end'); });
            return s + footer(['enter', !stat ? 'start' : stat.run ? 'stop' : 'clear']);
        }
        if (!cfg.log.length) return s + text(81, 45, 'No data', 15, 'middle') + text(81, 65, 'Press red key', 12, 'middle') + footer(null);
        return s + graph(m, 22, 84) + footer(['enter', 'data']);
    }

    function drawHome(e) {
        if (cfg.mode === 'weather') return drawWeather();
        const easy = cfg.mode === 'easy', items = easy ? MENUS.homeE() : MENUS.homeB(), rows = easy ? 1 : 2;
        keepVisible(e, items.length, rows);
        let s = solutionHeader();
        for (let i = e.top; i < e.top + rows; i++) s += row(items[i], i === e.cur, 76 + (i - e.top) * 18, 14);
        if (easy) s += text(81, 96, items[e.cur].help, 11.5, 'middle');
        return s;
    }

    function render() {
        if (!svg) return;
        const lit = on && lightOn;
        svg.classList.toggle('lit-white', lit && cfg.backlight === 'White');
        svg.classList.toggle('lit-red', lit && cfg.backlight === 'Red');
        svg.classList.toggle('lcd-off', !on);
        if (!on || !live) { lcd.innerHTML = ''; return; }
        let s;
        const e = top();
        if (Date.now() < splashUntil) s = text(81, 46, 'Kestrel', 30, 'middle') + text(81, 68, 'ELITE BALLISTICS', 11, 'middle');
        else if (e.id === 'home') s = drawHome(e);
        else if (SPECIAL[e.id]) s = SPECIAL[e.id].draw(e);
        else {
            const title = e.id === 'mset' ? MEAS.find(m => m.id === e.m).name : e.id === 'windsub' ? e.w : TITLES[e.id];
            s = drawMenu(MENUS[e.id](e), e, title);
        }
        if (flashMsg) s += '<rect class="toastbox" x="8" y="36" width="146" height="28"/>' + text(81, 55, flashMsg, 13, 'middle');
        lcd.style.opacity = 0.55 + cfg.contrast * 0.05;
        lcd.innerHTML = s;
        lcd.querySelectorAll('text.hl').forEach(t => {
            const box = t.previousElementSibling, w = t.getComputedTextLength();
            if (w && box && box.getAttribute('x') === '2.5') box.setAttribute('width', w + 3.5);
        });
    }

    function announce() {
        if (sr) sr.textContent = Array.from(lcd.querySelectorAll('text'), t => t.textContent).join(' ');
    }

    /* ─────────── Touches ─────────── */

    function menuKey(items, e, k, mult) {
        e.cur = clamp(e.cur, 0, items.length - 1);
        const it = items[e.cur];
        if (k === 'up') e.cur = (e.cur + items.length - 1) % items.length;
        else if (k === 'down') e.cur = (e.cur + 1) % items.length;
        else if ((k === 'left' || k === 'right') && it.adj) it.adj(k === 'left' ? -1 : 1, mult);
        else if (k === 'sel') { if (it.sel) it.sel(); else if (it.adj) it.adj(1, 1); }
    }

    function homeKey(k, e, mult) {
        if (cfg.mode !== 'weather') return menuKey(cfg.mode === 'easy' ? MENUS.homeE() : MENUS.homeB(), e, k, mult);
        const list = enabled(), n = list.length, m = list[(meas + n) % n];
        if (k === 'up') meas = (meas + n - 1) % n;
        else if (k === 'down') meas = (meas + 1) % n;
        else if (k === 'left') page = (page + 2) % 3;
        else if (k === 'right') page = (page + 1) % 3;
        else if (k === 'sel') {
            if (page === 0) push('mset', { m: m.id });
            else if (page === 1) cycleMma(m.id);
            else if (cfg.log.length) push('data', { m: m.id, i: cfg.log.length - 1 });
        }
    }

    function key(k, mult) {
        lastAct = Date.now();
        if (!on) return;
        splashUntil = 0;
        if (k === 'light') light();
        else if (k === 'cap') redKey();
        else if (k === 'opt') {
            if (stack.length > 1) { if (top().id === 'pick') cancelPick(); pop(); } else push('options');
        } else {
            const e = top();
            if (e.id === 'home') homeKey(k, e, mult);
            else if (SPECIAL[e.id]) SPECIAL[e.id].key(k, e, mult);
            else menuKey(MENUS[e.id](e), e, k, mult);
        }
        save(); render(); announce();
    }

    /* Rétroéclairage ; deux appuis rapprochés = bascule Météo ↔ Balistique */
    function light() {
        const t = Date.now();
        lightOn = !lightOn;
        lightAt = t;
        if (t - lastLightPress < 450) {
            cfg.mode = cfg.mode === 'weather' ? 'ballistics' : 'weather';
            stack = [newHome()];
            page = 0;
            lastLightPress = 0;
        } else lastLightPress = t;
    }

    /* Touche rouge : relevé en mode Météo, capture continue du vent en Balistique */
    function redKey() {
        if (cfg.mode === 'weather') { flash(store() ? 'Data stored' : 'Memory full'); return; }
        capture = capture ? null : gauge();
        if (capture) applyCapture();
        flash(capture ? 'Wind capture ON' : 'Wind capture OFF');
    }

    function powerOn() {
        on = true;
        sense();
        lastAct = Date.now();
        stack = [newHome()];
        splashUntil = Date.now() + 1100;
        render();
        setTimeout(render, 1150);
    }
    function powerOff() {
        on = false; lightOn = false; capture = null; flashMsg = null;
        cancelPick();
        render();
    }

    function press(k) {
        release();
        if (navigator.vibrate) navigator.vibrate(8);
        if (k === 'power') {
            if (!on) powerOn();
            else { flash('Hold 2s: off'); render(); holdTimer = setTimeout(powerOff, 2000); }
            return;
        }
        key(k, 1);
        if (!['up', 'down', 'left', 'right'].includes(k)) return;
        /* Touche maintenue : répétition, puis pas ×10 et ×100 sur gauche/droite */
        const t0 = Date.now(), sideways = k === 'left' || k === 'right';
        holdTimer = setTimeout(() => {
            repeatTimer = setInterval(() => {
                const held = Date.now() - t0;
                key(k, sideways && held > 4000 ? 100 : sideways && held > 2000 ? 10 : 1);
            }, 110);
        }, 450);
    }
    function release() { clearTimeout(holdTimer); clearInterval(repeatTimer); }

    function tick() {
        sense();
        if (!on) return;
        if (capture) applyCapture();
        Object.keys(mma).forEach(id => {
            const s = mma[id];
            if (!s.run) return;
            let v = value(id, live);
            if (id === 'dir') v = s.ref + ((v - s.ref + 540) % 360) - 180;
            s.min = Math.min(s.min, v); s.max = Math.max(s.max, v); s.sum += v; s.n++;
        });
        if (cfg.autoStore && Date.now() - lastStore >= cfg.rate * 1000) { lastStore = Date.now(); store(); save(); }
        const e = top();
        if (e.id === 'windcap' && e.state) feed(e.g);
        if (lightOn && Date.now() - lightAt > 60000) lightOn = false;
        if (cfg.shutdown && Date.now() - lastAct > cfg.shutdown * 60000) return powerOff();
        if (document.getElementById('kestrel-panel').classList.contains('open')) render();
    }

    /* ─────────── Boîtier ─────────── */

    function keyShape(k, label, hit, cap, mark) {
        return '<g class="kk" data-k="' + k + '" role="button" tabindex="0" aria-label="' + label + '">'
            + '<rect x="' + hit[0] + '" y="' + hit[1] + '" width="' + hit[2] + '" height="' + hit[3] + '" fill="none" pointer-events="all"/>'
            + '<g class="cap"><path d="' + cap + '"/>' + mark + '</g></g>';
    }

    const BODY = 'M108 190C108 120 124 65 155 37C176 17 205 4 243 4C286 4 317 28 327 68C332 94 331 130 331 170L331 545C331 571 315 586 290 586L150 586C124 586 108 571 108 545Z';

    /* Ouvertures du boîtier (hélice, passage de la dragonne) : on voit la carte au travers */
    const HOLES = 'M187 85a58 58 0 1 0 116 0a58 58 0 1 0 -116 0ZM161 77C152 92 134 118 134 152Q134 160 142 160L177 160Q185 160 184 152C181 130 168 112 167 88Q167 70 161 77Z';

    function deviceSVG() {
        const rd = Math.PI / 180;
        let blades = '';
        for (let i = 0; i < 7; i++) {
            const a = 246 + i * 360 / 7;
            const pt = (r, o) => (r * Math.cos((a + o) * rd)).toFixed(1) + ' ' + (r * Math.sin((a + o) * rd)).toFixed(1);
            blades += '<path d="M' + pt(20, -13) + 'L' + pt(59, -13) + 'A59 59 0 0 1 ' + pt(59, 13) + 'L' + pt(20, 13) + 'Z" fill="#14130f" stroke="#e8ebe8" stroke-opacity=".6" stroke-width="1.5"/>';
        }
        const white = 'fill="#f2f2ee"';
        const arrow = d => '<path d="' + d + '" ' + white + '/>';
        const keys =
            keyShape('opt', 'Options / Sortie', [130, 385, 58, 46], 'M138 394Q138 390 143 390L170 393Q174 394 176 397L184 411Q186 416 181 419L157 426Q152 427 149 423L141 410Z',
                '<g transform="translate(150 397) scale(.75)" fill="none" stroke="#f2f2ee" stroke-width="2.6" stroke-linejoin="round"><path d="' + ICONS.gear.split('"')[1] + '"/><circle cx="12" cy="12" r="3"/></g>')
            + keyShape('cap', 'Capture', [192, 385, 60, 31], 'M197 394Q222 391 247 394L243 406Q242 408 238 408L206 408Q201 408 200 406Z',
                '<rect x="215" y="399" width="14" height="3.4" rx="1" fill="#e8453c"/>')
            + keyShape('light', 'Rétroéclairage (deux fois : changer de mode)', [256, 385, 58, 46], 'M306 394Q306 390 301 390L274 393Q270 394 268 397L260 411Q258 416 263 419L287 426Q292 427 295 423L303 410Z',
                '<g stroke="#f2f2ee" stroke-width="1.6" fill="none"><circle cx="285" cy="405" r="4"/><path d="M283 411h4M283.5 413.5h3M285 396v2.5M275.5 405h2.5M292 405h2.5M278.5 398.5l1.8 1.8M291.5 398.5l-1.8 1.8"/></g>')
            + keyShape('up', 'Haut', [188, 418, 68, 37], 'M193 436Q222 423 251 436L246 447Q244 449 240 448Q222 443 204 448Q200 449 198 447Z', arrow('M222 434l6 9h-12z'))
            + keyShape('left', 'Gauche', [142, 455, 45, 48], 'M157 462Q165 454 176 461Q170 478 176 496Q165 503 157 495Q152 478 157 462Z', arrow('M161 479l9-6v12z'))
            + keyShape('sel', 'Valider', [190, 457, 63, 42], 'M193 478a28.5 16 0 1 0 57 0a28.5 16 0 1 0 -57 0',
                '<path d="M232 471v8h-15" fill="none" stroke="#f2f2ee" stroke-width="2.6"/>' + arrow('M211 479l8-5v10z'))
            + keyShape('right', 'Droite', [257, 455, 45, 48], 'M286 462Q278 454 267 461Q273 478 267 496Q278 503 286 495Q291 478 286 462Z', arrow('M282 479l-9-6v12z'))
            + keyShape('down', 'Bas', [188, 503, 68, 39], 'M193 520Q222 533 251 520L246 509Q244 507 240 508Q222 513 204 508Q200 507 198 509Z', arrow('M222 522l-6-9h12z'))
            + keyShape('power', 'Marche (maintenir 2 s pour éteindre)', [131, 521, 46, 46], 'M141 544a13 13 0 1 0 26 0a13 13 0 1 0 -26 0',
                '<g stroke="#f2f2ee" stroke-width="1.8" fill="none"><circle cx="154" cy="544" r="6.5"/><path d="M154 539.5v9"/></g>');

        return '<svg class="kestrel" viewBox="100 0 404 592" role="group" aria-label="Kestrel 5700 Elite">'
            + '<defs><linearGradient id="k-tan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a7250"/><stop offset=".45" stop-color="#735d3f"/><stop offset="1" stop-color="#5a472e"/></linearGradient>'
            + '<radialGradient id="k-dome" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#7d6544"/><stop offset="1" stop-color="#57442b"/></radialGradient></defs>'
            /* halo sombre pour le détacher de la carte */
            + '<g fill="none" stroke="#000" stroke-opacity=".35" stroke-width="9"><circle cx="404" cy="108" r="88"/><path d="' + BODY + '"/></g>'
            /* capot de l'hélice, ouvert vers la droite */
            + '<path d="M300 62Q332 54 352 70L352 176Q338 204 318 196Z" fill="#5f4a2f"/>'
            + '<circle cx="404" cy="108" r="88" fill="#66502f" stroke="#43331d" stroke-width="3"/>'
            + '<circle cx="401" cy="108" r="62" fill="url(#k-dome)" stroke="#4a3822" stroke-width="3"/>'
            + '<path d="M489 124l8 5v22l-9 7z" fill="#b79456"/>'
            /* boîtier */
            + '<path d="' + BODY + HOLES + '" fill="url(#k-tan)" fill-rule="evenodd" stroke="#45351f" stroke-width="2.5"/>'
            + '<rect x="307" y="118" width="33" height="50" rx="9" fill="#7a6343" stroke="#45351f" stroke-width="2"/><circle cx="322" cy="142" r="5.5" fill="#1a1610"/>'
            /* hélice */
            + '<circle cx="245" cy="85" r="64.5" fill="none" stroke="#17160f" stroke-width="13"/><g transform="translate(245 85)"><g class="rotor">' + blades + '</g></g>'
            + '<circle cx="245" cy="85" r="28" fill="#14130f"/><circle cx="245" cy="85" r="17" fill="#25241c" stroke="#000" stroke-width="2"/>'
            /* dragonne */
            + '<rect x="153.5" y="117" width="8" height="24" rx="4" fill="#d6d6cf" stroke="#8d8d85"/>'
            + '<path d="M158 133c-12 4-10 18 3 14s2-16-4-9m3 9q10 8 23 9" fill="none" stroke="#1d5f8a" stroke-width="3" stroke-linecap="round"/>'
            /* façade de l'écran */
            + '<rect x="130" y="187" width="187" height="181" rx="12" fill="#171710"/>'
            + '<path fill="#f4f4ef" d="M138 199l13-2q6-5 10 0l-3 3 5 10 14-8q-4 9-12 13l3 11-10-8-12 6 4-9-9 4 9-11-2-7zM137 226h31v2h-31z"/>'
            + '<text x="171" y="218" font-size="23" font-style="italic" textLength="68" lengthAdjust="spacingAndGlyphs" class="brand">Kestrel</text>'
            + '<text x="223" y="358" font-size="12.5" text-anchor="middle" textLength="106" lengthAdjust="spacingAndGlyphs" class="brand">ELITE BALLISTICS</text>'
            + '<svg x="141" y="235" width="162" height="102" viewBox="0 0 162 102"><rect class="lcd-bg" width="162" height="102" rx="2"/><g class="lcd"></g></svg>'
            /* clavier */
            + '<circle cx="221.5" cy="478" r="72" fill="#000" opacity=".07"/>' + keys
            + '<rect x="265" y="531" width="46" height="25" rx="10" fill="#23241e"/><text x="288" y="549.5" font-size="15" text-anchor="middle" class="brand">LiNK</text>'
            + '<path d="M281 536q4-3.5 8 0" fill="none" stroke="#f2f2ee" stroke-width="1.3"/>'
            + '</svg><span class="sr-only" aria-live="polite"></span>';
    }

    /* Appareil entier, ou capot rogné sur un écran étroit ; puis retour à la place choisie. */
    function fit() {
        svg.setAttribute('viewBox', isMobile() ? '96 0 312 592' : '100 0 404 592');
        if (cfg.pos) place(cfg.pos.x, cfg.pos.y);
    }

    /* Le boîtier (x de 108 à 331 dans le dessin) peut dépasser de l'écran, sauf KEEP px. */
    function place(x, y) {
        const box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = box.height / vb.height;
        x = clamp(x, KEEP - (331 - vb.x) * k, window.innerWidth - KEEP - (108 - vb.x) * k);
        y = clamp(y, KEEP - box.height, window.innerHeight - KEEP);
        Object.assign(document.getElementById('kestrel-panel').style, { left: x + 'px', top: y + 'px', bottom: 'auto' });
        return { x: x, y: y };
    }

    function mount() {
        const box = document.getElementById('kestrel-mount');
        const panel = document.getElementById('kestrel-panel');
        box.innerHTML = deviceSVG();
        svg = box.querySelector('svg.kestrel');
        lcd = svg.querySelector('.lcd');
        sr = box.querySelector('.sr-only');
        spin = svg.querySelector('.rotor').animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 1000, iterations: Infinity });
        svg.querySelectorAll('.kk').forEach(el => {
            const k = el.dataset.k;
            el.addEventListener('pointerdown', ev => {
                ev.preventDefault();
                if (ev.button > 0) return;
                el.classList.add('down');
                try { el.setPointerCapture(ev.pointerId); } catch (e) {}
                press(k);
            });
            ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => el.addEventListener(n, () => { el.classList.remove('down'); release(); }));
            /* activation sans pointeur (lecteur d'écran) */
            el.addEventListener('click', ev => { if (ev.detail === 0) keyboard(k); askCompass(); });
            el.addEventListener('contextmenu', ev => ev.preventDefault());
        });
        /* Déplacement : on attrape l'appareil par tout ce qui n'est pas une touche */
        panel.addEventListener('pointerdown', ev => {
            if (drag || ev.button > 0 || ev.target.closest('.kk, .k-full')) return;
            if (panel.classList.contains('full') && window.matchMedia(PORTRAIT).matches) return;   // plein écran : il ne bouge pas
            const r = svg.getBoundingClientRect();
            drag = { id: ev.pointerId, dx: ev.clientX - r.left, dy: ev.clientY - r.top };
            try { panel.setPointerCapture(ev.pointerId); } catch (e) {}
        });
        panel.addEventListener('pointermove', ev => {
            if (drag && ev.pointerId === drag.id) cfg.pos = place(ev.clientX - drag.dx, ev.clientY - drag.dy);
        });
        ['pointerup', 'pointercancel'].forEach(n => panel.addEventListener(n, ev => {
            if (drag && ev.pointerId === drag.id) { drag = null; save(); }
        }));
        panel.addEventListener('keydown', ev => {
            if (ev.target.closest('.k-full')) return;   // Entrée actionne ce bouton, pas la touche de l'appareil
            const step = ev.shiftKey && { ArrowUp: [0, -40], ArrowDown: [0, 40], ArrowLeft: [-40, 0], ArrowRight: [40, 0] }[ev.key];
            if (step) {
                const r = svg.getBoundingClientRect();
                ev.preventDefault();
                cfg.pos = place(r.left + step[0], r.top + step[1]);
                return save();
            }
            const focused = ev.target.closest('.kk');
            let k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'opt' }[ev.key];
            if (!k && (ev.key === 'Enter' || ev.key === ' ')) k = focused ? focused.dataset.k : 'sel';
            if (!k) return;
            ev.preventDefault();
            keyboard(k);
        });
        window.addEventListener('resize', fit);
        window.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setFull(false); });   // geste « retour » d'Android
        setInterval(turn, 250);   // l'hélice suit le vent sans à-coups ; l'écran, chaque seconde comme le vrai
        setInterval(tick, 1000);
        if (navigator.getBattery) navigator.getBattery().then(b => { battLevel = Math.round(b.level * 100) + '%'; }).catch(() => {});
    }

    function keyboard(k) {
        if (k !== 'power') { key(k, 1); return askCompass(); }
        if (on) powerOff(); else powerOn();
    }

    /* Plein écran, pour un téléphone tenu droit (ailleurs le CSS ignore la classe). Android masque aussi la barre du navigateur. */
    const PORTRAIT = '(max-width: 768px) and (orientation: portrait)';
    function setFull(want) {
        const panel = document.getElementById('kestrel-panel'), root = document.documentElement;
        if (panel.classList.contains('full') === want) return;
        panel.classList.toggle('full', want);
        document.getElementById('k-full').textContent = want ? 'Réduire' : 'Plein écran';
        if (want && root.requestFullscreen) root.requestFullscreen().catch(() => {});
        else if (!want && document.fullscreenElement) document.exitFullscreen().catch(() => {});
        fit();
    }

    /* Bouton « Matériel » : pose l'appareil sur la carte ou le retire. Sur téléphone, une fenêtre
       ouverte le recouvre : on la ferme d'abord. */
    function toggle() {
        const panel = document.getElementById('kestrel-panel');
        const covered = isMobile() && document.querySelector('.draggable-panel.open');
        if (panel.classList.contains('open') && !covered) { setFull(false); return closePanel('kestrel-panel'); }
        if (covered) closeAllPanels();
        openPanel('kestrel-panel');
        if (!svg) mount();
        sense();
        fit();
        render();
        panel.focus({ preventScroll: true });
    }

    return { toggle: toggle, full: () => setFull(!document.getElementById('kestrel-panel').classList.contains('full')) };
})();
