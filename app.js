/* ════════════════════════════════════════════════════════════
   B.S.M. — Bravo Sierra Mortar · Logique de jeu (v46 + deltaAlt)
   ════════════════════════════════════════════════════════════ */

/* ─────────── État global ─────────── */
var mortars = [{ name: "81mm LLR", v0: 250 }, { name: "120mm RT", v0: 320 }];
var shells  = [{ name: "HE", w: 4.2, disp: 1.0, tnt: 1.0 }, { name: "SMK", w: 3.8, disp: 1.5, tnt: 0.5 }];
var wData   = { s: 5, d: 45, t: 15, h: 50, p: 1013 };   // vent m/s, origine °, °C, humidité %, hPa
var settings = { revealEnemy: false, counterBattery: false, decalMax: 30, decalTtl: 0 };
var teams = { blue: { pos: null, marker: null, lastShot: null }, red: { pos: null, marker: null, lastShot: null } };
var currentSeed = null;
var myIdentity = null;
var isOnlineGame = false;

var allShots = {};    // clé -> données du tir
var shotRender = {};  // clé -> { layers, raf, iv, timeout, sfx, done }
var localShotSeq = 0;
var cbZones = { blue: null, red: null };   // zones de contre-batterie
var aimData = { blue: null, red: null };   // visées en cours (vue organisateur)
var aimLayers = { blue: [], red: [] };
var aimTimers = {};

var imgOv = null, ancTL = null, ancBR = null, ancC = null;
var toolMarker = null, toolImageSrc = null;
var dm = null, tl = null, cl = null;
var drawLayer = null;
var lobbyScanner = null;

const TEAM_LABEL = { blue: "BLEU", red: "ROUGE" };
const TEAM_ICON  = { blue: { url: 'image_7.png', size: [38, 26] }, red: { url: 'image_8.png', size: [32, 29] } };

function teamColor(t) { return t === 'blue' ? '#4da3ff' : '#ff4d4d'; }
function isMobile() { return window.innerWidth <= 768; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtLatLng(p) { return p ? p.lat.toFixed(5) + ", " + p.lng.toFixed(5) : "--"; }
function isOrganizer() { return myIdentity && (myIdentity.role === 'admin' || myIdentity.role === 'obs'); }

/* Lien GPS : geo: sur mobile (ouvre l'appli GPS au choix), Google Maps sur PC */
function gpsUrl(lat, lng) {
    const c = lat.toFixed(6) + ',' + lng.toFixed(6);
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) {
        return 'geo:' + c + '?q=' + c + '(Impact%20BSM)';
    }
    return 'https://maps.google.com/?q=' + c;
}

/* ─────────── Toasts ─────────── */
function toast(msg, type) {
    const zone = document.getElementById('toast-zone');
    if (!zone) return alert(msg);
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = msg;
    zone.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 3200);
}

/* ═══════════════════ EFFETS SONORES ═══════════════════ */
/* Synthèse Web Audio : aucun fichier nécessaire, fonctionne hors-ligne. */

const SFX = {
    ctx: null,
    enabled: localStorage.getItem('bsm-sound') !== '0',

    /* Volumes maîtres — ajustez ici (0 à 1) */
    vol: { fire: 0.9, whistle: 0.03, explode: 1.0 },

    ensure() {
        if (!this.enabled) return null;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) { try { this.ctx = new AC(); } catch (e) { return null; } }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
    },

    noise(ctx, dur) {
        const n = Math.ceil(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, n, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        return buf;
    },

    /* Départ du coup : « plonk » sec de tube de mortier —
       claquement bref + résonance métallique du tube + souffle court */
    fire() {
        const ctx = this.ensure(); if (!ctx) return;
        const t = ctx.currentTime;
        const v = this.vol.fire;
        // 1) Claquement initial (transitoire très sec)
        const crack = ctx.createBufferSource(); crack.buffer = this.noise(ctx, 0.1);
        const cf = ctx.createBiquadFilter(); cf.type = 'bandpass';
        cf.frequency.value = 1300; cf.Q.value = 0.8;
        const cg = ctx.createGain();
        cg.gain.setValueAtTime(0.9 * v, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        crack.connect(cf); cf.connect(cg); cg.connect(ctx.destination);
        crack.start(t); crack.stop(t + 0.12);
        // 2) Résonance du tube (le « plonk » caractéristique)
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.3);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.9 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        o.connect(og); og.connect(ctx.destination);
        o.start(t); o.stop(t + 0.5);
        // Harmonique métallique discrète
        const h = ctx.createOscillator(); h.type = 'triangle';
        h.frequency.setValueAtTime(340, t); h.frequency.exponentialRampToValueAtTime(150, t + 0.2);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.22 * v, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        h.connect(hg); hg.connect(ctx.destination);
        h.start(t); h.stop(t + 0.25);
        // 3) Souffle bref
        const puff = ctx.createBufferSource(); puff.buffer = this.noise(ctx, 0.35);
        const pf = ctx.createBiquadFilter(); pf.type = 'lowpass';
        pf.frequency.setValueAtTime(750, t); pf.frequency.exponentialRampToValueAtTime(130, t + 0.3);
        const pg = ctx.createGain();
        pg.gain.setValueAtTime(0.4 * v, t); pg.gain.exponentialRampToValueAtTime(0.001, t + 0.33);
        puff.connect(pf); pf.connect(pg); pg.connect(ctx.destination);
        puff.start(t); puff.stop(t + 0.4);
    },

    /* Sifflement de l'obus : glissando descendant + vibrato, programmé
       pour se terminer exactement à l'impact. Renvoie une poignée d'arrêt. */
    whistle(delayS, durS) {
        const ctx = this.ensure(); if (!ctx) return null;
        const t0 = ctx.currentTime + Math.max(0, delayS);
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(1500, t0);
        o.frequency.exponentialRampToValueAtTime(320, t0 + durS);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 9;
        const lg = ctx.createGain(); lg.gain.value = 25;
        lfo.connect(lg); lg.connect(o.frequency);
        const vw = this.vol.whistle;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vw, t0 + durS * 0.5);
        g.gain.setValueAtTime(vw, t0 + durS * 0.9);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durS);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0); o.stop(t0 + durS + 0.05);
        lfo.start(t0); lfo.stop(t0 + durS + 0.05);
        return { stop() { try { o.stop(); lfo.stop(); g.disconnect(); } catch (e) {} } };
    },

    /* Explosion : crack initial très sec, puis souffle qui s'assombrit,
       sub-basse et grondement d'écho — ampleur selon TNT */
    explode(tnt) {
        const ctx = this.ensure(); if (!ctx) return;
        const t = ctx.currentTime;
        const k = Math.min(1.0, 0.55 + (parseFloat(tnt) || 1) * 0.25) * this.vol.explode;
        // 1) Crack initial (la « claque » de la détonation)
        const cr = ctx.createBufferSource(); cr.buffer = this.noise(ctx, 0.09);
        const crf = ctx.createBiquadFilter(); crf.type = 'lowpass'; crf.frequency.value = 5200;
        const crg = ctx.createGain();
        crg.gain.setValueAtTime(1.0 * k, t); crg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        cr.connect(crf); crf.connect(crg); crg.connect(ctx.destination);
        cr.start(t); cr.stop(t + 0.1);
        // 2) Corps du souffle, qui s'assombrit en s'éloignant
        const src = ctx.createBufferSource(); src.buffer = this.noise(ctx, 2.2);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass';
        f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(45, t + 1.8);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.85 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.0);
        src.connect(f); f.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + 2.2);
        // 3) Sub-basse (onde de choc)
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(24, t + 1.1);
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.9 * k, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
        o.connect(g2); g2.connect(ctx.destination);
        o.start(t); o.stop(t + 1.3);
        // 4) Grondement d'écho retardé (réverbération du terrain)
        const ec = ctx.createBufferSource(); ec.buffer = this.noise(ctx, 1.5);
        const ef = ctx.createBiquadFilter(); ef.type = 'lowpass';
        ef.frequency.setValueAtTime(300, t + 0.3); ef.frequency.exponentialRampToValueAtTime(55, t + 1.7);
        const eg = ctx.createGain();
        eg.gain.setValueAtTime(0.0001, t + 0.3);
        eg.gain.exponentialRampToValueAtTime(0.28 * k, t + 0.55);
        eg.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
        ec.connect(ef); ef.connect(eg); eg.connect(ctx.destination);
        ec.start(t + 0.3); ec.stop(t + 1.9);
    }
};

