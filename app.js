/* ════════════════════════════════════════════════════════════
   B.S.M. — Bravo Sierra Mortar · Logique de jeu (v62)
   ════════════════════════════════════════════════════════════ */

/* ─────────── État global ─────────── */
/* Valeurs de jeu pour l'airsoft, pas des données d'armes réelles. Nouveaux venus en fin de liste : les index d'origine ne bougent pas. */
var mortars = [{ name: "81mm LLR", v0: 250, cal: 81 }, { name: "120mm RT", v0: 320, cal: 120 },
    { name: "60mm Commando", v0: 150, cal: 60 }, { name: "50mm Léger", v0: 80, cal: 50 }];
var shells  = [{ name: "HE", w: 4.2, disp: 1.0, tnt: 1.0, cals: [81, 120] }, { name: "SMK", w: 3.8, disp: 1.5, tnt: 0.5, smoke: true, cals: [81, 120] },
    { name: "HE 60", w: 2.4, disp: 0.9, tnt: 0.6, cals: [60] }, { name: "SMK 60", w: 2.2, disp: 1.3, tnt: 0.3, smoke: true, cals: [60] },
    { name: "HE 50", w: 2.0, disp: 0.8, tnt: 0.4, cals: [50] }, { name: "SMK 50", w: 1.8, disp: 1.2, tnt: 0.2, smoke: true, cals: [50] },
    { name: "IEM", w: 4.0, disp: 1.0, tnt: 1.0, fx: 'emp' }, { name: "Toxique", w: 3.8, disp: 1.2, tnt: 1.0, fx: 'gas' }];
/* Obus spéciaux, proposés si l'admin les active. Ils laissent une zone ; MapLink l'applique aux joueurs. Mêmes couleurs que lui. */
const FX = { emp: { name: 'IEM', color: '#38bdf8' }, gas: { name: 'Toxique', color: '#4ade80' } };
const FX_LIMITS = { empRadius: [10, 1000], empMin: [1, 60], gasRadius: [10, 500], gasMin: [1, 60], gasDelay: [0, 600] };   // m, min, m, min, s
const ARSENAL = { mortars: mortars, shells: shells };   // fournis d'origine, non supprimables
var wData   = { s: 5, d: 45, t: 15, h: 50, p: 1013 };   // vent m/s, origine °, °C, humidité %, hPa ; g = rafales m/s, absent ou 0 = aucune ; src et at = lieu suivi et heure du relevé, absents si saisie à la main
var settings = { revealEnemy: false, counterBattery: false, decalMax: 30, decalTtl: 0, smokeMin: 3, cease: false, ammo: 0, reload: 0,
    emp: false, empRadius: 100, empMin: 5, gas: false, gasRadius: 40, gasMin: 3, gasDelay: 30, gasWind: true, gusts: true,
    realistic: false, spotterBlue: '', spotterRed: '', mortarBlue: '', mortarRed: '',
    showWind: false, toolKestrel: true, toolK4500: true, toolProtractor: true, toolDraw: true, toolTables: true, toolOverlay: true, toolGrid: true };
/* Ce que l'admin laisse aux équipes. Dans la page, data-kit="clé" marque ce qui disparaît avec (plusieurs clés : quand toutes sont retirées). */
const PLAYER_KIT = { showWind: 'Affichage du vent', toolKestrel: 'Kestrel 5700', toolK4500: 'Kestrel 4500', toolProtractor: 'Rapporteur', toolDraw: 'Dessin tactique', toolTables: 'Tables de tir', toolOverlay: 'Fond de carte', toolGrid: 'Grille' };
var fired = { blue: { n: 0, at: 0 }, red: { n: 0, at: 0 } };   // obus tirés et heure (serveur) du dernier
var roster = [];                                               // joueurs connectés : { name, role }
var clockOffset = 0;                                           // horloge du serveur − horloge de l'appareil, en ms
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
var toolMarker = null, toolImageSrc = 'rapporteur.svg';   // remplaçable par une image importée
var dm = null, tl = null, cl = null;
var drawLayer = null;
var lobbyScanner = null;

const TEAM_LABEL = { blue: "BLEU", red: "ROUGE" };
const TEAM_ICON  = { blue: { url: 'image_7.png', size: [38, 26] }, red: { url: 'image_8.png', size: [32, 29] } };