/* Les navigateurs exigent un geste utilisateur pour démarrer l'audio */
document.addEventListener('pointerdown', () => SFX.ensure(), { once: true });

function toggleSound(on) {
    SFX.enabled = !!on;
    localStorage.setItem('bsm-sound', on ? '1' : '0');
    if (on) SFX.ensure();
    toast(on ? "Effets sonores activés" : "Effets sonores coupés");
}

/* ═══════════ NOTIFICATIONS DE TIR (organisateurs) ═══════════ */
/* L'organisateur sur le terrain reçoit une alerte au départ de chaque tir,
   avec le temps de vol et un lien GPS vers le point d'impact. */

function initNotifications() {
    if (!isOrganizer()) return;
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
        Notification.requestPermission().then(p => {
            if (p === 'granted') toast("Notifications de tir activées", "ok");
        }).catch(() => {});
    }
}

function notifyShot(shot) {
    if (!isOrganizer()) return;
    if (shot.by && myIdentity && shot.by === myIdentity.name) return;   // pas pour son propre tir
    const lat = shot.end.lat, lng = shot.end.lng;
    const mapsUrl = 'https://maps.google.com/?q=' + lat.toFixed(6) + ',' + lng.toFixed(6);
    const title = 'TIR ' + TEAM_LABEL[shot.role] + ' — impact dans ' + Math.round(shot.time || 0) + ' s';
    const body = 'Impact : ' + lat.toFixed(5) + ', ' + lng.toFixed(5) + '\nToucher pour ouvrir dans le GPS';
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opts = {
        body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
        vibrate: [200, 100, 200], tag: 'bsm-' + (shot.firedAt || Date.now()),
        data: { url: mapsUrl }
    };
    const fallback = () => {
        try { const n = new Notification(title, opts); n.onclick = () => window.open(mapsUrl, '_blank'); } catch (e) {}
    };
    if (navigator.serviceWorker) {
        navigator.serviceWorker.getRegistration()
            .then(reg => { if (reg && reg.showNotification) reg.showNotification(title, opts); else fallback(); })
            .catch(fallback);
    } else fallback();
}

/* ═══════════════════ LOBBY ═══════════════════ */

var pendingRole = 'blue';

function showSection(id) {
    document.querySelectorAll('.mode-section').forEach(el => el.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

function openCreateMenu() {
    showSection('lobby-create');
    currentSeed = Math.random().toString(36).substring(2, 8).toUpperCase();
    document.getElementById('host-seed').innerText = currentSeed;
    const qc = document.getElementById('qrcode-container');
    qc.innerHTML = '';
    try {
        new QRCode(qc, { text: currentSeed, width: 128, height: 128 });
        qc.style.display = 'block';
    } catch (e) { qc.style.display = 'none'; }
}

function openJoinMenu() { showSection('lobby-join'); }

function resetLobby() {
    showSection('lobby-main');
    stopScanner();
}

function selectRole(btn) {
    document.querySelectorAll('.role-opt').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    pendingRole = btn.dataset.role;
}

function submitCreate() {
    const pseudo = document.getElementById('create-pseudo').value.trim();
    if (!pseudo) return toast("Entrez un pseudo", "warn");
    launchGame(currentSeed, pseudo, 'admin');
}

function submitJoin() {
    const s = document.getElementById('join-seed-input').value.trim().toUpperCase();
    const p = document.getElementById('join-pseudo').value.trim();
    if (!s || !p) return toast("Code de session et pseudo requis", "warn");
    launchGame(s, p, pendingRole);
}

function startScanner() {
    if (typeof Html5QrcodeScanner === 'undefined') return toast("Scanner indisponible hors-ligne", "err");
    try {
        document.getElementById('reader').style.display = 'block';
        lobbyScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 220 });
        lobbyScanner.render((txt) => {
            document.getElementById('join-seed-input').value = txt.trim().toUpperCase();
            stopScanner();
            toast("Code scanné : " + txt, "ok");
        });
    } catch (e) { toast("Erreur d'accès caméra", "err"); }
}

function stopScanner() {
    document.getElementById('reader').style.display = 'none';
    if (lobbyScanner) { try { lobbyScanner.clear(); } catch (e) {} lobbyScanner = null; }
}

function setNetStatus(online) {
    const el = document.getElementById('net-status');
    if (!el) return;
    el.textContent = online ? "Serveur en ligne" : "Hors-ligne · mode local";
    el.classList.toggle('online', online);
    el.classList.toggle('offline', !online);
}
setTimeout(() => { if (!window.BSMNet) setNetStatus(false); }, 4000);

function launchGame(seed, pseudo, role) {
    if (window.BSMNet) {
        window.BSMNet.join(seed, pseudo, role);
    } else {
        toast("Réseau indisponible : partie locale", "warn");
        startLocal(seed, pseudo, role);
    }
}

function startLocal(seed, pseudo, role) {
    enterGame(seed, pseudo, role, false);
    const list = document.getElementById('players-list-container');
    if (list) list.innerHTML = playerRowHTML({ name: pseudo, role: role });
}

/* Transition lobby → jeu, commune aux modes local et en ligne */
function enterGame(seed, pseudo, role, online) {
    myIdentity = { name: pseudo, role: role };
    currentSeed = seed;
    isOnlineGame = !!online;
    document.body.classList.add('role-' + role);

    stopScanner();
    document.getElementById('lobby-screen').style.display = 'none';
    document.getElementById('map').style.display = 'block';
    document.getElementById('game-ui').classList.add('on');
    showHud();

    if (role !== 'admin') {
        document.getElementById('menu-btn-logs').style.display = 'none';
        document.getElementById('menu-btn-settings').style.display = 'none';
    }

    setTimeout(() => {
        if (map) map.invalidateSize();
        updateLists();
        updateWindUI();
        renderSessionInfo();
        const sc = document.getElementById('enable-sound');
        if (sc) sc.checked = SFX.enabled;
        initNotifications();
        renderAimZones();
        if (!isMobile()) {
            [["fire-panel", "header-fire"], ["tools-panel", "header-tools"], ["players-panel", "header-pl"],
             ["logs-panel", "header-log"], ["settings-modal", "header-set"], ["data-modal", "header-data"],
             ["range-table-modal", "header-rt"], ["kestrel-panel", "header-kestrel"]].forEach(p => makeDrag(p[0], p[1]));
        }
    }, 350);

    const roleTxt = role === 'admin' ? "ADMIN" : (role === 'obs' ? "OBSERVATEUR" : "CDT " + TEAM_LABEL[role]);
    toast("Session " + seed + " — " + pseudo + " [" + roleTxt + "]", "ok");
}

function showHud() {
    const role = { admin: 'Admin', obs: 'Observateur', blue: 'Cdt Bleu', red: 'Cdt Rouge' }[myIdentity.role] || myIdentity.role;
    document.getElementById('hud').classList.add('on');
    document.getElementById('hud-live').classList.toggle('online', isOnlineGame);
    document.getElementById('hud-mode').textContent = isOnlineGame ? 'En direct' : 'Local';
    document.getElementById('hud-name').textContent = myIdentity.name;
    document.getElementById('hud-role').textContent = role;
    document.getElementById('hud-code').textContent = currentSeed;
    updateWindUI();
}

function renderSessionInfo() {
    const box = document.getElementById('session-info');
    if (!box) return;
    box.innerHTML =
        '<div class="lbl">Code de session · ' + (isOnlineGame ? 'EN LIGNE' : 'LOCAL') + '</div>' +
        '<div class="code" onclick="copySessionCode()" title="Copier">' + esc(currentSeed) + '</div>' +
        '<div id="session-qr"></div>';
    try { new QRCode(document.getElementById('session-qr'), { text: currentSeed, width: 90, height: 90 }); }
    catch (e) { document.getElementById('session-qr').style.display = 'none'; }
}

function copySessionCode() { copyText(currentSeed, "Code copié : " + currentSeed); }

function playerRowHTML(pl) {
    const role = pl.role || 'obs';
    return '<div class="player-row"><span>' + esc(pl.name) + '</span><span class="role-badge role-' + esc(role) + '">' + esc(role.toUpperCase()) + '</span></div>';
}

/* ═══════════════════ CARTE ═══════════════════ */

var map = null;
try {
    map = L.map('map', { zoomControl: false }).setView([46.6, 1.88], 6);
    var lyTact = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '&copy; OSM &copy; CARTO', maxZoom: 20 }).addTo(map);
    var lySat  = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: '&copy; Esri', maxZoom: 19 });
    var lyTopo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { attribution: '&copy; OSM &copy; OpenTopoMap', maxZoom: 17 });
    L.control.layers({ "Tactique": lyTact, "Satellite": lySat, "Topo": lyTopo }, null, { position: 'bottomleft' }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.createPane('superPane');
    map.getPane('superPane').style.zIndex = 700;
    map.getPane('superPane').style.pointerEvents = 'none';
    drawLayer = L.layerGroup().addTo(map);
} catch (e) { console.error("Erreur init carte :", e); }

/* ─────────── Dessin tactique (souris + tactile) ─────────── */

(function initDrawing() {
    const mapEl = document.getElementById('map');
    if (!mapEl || !map) return;
    let drawing = false;

    mapEl.addEventListener('pointerdown', (e) => {
        if (!dm) return;
        if (e.target.closest('.leaflet-control')) return;
        e.preventDefault();
        try { mapEl.setPointerCapture(e.pointerId); } catch (err) {}
        const ll = map.mouseEventToLatLng(e);
        if (dm === 'free') {
            drawing = true;
            cl = L.polyline([ll], { color: '#ffd24d', weight: 3 }).addTo(drawLayer);
        } else if (dm === 'line') {
            if (!tl) {
                tl = L.polyline([ll, ll], { color: '#ffd24d', dashArray: '5,5', weight: 3 }).addTo(drawLayer);
            } else {
                L.polyline(tl.getLatLngs(), { color: '#ffd24d', weight: 3 }).addTo(drawLayer);
                drawLayer.removeLayer(tl);
                tl = null;
            }
        }
    });
    mapEl.addEventListener('pointermove', (e) => {
        if (!dm) return;
        const ll = map.mouseEventToLatLng(e);
        if (dm === 'free' && drawing && cl) cl.addLatLng(ll);
        if (dm === 'line' && tl) { const l = tl.getLatLngs(); l[1] = ll; tl.setLatLngs(l); }
    });
    const stop = () => { drawing = false; cl = null; };
    mapEl.addEventListener('pointerup', stop);
    mapEl.addEventListener('pointercancel', stop);
})();

function toggleDraw(m) {
    const same = (dm === m);
    dm = null;
    document.getElementById('map').classList.remove('drawing');
    document.querySelectorAll('#tools-panel .action-btn').forEach(b => b.classList.remove('active-tool'));
    if (map) { map.dragging.enable(); if (map.tap) map.tap.enable(); }
    if (tl) { drawLayer.removeLayer(tl); tl = null; }
    if (same) return;
    dm = m;
    document.getElementById('map').classList.add('drawing');
    if (map) map.dragging.disable();
    document.getElementById(m === 'free' ? 'btn-draw-free' : 'btn-draw-line').classList.add('active-tool');
    if (isMobile()) closeAllPanels();
    toast(m === 'free' ? "Crayon actif — dessinez sur la carte" : "Ligne : touchez le départ puis l'arrivée");
}

function clearDraw() { if (drawLayer) drawLayer.clearLayers(); tl = null; cl = null; }

/* ═══════════════ RÈGLES DE VISIBILITÉ ═══════════════ */
/* Chaque équipe ne voit que ses propres mortiers/trajectoires.
   Les observateurs et l'admin voient tout.
   L'admin peut révéler les mortiers ennemis à tous (revealEnemy). */

function canSeeTeam(t) {
    if (!myIdentity) return true;
    const r = myIdentity.role;
    return r === 'admin' || r === 'obs' || r === t || settings.revealEnemy === true;
}

function canControl(t) {
    return myIdentity && (myIdentity.role === 'admin' || myIdentity.role === t);
}

function applyVisibility() {
    renderTeamMarker('blue');
    renderTeamMarker('red');
    Object.keys(allShots).forEach(renderShot);
    updateCBZones();
}

/* ═══════════ VISÉE EN TEMPS RÉEL (vue organisateur) ═══════════ */
/* Quand une équipe règle son tir (azimut, hausse, arme, position, dénivelé),
   le point visé est calculé côté tireur et synchronisé : les
   organisateurs (admin + observateurs) le voient en permanence,
   avec la zone de dispersion attendue. Les équipes, elles, ne le
   voient pas — viser reste leur travail. */

function getDeltaAlt(t) {
    const el = document.getElementById(t + '-dalt');
    const v = el ? parseFloat(el.value) : 0;
    return isNaN(v) ? 0 : v;   // Positif = cible plus haute, Négatif = cible plus basse
}

function computeAim(t) {
    const pos = teams[t].pos;
    if (!pos) return null;
    const m = mortars[+document.getElementById(t + '-mortar').value];
    const s = shells[+document.getElementById(t + '-shell').value];
    if (!m || !s) return null;
    const v0 = parseFloat(m.v0);
    const az = parseFloat(document.getElementById(t + '-az').value);
    const el = parseFloat(document.getElementById(t + '-el').value);
    if (!(v0 > 0) || isNaN(az) || isNaN(el) || el <= 0 || el >= 90) return null;

    const weatherOn = document.getElementById('enable-weather').checked;
    const dAlt = getDeltaAlt(t);
    const { dist, time, drift } = flight(v0, el, parseFloat(s.w), wData.s, wData.t, weatherOn, dAlt);
    if (time <= 0) return null;   // Altitude de la cible inatteignable avec cette hausse

    let imp = getDest(pos, ((az % 360) + 360) % 360, dist);
    if (drift > 0) imp = getDest(imp, (wData.d + 180) % 360, drift);
    const dispOn = document.getElementById('enable-dispersion').checked;
    const ring = (dispOn ? dist * 0.013 * (parseFloat(s.disp) || 1.0) : 0) + (parseFloat(s.tnt) || 1.0) * 20;
    return {
        lat: imp.lat, lng: imp.lng,
        dist: Math.round(dist), time: Math.round(time * 10) / 10,
        ring: Math.round(ring), az: az, el: el, dAlt: dAlt,
        by: myIdentity ? myIdentity.name : '', updatedAt: Date.now()
    };
}

function sendAimUpdate(t) {
    if (!myIdentity || !canControl(t)) return;
    const aim = computeAim(t);   // null si position/paramètres incomplets → efface la visée
    if (isOnlineGame && window.BSMNet) window.BSMNet.sendAim(t, aim);
    else { aimData[t] = aim; renderAimZones(); }
}

function queueAim(t) {
    clearTimeout(aimTimers[t]);
    aimTimers[t] = setTimeout(() => sendAimUpdate(t), 350);
}