function teamColor(t) { return t === 'blue' ? '#4da3ff' : '#ff4d4d'; }
function isMobile() { return window.innerWidth <= 768; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
/* Unités de ce téléphone : angles (azimut et hausse) en degrés ou en millièmes (6400 par tour), coordonnées en degrés décimaux, MGRS ou UTM.
   Partout ailleurs (tirs, base, partage) les angles restent en degrés. */
var units = { az: 'deg', coord: 'dd' };
const MIL = 6400 / 360;
function isMil() { return units.az === 'mil'; }
function azDeg(v) { return isMil() ? Math.round(v / MIL * 100) / 100 : v; }   // champ → degrés
function azShow(deg) { return isMil() ? Math.round(deg * MIL) : Math.round(deg * 10) / 10; }   // degrés → champ
function fmtAz(deg) { return azShow(deg) + (isMil() ? ' mil' : '°'); }
function fmtLatLng(p) { return p ? formatCoords(p.lat, p.lng, units.coord) : "--"; }
function isOrganizer() { return myIdentity && (myIdentity.role === 'admin' || myIdentity.role === 'obs'); }
function allowed(kit) { return isOrganizer() || settings[kit]; }

/* Lien GPS : Plans sur iPhone/iPad (geo: n'y est pas fiable), geo: sur Android (appli GPS au choix), Google Maps sur PC */
function gpsUrl(lat, lng) {
    const c = lat.toFixed(6) + ',' + lng.toFixed(6), ua = navigator.userAgent;
    // un iPad se présente comme un Mac : l'écran tactile le trahit
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
        return 'https://maps.apple.com/?ll=' + c + '&q=Impact%20BSM';
    }
    if (/Android|Mobile/i.test(ua)) return 'geo:' + c + '?q=' + c + '(Impact%20BSM)';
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
/* Web Audio : départ et explosion enregistrés, sifflement et alerte synthétisés. */

const SFX = {
    ctx: null,
    enabled: localStorage.getItem('bsm-sound') !== '0',

    /* Volumes maîtres — ajustez ici (0 à 1) */
    vol: { fire: 0.9, whistle: 0.03, explode: 1.0 },

    ensure() {
        if (!this.enabled) return null;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) { try { this.ctx = new AC(); } catch (e) { return null; } this.load(this.ctx, 'tir.mp3'); this.load(this.ctx, 'explosion.mp3'); }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
    },

    /* Enregistrements, chargés dès le premier geste pour être prêts à temps.
       Un échec de chargement sera retenté à la lecture suivante. */
    samples: {},
    load(ctx, file) {
        if (!this.samples[file]) {
            this.samples[file] = fetch(file)
                .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
                .then(b => new Promise((ok, ko) => ctx.decodeAudioData(b, ok, ko)))
                .catch(() => { this.samples[file] = null; });
        }
        return this.samples[file];
    },
    play(file, volume) {
        const ctx = this.ensure(); if (!ctx) return;
        const asked = Date.now();
        this.load(ctx, file).then(buf => {
            if (!buf || !this.enabled || Date.now() - asked > 1000) return;   // trop tard : pas de son décalé
            const src = ctx.createBufferSource(), g = ctx.createGain();
            src.buffer = buf;
            g.gain.value = volume;
            src.connect(g); g.connect(ctx.destination);
            src.start();
        });
    },

    fire() { this.play('tir.mp3', this.vol.fire); },
    /* Volume selon le TNT */
    explode(tnt) { this.play('explosion.mp3', Math.min(1.0, 0.55 + (parseFloat(tnt) || 1) * 0.25) * this.vol.explode); },

    /* Cessez-le-feu : trois coups de corne */
    alarm() {
        const ctx = this.ensure(); if (!ctx) return;
        for (let i = 0; i < 3; i++) {
            const t = ctx.currentTime + i * 0.7, o = ctx.createOscillator(), g = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = 420;
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
            g.gain.setValueAtTime(0.35, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
            o.connect(g); g.connect(ctx.destination);
            o.start(t); o.stop(t + 0.6);
        }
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
    const link = gpsUrl(lat, lng);   // une notification ne sait pas ouvrir geo:
    const mapsUrl = link.startsWith('geo:') ? 'https://maps.google.com/?q=' + lat.toFixed(6) + ',' + lng.toFixed(6) : link;
    const title = 'TIR ' + TEAM_LABEL[shot.role] + (FX[shot.fx] ? ' (' + FX[shot.fx].name + ')' : '') + ' — impact dans ' + Math.round(shot.time || 0) + ' s';
    const body = 'Impact : ' + fmtLatLng(shot.end) + '\nToucher pour ouvrir dans le GPS';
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

var pendingRole = 'admin';                  // poste choisi avec un code orga
var teamCodes = {}, justCreated = false;    // teamCodes = { blue, red, orga }, reçus du serveur
const CODE_LABEL = { blue: 'Équipe bleue', red: 'Équipe rouge', orga: 'Organisateurs', session: 'Session MapLink' };

const ROLE_LABEL = { admin: 'Admin', obs: 'Observateur', blue: 'Cdt Bleu', red: 'Cdt Rouge' };

/* 6 caractères, sans I, O, 0 ni 1 : ils se dictent à la radio sans confusion */
function newCode() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => abc[b % 32]).join('');
}

/* Code tapé, ou contenu dans un lien d'invitation (…?code=ABC234) */
function readCode(txt) {
    const m = /[?&]code=([^&#]+)/.exec(txt);
    return (m ? m[1] : txt).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function showSection(id) {
    document.querySelectorAll('.mode-section').forEach(el => el.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

function openCreateMenu() { showSection('lobby-create'); }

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
    justCreated = true;
    launchGame(newCode(), pseudo, 'admin');
}

/* Le code fixe la partie et le poste : bleu, rouge, ou organisateur (qui choisit admin ou observateur) */
async function submitJoin() {
    const code = readCode(document.getElementById('join-seed-input').value);
    const p = document.getElementById('join-pseudo').value.trim();
    if (!code || !p) return toast("Code et pseudo requis", "warn");
    if (!window.BSMNet) return toast("Réseau indisponible : le code ne peut pas être vérifié", "err");
    let found;
    try { found = await window.BSMNet.lookup(code); }
    catch (e) { return toast("Erreur réseau : code non vérifié, réessayez", "err"); }
    if (!found) return toast("Code inconnu : vérifiez-le auprès de l'organisateur", "err");
    if (found.session) return toast("C'est le code de session, réservé à MapLink : demandez un code d'équipe ou orga", "warn");
    if (found.role) return launchGame(found.seed, p, found.role);
    const poste = document.getElementById('join-role');
    if (poste.hidden) { poste.hidden = false; return toast("Code organisateur reconnu : choisissez votre poste, puis Rejoindre", "ok"); }
    launchGame(found.seed, p, pendingRole);
}

function startScanner() {
    if (typeof Html5QrcodeScanner === 'undefined') return toast("Scanner indisponible hors-ligne", "err");
    try {
        document.getElementById('reader').style.display = 'block';
        lobbyScanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: 220 });
        lobbyScanner.render((txt) => {
            document.getElementById('join-seed-input').value = readCode(txt);
            document.getElementById('join-role').hidden = true;
            stopScanner();
            toast("Code scanné : " + readCode(txt), "ok");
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

/* Ouvert par un lien d'invitation : le code est déjà rempli */
if (/[?&]code=/.test(location.search)) {
    openJoinMenu();
    document.getElementById('join-seed-input').value = readCode(location.search);
}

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
    setRoster([{ name: pseudo, role: role }]);
}

/* ─────────── Parties gardées sur l'appareil ─────────── */
/* bsm-games : les 3 dernières parties, la plus récente d'abord. bsm-open : celle où l'on joue, reprise d'office quand la
   page se recharge. En ligne, tout revient du serveur ; une partie locale n'existe qu'ici, donc avec tout son contenu. */
var resuming = null, gameReady = false;   // gameReady : partie relue en entier, on peut l'enregistrer sans rien écraser

function readGames() {
    try { const g = JSON.parse(localStorage.getItem('bsm-games')); return Array.isArray(g) ? g : []; } catch (e) { return []; }
}
function writeGames(list) { try { localStorage.setItem('bsm-games', JSON.stringify(list.slice(0, 3))); } catch (e) {} }

/* Dans l'onglet (rechargement) et sur l'appareil (téléphone qui a fermé l'application) ; null = plus de partie ouverte */
function markOpen(id) {
    try { [sessionStorage, localStorage].forEach(s => { if (id) s.setItem('bsm-open', id); else s.removeItem('bsm-open'); }); } catch (e) {}
}

function gameId() { return (isOnlineGame ? '' : 'L-') + currentSeed; }

function saveGame() {
    if (!gameReady || !map) return;
    const c = map.getCenter(), g = { id: gameId(), seed: currentSeed, name: myIdentity.name, role: myIdentity.role, at: Date.now(), view: [c.lat, c.lng, map.getZoom()] };
    if (!isOnlineGame) g.local = {
        wData: wData, fired: fired, shots: allShots, seq: localShotSeq, objectives: objectives, pos: { blue: teams.blue.pos, red: teams.red.pos },
        settings: Object.assign({ weather: document.getElementById('enable-weather').checked, dispersion: document.getElementById('enable-dispersion').checked }, settings),
        mortars: mortars.filter(x => x.key), shells: shells.filter(x => x.key)
    };
    writeGames([g].concat(readGames().filter(x => x.id !== g.id)));
    markOpen(g.id);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveGame(); });
window.addEventListener('pagehide', saveGame);

function restoreLocal(l) {
    wData = l.wData; updateWindUI();
    setArsenal('mortars', l.mortars); setArsenal('shells', l.shells);
    Object.keys(l.settings).forEach(k => applySetting(k, l.settings[k]));
    ['blue', 'red'].forEach(t => { if (l.pos[t]) { teams[t].pos = l.pos[t]; renderTeamMarker(t); updatePosDisplay(t); } });
    applyFired(l.fired);
    localShotSeq = l.seq;
    Object.keys(l.shots).forEach(k => ingestShot(k, l.shots[k]));
    applyObjectives(l.objectives);
}

async function resumeGame(id) {
    const g = readGames().find(x => x.id === id);
    if (!g || myIdentity || resuming) return;
    if (g.local) return startLocal(g.seed, g.name, g.role);
    resuming = id; renderGames();
    let found = null, err = '';
    try { found = await window.BSMNet.lookup(g.seed); } catch (e) { err = "Réseau trop faible : touchez « Reprendre » pour réessayer"; }
    // Sans réponse, ou si le joueur a ouvert un autre menu entre-temps, on reste à l'accueil
    if (found && !myIdentity && document.getElementById('lobby-main').classList.contains('active')) return launchGame(g.seed, g.name, g.role);
    resuming = null;
    if (!found && !err) { writeGames(readGames().filter(x => x.id !== id)); err = "Cette partie n'existe plus"; }
    renderGames();
    if (!found) toast(err, "err");
}

/* Le module réseau ne se charge qu'à l'ouverture de la page : sans lui, on la recharge */
function tapResume(id) {
    const list = readGames(), g = list.find(x => x.id === id);
    if (!g || g.local || window.BSMNet) return resumeGame(id);
    g.at = Date.now(); writeGames(list); markOpen(id); location.reload();
}

function forgetGame(id) {
    if (!confirm("Retirer cette partie de l'accueil ?")) return;
    writeGames(readGames().filter(x => x.id !== id));
    renderGames();
}

function renderGames() {
    document.getElementById('lobby-games').innerHTML = readGames().map(g => {
        const key = ' data-id="' + esc(g.id) + '"', when = new Date(g.at).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        return '<div class="game-row"><button class="menu-entry"' + key + ' onclick="tapResume(this.dataset.id)"><strong>' + (resuming === g.id ? 'Reprise…' : 'Reprendre') + '</strong><span>' +
            esc(g.name) + ' · ' + esc(ROLE_LABEL[g.role] || g.role) + (g.local ? ' · partie locale' : '') + '<br>' + when + '</span></button>' +
            '<button class="close-btn" aria-label="Retirer cette partie" title="Retirer cette partie"' + key + ' onclick="forgetGame(this.dataset.id)">' + icon('trash') + '</button></div>';
    }).join('');
}
renderGames();
if (readGames().length) ['create-pseudo', 'join-pseudo'].forEach(id => { document.getElementById(id).value = readGames()[0].name; });

/* Au rechargement : retour dans la partie. Sur téléphone, aussi quand l'application a été fermée, pendant 24 h.
   Un lien d'invitation passe avant. */
function autoResume() {
    let id = null;
    try { id = sessionStorage.getItem('bsm-open') || (window.matchMedia('(pointer: coarse)').matches ? localStorage.getItem('bsm-open') : null); } catch (e) {}
    const g = readGames().find(x => x.id === id);
    if (!g || /[?&]code=/.test(location.search) || Date.now() - g.at > 24 * 3600e3) return;
    if (!g.local && !window.BSMNet) return toast("Réseau indisponible : touchez « Reprendre » une fois connecté", "err");
    resumeGame(id);
}
document.addEventListener('DOMContentLoaded', autoResume);   // après net.js, chargé ou non

function quitGame() {
    if (!confirm("Quitter la partie ? Vous pourrez la reprendre depuis l'accueil.")) return;
    saveGame();
    gameReady = false;
    markOpen(null);
    location.replace(location.pathname);
}

/* Transition lobby → jeu, commune aux modes local et en ligne */
function enterGame(seed, pseudo, role, online) {
    myIdentity = { name: pseudo, role: role };
    currentSeed = seed;
    isOnlineGame = !!online;
    const back = readGames().find(g => g.id === gameId());   // déjà venu : même endroit de la carte
    if (/[?&]code=/.test(location.search)) window.history.replaceState(null, '', location.pathname);   // recharger ne doit pas redemander le code
    document.body.classList.add('role-' + role);
    applyKit();
    applyBlind();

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
        if (back && back.view) map.setView([back.view[0], back.view[1]], back.view[2]);
        updateLists();
        updateWindUI();
        renderSessionInfo();
        const sc = document.getElementById('enable-sound');
        if (sc) sc.checked = SFX.enabled;
        document.getElementById('enable-grid').checked = gridOn;
        drawGrid();
        renderObjectives();
        pickObjModel();
        initNotifications();
        renderAimZones();
        if (back && back.local) restoreLocal(back.local);
        gameReady = true;
        saveGame();
        if (justCreated && online) openPanel('players-panel');   // les codes à partager
        if (!isMobile()) {
            [["fire-panel", "header-fire"], ["tools-panel", "header-tools"], ["players-panel", "header-pl"],
             ["logs-panel", "header-log"], ["settings-modal", "header-set"], ["data-modal", "header-data"],
             ["range-table-modal", "header-rt"], ["help-panel", "header-help"], ["gear-panel", "header-gear"]].forEach(p => makeDrag(p[0], p[1]));
        }
    }, 350);

    const roleTxt = role === 'admin' ? "ADMIN" : (role === 'obs' ? "OBSERVATEUR" : "CDT " + TEAM_LABEL[role]);
    toast(pseudo + " [" + roleTxt + "]", "ok");
}

function showHud() {
    const role = ROLE_LABEL[myIdentity.role] || myIdentity.role;
    document.getElementById('hud').classList.add('on');
    document.getElementById('hud-live').classList.toggle('online', isOnlineGame);
    document.getElementById('hud-mode').textContent = isOnlineGame ? 'En direct' : 'Local';
    document.getElementById('hud-name').textContent = myIdentity.name;
    document.getElementById('hud-role').textContent = role;
    document.getElementById('cease-btn').hidden = !isOrganizer();
    showHudCode();
    updateWindUI();
}

/* Trois codes à partager (bleu, rouge, orga). Le code de session, lui, identifie la partie :
   il sert seulement à la relier dans BSE MapLink et ne permet pas d'y entrer.
   shortcut: les codes évitent l'erreur et la curiosité, pas un joueur qui fouille la base Firebase ;
   pour l'empêcher vraiment, il faudra des comptes et des règles de sécurité côté serveur. */
function codeOf(k) { return k === 'session' ? currentSeed : (teamCodes[k] || ''); }

function applyTeamCodes(codes) {
    if (['blue', 'red', 'orga'].every(k => codes[k] === teamCodes[k])) return;
    teamCodes = codes;
    renderSessionInfo();
    showHudCode();
}

/* Un commandant voit le code de son équipe ; un organisateur, l'accès à tous les codes */
function showHudCode() {
    const b = document.getElementById('hud-code');
    b.style.display = isOnlineGame ? '' : 'none';
    b.textContent = isOrganizer() ? 'CODES' : codeOf(myIdentity.role);
}

function renderSessionInfo() {
    const box = document.getElementById('session-info');
    if (!box) return;
    if (!isOnlineGame) { box.innerHTML = '<div class="lbl">Partie locale : aucun code à partager</div>'; return; }
    const keys = isOrganizer() ? ['blue', 'red', 'orga', 'session'] : [myIdentity.role];
    box.innerHTML = keys.map(k =>
        '<div class="code-row"><div class="lbl">Code · ' + CODE_LABEL[k] + '</div>' +
        '<button class="code code-' + k + '" onclick="copyCode(\'' + k + '\')" title="Copier le code">' + esc(codeOf(k) || '…') + '</button>' +
        (k === 'session' ? '<p class="hint">À saisir dans BSE MapLink pour relier la partie. Il ne permet pas de la rejoindre.</p>' :
            '<div class="btn-row"><button class="action-btn" onclick="shareCode(\'' + k + '\')">Partager</button>' +
            '<button class="action-btn" onclick="showQR(\'' + k + '\')">QR code</button></div>') +
        (k === 'orga' ? '<p class="hint">Donne accès à tout : à réserver aux organisateurs.</p>' : '') +
        '</div>').join('') + '<div id="session-qr"></div>';
}

function joinUrl(k) { return location.origin + location.pathname + '?code=' + codeOf(k); }

function copyCode(k) { copyText(codeOf(k), "Code copié · " + CODE_LABEL[k]); }

function shareCode(k) {
    if (!codeOf(k)) return;
    const text = 'B.S.M. · ' + CODE_LABEL[k] + ' · code ' + codeOf(k) + '\n' + joinUrl(k);
    if (navigator.share) navigator.share({ text: text }).catch(() => {});
    else copyText(text, "Invitation copiée · " + CODE_LABEL[k]);
}

/* Un seul QR à la fois, avec son nom ; un second appui le masque */
function showQR(k) {
    const box = document.getElementById('session-qr');
    const same = box.dataset.k === k;
    box.innerHTML = '';
    box.dataset.k = '';
    if (same || !codeOf(k)) return;
    if (typeof QRCode === 'undefined') return toast("QR code indisponible hors-ligne", "err");
    box.dataset.k = k;
    new QRCode(box, { text: joinUrl(k), width: 180, height: 180 });
    box.insertAdjacentHTML('beforeend', '<div>' + CODE_LABEL[k] + '</div>');
}

function playerRowHTML(pl) {
    const role = pl.role || 'obs';
    let spot = '';
    if (settings.realistic && (role === 'blue' || role === 'red') && teamSize(role) >= 2) {
        const on = settings[teamKey('spotter', role)] === pl.name;
        if (myIdentity && myIdentity.role === 'admin') spot = '<button type="button" class="spot-btn' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-team="' + role +
            '" data-name="' + esc(pl.name) + '" onclick="toggleSpotter(this.dataset.team, this.dataset.name)">Spotter</button>';
        else if (on) spot = '<span class="spot-btn on">Spotter</span>';
    }
    return '<div class="player-row"><span>' + esc(pl.name) + '</span>' + spot + '<span class="role-badge role-' + esc(role) + '">' + esc(role.toUpperCase()) + '</span></div>';
}

function renderPlayers() {
    const list = document.getElementById('players-list-container');
    if (list) list.innerHTML = roster.map(playerRowHTML).join('') || '<div class="hint" style="padding:8px;">Aucun joueur connecté.</div>';
}

function setRoster(players) {
    roster = players;
    renderPlayers();
    applyBlind();   // le spotter n'en est un que si son équipe est à deux au moins
}

/* ═══════════ MODE RÉALISTE ═══════════ */
/* Les équipes n'ont plus la carte. Seul le spotter désigné par l'organisateur la garde, tant que son équipe
   compte au moins deux joueurs connectés.
   shortcut: le spotter est reconnu à son pseudo (il survit à un rechargement) ; deux homonymes le seraient tous les deux. */
function teamKey(prefix, t) { return prefix + (t === 'blue' ? 'Blue' : 'Red'); }
function teamSize(t) { return roster.filter(p => p.role === t).length; }
function toggleSpotter(t, name) {
    const key = teamKey('spotter', t);
    updateSettings(key, settings[key] === name ? '' : name);
}
function isBlind() {
    const me = myIdentity;
    if (!me || !settings.realistic || isOrganizer()) return false;
    return !(settings[teamKey('spotter', me.role)] === me.name && teamSize(me.role) >= 2);
}

var wasBlind = false;
function applyBlind() {
    const blind = isBlind(), role = myIdentity && myIdentity.role;
    const gunner = settings.realistic && (role === 'blue' || role === 'red');
    document.body.classList.toggle('blind', blind);
    document.body.classList.toggle('sight-on', gunner);
    if (gunner) {   // l'organe de visée prend la place des champs azimut et hausse de son équipe
        const sight = document.getElementById('sight'), grid = document.getElementById(role + '-az').closest('.aim-grid');
        if (grid.previousElementSibling !== sight) grid.before(sight);
        showSight();
    }
    if (blind) { endPick(); closeWheel(); if (dm) toggleDraw(dm); closePanel('data-modal'); }
    if (blind !== wasBlind && gameReady) toast(blind ? "Mode réaliste : la carte est masquée" : "La carte est de nouveau visible", "warn");
    wasBlind = blind;
}

/* Deux molettes réglées à la main : elles écrivent dans les champs azimut et hausse de l'équipe */
const SIGHT_STEP = 0.5, WHEEL_PX = 8;
function sightStep() { return isMil() ? 5 : SIGHT_STEP; }   // un cran de molette
/* Boutons : fin (0,5° ou 1 millième) et gros (10° en azimut, 5° en hausse, ou 100 millièmes) */
function angleButton(which, dir, big) { turnSight(which, dir * (isMil() ? (big ? 100 : 1) : (big ? (which === 'az' ? 10 : 5) : 0.5))); }
function turnSight(which, delta) {
    const t = myIdentity && myIdentity.role;
    if (t !== 'blue' && t !== 'red') return;
    const field = document.getElementById(t + '-' + which), v = (parseFloat(field.value) || 0) + delta;
    const turn = isMil() ? 6400 : 360;
    field.value = Math.round((which === 'az' ? ((v % turn) + turn) % turn : Math.min(azShow(89), Math.max(azShow(10), v))) * 10) / 10;
    queueAim(t);
    showSight();
}
function showSight() {
    const t = myIdentity && myIdentity.role;
    if (t !== 'blue' && t !== 'red') return;
    const [az, el] = ['az', 'el'].map(which => {
        const v = parseFloat(document.getElementById(t + '-' + which).value) || 0, mil = isMil();
        document.getElementById('sight-' + which).textContent = mil ? Math.round(v) + ' mil' : v.toFixed(1).replace('.', ',') + '°';
        document.getElementById('wheel-' + which).style.backgroundPositionX = v / sightStep() * WHEEL_PX + 'px';
        const drum = document.getElementById('drum-' + which);
        drum.classList.toggle('mil', mil);
        drum.innerHTML = drumHTML(v, which === 'az' ? (mil ? 6400 : 360) : 0, mil ? 100 : 5);
        return mil ? v / MIL : v;
    });
    // Paysage dessiné dans la lentille : il défile avec l'azimut et descend un peu quand la hausse monte (45° = posé en bas)
    document.getElementById('lens-land').style.backgroundPosition = -az * 6 + 'px calc(100% + ' + Math.round((el - 45) * 0.4) + 'px)';
}
/* Tambour gradué : la valeur réglée passe devant le repère du milieu. Un nombre tous les `step` ; `turn` = tour complet, 0 pour la hausse. */
function drumHTML(v, turn, step) {
    const base = Math.floor(v / step) * step, u = step / 5;
    let s = '<i style="top:' + (((v / u) % 1) * 5 - 10).toFixed(1) + '%"></i>';
    for (let k = -2; k <= 3; k++) {
        const n = base + step * k;
        if (turn || (n >= 0 && n <= (step === 100 ? 1600 : 90))) s += '<b style="top:' + (50 - (n - v) / u * 5).toFixed(1) + '%">' + (turn ? (n + turn) % turn : n) + '</b>';
    }
    return s;
}
document.querySelectorAll('#sight .wheel').forEach(el => {
    let x = null;
    el.addEventListener('pointerdown', e => { x = e.clientX; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => {
        if (x === null) return;
        const n = Math.trunc((e.clientX - x) / WHEEL_PX);
        if (n) { x += n * WHEEL_PX; turnSight(el.dataset.aim, n * sightStep()); }
    });
    ['pointerup', 'pointercancel'].forEach(name => el.addEventListener(name, () => { x = null; }));
    el.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        turnSight(el.dataset.aim, (e.key === 'ArrowRight' ? 1 : -1) * sightStep());
    });
});

/* ═══════════════════ CARTE ═══════════════════ */

var map = null;
try {
    map = L.map('map', { zoomControl: false, tapHold: /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 }).setView([46.6, 1.88], 6);
    var lySat  = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: '&copy; Esri', maxZoom: 19 }).addTo(map);
    var lyTopo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { attribution: '&copy; OSM &copy; OpenTopoMap', maxZoom: 17 });
    L.control.layers({ "Satellite": lySat, "Topo": lyTopo }, null, { position: 'bottomleft' }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.createPane('superPane');
    map.getPane('superPane').style.zIndex = 700;
    map.getPane('superPane').style.pointerEvents = 'none';
    map.createPane('gridPane');   // au-dessus du fond et de l'overlay, sous les tirs
    map.getPane('gridPane').style.zIndex = 450;
    map.getPane('gridPane').style.pointerEvents = 'none';
    drawLayer = L.layerGroup().addTo(map);
} catch (e) { console.error("Erreur init carte :", e); }

/* ─────────── Grille de coordonnées ─────────── */
/* En degrés décimaux, comme celle de BSE MapLink : pas rond (1, 2 ou 5), méridiens à 90 px au moins l'un de l'autre,
   numéros en bas et à gauche. Les lignes débordent de la vue pour rester là pendant un déplacement. */
var gridOn = true, gridLayer = map && L.layerGroup().addTo(map);
try { gridOn = localStorage.getItem('bsm-grid') !== '0'; } catch (e) {}

function gridSteps(zoom) {
    const min = 90 * 360 / (256 * Math.pow(2, zoom)), power = Math.floor(Math.log10(min)), unit = Math.pow(10, -power);
    const k = [1, 2, 5, 10].find(n => n / unit >= min) || 10;
    return { k: k, unit: unit, digits: Math.max(0, k === 10 ? -power - 1 : -power) };   // pas = k / unit
}

function drawGrid() {
    if (!map) return;
    gridLayer.clearLayers();
    if (!gridOn || !allowed('toolGrid')) return;
    const wide = map.getBounds().pad(0.5), size = map.getSize();
    const line = points => L.polyline(points, { color: '#ffd24d', weight: 1, opacity: 0.5, interactive: false, pane: 'gridPane' }).addTo(gridLayer);
    const text = (point, cls, html) => L.marker(map.containerPointToLatLng(point), {
        icon: L.divIcon({ className: 'grid-lbl ' + cls, iconSize: null, html: '<span>' + html + '</span>' }),
        interactive: false, keyboard: false, pane: 'gridPane'
    }).addTo(gridLayer);
    if (units.coord !== 'dd') return drawMetricGrid(wide, size, line, text);
    const { k, unit, digits } = gridSteps(map.getZoom());
    const lines = (from, to, draw) => { for (let i = Math.ceil(from * unit / k); i <= to * unit / k; i++) draw(i * k / unit); };
    const label = (point, cls, v, sign) => text(point, cls, Math.abs(v).toFixed(digits) + '°' + sign);
    lines(wide.getWest(), wide.getEast(), v => {
        line([[wide.getSouth(), v], [wide.getNorth(), v]]);
        label([map.latLngToContainerPoint([wide.getSouth(), v]).x, size.y - 20], 'lng', v, v < 0 ? 'O' : 'E');
    });
    lines(wide.getSouth(), wide.getNorth(), v => {
        line([[v, wide.getWest()], [v, wide.getEast()]]);
        const y = map.latLngToContainerPoint([v, wide.getWest()]).y;
        if (y < size.y - 50) label([4, y], 'lat', v, v < 0 ? 'S' : 'N');   // pas sous les numéros du bas
    });
}
if (map) map.on('moveend', drawGrid);

/* Grille MGRS / UTM : pas rond (1, 2 ou 5) d'au moins 90 px, à partir du zoom 9. En MGRS, les chiffres sont ceux du carré
   de 100 km, rappelé en haut de l'écran.
   shortcut: une seule zone UTM, celle du centre de la vue. */
function drawMetricGrid(wide, size, line, text) {
    const c = map.getCenter(), zoom = map.getZoom();
    if (zoom < 9 || c.lat < -80 || c.lat > 84) return;
    const min = 90 * mPerPx(c.lat, zoom), base = Math.pow(10, Math.floor(Math.log10(min)));
    const step = [1, 2, 5, 10].map(k => k * base).find(s => s >= min);
    const zone = utmZone(c.lng), south = c.lat < 0, utm = p => toUtm(p.lat, p.lng, zone);
    const corners = [[wide.getSouth(), wide.getWest()], [wide.getSouth(), wide.getEast()], [wide.getNorth(), wide.getWest()], [wide.getNorth(), wide.getEast()]]
        .map(p => toUtm(p[0], p[1], zone));
    const e0 = Math.min(...corners.map(u => u.e)), e1 = Math.max(...corners.map(u => u.e));
    const n0 = Math.min(...corners.map(u => u.n)), n1 = Math.max(...corners.map(u => u.n));
    const at = (e, n) => { const p = fromUtm(zone, south, e, n); return [p.lat, p.lng]; };
    const digits = step >= 1000 ? 2 : step >= 100 ? 3 : 4;
    const name = v => units.coord === 'utm' ? Math.round(v) : String(Math.floor(v % 1e5 / Math.pow(10, 5 - digits))).padStart(digits, '0');
    const bottom = utm(map.containerPointToLatLng([size.x / 2, size.y - 20])).n, left = utm(map.containerPointToLatLng([4, size.y / 2])).e;
    for (let e = Math.ceil(e0 / step) * step; e <= e1; e += step) {
        line([at(e, n0), at(e, (n0 + n1) / 2), at(e, n1)]);
        text([map.latLngToContainerPoint(at(e, bottom)).x, size.y - 20], 'lng', name(e));
    }
    for (let n = Math.ceil(n0 / step) * step; n <= n1; n += step) {
        line([at(e0, n), at((e0 + e1) / 2, n), at(e1, n)]);
        const y = map.latLngToContainerPoint(at(left, n)).y;
        if (y < size.y - 50) text([4, y], 'lat', name(n));
    }
    text([size.x / 2, 6], 'sq', utmGrid(zone, c.lat) + (units.coord === 'mgrs' ? ' ' + mgrsSquare(utm(c)) : ''));
}

function toggleGrid(on) {
    gridOn = on;
    try { localStorage.setItem('bsm-grid', on ? '1' : '0'); } catch (e) {}
    drawGrid();
}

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

/* ─────────── Roue sur la carte, comme BSE MapLink ─────────── */
/* Appui long (doigt) ou clic droit (souris) : les outils en hexagones autour du point touché. */
var wheelAt = null, wheelSince = 0, lineMark = null;
const WHEEL_HEX = '<svg class="wheel-hex" viewBox="0 0 66 76" aria-hidden="true"><polygon points="33,2 64,20 64,56 33,74 2,56 2,20"/></svg>';

function openWheel(at, x, y) {
    const items = [];
    if (allowed('toolProtractor')) items.push(['protractor', 'ruler', toolMarker ? 'Retirer' : 'Rapporteur']);
    if (allowed('toolDraw')) items.push(['line', 'line', 'Trait'], ['clear', 'trash', 'Effacer']);
    if (allowed('toolGrid')) items.push(['coord', 'pin', 'Position']);
    if (!items.length || dm || isBlind()) return;
    endPick();
    wheelAt = at;
    wheelSince = Date.now();
    const R = 86, fit = (v, half, size) => Math.round(Math.max(R + half, Math.min(v, size - R - half)));   // la roue reste dans l'écran
    const cx = fit(x, 37, window.innerWidth), cy = fit(y, 42, window.innerHeight);
    const button = (cls, what, px, py, inner, label) => '<button class="wheel-btn' + cls + '" style="left:' + px + 'px;top:' + py +
        'px" data-wheel="' + what + '" aria-label="' + label + '" onclick="wheelPick(this.dataset.wheel)">' + WHEEL_HEX + inner + '</button>';
    const w = document.getElementById('map-wheel');
    w.innerHTML = button(' wheel-close', '', cx, cy, '✕', 'Fermer') + items.map((it, i) => {
        const a = -Math.PI / 2 + i * 2 * Math.PI / items.length;
        return button('', it[0], Math.round(cx + R * Math.cos(a)), Math.round(cy + R * Math.sin(a)), icon(it[1]) + '<small>' + it[2] + '</small>', it[2]);
    }).join('');
    w.classList.add('open');
}