function refreshOwnAims() {
    ['blue', 'red'].forEach(t => { if (myIdentity && canControl(t)) queueAim(t); });
}

function renderAimZones() {
    if (!map) return;
    ['blue', 'red'].forEach(t => {
        aimLayers[t].forEach(l => { try { map.removeLayer(l); } catch (e) {} });
        aimLayers[t] = [];
        if (!isOrganizer()) return;
        const a = aimData ? aimData[t] : null;
        if (!a || a.lat === undefined) return;
        const c = teamColor(t);
        const ring = L.circle([a.lat, a.lng], {
            radius: a.ring || 20, color: c, weight: 1.5, dashArray: '4,6',
            fillColor: c, fillOpacity: 0.06, pane: 'superPane'
        }).addTo(map).bindTooltip(
            'Visée ' + TEAM_LABEL[t] + ' · ' + (a.dist || '?') + ' m · TdV ' + (a.time || '?') + ' s',
            { permanent: true, direction: 'top', className: 'cb-tooltip cb-' + t }
        );
        const mk = L.marker([a.lat, a.lng], {
            icon: L.divIcon({ className: 'aim-wrap', iconSize: [34, 34], iconAnchor: [17, 17], html: '<div class="aim-x" style="color:' + c + '">' + icon('fire') + '</div>' }),
            interactive: false, pane: 'superPane'
        }).addTo(map);
        aimLayers[t] = [ring, mk];
    });
}

/* Toute modification des paramètres de tir met à jour la visée */
['blue', 'red'].forEach(t => {
    ['-az', '-el', '-dalt'].forEach(sfx => {
        const el = document.getElementById(t + sfx);
        if (el) el.addEventListener('input', () => queueAim(t));
    });
    ['-mortar', '-shell'].forEach(sfx => {
        const el = document.getElementById(t + sfx);
        if (el) el.addEventListener('change', () => queueAim(t));
    });
});

/* ═══════════════ POSITIONS DES MORTIERS ═══════════════ */

function setPos(t) {
    if (!canControl(t)) return toast("Vous ne contrôlez pas l'équipe " + TEAM_LABEL[t], "err");
    if (isMobile()) closeAllPanels();
    toast("Touchez la carte pour placer le mortier " + TEAM_LABEL[t]);
    document.getElementById('map').style.cursor = "crosshair";
    map.once('click', function (e) {
        const pos = { lat: e.latlng.lat, lng: e.latlng.lng };
        teams[t].pos = pos;
        renderTeamMarker(t);
        updatePosDisplay(t);
        document.getElementById('map').style.cursor = "";
        if (isOnlineGame && window.BSMNet) window.BSMNet.sendPos(t, pos);
        sendAimUpdate(t);
        toast("Mortier " + TEAM_LABEL[t] + " en position", "ok");
    });
}

function renderTeamMarker(t) {
    if (teams[t].marker) { map.removeLayer(teams[t].marker); teams[t].marker = null; }
    const pos = teams[t].pos;
    if (!pos || !canSeeTeam(t)) return;
    const ic = TEAM_ICON[t];
    const icon = L.icon({
        iconUrl: ic.url, iconSize: ic.size,
        iconAnchor: [ic.size[0] / 2, ic.size[1] / 2],
        className: 'mortar-marker'
    });
    teams[t].marker = L.marker([pos.lat, pos.lng], { icon: icon, pane: 'superPane', interactive: false }).addTo(map);
}

function updatePosDisplay(t) {
    const el = document.getElementById(t + '-pos-display');
    if (el) el.innerText = fmtLatLng(teams[t].pos);
}

/* ═══════════════ TIR & BALISTIQUE ═══════════════ */

function fire(t) {
    if (!canControl(t)) return toast("Vous ne contrôlez pas l'équipe " + TEAM_LABEL[t], "err");
    if (!teams[t].pos) return toast("Placez d'abord le mortier " + TEAM_LABEL[t], "warn");

    const m = mortars[+document.getElementById(t + '-mortar').value];
    const s = shells[+document.getElementById(t + '-shell').value];
    if (!m || !s) return toast("Sélectionnez un mortier et un obus", "warn");
    const v0 = parseFloat(m.v0);
    const az = parseFloat(document.getElementById(t + '-az').value);
    const el = parseFloat(document.getElementById(t + '-el').value);
    if (!(v0 > 0) || isNaN(az) || isNaN(el) || el <= 0 || el >= 90) {
        return toast("Paramètres invalides (hausse entre 1 et 89°)", "err");
    }

    // Balistique du jeu (calc.js) : température, temps de vol, dérive due au vent, dénivelé
    const weatherOn = document.getElementById('enable-weather').checked;
    const dAlt = getDeltaAlt(t);
    const { dist, time, hMax, drift } = flight(v0, el, parseFloat(s.w), wData.s, wData.t, weatherOn, dAlt);

    if (time <= 0) {
        return toast("Impossible d'atteindre cette altitude avec cette hausse", "err");
    }

    // Dispersion balistique
    let dd = 0, da = 0;
    if (document.getElementById('enable-dispersion').checked) {
        const dispVal = parseFloat(s.disp) || 1.0;
        const er = (dist * 0.015) * dispVal;
        dd = (Math.random() - 0.5) * er;
        da = (Math.random() - 0.5) * (1.5 * dispVal);
    }

    const fd = dist + dd;
    const fa = ((az + da) % 360 + 360) % 360;
    let imp = getDest(teams[t].pos, fa, fd);
    if (drift > 0) imp = getDest(imp, (wData.d + 180) % 360, drift);

    const shot = {
        role: t,
        start: { lat: teams[t].pos.lat, lng: teams[t].pos.lng },
        end: { lat: imp.lat, lng: imp.lng },
        tnt: parseFloat(s.tnt) || 1.0,
        az: az, el: el, dAlt: dAlt,
        time: Math.round(time * 10) / 10,
        hMax: Math.round(hMax),
        dist: Math.round(fd),
        firedAt: Date.now(),
        by: myIdentity ? myIdentity.name : '?'
    };

    teams[t].lastShot = {
        dist: fd, hMax: hMax, time: time, drift: drift, dAlt: dAlt,
        windDirRel: (wData.d - az + 360) % 360,
        az: az, el: el, mortar: m.name, shell: s.name
    };

    // Résultats affichés
    document.getElementById(t + '-imp-lat').innerText = imp.lat.toFixed(5);
    document.getElementById(t + '-imp-lng').innerText = imp.lng.toFixed(5);
    document.getElementById(t + '-res-dist').innerText = Math.round(fd) + " m";
    document.getElementById(t + '-res-time').innerText = time.toFixed(1) + " s";
    const gl = document.getElementById(t + '-gps');
    if (gl) { gl.href = gpsUrl(imp.lat, imp.lng); gl.style.display = 'block'; }
    sendAimUpdate(t);

    if (isOnlineGame && window.BSMNet) {
        window.BSMNet.sendShot(shot);   // l'écouteur réseau déclenchera l'animation
    } else {
        ingestShot('local-' + (++localShotSeq), shot);
    }

    if (isMobile()) closeAllPanels();
    toast("FEU " + TEAM_LABEL[t] + " — impact dans " + time.toFixed(1) + " s", "ok");
}

function getDest(pt, az, d) {
    const R = 6371e3, b = az * Math.PI / 180, l1 = pt.lat * Math.PI / 180, n1 = pt.lng * Math.PI / 180;
    const l2 = Math.asin(Math.sin(l1) * Math.cos(d / R) + Math.cos(l1) * Math.sin(d / R) * Math.cos(b));
    const n2 = n1 + Math.atan2(Math.sin(b) * Math.sin(d / R) * Math.cos(l1), Math.cos(d / R) - Math.sin(l1) * Math.sin(l2));
    return { lat: l2 * 180 / Math.PI, lng: n2 * 180 / Math.PI };
}