function closeWheel() { document.getElementById('map-wheel').classList.remove('open'); }

function wheelPick(what) {
    if (Date.now() - wheelSince < 350) return;   // le doigt qui se relève après l'appui long
    closeWheel();
    if (what === 'protractor') toggleProtractor(wheelAt);
    if (what === 'line') drawLine();
    if (what === 'clear') clearDraw();
    if (what === 'coord') copyText(fmtLatLng(wheelAt), fmtLatLng(wheelAt) + ' — copié');
}

/* Un trait : deux points touchés sur la carte, qui reste déplaçable entre les deux */
function drawLine() {
    pickPoint("Trait : touchez le premier point", a => {
        pickPoint("Touchez le second point", b => L.polyline([a, b], { color: '#ffd24d', weight: 3 }).addTo(drawLayer));
        lineMark = L.circleMarker(a, { radius: 4, color: '#ffd24d' }).addTo(drawLayer);
    });
}
if (map) map.on('contextmenu', e => openWheel(e.latlng, e.originalEvent.clientX, e.originalEvent.clientY));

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
/* Quand une équipe règle son tir (azimut, hausse, arme, position),
   le point visé est calculé côté tireur et synchronisé : les
   organisateurs (admin + observateurs) le voient en permanence,
   avec la zone de dispersion attendue. Les équipes, elles, ne le
   voient pas — viser reste leur travail. */

function computeAim(t) {
    const pos = teams[t].pos;
    if (!pos) return null;
    const m = mortars[+document.getElementById(t + '-mortar').value];
    const s = shells[+document.getElementById(t + '-shell').value];
    if (!m || !s) return null;
    const v0 = parseFloat(m.v0);
    const az = azDeg(parseFloat(document.getElementById(t + '-az').value));
    const el = azDeg(parseFloat(document.getElementById(t + '-el').value));
    if (!(v0 > 0) || isNaN(az) || isNaN(el) || el <= 0 || el >= 90) return null;

    const weatherOn = document.getElementById('enable-weather').checked;
    const { dist, time, drift } = flight(v0, el, parseFloat(s.w), wData.s, wData.t, weatherOn);
    let imp = getDest(pos, ((az % 360) + 360) % 360, dist);
    if (drift > 0) imp = getDest(imp, (wData.d + 180) % 360, drift);
    const dispOn = document.getElementById('enable-dispersion').checked;
    const ring = (dispOn ? dist * 0.013 * (parseFloat(s.disp) || 1.0) : 0) + effectRadius(s);
    return {
        lat: imp.lat, lng: imp.lng,
        dist: Math.round(dist), time: Math.round(time * 10) / 10,
        ring: Math.round(ring), az: az, el: el,
        by: myIdentity ? myIdentity.name : '', updatedAt: Date.now()
    };
}

function sendAimUpdate(t) {
    if (!myIdentity || !canControl(t)) return;
    const aim = computeAim(t);   // null si position/paramètres incomplets → efface la visée
    ownAim[t] = aim && aim.updatedAt;
    if (isOnlineGame && window.BSMNet) window.BSMNet.sendAim(t, aim);
    else { aimData[t] = aim; renderAimZones(); }
}

function queueAim(t) {
    clearTimeout(aimTimers[t]);
    aimTimers[t] = setTimeout(() => sendAimUpdate(t), 350);
}

/* Météo ou règles changées : recalcule la visée en cours si c'est cet appareil qui l'a envoyée.
   Sans ce contrôle, un admin remplacerait celle du commandant par ses propres réglages. */
var ownAim = {};
function refreshOwnAims() {
    ['blue', 'red'].forEach(t => {
        if (ownAim[t] && aimData && aimData[t] && aimData[t].updatedAt === ownAim[t]) queueAim(t);
    });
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
    ['-az', '-el'].forEach(sfx => {
        const el = document.getElementById(t + sfx);
        if (el) el.addEventListener('input', () => queueAim(t));
    });
    ['-mortar', '-shell'].forEach(sfx => {
        const el = document.getElementById(t + sfx);
        if (el) el.addEventListener('change', () => { if (sfx === '-mortar') updateLists(); queueAim(t); });
    });
});

/* ═══════════════ POSITIONS DES MORTIERS ═══════════════ */

function setPos(t) {
    if (!canControl(t)) return toast("Vous ne contrôlez pas l'équipe " + TEAM_LABEL[t], "err");
    pickPoint("Touchez la carte pour placer le mortier " + TEAM_LABEL[t], pos => placeMortar(t, pos));
}

/* Attend un clic sur la carte ; une nouvelle demande remplace la précédente */
var posPick = null;
function pickPoint(msg, then) {
    if (isMobile()) closeAllPanels();
    endPick();
    toast(msg);
    document.getElementById('map').style.cursor = "crosshair";
    posPick = e => { endPick(); then({ lat: e.latlng.lat, lng: e.latlng.lng }); };
    map.once('click', posPick);
}
function endPick() {
    if (posPick) { map.off('click', posPick); posPick = null; }
    if (lineMark) { drawLayer.removeLayer(lineMark); lineMark = null; }
    document.getElementById('map').style.cursor = "";
}

function placeMortar(t, pos, detail) {
    endPick();
    teams[t].pos = pos;
    renderTeamMarker(t);
    updatePosDisplay(t);
    if (isOnlineGame && window.BSMNet) window.BSMNet.sendPos(t, pos);
    sendAimUpdate(t);
    toast("Mortier " + TEAM_LABEL[t] + " en position" + (detail || ""), "ok");
}

/* Place le mortier là où se trouve le téléphone */
function setPosGPS(t) {
    if (!canControl(t)) return toast("Vous ne contrôlez pas l'équipe " + TEAM_LABEL[t], "err");
    if (!navigator.geolocation) return toast("Pas de GPS sur cet appareil", "err");
    toast("Recherche de votre position…");
    navigator.geolocation.getCurrentPosition(p => {
        const m = Math.round(p.coords.accuracy);
        if (m > 100) return toast("Position trop imprécise (± " + m + " m) : placez le mortier sur la carte", "err");   // ordinateur sans GPS
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        placeMortar(t, pos, " (± " + m + " m)");
        map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 17));
    }, e => toast(e.code === 1 ? "Position refusée : autorisez-la pour ce site dans le navigateur" : "Position introuvable : réessayez à découvert", "err"),
    { enableHighAccuracy: true, timeout: 20000 });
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

/* Degrés décimaux : latitude et longitude se copient séparément ; MGRS et UTM en un seul bloc */
function showImpact(t) {
    const p = teams[t].lastShot && teams[t].lastShot.imp;
    if (!p) return;
    const dd = units.coord === 'dd';
    document.getElementById(t + '-imp-lat').innerText = dd ? p.lat.toFixed(5) : fmtLatLng(p);
    document.getElementById(t + '-imp-lng').innerText = dd ? p.lng.toFixed(5) : '';
}

/* Choix d'unité, gardé sur ce téléphone. Les champs azimut et hausse sont convertis. */
function setUnit(kind, value) {
    if (units[kind] !== value) {
        const fields = kind === 'az' ? ['blue-az', 'red-az', 'blue-el', 'red-el'].map(id => document.getElementById(id)) : [];
        const degrees = fields.map(f => azDeg(parseFloat(f.value)));
        units[kind] = value;
        fields.forEach((f, i) => {
            const elevation = i > 1;
            f.min = elevation ? azShow(10) : 0; f.max = azShow(elevation ? 89 : 360); f.step = isMil() ? 1 : 0.5;
            if (!isNaN(degrees[i])) f.value = azShow(degrees[i]);
        });
        try { localStorage.setItem('bsm-' + kind, value); } catch (e) {}
    }
    document.getElementById('unit-' + kind).value = value;
    if (kind === 'az') {
        document.querySelectorAll('.az-u').forEach(el => { el.textContent = isMil() ? 'mil' : '°'; });
        document.querySelectorAll('.az-big').forEach(el => { el.textContent = (el.dataset.dir < 0 ? '−' : '+') + (isMil() ? 100 : el.dataset.deg); });
        showSight();
        document.getElementById('rt-angle').value = value;
        if (rtTeam) genTable(rtTeam, true);
    } else {
        ['blue', 'red'].forEach(t => { updatePosDisplay(t); showImpact(t); });
        if (isOrganizer()) listObjectives(Date.now());
        drawGrid();
    }
}
function initUnits() {
    let az = 'deg', coord = 'dd';
    try { az = localStorage.getItem('bsm-az') || az; coord = localStorage.getItem('bsm-coord') || coord; } catch (e) {}
    setUnit('az', az === 'mil' ? 'mil' : 'deg');
    setUnit('coord', coord === 'mgrs' || coord === 'utm' ? coord : 'dd');
}

function updatePosDisplay(t) {
    const el = document.getElementById(t + '-pos-display');
    if (el) el.innerText = fmtLatLng(teams[t].pos);
}

/* ═══════════ CESSEZ-LE-FEU, MUNITIONS, RECHARGEMENT ═══════════ */
/* shortcut: contrôlé sur l'appareil du tireur ; deux appareils d'une même équipe qui tirent au même
   instant peuvent dépasser d'un obus. Il faudrait une transaction Firebase pour l'exclure. */

function ammoLeft(t) { return settings.ammo > 0 ? Math.max(0, settings.ammo - fired[t].n) : Infinity; }

function reloadLeft(t) {   // secondes
    const s = settings.reload - (Date.now() + clockOffset - fired[t].at) / 1000;
    return Math.ceil(Math.max(0, Math.min(settings.reload, s)));
}

/* Ce qui empêche l'équipe de tirer, ou '' */
function fireBlock(t) {
    if (settings.cease) return "Cessez-le-feu";
    if (!ammoLeft(t)) return "Plus d'obus";
    return reloadLeft(t) ? "Recharge " + reloadLeft(t) + " s" : '';
}

function updateFireUI() {
    ['blue', 'red'].forEach(t => {
        const stop = fireBlock(t);
        document.getElementById(t + '-fire').disabled = !!stop;
        document.getElementById(t + '-fire-lbl').textContent = stop || 'Feu';
        document.getElementById(t + '-ammo').textContent = settings.ammo > 0 ? 'Obus restants : ' + ammoLeft(t) + ' / ' + settings.ammo : '';
    });
}
setInterval(() => { if (settings.reload > 0) updateFireUI(); }, 500);

/* Compteurs reçus du réseau ou tenus en local ; null = munitions rechargées */
function applyFired(d) {
    let refilled = false;
    ['blue', 'red'].forEach(t => {
        const f = (d && d[t]) || {};
        if ((f.n || 0) < fired[t].n && canControl(t)) refilled = true;
        fired[t] = { n: f.n || 0, at: f.at || 0 };
    });
    if (refilled && settings.ammo > 0) toast("Munitions rechargées", "ok");
    updateFireUI();
}

function refillAmmo() {
    if (isOnlineGame && window.BSMNet) window.BSMNet.refillAmmo();
    else applyFired(null);
}

/* Les obus tirés avant que la limite existe ne comptent pas */
function setAmmo(n) {
    if (!settings.ammo && n > 0) refillAmmo();
    updateSettings('ammo', n);
}

/* Arrêt immédiat ; la reprise, elle, demande confirmation */
function toggleCease() {
    if (!isOrganizer()) return;
    const on = !settings.cease;
    if (!on && !confirm("Reprendre les tirs pour tout le monde ?")) return;
    updateSettings('cease', on);
    if (isOnlineGame && window.BSMNet) window.BSMNet.log(on ? "CESSEZ-LE-FEU" : "REPRISE DES TIRS", "Par " + myIdentity.name);
}

/* ═══════════════ TIR & BALISTIQUE ═══════════════ */

function fire(t) {
    if (!canControl(t)) return toast("Vous ne contrôlez pas l'équipe " + TEAM_LABEL[t], "err");
    const stop = fireBlock(t);
    if (stop) return toast("Tir impossible : " + stop, "warn");
    if (!teams[t].pos) return toast("Placez d'abord le mortier " + TEAM_LABEL[t], "warn");

    const m = mortars[+document.getElementById(t + '-mortar').value];
    const s = shells[+document.getElementById(t + '-shell').value];
    if (!m || !s) return toast("Sélectionnez un mortier et un obus", "warn");
    const v0 = parseFloat(m.v0);
    const az = azDeg(parseFloat(document.getElementById(t + '-az').value));
    const el = azDeg(parseFloat(document.getElementById(t + '-el').value));
    if (!(v0 > 0) || isNaN(az) || isNaN(el) || el <= 0 || el >= 90) {
        return toast("Paramètres invalides (hausse entre 1 et 89°)", "err");
    }

    // Balistique du jeu (calc.js) : température, temps de vol, dérive due au vent
    const weatherOn = document.getElementById('enable-weather').checked;
    // Vent de l'instant, rafale comprise ; elle joue même si les effets météo (vent moyen et température) sont coupés
    const wind = windNow();
    const { dist, time, hMax, drift } = flight(v0, el, parseFloat(s.w), Math.max(0, wind.s - (weatherOn ? 0 : +wData.s || 0)), weatherOn ? wData.t : 15, true);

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
    if (drift > 0) imp = getDest(imp, (wind.d + 180) % 360, drift);

    const shot = {
        role: t,
        start: { lat: teams[t].pos.lat, lng: teams[t].pos.lng },
        end: { lat: imp.lat, lng: imp.lng },
        tnt: parseFloat(s.tnt) || 1.0,
        az: az, el: el,
        time: Math.round(time * 10) / 10,
        hMax: Math.round(hMax),
        dist: Math.round(fd),
        firedAt: Date.now(),
        by: myIdentity ? myIdentity.name : '?'
    };
    if (s.smoke) { shot.smoke = true; shot.wind = { s: +wData.s || 0, d: +wData.d || 0 }; }   // vent du tir : même fumée chez tous
    if (s.fx) Object.assign(shot, fxZone(s.fx, shot.end));

    const struck = s.smoke || s.fx ? [] : strikeObjectives(shot);

    teams[t].lastShot = {
        dist: fd, hMax: hMax, time: time, drift: drift,
        windDirRel: (wind.d - az + 360) % 360,
        az: az, el: el, mortar: m.name, shell: s.name
    };

    // Résultats affichés
    teams[t].lastShot.imp = { lat: imp.lat, lng: imp.lng };
    showImpact(t);
    document.getElementById(t + '-res-dist').innerText = Math.round(fd) + " m";
    document.getElementById(t + '-res-time').innerText = time.toFixed(1) + " s";
    const gl = document.getElementById(t + '-gps');
    if (gl) { gl.href = gpsUrl(imp.lat, imp.lng); gl.style.display = 'block'; }
    sendAimUpdate(t);

    if (isOnlineGame && window.BSMNet) {
        window.BSMNet.sendShot(shot, struck);   // l'écouteur réseau déclenchera l'animation
    } else {
        ingestShot('local-' + (++localShotSeq), shot);
        fired[t] = { n: fired[t].n + 1, at: Date.now() };
        updateFireUI();
    }

    toast("FEU " + TEAM_LABEL[t] + " — impact dans " + time.toFixed(1) + " s", "ok");
}

/* Zone laissée par un obus spécial, écrite dans le tir : tous les téléphones et MapLink ont la même.
   Nuage poussé par le vent : la zone va à `radius` de la ligne impact–`tail`, comme la traînée dessinée (`size` = rayon du nuage). */
function fxZone(fx, end) {
    if (fx === 'emp') return { fx: fx, radius: settings.empRadius, dur: settings.empMin * 60 };
    const r = settings.gasRadius, z = { fx: fx, radius: r, size: r, dur: settings.gasMin * 60, delay: settings.gasDelay };
    if (settings.gasWind && wData.s >= 1) {
        z.wind = { s: +wData.s, d: +wData.d || 0 };
        z.tail = getDest(end, (z.wind.d + 180) % 360, 2 * r);
        z.radius = 0.6 * r;
    }
    return z;
}

/* Secondes avant la fin de la zone d'un obus spécial */
function fxLeft(s) { return ((s.firedAt || 0) - Date.now()) / 1000 + (s.time || 0) + (s.dur || 0); }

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

/* Tir terminé : trajectoire (si visible) + cratère, fumée ou zone spéciale + contour */
function drawStaticShot(key, s) {
    const c = teamColor(s.role);
    const layers = [];
    if (canSeeTeam(s.role)) {
        layers.push(L.polyline([s.start, s.end], { color: c, dashArray: '8,10', weight: 3, opacity: 0.75, pane: 'superPane' }).addTo(map));
    }
    if (FX[s.fx]) {
        const left = fxLeft(s);
        if (left > 0) layers.push(s.fx === 'emp' ? makePulse(s) : makeSmoke(s), fxOutline(s));
        // À la fin de la zone, il ne reste que la trajectoire
        shotRender[key] = { layers: layers.filter(Boolean), done: true, timeout: left > 0 ? setTimeout(() => { disposeShot(key); drawStaticShot(key, s); }, left * 1000 + 50) : null };
        return;
    }
    const ground = s.smoke ? makeSmoke(s) : makeDecal(s);
    if (ground) layers.push(ground);
    const w = smokeWind(s), r = effectRadius(s) * (w ? 1.25 : 1);   // avec du vent, le cercle entoure la traînée
    layers.push(L.circle(w ? getDest(s.end, (w.d + 180) % 360, r) : s.end, {
        color: c, fill: false,
        radius: r, weight: 2, pane: 'superPane'
    }).addTo(map));
    shotRender[key] = { layers: layers, done: true };
}

function fxOutline(s) {
    const style = { color: FX[s.fx].color, weight: 2, dashArray: '6,6', fillOpacity: 0.1, interactive: false, pane: 'superPane' };
    if (!s.tail) return L.circle(s.end, Object.assign({ radius: s.radius }, style)).addTo(map);
    const down = (s.wind.d + 180) % 360, ring = [];
    for (let a = -90; a <= 90; a += 15) ring.push(getDest(s.tail, down + a, s.radius));
    for (let a = 90; a <= 270; a += 15) ring.push(getDest(s.end, down + a, s.radius));
    return L.polygon(ring, style).addTo(map);
}

/* IEM : ondes bleues qui s'étendent jusqu'au bord de la zone */
function makePulse(s) {
    const el = document.createElement('div');
    el.innerHTML = '<div class="pulse-zone"><i></i><i></i><i></i></div>';
    return L.svgOverlay(el, squareBounds(s.end, s.radius), { pane: 'superPane' }).addTo(map).setZIndex(GROUND.smoke);
}

/* Rayon d'effet en mètres. shortcut: MapLink calcule le sien pour un explosif (20 m par unité de TNT) */
function effectRadius(s) { return s.fx ? settings[s.fx + 'Radius'] : (parseFloat(s.tnt) || 1) * (s.smoke ? 80 : 20); }

/* Vent qui couche la fumée de ce tir, à partir de 1 m/s ; sinon null */
function smokeWind(s) { return (s.smoke || s.fx) && s.wind && s.wind.s >= 1 ? s.wind : null; }

/* Ordre au sol, du bas vers le haut. À fixer à la main : Leaflet met sinon les <svg> (cratères, z-index 200) devant la fumée. */
const GROUND = { crater: 1, model: 2, smoke: 3 };

function squareBounds(pt, r) {
    const dLat = r / 111320, dLng = dLat / Math.cos(pt.lat * Math.PI / 180);
    return [[pt.lat - dLat, pt.lng - dLng], [pt.lat + dLat, pt.lng + dLng]];
}

/* Fumigène : [vue de la planche, apparition, durée, disparition, durée, échelle de → à], en secondes depuis
   l'impact, ou avant la fin si négatif. Vue null = fumée établie, qui bouillonne en boucle (.smoke b). */
const SMOKE = [
    [0, 0, 0.4, 2.6, 0.6, 0.5, 1.6], [1, 1.6, 1, 4.9, 0.7, 0.6, 1.4], [2, 3.8, 1.1, 8, 0.8, 0.75, 1.2],
    [null, 6.4, 1.6, -17, 5, 0.88, 1],
    [3, -20, 5, -11, 6, 1, 1.05], [4, -13, 5, -6, 4, 1, 1.06], [5, -7, 3, -3, 3, 1, 1.04]
];

/* Les délais négatifs calent l'animation sur l'heure de l'impact, pour qui arrive en cours de route.
   null = déjà dissipée. */
function makeSmoke(s) {
    const age = Math.max(0, (Date.now() - (s.firedAt || 0)) / 1000 - (s.time || 0)), life = s.fx ? s.dur : settings.smokeMin * 60;
    if (age >= life) return null;
    // Avec du vent : traînée partant de l'impact, 2,5 fois plus longue que le rayon du nuage
    const wind = smokeWind(s), r = s.size || effectRadius(s);
    const el = document.createElement('div');
    el.innerHTML = '<div class="smoke' + (s.fx ? ' toxic' : '') + (wind ? ' windy" style="transform:rotate(' + (+wind.d + 90) + 'deg)' : '') + '">' + SMOKE.map(([view, from, fadeIn, to, fadeOut, s0, s1]) => {
        const a = from < 0 ? life + from : from, b = to < 0 ? life + to : to;
        const style = 'animation-duration:' + [fadeIn, fadeOut, view === null ? 4 : b + fadeOut - a].map(x => x.toFixed(2) + 's').join() +
            ';animation-delay:' + [a, b, a].map(x => (x - age).toFixed(2) + 's').join() + ';--s0:' + s0 + ';--s1:' + s1;
        return view === null ? '<b style="' + style + '"><i></i><i></i><i></i></b>' : '<i style="' + style + ';background-position:' + view * 20 + '% 0"></i>';
    }).join('') + '</div>';
    // Part de la planche occupée par la fumée établie : 85 % de la largeur sans vent, 89 % avec
    const cloud = L.svgOverlay(el, squareBounds(s.end, wind ? r * 2.5 / 0.89 : r / 0.85), { pane: 'superPane' }).addTo(map).setZIndex(GROUND.smoke);
    setTimeout(() => map.removeLayer(cloud), (life - age) * 1000);
    return cloud;
}

/* Cratère au sol : une des 3 images, dimensionnée en mètres (elle suit le zoom). L'image et la rotation
   dépendent de l'heure du tir : tous les joueurs voient le même. */
function makeDecal(s) {
    const t = s.firedAt || 0;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = '<image href="cratere-' + t % 3 + '.webp" width="100" height="100" transform="rotate(' + t % 360 + ' 50 50)"/>';
    return L.svgOverlay(svg, squareBounds(s.end, DECAL_RADIUS(s.tnt)), { pane: 'superPane' }).addTo(map).setZIndex(GROUND.crater);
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
        const shouldShow = (s.fx && fxLeft(s) > 0) || (!expired && !overMax);   // une zone encore active reste toujours visible
        const isShown = !!shotRender[k];
        if (shouldShow && !isShown) drawStaticShot(k, s);
        else if (!shouldShow && isShown) disposeShot(k);
    });
    updateCBZones();
}
setInterval(enforceShotLimits, 10000);

/* ═══════════════ OBJECTIFS ═══════════════ */
/* Placés par les organisateurs. Un obus explosif qui tombe dans la zone entame la solidité ; à zéro, l'objectif est détruit
   mais reste en place. L'appareil qui tire connaît l'impact : il l'inscrit dans l'objectif, à l'heure où l'obus tombera.
   Les coups au but survivent donc à l'effacement des tirs. */
var objectives = {};    // clé → { name, model, rot, lat, lng, radius, see, need, tnt, burn, hits: { … { at, team, by, tnt } } }
var objViews = [], objTimer = null, objSeen = {};
/* Images cible-<clé>.webp : intact à gauche, détruit à droite, haut de l'image au nord. m = largeur réelle d'une vue, en mètres.
   need = solidité proposée, en obus ou en TNT (un HE vaut 1 dans les deux cas). smoke = brûle une fois
   détruit : véhicules et grandes installations, pas l'infanterie ni les petites positions */