/* ─────────── Rendu des tirs ─────────── */

function ingestShot(key, shot) {
    if (!shot || !shot.start || !shot.end) return;
    allShots[key] = shot;
    renderShot(key);
    enforceShotLimits();
    // Alerte organisateur pour les tirs qui viennent de partir (pas l'historique)
    if (shot.firedAt && Date.now() - shot.firedAt < (shot.time || 0) * 1000) notifyShot(shot);
}

function removeShotByKey(key) {
    disposeShot(key);
    delete allShots[key];
    updateCBZones();
}

function disposeShot(key) {
    const rec = shotRender[key];
    if (!rec) return;
    rec.done = true;
    if (rec.raf) cancelAnimationFrame(rec.raf);
    if (rec.iv) clearInterval(rec.iv);
    if (rec.timeout) clearTimeout(rec.timeout);
    if (rec.sfx) { try { rec.sfx.stop(); } catch (e) {} }
    rec.layers.forEach(l => { try { map.removeLayer(l); } catch (e) {} });
    delete shotRender[key];
}

function clearAllShots() {
    Object.keys(shotRender).forEach(disposeShot);
    allShots = {};
    updateCBZones();
}

function renderShot(key) {
    disposeShot(key);
    const s = allShots[key];
    if (!s || !map) return;
    const flightMs = (s.time || 0) * 1000;
    const elapsed = Date.now() - (s.firedAt || 0);
    if (s.firedAt && elapsed >= 0 && elapsed < flightMs) {
        animateShot(key, s, elapsed);
    } else {
        drawStaticShot(key, s);
    }
}

/* Tir terminé : trajectoire (si visible) + décalque de brûlure + zone d'impact */
function drawStaticShot(key, s) {
    const c = teamColor(s.role);
    const layers = [];
    if (canSeeTeam(s.role)) {
        layers.push(L.polyline([s.start, s.end], { color: c, dashArray: '8,10', weight: 3, opacity: 0.75, pane: 'superPane' }).addTo(map));
    }
    const decal = makeDecal(s);
    if (decal) layers.push(decal);
    layers.push(L.circle(s.end, {
        color: c, fillColor: c, fillOpacity: 0.12,
        radius: (s.tnt || 1.0) * 20, weight: 2, pane: 'superPane'
    }).addTo(map));
    shotRender[key] = { layers: layers, done: true };
}

/* Décalque de brûlure au sol : SVG généré, dimensionné en mètres
   (il suit donc le zoom de la carte), rotation déterministe par tir. */
function makeDecal(s) {
    try {
        const r = (s.tnt || 1.0) * 20 * 1.7;   // un peu plus large que la zone d'effet
        const lat = s.end.lat, lng = s.end.lng;
        const dLat = r / 111320;
        const dLng = r / (111320 * Math.cos(lat * Math.PI / 180));
        const bounds = [[lat - dLat, lng - dLng], [lat + dLat, lng + dLng]];
        const rot = (s.firedAt || 0) % 360;
        return L.imageOverlay(decalDataURI(rot), bounds, { opacity: 0.85, interactive: false, pane: 'superPane' }).addTo(map);
    } catch (e) { return null; }
}