const OBJ_MODELS = {
    char: { g: 'Véhicules', name: 'Char', m: 11.3, need: 3, smoke: true }, blinde: { g: 'Véhicules', name: 'Blindé', m: 9, need: 2, smoke: true },
    citerne: { g: 'Véhicules', name: 'Camion-citerne', m: 11.4, need: 1, smoke: true }, radar: { g: 'Véhicules', name: 'Camion radar', m: 11.5, need: 1, smoke: true },
    infanterie: { g: 'Infanterie', name: 'Groupe d\'infanterie', m: 3.5, need: 1 }, sniper: { g: 'Infanterie', name: 'Tireurs d\'élite', m: 3, need: 1 },
    antichar: { g: 'Infanterie', name: 'Équipe antichar', m: 3, need: 1 }, radio: { g: 'Infanterie', name: 'Équipe radio', m: 2.7, need: 1 },
    canon: { g: 'Positions', name: 'Canon', m: 8.8, need: 1 }, mortier: { g: 'Positions', name: 'Position de mortier', m: 6.8, need: 2 },
    mitrailleuse: { g: 'Positions', name: 'Nid de mitrailleuse', m: 3.9, need: 2 }, tranchee: { g: 'Positions', name: 'Tranchée', m: 11.6, need: 4 },
    bunker: { g: 'Positions', name: 'Bunker', m: 19, need: 5, smoke: true },
    tente: { g: 'Installations', name: 'Tente de commandement', m: 12.1, need: 1 }, antenne: { g: 'Installations', name: 'Relais radio', m: 22.8, need: 2, smoke: true },
    baraque: { g: 'Installations', name: 'Baraquement', m: 24.2, need: 2, smoke: true }, carburant: { g: 'Installations', name: 'Dépôt de carburant', m: 35.8, need: 3, smoke: true }
};
document.getElementById('obj-model').innerHTML = [...new Set(Object.values(OBJ_MODELS).map(m => m.g))].map(g => '<optgroup label="' + g + '">' +
    Object.keys(OBJ_MODELS).filter(k => OBJ_MODELS[k].g === g).map(k => '<option value="' + k + '">' + OBJ_MODELS[k].name + '</option>').join('') + '</optgroup>').join('');

/* Durée de la fumée d'un objectif détruit (burn), en minutes ; absente = jusqu'à la fin */
function burnOptions(burn, prefix) {
    return ['', 0, 1, 2, 5, 10, 15, 30, 60].map(v => '<option value="' + v + '"' + (v === (typeof burn === 'number' ? burn : '') ? ' selected' : '') + '>' +
        prefix + (v === '' ? 'jusqu\'à la fin' : v === 0 ? 'aucune' : v + ' min') + '</option>').join('');
}
document.getElementById('obj-burn').innerHTML = burnOptions('', '');

/* Temps de fumée restant, en ms */
function burnLeft(o, st, now) {
    if (!st.by || !OBJ_MODELS[objModel(o)].smoke) return 0;
    return typeof o.burn === 'number' ? st.by.at + o.burn * 60000 - now : Infinity;
}

function objModel(o) { return Object.keys(OBJ_MODELS).includes(o.model) ? o.model : 'char'; }

function objSkin(o, down) {
    return '<div class="objective" style="background-image:url(cible-' + objModel(o) + '.webp);background-position:' + (down ? 100 : 0) + '% 0;transform:rotate(' + (+o.rot || 0) + 'deg)"></div>';
}

/* État à un instant : dégâts reçus (en obus, ou en TNT si o.tnt) et l'obus qui l'a détruit, ou null s'il tient encore */
function objState(o, now) {
    const st = { got: 0, need: +o.need || 1, by: null };
    Object.values(o.hits || {}).filter(h => h && h.at <= now).sort((a, b) => a.at - b.at).forEach(h => {
        if (st.by) return;
        st.got += o.tnt ? +h.tnt || 1 : 1;
        if (st.got > st.need - 1e-6) st.by = h;
    });
    const fr = v => String(Math.round(v * 10) / 10).replace('.', ',');
    st.text = st.by ? (OBJ_MODELS[objModel(o)].g === 'Infanterie' ? 'neutralisé' : 'détruit') + ' par ' + TEAM_LABEL[st.by.team] : (st.got ? 'touché ' + fr(st.got) + '/' : 'solidité ') + fr(st.need) + (o.tnt ? ' TNT' : ' obus');
    return st;
}

/* Inscrit ce tir dans les objectifs qu'il touche ; renvoie le résultat de chacun, pour le journal */
function strikeObjectives(shot) {
    const at = Math.round(shot.firedAt + shot.time * 1000), id = 'h' + shot.firedAt + shot.role, hit = { at: at, team: shot.role, by: shot.by, tnt: shot.tnt };
    return Object.keys(objectives).filter(k => distM(shot.end, objectives[k]) <= objectives[k].radius && !objState(objectives[k], at).by).map(k => {
        const o = objectives[k], after = objState(Object.assign({}, o, { hits: Object.assign({}, o.hits, { [id]: hit }) }), at);
        setObjective(k + '/hits/' + id, hit);
        return o.name + ' ' + after.text;
    });
}

/* path = « clé », ou « clé/champ » ; val null = supprimé */
function setObjective(path, val) {
    if (isOnlineGame && window.BSMNet) return window.BSMNet.setObjective(path, val);
    const all = JSON.parse(JSON.stringify(objectives)), ks = path.split('/'), last = ks.pop();
    const at = ks.reduce((n, k) => n[k] = n[k] || {}, all);
    if (val === null) delete at[last]; else at[last] = val;
    applyObjectives(all);
}

function applyObjectives(d) {
    objectives = {};
    Object.keys(d || {}).forEach(k => { if (d[k] && typeof d[k].lat === 'number' && typeof d[k].lng === 'number') objectives[k] = d[k]; });
    renderObjectives();
}

function renderObjectives() {
    if (!map || !myIdentity) return;
    clearTimeout(objTimer);
    objViews.forEach(v => [v.model, v.smoke].forEach(l => { if (l) map.removeLayer(l); }));
    objViews = [];
    const now = Date.now(), me = myIdentity.role, orga = isOrganizer();
    let next = Infinity;
    Object.keys(objectives).forEach(k => {
        const o = objectives[k], st = objState(o, now), hits = o.hits || {};
        Object.values(hits).forEach(h => { if (h.at > now) next = Math.min(next, h.at - now); });
        // L'équipe qui détruit un objectif caché le découvre
        if (!orga && o.see && o.see !== me && !(st.by && st.by.team === me)) return;
        const el = document.createElement('div');
        el.innerHTML = objSkin(o, st.by);
        const view = { key: k, o: o, model: L.svgOverlay(el, squareBounds(o, 1), { pane: 'superPane' }).addTo(map).setZIndex(GROUND.model) };
        const left = burnLeft(o, st, now);
        if (left > 0) {
            next = Math.min(next, left);
            const sm = document.createElement('div');   // elle se dissipe pendant ses 8 dernières secondes
            sm.innerHTML = '<div class="smoke windy black"' + (left < Infinity ? ' style="animation:smoke-hide 8s ' + (left / 1000 - 8).toFixed(1) + 's ease forwards"' : '') + '><b style="animation-delay:' + ((st.by.at - now) / 1000).toFixed(1) + 's"><i></i><i></i><i></i></b></div>';
            view.smoke = L.svgOverlay(sm, squareBounds(o, 1), { pane: 'superPane' }).addTo(map).setZIndex(GROUND.smoke);
        }
        objViews.push(view);
        const fresh = Object.keys(hits).filter(h => hits[h].at <= now && now - hits[h].at < 5000 && !objSeen[k + h]);
        fresh.forEach(h => { objSeen[k + h] = true; });
        if (fresh.length && !isBlind() && (!st.by || fresh.some(h => hits[h] === st.by))) toast('Objectif « ' + o.name + ' » ' + st.text, st.by ? 'ok' : 'warn');
    });
    placeObjectives();
    if (next < Infinity) objTimer = setTimeout(renderObjectives, Math.min(next + 20, 3600e3));
    if (orga) listObjectives(now);
}

function listObjectives(now) {
    document.getElementById('objectives-list').innerHTML = Object.keys(objectives).map(k => {
        const o = objectives[k], st = objState(o, now), key = ' data-key="' + esc(k) + '"';
        const btn = (act, label, ico) => '<button class="close-btn" aria-label="' + label + '" title="' + label + '"' + key + ' onclick="' + act + '(this.dataset.key)">' + icon(ico) + '</button>';
        return '<div class="obj-row"><div class="obj-thumb" id="thumb-' + esc(k) + '">' + objSkin(o, st.by) + '</div>' +
            '<span>' + esc(o.name) + ' <em' + (st.by ? ' class="done"' : '') + '>' + esc(st.text) + '</em><br><span class="copy-val mono" onclick="copyVal(this)">' + fmtLatLng(o) + '</span></span>' +
            (st.got ? btn('repairObjective', 'Remettre en état', 'repair') : '') + btn('removeObjective', 'Supprimer', 'trash') +
            '<input type="range" min="0" max="359" value="' + (+o.rot || 0) + '"' + key + ' aria-label="Orientation de ' + esc(o.name) + '" oninput="turnObjective(this.dataset.key, this.value)" onchange="setObjective(this.dataset.key + \'/rot\', +this.value)">' +
            (OBJ_MODELS[objModel(o)].smoke ? '<select' + key + ' aria-label="Durée de la fumée de ' + esc(o.name) + '" onchange="setObjective(this.dataset.key + \'/burn\', this.value ? +this.value : null)">' + burnOptions(o.burn, 'Fumée : ') + '</select>' : '') + '</div>';
    }).join('');
}

/* Pendant le réglage, seul cet écran tourne ; l'orientation part aux autres quand on relâche le curseur */
function turnObjective(k, deg) {
    const v = objViews.find(x => x.key === k), t = 'rotate(' + (+deg || 0) + 'deg)';
    if (v) v.model.getElement().firstChild.style.transform = t;
    document.getElementById('thumb-' + k).firstChild.style.transform = t;
}

function pickObjModel() {
    const m = OBJ_MODELS[objModel({ model: document.getElementById('obj-model').value })];
    document.getElementById('obj-need').value = m.need;
    document.getElementById('obj-burn-row').hidden = !m.smoke;
    previewObjective();
}

function previewObjective() {
    const rot = document.getElementById('obj-rot').value;
    document.getElementById('obj-preview').innerHTML = objSkin({ model: document.getElementById('obj-model').value, rot: rot });
    document.getElementById('obj-rot-val').textContent = String(rot).padStart(3, '0') + '°';
}

/* Modèles à l'échelle du terrain, mais 42 px au moins pour rester visibles de loin. La fumée noire suit le vent du
   moment et s'allonge avec lui. */
function placeObjectives() {
    objViews.forEach(v => {
        const mpp = mPerPx(v.o.lat, map.getZoom()), half = Math.max(OBJ_MODELS[objModel(v.o)].m / 2, 21 * mpp);
        v.model.setBounds(squareBounds(v.o, half));
        if (!v.smoke) return;
        v.smoke.setBounds(squareBounds(v.o, Math.max(20 + 3 * half, 80 * mpp)));
    });
    swaySmoke();
}

/* La fumée noire ondule avec le vent de l'instant (transition de 2 s en CSS), en tournant toujours par le plus court */
function swaySmoke() {
    const w = windNow();
    objViews.forEach(v => {
        if (!v.smoke) return;
        v.rot = v.rot == null ? w.d + 90 : v.rot + (w.d + 90 - v.rot + 900) % 360 - 180;
        v.smoke.getElement().firstChild.style.transform = 'rotate(' + v.rot.toFixed(1) + 'deg) scale(' + Math.min(1.2, 0.6 + 0.06 * w.s).toFixed(2) + ')';
    });
}
setInterval(swaySmoke, 2000);
if (map) map.on('zoomend', placeObjectives);

function addObjective() {
    if (!isOrganizer()) return;
    const val = id => document.getElementById(id).value, num = (id, min, max, or) => Math.min(max, Math.max(min, parseFloat(val(id)) || or));
    const model = objModel({ model: val('obj-model') }), tnt = val('obj-unit') === 'tnt', twins = Object.values(objectives).filter(o => o.model === model).length;
    const o = {
        name: val('obj-name').trim() || OBJ_MODELS[model].name + (twins ? ' ' + (twins + 1) : ''),
        model: model, rot: +val('obj-rot') || 0, see: val('obj-see'), radius: num('obj-radius', 5, 500, 25),
        need: tnt ? num('obj-need', 0.1, 100, 1) : Math.round(num('obj-need', 1, 100, 1)), tnt: tnt
    };
    if (OBJ_MODELS[model].smoke && val('obj-burn')) o.burn = +val('obj-burn');
    pickPoint("Touchez la carte pour placer « " + o.name + " »", pos => {
        setObjective('o' + Date.now(), Object.assign(o, pos));
        document.getElementById('obj-name').value = '';
        toast("« " + o.name + " » placé", "ok");
    });
}

function removeObjective(k) { if (objectives[k] && confirm("Supprimer « " + objectives[k].name + " » pour tout le monde ?")) setObjective(k, null); }
function repairObjective(k) { if (objectives[k] && confirm("Remettre « " + objectives[k].name + " » en état ?")) setObjective(k + '/hits', null); }

/* Un obus effacé en plein vol ne touche rien */
function dropFutureHits() {
    Object.keys(objectives).forEach(k => Object.entries(objectives[k].hits || {}).forEach(([h, x]) => { if (x.at > Date.now()) setObjective(k + '/hits/' + h, null); }));
}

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
/* Obus vu du dessus, au temps p du vol (0 → 1) : pointe à la montée, profil au sommet, queue à la descente.
   Assiette (degrés) de chacune des 7 vues de obus.webp, dont la pointe est en haut. */
const SHELL_VIEWS = [90, 75, 58, 30, 0, -50, -90];
new Image().src = 'obus.webp';
new Image().src = 'depart.webp';
new Image().src = 'fumee.webp';
new Image().src = 'fumee-vent.webp';
new Image().src = 'fumee-noire.webp';
function shellPose(s, p) {
    const rd = Math.PI / 180;
    const pitch = Math.atan(Math.tan((s.el || 60) * rd) * (1 - 2 * p)) / rd;
    let view = 0;
    SHELL_VIEWS.forEach((v, i) => { if (Math.abs(v - pitch) < Math.abs(SHELL_VIEWS[view] - pitch)) view = i; });
    return {
        view: view,
        cap: Math.atan2((s.end.lng - s.start.lng) * Math.cos(s.start.lat * rd), s.end.lat - s.start.lat) / rd,
        scale: 0.7 + 8 * p * (1 - p)   // plus gros en altitude
    };
}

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
        // Détonation au mortier, seulement pour qui voit la trajectoire : elle trahirait la position
        if (elapsed0 < 1200) {
            const flash = L.marker(s.start, {
                icon: L.divIcon({ className: 'muzzle', iconSize: [100, 100], iconAnchor: [50, 50] }),
                interactive: false, pane: 'superPane', zIndexOffset: 10000
            }).addTo(map);
            layers.push(flash);
            setTimeout(() => map.removeLayer(flash), 1400);
        }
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
        }, s.smoke || s.fx ? 0 : 1250);
    }

    function frame() {
        if (rec.done) return;
        const p = progress();
        const lat = s.start.lat + (s.end.lat - s.start.lat) * p;
        const lng = s.start.lng + (s.end.lng - s.start.lng) * p;

        if (seeTraj && proj) {
            proj.setLatLng([lat, lng]);
            const shellEl = proj.getElement();
            if (shellEl) {
                const sh = shellEl.querySelector('.proj-shell');
                if (sh) {
                    const o = shellPose(s, p);
                    sh.style.backgroundPosition = (o.view * 100 / 6).toFixed(3) + '% 0';
                    sh.style.transform = 'rotate(' + o.cap.toFixed(1) + 'deg) scale(' + o.scale.toFixed(2) + ')';
                }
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

/* Explosion : visible et audible par tout le monde. explosion.webp = 30 images (6 × 5), jouées une fois en 3 s.
   Taille : celle du cratère et de ses projections, donc proportionnelle au TNT et au zoom, avec un minimum visible de loin. */
const DECAL_RADIUS = tnt => (tnt || 1) * 20 * 1.7;   // m, un peu plus large que la zone d'effet
new Image().src = 'explosion.webp';                  // déjà chargée au premier impact

function mPerPx(lat, zoom) { return 156543.034 * Math.cos(lat * Math.PI / 180) / Math.pow(2, zoom); }

function boomSize(s, zoom) {
    return Math.max(Math.min(200, 60 + (s.tnt || 1) * 40), 2 * DECAL_RADIUS(s.tnt) / mPerPx(s.end.lat, zoom));
}

function explodeAt(s) {
    if (s.smoke || s.fx) return SFX.play('explosion.mp3', 0.2 * SFX.vol.explode);   // éclatement sourd, sans flammes
    SFX.explode(s.tnt);
    const px = boomSize(s, map.getZoom());   // shortcut: fixée à l'impact, un zoom pendant les 3 s ne la change pas
    const icon = L.divIcon({ className: 'boom', iconSize: [px, px], iconAnchor: [px / 2, px / 2] });
    const mk = L.marker(s.end, { icon: icon, interactive: false, pane: 'superPane', zIndexOffset: 10000 }).addTo(map);
    setTimeout(() => { try { map.removeLayer(mk); } catch (e) {} }, 3000);
}

function adminClearShots() {
    dropFutureHits();
    if (isOnlineGame && window.BSMNet) window.BSMNet.clearShots();
    else clearAllShots();
    toast("Carte nettoyée", "ok");
}

/* ═══════════════ LISTES & MÉTÉO ═══════════════ */

/* Un obus d'origine ne va que dans les mortiers de son calibre ; les ajouts de l'admin et les obus spéciaux, sans calibre, vont partout.
   Un obus spécial n'est proposé que si l'admin l'a activé. */
function shellFits(s, m) { return s.fx && !settings[s.fx] ? false : !s.cals || !m || !m.cal || s.cals.includes(m.cal); }

function updateLists() {
    ['blue', 'red'].forEach(function (t) {
        const mS = document.getElementById(t + '-mortar');
        if (mS) {
            const cur = mS.value; mS.innerHTML = ""; mortars.forEach((m, i) => mS.innerHTML += '<option value="' + i + '">' + esc(m.name) + ' (' + esc(m.v0) + ' m/s)</option>'); if (cur && mortars[+cur]) mS.value = cur;
            const imposed = settings[teamKey('mortar', t)], forced = mortars.findIndex(m => m.name === imposed);
            mS.disabled = forced >= 0 && !isOrganizer();   // mortier imposé : l'équipe ne peut plus le changer
            if (mS.disabled) mS.value = String(forced);
            const choice = document.getElementById(teamKey('set-mortar', t));
            choice.innerHTML = '<option value="">Au choix de l\u2019équipe</option>' + mortars.map(m => '<option value="' + esc(m.name) + '">' + esc(m.name) + '</option>').join('');
            choice.value = imposed;
        }
        const sS = document.getElementById(t + '-shell');
        if (sS) {
            const cur = sS.value, was = cur ? shells[+cur] : null, m = mS && mortars[+mS.value];
            sS.innerHTML = "";
            shells.forEach((s, i) => { if (shellFits(s, m)) sS.innerHTML += '<option value="' + i + '">' + esc(s.name) + (s.smoke ? ' · fumigène' : '') + '</option>'; });
            // l'obus choisi reste s'il convient ; sinon le même genre (explosif ou fumigène) dans le nouveau calibre
            const pick = was && shellFits(was, m) ? +cur : shells.findIndex(s => shellFits(s, m) && !s.smoke === !(was && was.smoke));
            if (pick >= 0) sS.value = String(pick);
        }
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
    const gusty = gustMax() > +wData.s, dg = document.getElementById('disp-wind-g'); if (dg) dg.innerText = gusty ? (+wData.g).toFixed(1) + ' m/s' : 'aucune';
    const dd = document.getElementById('disp-wind-d'); if (dd) dd.innerText = Math.round(wData.d);
    const dt = document.getElementById('disp-temp'); if (dt) dt.innerText = Math.round(wData.t);
    const h = wData.h != null ? wData.h : 50, p = wData.p != null ? wData.p : 1013;   // anciennes sessions
    const dh = document.getElementById('disp-hum'); if (dh) dh.innerText = Math.round(h);
    const dp = document.getElementById('disp-press'); if (dp) dp.innerText = Math.round(p);
    const hud = document.getElementById('hud-wind');
    if (hud) hud.textContent = 'Vent ' + (+wData.s).toFixed(1) + (gusty ? '–' + (+wData.g).toFixed(1) : '') + ' m/s · ' + String(Math.round(wData.d)).padStart(3, '0') + '° · ' + Math.round(wData.t) + ' °C';
    const hm = ms => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('weather-src').textContent = wData.src ? 'Suivi automatique : ' + wData.src.name + ', valeurs de ' + hm(wData.at) + ', prochaines à ' + hm(wData.at + WEATHER_MS) + '.' : 'Météo fixe, saisie à la main.';
    placeObjectives();
}

/* Vent de cet instant { s, d }, le même sur tous les appareils */
function windNow() {
    return settings.gusts ? liveWind(wData.s, wData.g, wData.d, Date.now() + clockOffset) : { s: +wData.s || 0, d: +wData.d || 0 };
}
function gustMax() { return Math.max(+wData.s || 0, settings.gusts && +wData.g || 0); }   // sans rafale : le vent moyen

function pushWeather(nd) {
    if (isOnlineGame && window.BSMNet) window.BSMNet.updateWeather(nd);
    else { wData = nd; updateWindUI(); refreshOwnAims(); }
}

/* Relevé Open-Meteo (gratuit et sans clé pour un usage non commercial, source à citer) : au point demandé, rafales comprises,
   avec une valeur nouvelle tous les quarts d'heure */
const WEATHER_MS = 15 * 60000;
var weatherTry = 0;

function getJSON(url) { return fetch(url).then(r => r.json()); }

async function loadWeather(src) {
    weatherTry = Date.now();
    const d = await getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + src.lat + '&longitude=' + src.lng +
        '&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms&timeformat=unixtime');
    const c = d && d.current;
    if (!c || typeof c.wind_speed_10m !== 'number') throw new Error(d && d.reason || "réponse invalide");
    pushWeather({ s: c.wind_speed_10m, g: c.wind_gusts_10m || 0, d: c.wind_direction_10m || 0, t: c.temperature_2m, h: c.relative_humidity_2m, p: c.surface_pressure, src: src, at: c.time * 1000 });
}

/* Sans ville : là où l'on joue */
function gamePlace() {
    const p = teams.blue.pos || teams.red.pos || Object.values(objectives)[0] || (map.getZoom() >= 10 ? map.getCenter() : null);
    return p && { lat: +p.lat.toFixed(3), lng: +p.lng.toFixed(3), name: 'Lieu de la partie' };
}

async function fetchWeather() {
    const city = document.getElementById('city-name').value.trim();
    try {
        let src = gamePlace();
        if (city) {
            const r = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=20&language=fr&name=' + encodeURIComponent(city)), all = r && r.results || [];
            const v = all.find(x => x.country_code === 'FR') || all[0];   // Brest est aussi en Biélorussie : la région s'affiche
            if (!v) return toast("Ville inconnue : " + city, "warn");
            src = { lat: v.latitude, lng: v.longitude, name: [v.name, v.admin1].filter(Boolean).join(', ') };
        }
        if (!src) return toast("Entrez une ville, ou zoomez sur le terrain", "warn");
        await loadWeather(src);
        toast("Météo suivie · " + src.name, "ok");
    } catch (e) { toast("Météo indisponible : " + e.message, "err"); }
}

/* Suivi : dès qu'un nouveau quart d'heure est disponible, un organisateur relève pour tous. L'observateur ne prend le relais
   que si l'admin ne l'a pas fait (téléphone en veille). Sans réseau, nouvel essai chaque minute. */
function followWeather() {
    if (!isOrganizer() || !wData.src || Date.now() - weatherTry < 60000) return;
    const late = Date.now() + clockOffset - (wData.at || 0) - WEATHER_MS;
    if (late > (myIdentity.role === 'admin' ? 10000 : 60000)) loadWeather(wData.src).catch(() => {});
}
setInterval(followWeather, 10000);

function applyManualWeather() {
    const s = parseFloat(document.getElementById('man-wind-s').value);
    const g = parseFloat(document.getElementById('man-wind-g').value);
    const d = parseFloat(document.getElementById('man-wind-d').value);
    const t = parseFloat(document.getElementById('man-temp').value);
    const h = parseFloat(document.getElementById('man-hum').value);
    const p = parseFloat(document.getElementById('man-press').value);
    pushWeather({
        s: isNaN(s) ? wData.s : s,
        g: isNaN(g) ? wData.g || 0 : Math.max(0, g),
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
    if (key === 'revealEnemy' && settings.revealEnemy !== !!val) {   // les réglages reviennent tous à chaque changement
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
    if (key === 'smokeMin' && settings.smokeMin !== val) {
        settings.smokeMin = Math.max(1, parseFloat(val) || 3);
        document.getElementById('set-smoke').value = settings.smokeMin;
        Object.keys(allShots).forEach(k => {
            if (allShots[k].smoke && shotRender[k] && shotRender[k].done) { disposeShot(k); drawStaticShot(k, allShots[k]); }
        });
    }
    if (FX_LIMITS[key]) {
        const [min, max] = FX_LIMITS[key], n = parseFloat(val), was = settings[key];
        if (!isNaN(n)) settings[key] = Math.min(max, Math.max(min, n));
        document.getElementById('set-' + key).value = settings[key];
        if (was !== settings[key]) refreshOwnAims();
    }
    if ((FX[key] || key === 'gasWind' || key === 'gusts') && settings[key] !== !!val) {
        settings[key] = !!val;
        document.getElementById('set-' + key).checked = !!val;
        if (key === 'gusts') updateWindUI();
        if (FX[key]) {
            updateLists(); refreshOwnAims();
            if (myIdentity && myIdentity.role !== 'admin') toast('Obus « ' + FX[key].name + ' » ' + (val ? 'disponible' : 'retiré'), "warn");
        }
    }
    if (key === 'realistic' && settings.realistic !== !!val) {
        settings.realistic = !!val;
        document.getElementById('set-realistic').checked = !!val;
        renderPlayers();
        applyBlind();
    }
    if ((key === 'spotterBlue' || key === 'spotterRed') && settings[key] !== String(val || '')) {
        settings[key] = String(val || '');
        renderPlayers();
        applyBlind();
    }
    if ((key === 'mortarBlue' || key === 'mortarRed') && settings[key] !== String(val || '')) {
        settings[key] = String(val || '');
        updateLists();
        refreshOwnAims();
        if (myIdentity && myIdentity.role === (key === 'mortarBlue' ? 'blue' : 'red')) {
            toast(settings[key] ? "Mortier imposé : " + settings[key] : "Mortier au choix de l'équipe", "warn");
        }
    }
    if (PLAYER_KIT[key] && settings[key] !== !!val) {
        settings[key] = !!val;
        document.getElementById('set-' + key).checked = !!val;
        applyKit();
        if (myIdentity && !isOrganizer()) {
            if (key === 'showWind') closePanel('data-modal');   // l'analyse ouverte contient la dérive
            if (gameReady) toast(PLAYER_KIT[key] + (val ? " : disponible" : " : retiré par l'organisateur"), "warn");
        }
    }
    if (key === 'ammo' || key === 'reload') {
        settings[key] = Math.max(0, parseInt(val) || 0);
        document.getElementById('set-' + key).value = settings[key];
        updateFireUI();
    }
    if (key === 'cease' && settings.cease !== !!val) {
        settings.cease = !!val;
        document.body.classList.toggle('cease', settings.cease);
        document.getElementById('cease-btn').textContent = val ? "Reprendre les tirs" : "Cessez-le-feu";
        updateFireUI();
        toast(val ? "CESSEZ-LE-FEU : tous les tirs sont bloqués" : "Reprise des tirs", val ? "err" : "ok");
        if (val) { SFX.alarm(); if (navigator.vibrate) navigator.vibrate([600, 200, 600, 200, 600]); }
    }
}

/* Montre ou retire chez les équipes le vent et les outils. Un outil en service se ferme ; dessins et image de fond
   sont seulement masqués, ils reviennent avec l'outil. */
function applyKit() {
    document.querySelectorAll('[data-kit]').forEach(el => el.classList.toggle('kit-off', !el.dataset.kit.split(' ').some(allowed)));
    if (typeof Kestrel !== 'undefined') Kestrel.check();
    if (!allowed('toolTables')) closePanel('range-table-modal');
    if (!allowed('toolProtractor') && toolMarker) toggleProtractor();
    if (!allowed('toolDraw') && dm) toggleDraw(dm);
    if (!map) return;
    const show = (layers, on) => layers.forEach(l => on ? l.addTo(map) : map.removeLayer(l));
    show([drawLayer], allowed('toolDraw'));
    if (imgOv) show([imgOv, ancTL, ancBR, ancC], allowed('toolOverlay'));
    drawGrid();
}

/* ═══════════════ ARSENAL ═══════════════ */

/* Liste d'origine + ajouts de l'admin (reconnaissables à leur clé). Chaque équipe garde son choix, retrouvé par son nom. */
function setArsenal(type, added) {
    const isM = type === 'mortars', old = arsenalOf(type), list = ARSENAL[type].slice();
    added.forEach(x => { if (x && x.name && !list.some(y => y.name === x.name)) list.push(x); });
    const picks = ['blue', 'red'].map(t => [t, document.getElementById(t + (isM ? '-mortar' : '-shell'))]).map(([t, el]) => [t, el, old[+el.value]]);
    if (isM) mortars = list; else shells = list;
    updateLists();
    picks.forEach(p => { p[3] = p[2] ? list.findIndex(x => x.name === p[2].name) : 0; p[1].value = String(Math.max(0, p[3])); });
    updateLists();   // les obus proposés suivent le mortier retrouvé
    picks.forEach(([t, el, was, i]) => {
        if (i < 0 && myIdentity && canControl(t)) toast("« " + was.name + " » a été supprimé : l'équipe " + TEAM_LABEL[t] + " passe sur « " + list[+el.value].name + " »", "warn");
    });
    refreshOwnAims();
    document.getElementById(type + '-added').innerHTML = list.filter(x => x.key).map(x =>
        '<div class="player-row"><span>' + esc(x.name) + '</span><button class="close-btn" aria-label="Supprimer ' + esc(x.name) + '" data-key="' + esc(x.key) +
        '" onclick="removeArsenal(\'' + type + '\', this.dataset.key)">' + icon('trash') + '</button></div>').join('');
}

function arsenalOf(type) { return type === 'mortars' ? mortars : shells; }

function addArsenal(type, obj) {
    if (isOnlineGame && window.BSMNet) window.BSMNet.addArsenal(type, obj);
    else setArsenal(type, arsenalOf(type).filter(x => x.key).concat({ ...obj, key: 'local-' + Date.now() }));
}

function removeArsenal(type, key) {
    const x = arsenalOf(type).find(y => y.key === key);
    if (!x || !confirm("Supprimer « " + x.name + " » pour tout le monde ?")) return;
    if (isOnlineGame && window.BSMNet) window.BSMNet.removeArsenal(type, key);
    else setArsenal(type, arsenalOf(type).filter(y => y.key && y.key !== key));
}

function addMortar() {
    const name = document.getElementById('new-m-name').value.trim();
    const v0 = parseFloat(document.getElementById('new-m-v0').value);
    if (!name || !(v0 > 0)) return toast("Nom et V0 valides requis", "warn");
    if (mortars.some(x => x.name === name)) return toast("Un mortier porte déjà ce nom", "warn");
    const m = { name: name, v0: v0 };
    addArsenal('mortars', m);
    document.getElementById('new-m-name').value = ""; document.getElementById('new-m-v0').value = "";
    toast("Mortier « " + name + " » ajouté", "ok");
}

function addShell() {
    const name = document.getElementById('new-s-name').value.trim();
    const w = parseFloat(document.getElementById('new-s-w').value);
    if (!name || !(w > 0)) return toast("Nom et poids valides requis", "warn");
    if (shells.some(x => x.name === name)) return toast("Un obus porte déjà ce nom", "warn");
    const s = {
        name: name, w: w,
        disp: parseFloat(document.getElementById('new-s-disp').value) || 1.0,
        tnt: parseFloat(document.getElementById('new-s-tnt').value) || 1.0,
        smoke: document.getElementById('new-s-smoke').checked
    };
    addArsenal('shells', s);
    document.getElementById('new-s-name').value = ""; document.getElementById('new-s-w').value = ""; document.getElementById('new-s-smoke').checked = false;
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
        ["Temps de vol", d.time.toFixed(1) + " s"], ["Azimut", fmtAz(d.az)], ["Hausse", fmtAz(d.el)]
    ];
    if (allowed('showWind')) cells.push(["Dérive vent", Math.round(d.drift) + " m"]);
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

/* Table de tir : une ligne par portée, en angle haut, puis la portée maximale à 45°.
   43 lignes au plus pour tenir sur une page A4. Angles dans l'unité choisie. `refresh` : la refaire sans l'ouvrir. */
var rtTeam = null;
function genTable(t, refresh) {
    const m = mortars[+document.getElementById(t + '-mortar').value];
    const s = shells[+document.getElementById(t + '-shell').value];
    const v0 = m && parseFloat(m.v0);
    if (!(v0 > 0)) return toast("Sélectionnez un mortier", "warn");
    const at = r => solveShot(v0, 3, r, 0, 0, 0, 15, false);
    const fr = (v, d) => v.toFixed(d).replace('.', ',');
    const mil = isMil(), angle = deg => mil ? String(Math.round(deg * MIL)) : fr(deg, 2);
    rtTeam = t;
    document.getElementById('rt-u-hausse').innerText = document.getElementById('rt-u-ecart').innerText = mil ? 'mil' : 'deg';
    const max = v0 * v0 / BSM_G;
    const step = [5, 10, 25, 50, 100, 200, 250, 500, 1000, 2500].find(n => max / n < 43) || max / 42;
    let rows = '';
    const line = (r, a) => {
        if (!a || a.el > 89) return;   // hausse maximale du panneau de tir
        const b = at(r + 100) || at(r - 100);
        const dEl = b ? angle(Math.abs(a.el - b.el)) : '-', dT = b ? fr(Math.abs(a.time - b.time), 1) : '-';
        rows += '<tr><td>' + Math.round(r) + '</td><td>' + angle(a.el) + '</td><td>' + fr(a.time, 1) + '</td><td>' + dEl + '</td><td>' + (dT === '0,0' ? '-' : dT) + '</td></tr>';
    };
    for (let r = step; r < max - 0.5; r += step) line(r, at(r));
    line(max, { el: 45, time: flight(v0, 45, 3, 0, 15, false).time });
    document.getElementById('rt-body').innerHTML = rows;
    document.getElementById('rt-title').innerText = "Données balistiques : " + m.name + (s ? ", obus " + s.name : "");
    document.getElementById('rt-disp').innerText = document.getElementById('enable-dispersion').checked
        ? "± " + fr(1.3 * ((s && parseFloat(s.disp)) || 1), 1) + " % de la portée" : "aucune";   // même règle que computeAim
    if (!refresh) openPanel('range-table-modal');
}

/* Imprime la feuille seule (voir @media print dans style.css) */
function printTable() {
    if (!window.print) return toast("Ce navigateur ne sait pas imprimer", "err");
    document.body.classList.add('print-rt');
    window.addEventListener('afterprint', () => document.body.classList.remove('print-rt'), { once: true });
    window.print();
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
        redrawTool();
        toast("Calque chargé", "ok");
    };
    r.readAsDataURL(f);
});

if (isMobile()) document.getElementById('tool-size').value = 340;   // tient dans la largeur

/* Le rapporteur fourni prend la taille réelle qui rend une de ses échelles juste au zoom courant ;
   le curseur choisit la plus proche de la taille voulue. Longueur de « 1000 » sur le dessin (788 de côté) : */
const TOOL_SCALES = [['1:25 000', 255], ['1:50 000', 126], ['1:100 000', 63.7]];

function toolFit(lat, zoom, want) {
    let best = null;
    TOOL_SCALES.forEach(([name, len]) => [10, 100, 1000, 10000].forEach(m => {
        const px = 788 / len * m / mPerPx(lat, zoom), gap = Math.abs(Math.log(px / want));
        if (!best || gap < best.gap) best = { px: px, gap: gap, read: 'Lire ' + name + '<br>1000 = ' + (m < 1000 ? m + ' m' : m / 1000 + ' km') };
    }));
    return best.gap < Math.log(2) ? best : { px: want, read: 'Pas d\'échelle<br>à ce zoom' };
}

function toolIcon(lat) {
    const want = parseInt(document.getElementById('tool-size').value) || 300;
    const fit = toolImageSrc.startsWith('data:') ? { px: want, read: '' } : toolFit(lat, map.getZoom(), want);
    return L.divIcon({
        className: 'visual-tool-container',
        html: '<div id="tool-img" style="transform:rotate(' + (document.getElementById('tool-rot').value || 0) + 'deg)">' +
            '<img src="' + toolImageSrc + '" alt="" draggable="false"><span style="font-size:' + (fit.px * 0.021).toFixed(1) + 'px">' + fit.read + '</span></div>',
        iconSize: [fit.px, fit.px], iconAnchor: [fit.px / 2, fit.px / 2]
    });
}

function redrawTool() { if (toolMarker) toolMarker.setIcon(toolIcon(toolMarker.getLatLng().lat)); }
if (map) map.on('zoomend', redrawTool);

function toggleProtractor(at) {
    if (toolMarker) { map.removeLayer(toolMarker); toolMarker = null; return; }
    const c = at || map.getCenter();
    toolMarker = L.marker(c, { draggable: true, icon: toolIcon(c.lat) }).addTo(map).on('dragend', redrawTool);
}

function updateTool(val, type) {
    if (type === 'size') return redrawTool();
    const el = document.getElementById('tool-img');
    if (el) el.style.transform = 'rotate(' + val + 'deg)';
}

initUnits();

/* ═══════════════ PWA ═══════════════ */

if ('serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    });
}