var _decalCache = {};
function decalDataURI(rot) {
    const cacheKey = Math.round(rot / 30);     // 12 variantes suffisent
    if (_decalCache[cacheKey]) return _decalCache[cacheKey];
    // Éclats irréguliers autour d'un cœur sombre
    const lens = [46, 34, 42, 30, 47, 33, 40, 36, 44, 31, 38, 45];
    let streaks = '';
    for (let i = 0; i < lens.length; i++) {
        const a = (i * 30 + rot * 0.5) * Math.PI / 180;
        const L1 = lens[i], w = 3.4;
        const x1 = 50 + Math.cos(a) * L1, y1 = 50 + Math.sin(a) * L1;
        const px = 50 + Math.cos(a + Math.PI / 2) * w, py = 50 + Math.sin(a + Math.PI / 2) * w;
        const qx = 50 + Math.cos(a - Math.PI / 2) * w, qy = 50 + Math.sin(a - Math.PI / 2) * w;
        streaks += '<polygon points="' + px.toFixed(1) + ',' + py.toFixed(1) + ' ' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' ' + qx.toFixed(1) + ',' + qy.toFixed(1) + '" fill="#050505" opacity="0.55"/>';
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
        + '<defs><radialGradient id="c" cx="50%" cy="50%" r="50%">'
        + '<stop offset="0%" stop-color="#000000" stop-opacity="0.95"/>'
        + '<stop offset="35%" stop-color="#0a0a0a" stop-opacity="0.8"/>'
        + '<stop offset="70%" stop-color="#141414" stop-opacity="0.35"/>'
        + '<stop offset="100%" stop-color="#141414" stop-opacity="0"/>'
        + '</radialGradient></defs>'
        + '<g transform="rotate(' + (rot % 360) + ' 50 50)">'
        + streaks
        + '<circle cx="50" cy="50" r="34" fill="url(#c)"/>'
        + '</g></svg>';
    const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    _decalCache[cacheKey] = uri;
    return uri;
}

/* Limites d'affichage des impacts (réglage admin) : nombre max + durée de vie.
   Purement client, calculé depuis firedAt → identique pour tous, et
   ré-affichable si l'admin élargit la limite. */
function enforceShotLimits() {
    const now = Date.now();
    const finished = Object.keys(allShots).filter(k => {
        const s = allShots[k];
        return !s.firedAt || now - (s.firedAt || 0) >= (s.time || 0) * 1000 + 1500;
    }).sort((a, b) => (allShots[b].firedAt || 0) - (allShots[a].firedAt || 0));

    finished.forEach((k, idx) => {
        const s = allShots[k];
        const expired = settings.decalTtl > 0 && s.firedAt && (now - s.firedAt > settings.decalTtl * 60000);
        const overMax = settings.decalMax > 0 && idx >= settings.decalMax;
        const shouldShow = !expired && !overMax;
        const isShown = !!shotRender[k];
        if (shouldShow && !isShown) drawStaticShot(k, s);
        else if (!shouldShow && isShown) disposeShot(k);
    });
    updateCBZones();
}
setInterval(enforceShotLimits, 10000);

/* ═══════════ CONTRE-BATTERIE ═══════════ */
/* Si l'admin l'active : quand un mortier qu'on ne voit pas tire, une zone
   estimée de départ apparaît. Plus il tire du même endroit, plus elle se
   resserre. Bruit déterministe (basé sur firedAt) → identique chez tous. */

function distM(a, b) {
    return map ? map.distance(L.latLng(a.lat, a.lng), L.latLng(b.lat, b.lng)) : 1e9;
}

function updateCBZones() {
    if (!map) return;
    ['blue', 'red'].forEach(t => {
        if (cbZones[t]) { try { map.removeLayer(cbZones[t]); } catch (e) {} cbZones[t] = null; }
        if (!settings.counterBattery) return;
        if (canSeeTeam(t)) return;    // inutile si le mortier est déjà visible

        const shots = Object.values(allShots)
            .filter(s => s.role === t && s.start && s.firedAt)
            .sort((a, b) => b.firedAt - a.firedAt);
        if (!shots.length) return;

        // Tirs consécutifs depuis la même position (≤ 40 m) → estimation affinée
        const latest = shots[0];
        let n = 0;
        for (const s of shots) {
            if (distM(s.start, latest.start) <= 40) n++;
            else break;
        }
        const radius = Math.max(40, 300 / Math.sqrt(n));

        // Centre estimé décalé de façon déterministe (la vraie position reste dans la zone)
        const seed = latest.firedAt;
        const bearing = seed % 360;
        const off = ((Math.floor(seed / 7) % 100) / 100) * radius * 0.45;
        const center = getDest(latest.start, bearing, off);

        cbZones[t] = L.circle(center, {
            radius: radius, color: teamColor(t), dashArray: '6,8', weight: 2,
            fillColor: teamColor(t), fillOpacity: 0.07, pane: 'superPane'
        }).addTo(map).bindTooltip(
            'Départ de tirs ' + TEAM_LABEL[t] + ' — zone estimée (' + n + ' tir' + (n > 1 ? 's' : '') + ')',
            { permanent: true, direction: 'top', className: 'cb-tooltip cb-' + t }
        );
    });
}

/* Tir en vol : projectile animé en temps réel (durée = temps de vol simulé).
   Si l'équipe adverse est masquée, seul l'impact final est montré. */
function animateShot(key, s, elapsed0) {
    const c = teamColor(s.role);
    const seeTraj = canSeeTeam(s.role);
    const dur = s.time * 1000;
    const layers = [];
    let proj = null, trace = null, lastTraceP = 0;

    if (seeTraj) {
        trace = L.polyline([s.start], { color: c, weight: 2, opacity: 0.5, dashArray: '2,7', pane: 'superPane' }).addTo(map);
        proj = L.marker(s.start, {
            icon: L.divIcon({ className: 'proj-wrap p-' + s.role, iconSize: [24, 24], iconAnchor: [12, 12], html: '<div class="proj-shell"></div>' }),
            interactive: false, pane: 'superPane'
        }).addTo(map);
        layers.push(trace, proj);
    }

    const rec = shotRender[key] = { layers: layers, raf: null, iv: null, timeout: null, sfx: null, done: false };
    const t0 = performance.now() - elapsed0;
    const tdvSpan = canControl(s.role) ? document.getElementById(s.role + '-res-time') : null;

    // Sons : départ du coup (si le tir vient de partir) puis sifflement
    // de chute programmé pour se terminer exactement à l'impact.
    if (elapsed0 < 1200) SFX.fire();
    const remainS = (dur - elapsed0) / 1000;
    if (remainS > 1.6) {
        const wDur = Math.min(8, Math.max(0.8, remainS * 0.6));
        rec.sfx = SFX.whistle(remainS - wDur, wDur);
    }

    function progress() { return Math.min((performance.now() - t0) / dur, 1); }

    function finalize() {
        if (rec.done) return;
        rec.done = true;
        if (rec.raf) cancelAnimationFrame(rec.raf);
        if (rec.iv) clearInterval(rec.iv);
        if (proj) { try { map.removeLayer(proj); } catch (e) {} }
        explodeAt(s);
        if (navigator.vibrate) navigator.vibrate(300);
        if (tdvSpan) tdvSpan.innerText = s.time.toFixed(1) + " s";
        rec.timeout = setTimeout(() => {
            if (allShots[key]) { disposeShot(key); drawStaticShot(key, s); }
        }, 1250);
    }

    function frame() {
        if (rec.done) return;
        const p = progress();
        const lat = s.start.lat + (s.end.lat - s.start.lat) * p;
        const lng = s.start.lng + (s.end.lng - s.start.lng) * p;

        if (seeTraj && proj) {
            proj.setLatLng([lat, lng]);
            // Altitude parabolique normalisée → échelle du projectile
            const h = 4 * p * (1 - p);
            const shellEl = proj.getElement();
            if (shellEl) {
                const sh = shellEl.querySelector('.proj-shell');
                if (sh) sh.style.transform = 'scale(' + (0.7 + h * 2.0).toFixed(2) + ')';
            }
            if (p - lastTraceP >= 0.02 && trace) { trace.addLatLng([lat, lng]); lastTraceP = p; }
        }
        if (tdvSpan) tdvSpan.innerText = ((dur * (1 - p)) / 1000).toFixed(1) + " s";

        if (p < 1) rec.raf = requestAnimationFrame(frame);
        else finalize();
    }
    rec.raf = requestAnimationFrame(frame);

    // Secours : si l'onglet est masqué (téléphone verrouillé…), requestAnimationFrame
    // est gelé ; ce minuteur garantit que l'impact a bien lieu à l'heure prévue.
    rec.iv = setInterval(() => { if (progress() >= 1) finalize(); }, 500);
}

/* Explosion : visible et audible par tout le monde (flash + onde de choc) */
function explodeAt(s) {
    SFX.explode(s.tnt);
    const px = Math.max(50, Math.min(140, 50 + (s.tnt || 1) * 40));
    const icon = L.divIcon({
        className: 'boom', iconSize: [px, px], iconAnchor: [px / 2, px / 2],
        html: '<div class="ring"></div><div class="flash"></div><div class="core"></div>'
    });
    const mk = L.marker(s.end, { icon: icon, interactive: false, pane: 'superPane' }).addTo(map);
    setTimeout(() => { try { map.removeLayer(mk); } catch (e) {} }, 1300);
}

function adminClearShots() {
    if (isOnlineGame && window.BSMNet) window.BSMNet.clearShots();
    else clearAllShots();
    toast("Carte nettoyée", "ok");
}

/* ═══════════════ LISTES & MÉTÉO ═══════════════ */

function updateLists() {
    ['blue', 'red'].forEach(function (t) {
        const mS = document.getElementById(t + '-mortar');
        if (mS) { const cur = mS.value; mS.innerHTML = ""; mortars.forEach((m, i) => mS.innerHTML += '<option value="' + i + '">' + esc(m.name) + ' (' + esc(m.v0) + ' m/s)</option>'); if (cur && mortars[+cur]) mS.value = cur; }
        const sS = document.getElementById(t + '-shell');
        if (sS) { const cur = sS.value; sS.innerHTML = ""; shells.forEach((s, i) => sS.innerHTML += '<option value="' + i + '">' + esc(s.name) + '</option>'); if (cur && shells[+cur]) sS.value = cur; }
    });
}

function updateWindUI() {
    const a = document.getElementById('wind-arrow');
    if (a) {
        a.style.transform = 'rotate(' + ((wData.d + 180) % 360) + 'deg)';
        const col = wData.s >= 14 ? '#ff4d4d' : (wData.s >= 8 ? '#ffd24d' : '#4dcc66');
        a.style.background = col;
        a.style.color = col;
    }
    const ds = document.getElementById('disp-wind-s'); if (ds) ds.innerText = (+wData.s).toFixed(1);
    const dd = document.getElementById('disp-wind-d'); if (dd) dd.innerText = Math.round(wData.d);
    const dt = document.getElementById('disp-temp'); if (dt) dt.innerText = Math.round(wData.t);
    const h = wData.h != null ? wData.h : 50, p = wData.p != null ? wData.p : 1013;   // anciennes sessions
    const dh = document.getElementById('disp-hum'); if (dh) dh.innerText = Math.round(h);
    const dp = document.getElementById('disp-press'); if (dp) dp.innerText = Math.round(p);
    const hud = document.getElementById('hud-wind');
    if (hud) hud.textContent = 'Vent ' + (+wData.s).toFixed(1) + ' m/s · ' + String(Math.round(wData.d)).padStart(3, '0') + '° · ' + Math.round(wData.t) + ' °C';
}

function pushWeather(nd) {
    if (isOnlineGame && window.BSMNet) window.BSMNet.updateWeather(nd);
    else { wData = nd; updateWindUI(); refreshOwnAims(); }
}

function fetchWeather() {
    const c = document.getElementById('city-name').value.trim();
    if (!c) return toast("Entrez un nom de ville", "warn");
    fetch('https://api.openweathermap.org/data/2.5/weather?q=' + encodeURIComponent(c) + '&appid=94b2084cd828888feee5f1cb06d77c6d&units=metric')
        .then(r => r.json())
        .then(d => {
            if (!d || !d.wind || !d.main) throw new Error(d && d.message ? d.message : "réponse invalide");
            pushWeather({ s: d.wind.speed, d: d.wind.deg || 0, t: d.main.temp, h: d.main.humidity, p: d.main.grnd_level || d.main.pressure });
            toast("Météo « " + d.name + " » appliquée", "ok");
        })
        .catch(e => toast("Météo indisponible : " + e.message, "err"));
}

function applyManualWeather() {
    const s = parseFloat(document.getElementById('man-wind-s').value);
    const d = parseFloat(document.getElementById('man-wind-d').value);
    const t = parseFloat(document.getElementById('man-temp').value);
    const h = parseFloat(document.getElementById('man-hum').value);
    const p = parseFloat(document.getElementById('man-press').value);
    pushWeather({
        s: isNaN(s) ? wData.s : s,
        d: isNaN(d) ? wData.d : ((d % 360) + 360) % 360,
        t: isNaN(t) ? wData.t : t,
        h: isNaN(h) ? (wData.h != null ? wData.h : 50) : Math.max(1, Math.min(100, h)),
        p: isNaN(p) ? (wData.p != null ? wData.p : 1013) : Math.max(500, Math.min(1100, p))
    });
    toast("Météo manuelle appliquée", "ok");
}

function updateSettings(key, val) {
    if (isOnlineGame && window.BSMNet) window.BSMNet.updateSettings(key, val);
    else applySetting(key, val);
}

/* Application locale d'un réglage (direct ou reçu du réseau) */
function applySetting(key, val) {
    if (key === 'weather') { const cb = document.getElementById('enable-weather'); if (cb) cb.checked = !!val; refreshOwnAims(); }
    if (key === 'dispersion') { const cb = document.getElementById('enable-dispersion'); if (cb) cb.checked = !!val; refreshOwnAims(); }
    if (key === 'revealEnemy') {
        settings.revealEnemy = !!val;
        const cb = document.getElementById('enable-reveal'); if (cb) cb.checked = !!val;
        applyVisibility();
        if (myIdentity && myIdentity.role !== 'admin' && myIdentity.role !== 'obs') {
            toast(val ? "L'admin a révélé les mortiers ennemis" : "Les mortiers ennemis sont de nouveau masqués", "warn");
        }
    }
    if (key === 'counterBattery') {
        const was = settings.counterBattery;
        settings.counterBattery = !!val;
        const cb = document.getElementById('enable-cb'); if (cb) cb.checked = !!val;
        updateCBZones();
        if (was !== !!val && myIdentity && myIdentity.role !== 'admin' && myIdentity.role !== 'obs') {
            toast(val ? "Contre-batterie activée : les départs de tirs ennemis seront localisés" : "Contre-batterie désactivée", "warn");
        }
    }
    if (key === 'decalMax') {
        settings.decalMax = Math.max(0, parseInt(val) || 0);
        const el = document.getElementById('set-decal-max'); if (el) el.value = settings.decalMax;
        enforceShotLimits();
    }
    if (key === 'decalTtl') {
        settings.decalTtl = Math.max(0, parseFloat(val) || 0);
        const el = document.getElementById('set-decal-ttl'); if (el) el.value = settings.decalTtl;
        enforceShotLimits();
    }
}

/* ═══════════════ ARSENAL ═══════════════ */

function addMortar() {
    const name = document.getElementById('new-m-name').value.trim();
    const v0 = parseFloat(document.getElementById('new-m-v0').value);
    if (!name || !(v0 > 0)) return toast("Nom et V0 valides requis", "warn");
    const m = { name: name, v0: v0 };
    if (isOnlineGame && window.BSMNet) window.BSMNet.addArsenal('mortars', m);
    else { mortars.push(m); updateLists(); }
    document.getElementById('new-m-name').value = ""; document.getElementById('new-m-v0').value = "";
    toast("Mortier « " + name + " » ajouté", "ok");
}

function addShell() {
    const name = document.getElementById('new-s-name').value.trim();
    const w = parseFloat(document.getElementById('new-s-w').value);
    if (!name || !(w > 0)) return toast("Nom et poids valides requis", "warn");
    const s = {
        name: name, w: w,
        disp: parseFloat(document.getElementById('new-s-disp').value) || 1.0,
        tnt: parseFloat(document.getElementById('new-s-tnt').value) || 1.0
    };
    if (isOnlineGame && window.BSMNet) window.BSMNet.addArsenal('shells', s);
    else { shells.push(s); updateLists(); }
    document.getElementById('new-s-name').value = ""; document.getElementById('new-s-w').value = "";
    toast("Obus « " + name + " » ajouté", "ok");
}

/* ═══════════════ PANNEAUX ═══════════════ */

function openPanel(id) {
    document.getElementById(id).classList.add('open');
    syncNavActive();
}

function closePanel(id) {
    document.getElementById(id).classList.remove('open');
    syncNavActive();
}

function closeAllPanels() {
    document.querySelectorAll('.draggable-panel').forEach(p => p.classList.remove('open'));
    syncNavActive();
}

function togglePanel(id) {
    const p = document.getElementById(id);
    const wasOpen = p.classList.contains('open');
    if (isMobile()) closeAllPanels();
    if (!wasOpen) openPanel(id);
    else if (!isMobile()) closePanel(id);
}

function syncNavActive() {
    document.querySelectorAll('.icon-btn[data-panel]').forEach(b => {
        const p = document.getElementById(b.dataset.panel);
        b.classList.toggle('active', !!p && p.classList.contains('open'));
    });
}

function makeDrag(elId, headId) {
    const el = document.getElementById(elId), head = document.getElementById(headId);
    if (!el || !head) return;
    let p1 = 0, p2 = 0, p3 = 0, p4 = 0;
    head.onmousedown = (e) => {
        if (e.target.closest('.close-btn')) return;
        e.preventDefault();
        p3 = e.clientX; p4 = e.clientY;
        // Fige la position calculée avant de retirer les transforms de centrage
        const r = el.getBoundingClientRect();
        el.style.transform = "none"; el.style.top = r.top + "px"; el.style.left = r.left + "px";
        el.style.right = "auto"; el.style.bottom = "auto";
        document.onmouseup = stop; document.onmousemove = drag;
    };
    function drag(e) {
        e.preventDefault();
        p1 = p3 - e.clientX; p2 = p4 - e.clientY; p3 = e.clientX; p4 = e.clientY;
        el.style.top = (el.offsetTop - p2) + "px"; el.style.left = (el.offsetLeft - p1) + "px";
    }
    function stop() { document.onmouseup = null; document.onmousemove = null; }
}

/* ═══════════════ COPIE ═══════════════ */

function copyText(txt, okMsg) {
    if (!txt || txt === '--') return;
    const done = () => toast(okMsg || "Copié : " + txt, "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
    } else fallbackCopy(txt, done);
}
function fallbackCopy(txt, done) {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    ta.remove();
}
function copyVal(el) { copyText(el.innerText); }

/* ═══════════════ ANALYSE & TABLES ═══════════════ */

function openAnalysis(t) {
    const d = teams[t].lastShot;
    if (!d) return toast("Aucun tir " + TEAM_LABEL[t] + " enregistré", "warn");
    const cells = [
        ["Mortier", d.mortar], ["Obus", d.shell],
        ["Distance", Math.round(d.dist) + " m"], ["Apogée", Math.round(d.hMax) + " m"],
        ["Temps de vol", d.time.toFixed(1) + " s"], ["Dérive vent", Math.round(d.drift) + " m"],
        ["Azimut", d.az + "°"], ["Hausse", d.el + "°"]
    ];
    document.getElementById('data-text-content').innerHTML = cells.map(c =>
        '<div class="data-cell"><div class="k">' + esc(c[0]) + '</div><div class="v">' + esc(c[1]) + '</div></div>').join('');
    openPanel('data-modal');
    setTimeout(() => drawCharts(d, t), 60);
}

function prepCanvas(c) {
    const dpr = window.devicePixelRatio || 1;
    const w = c.offsetWidth, h = c.offsetHeight;
    c.width = w * dpr; c.height = h * dpr;
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    return [x, w, h];
}

function drawCharts(d, t) {
    const col = teamColor(t || 'blue');
    // ── Profil (altitude) ──
    const c1 = document.getElementById('profileChart');
    if (c1 && c1.offsetWidth) {
        const [x1, w, h] = prepCanvas(c1);
        const padL = 8, padB = 14, padT = 12;
        x1.strokeStyle = '#2a3333';
        x1.beginPath(); x1.moveTo(padL, h - padB); x1.lineTo(w - padL, h - padB); x1.stroke();
        x1.strokeStyle = col; x1.lineWidth = 2; x1.beginPath();
        for (let i = 0; i <= 100; i++) {
            const p = i / 100;
            const y = 4 * d.hMax * p * (1 - p);
            const px = padL + p * (w - 2 * padL);
            const py = (h - padB) - (y / d.hMax) * (h - padB - padT);
            i === 0 ? x1.moveTo(px, py) : x1.lineTo(px, py);
        }
        x1.stroke();
        x1.fillStyle = '#9a9f9f'; x1.font = '10px "JetBrains Mono", monospace';
        x1.fillText("apogée " + Math.round(d.hMax) + " m", w / 2 - 34, padT + 2);
        x1.fillText("0", padL, h - 3);
        x1.fillText(Math.round(d.dist) + " m", w - padL - 44, h - 3);
    }
    // ── Vue de dessus (dérive) ──
    const c2 = document.getElementById('topChart');
    if (c2 && c2.offsetWidth) {
        const [x2, w, h] = prepCanvas(c2);
        const cx = w / 2;
        x2.strokeStyle = '#2a3333'; x2.setLineDash([4, 4]);
        x2.beginPath(); x2.moveTo(cx, h - 8); x2.lineTo(cx, 8); x2.stroke();
        x2.setLineDash([]);
        const side = Math.sin((d.windDirRel + 180) * Math.PI / 180);
        const off = Math.max(-w / 2 + 10, Math.min(w / 2 - 10, d.drift * side));
        x2.strokeStyle = col; x2.lineWidth = 2;
        x2.beginPath(); x2.moveTo(cx, h - 8);
        x2.quadraticCurveTo(cx, h / 2, cx + off, 8);
        x2.stroke();
        x2.fillStyle = '#ffd24d';
        x2.beginPath(); x2.arc(cx + off, 8, 3.5, 0, Math.PI * 2); x2.fill();
        x2.fillStyle = '#9a9f9f'; x2.font = '10px "JetBrains Mono", monospace';
        x2.fillText("axe de tir", cx + 6, h - 12);
        x2.fillText("dérive " + Math.round(d.drift) + " m", 8, 14);
    }
}

function genTable(t) {
    const m = mortars[+document.getElementById(t + '-mortar').value];
    if (!m) return toast("Sélectionnez un mortier", "warn");
    const v0 = parseFloat(m.v0);
    const dAlt = getDeltaAlt(t);
    const b = document.getElementById('rt-body');
    b.innerHTML = "";
    for (let a = 85; a >= 45; a--) {
        const f = flight(v0, a, 3, 0, 15, false, dAlt);
        if (f.time <= 0) continue;
        b.innerHTML += '<tr><td>' + a + '°</td><td>' + Math.round(f.dist) + ' m</td><td>' + f.time.toFixed(1) + ' s</td></tr>';
    }
    document.getElementById('rt-title').innerText = "Table de tir — " + m.name + (dAlt ? " (Δalt " + (dAlt > 0 ? "+" : "") + dAlt + " m)" : "");
    openPanel('range-table-modal');
}

/* ═══════════════ OUTILS CARTE ═══════════════ */

document.getElementById('overlay-up').addEventListener('change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = function (ev) {
        const b = map.getBounds().pad(-0.3);
        if (imgOv) delOverlay();
        imgOv = L.imageOverlay(ev.target.result, b, { opacity: parseFloat(document.getElementById('op-range').value) || 0.7, interactive: true }).addTo(map);
        const ic = L.divIcon({ className: 'anchor-icon', iconSize: [12, 12] });
        ancTL = L.marker(b.getNorthWest(), { draggable: true, icon: ic }).addTo(map);
        ancBR = L.marker(b.getSouthEast(), { draggable: true, icon: ic }).addTo(map);
        const icC = L.divIcon({ className: 'center-handle-icon', iconSize: [20, 20] });
        ancC = L.marker(b.getCenter(), { draggable: true, icon: icC }).addTo(map);
        function upA() { if (imgOv) { const nb = L.latLngBounds(ancTL.getLatLng(), ancBR.getLatLng()); imgOv.setBounds(nb); ancC.setLatLng(nb.getCenter()); } }
        function upC() {
            if (!imgOv) return;
            const oC = imgOv.getBounds().getCenter(); const nC = ancC.getLatLng();
            const ld = nC.lat - oC.lat; const lg = nC.lng - oC.lng; const bb = imgOv.getBounds();
            const nB = L.latLngBounds([bb.getNorth() + ld, bb.getWest() + lg], [bb.getSouth() + ld, bb.getEast() + lg]);
            imgOv.setBounds(nB); ancTL.setLatLng(nB.getNorthWest()); ancBR.setLatLng(nB.getSouthEast());
        }
        ancTL.on('drag', upA); ancBR.on('drag', upA); ancC.on('drag', upC);
        toast("Overlay chargé — ajustez avec les poignées", "ok");
    };
    r.readAsDataURL(f);
});

function delOverlay() {
    if (imgOv) { [imgOv, ancTL, ancBR, ancC].forEach(l => { try { map.removeLayer(l); } catch (e) {} }); imgOv = null; }
    document.getElementById('overlay-up').value = "";
}

document.getElementById('op-range').addEventListener('input', function (e) { if (imgOv) imgOv.setOpacity(e.target.value); });

document.getElementById('tool-upload').addEventListener('change', function (e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = function (ev) {
        toolImageSrc = ev.target.result;
        if (toolMarker) { toggleProtractor(); toggleProtractor(); }
        toast("Calque chargé", "ok");
    };
    r.readAsDataURL(f);
});

function toggleProtractor() {
    if (toolMarker) { map.removeLayer(toolMarker); toolMarker = null; return; }
    if (!toolImageSrc) return toast("Importez d'abord une image de rapporteur", "warn");
    const size = parseInt(document.getElementById('tool-size').value) || 300;
    const rot = document.getElementById('tool-rot').value || 0;
    const pIcon = L.divIcon({
        className: 'visual-tool-container',
        html: '<img src="' + toolImageSrc + '" id="tool-img" style="width:100%; height:100%; transform:rotate(' + rot + 'deg);" draggable="false">',
        iconSize: [size, size], iconAnchor: [size / 2, size / 2]
    });
    toolMarker = L.marker(map.getCenter(), { draggable: true, icon: pIcon }).addTo(map);
}

function updateTool(val, type) {
    if (!toolMarker) return;
    if (type === 'rot') {
        const img = document.getElementById('tool-img');
        if (img) img.style.transform = 'rotate(' + val + 'deg)';
    } else {
        const s = parseInt(val);
        const rot = document.getElementById('tool-rot').value;
        const newIcon = L.divIcon({
            className: 'visual-tool-container',
            html: '<img src="' + toolImageSrc + '" id="tool-img" style="width:100%; height:100%; transform:rotate(' + rot + 'deg);" draggable="false">',
            iconSize: [s, s], iconAnchor: [s / 2, s / 2]
        });
        toolMarker.setIcon(newIcon);
    }
}

/* ═══════════════ PWA ═══════════════ */

if ('serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    });
}
