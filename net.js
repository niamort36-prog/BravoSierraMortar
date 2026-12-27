/* ════════════════════════════════════════════════════════════
   B.S.M. — Module réseau (Firebase Realtime Database)
   Charge après app.js ; expose window.BSMNet.
   ════════════════════════════════════════════════════════════ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set, get, onValue, push, update, increment, serverTimestamp, onDisconnect } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyAvylQMtZXfdgRgcSufgzIt3l_RT4GfzlY",
    authDomain: "bravosierramortar.firebaseapp.com",
    projectId: "bravosierramortar",
    storageBucket: "bravosierramortar.firebasestorage.app",
    messagingSenderId: "534882109063",
    appId: "1:534882109063:web:4a5fb8a3574dece387da22",
    databaseURL: "https://bravosierramortar-default-rtdb.europe-west1.firebasedatabase.app"
};

let db = null;

try {
    const app = initializeApp(firebaseConfig);
    db = getDatabase(app);
    setNetStatus(true);

    window.BSMNet = {

        /* Code tapé → { seed, role } (équipe), { seed, role: null } (orga), { session: true } (code MapLink) ou null (inconnu) */
        async lookup(code) {
            const read = path => Promise.race([
                get(ref(db, path)),
                new Promise((ok, ko) => setTimeout(() => ko(new Error("délai dépassé")), 8000))
            ]);
            const link = (await read(`${code}/settings/link`)).val();
            if (link && ['blue', 'red', 'orga'].includes(link.r) && /^[A-Z0-9]+$/.test(link.s)) return { seed: link.s, role: link.r === 'orga' ? null : link.r };
            const [codes, players] = await Promise.all([`${code}/settings/codes`, `${code}/players`].map(read));
            if (codes.exists()) return { session: true };
            return players.exists() ? { seed: code, role: null } : null;   // partie d'avant la v47 : un admin y crée les codes
        },

        join(seed, pseudo, role) {
            /* Le serveur retire le joueur dès que sa connexion se coupe. Il se réinscrit à chaque reconnexion sous un
               nouvel identifiant : le retrait tardif de l'ancienne connexion ne peut donc pas l'effacer. */
            const joinedAt = Date.now();
            let me = null;
            const enroll = () => {
                if (me) set(me, null);
                me = ref(db, `${seed}/players/${Date.now() + Math.random().toString().slice(2, 5)}`);
                onDisconnect(me).remove();
                return set(me, { name: pseudo, role: role, joinedAt: joinedAt });
            };
            enroll()
                .then(() => {
                    let lost = false;
                    onValue(ref(db, '.info/connected'), (snap) => {
                        if (!snap.val()) lost = true;
                        else if (lost) { lost = false; enroll(); }
                    });
                    push(ref(db, `${seed}/logs`), { team: "System", action: "CONNEXION", details: `${pseudo} (${role}) a rejoint la session.`, timestamp: Date.now() });
                    enterGame(seed, pseudo, role, true);
                    startNetwork(seed);
                    if (role === 'admin') ensureCodes(seed).catch(() => toast("Codes à partager indisponibles", "err"));
                })
                .catch(err => {
                    toast("Erreur réseau (" + err.message + ") — bascule en mode local", "err");
                    startLocal(seed, pseudo, role);
                });
        },

        /* struck : objectifs touchés par ce tir et leur état, pour le journal */
        sendShot(shot, struck) {
            if (!db || !currentSeed) return;
            push(ref(db, `${currentSeed}/shots`), shot);
            update(ref(db, `${currentSeed}/fired/${shot.role}`), { n: increment(1), at: serverTimestamp() });
            const msg = `${shot.by} · Az:${shot.az}° El:${shot.el}° → [${shot.end.lat.toFixed(4)}, ${shot.end.lng.toFixed(4)}] · ${shot.dist}m · TdV:${shot.time}s${FX[shot.fx] ? ' · Obus ' + FX[shot.fx].name : ''}${struck.length ? ' · Objectif : ' + struck.join(', ') : ''}`;
            push(ref(db, `${currentSeed}/logs`), { team: shot.role, action: "TIR → IMPACT", details: msg, lat: shot.end.lat, lng: shot.end.lng, timestamp: Date.now() });
        },

        sendPos(t, pos) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/positions/${t}`), { lat: pos.lat, lng: pos.lng });
            push(ref(db, `${currentSeed}/logs`), { team: t, action: "POS. MORTIER", details: `Nouvelle position : [${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}]`, lat: pos.lat, lng: pos.lng, timestamp: Date.now() });
        },

        sendAim(t, aim) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/aim/${t}`), aim);   // null → efface la visée
        },

        setObjective(path, val) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/objectives/${path}`), val);
        },

        addArsenal(type, obj) {
            if (!db || !currentSeed) return;
            push(ref(db, `${currentSeed}/arsenal/${type}`), obj);
        },

        removeArsenal(type, key) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/arsenal/${type}/${key}`), null);
        },

        updateWeather(data) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/settings/weatherData`), data);
        },

        updateSettings(key, val) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/settings/${key}`), val);
        },

        log(action, details) {
            if (!db || !currentSeed) return;
            push(ref(db, `${currentSeed}/logs`), { team: "System", action: action, details: details, timestamp: Date.now() });
        },

        refillAmmo() {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/fired`), null);
            this.log("MUNITIONS", "Les deux équipes sont rechargées.");
        },

        clearShots() {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/shots`), null);
            push(ref(db, `${currentSeed}/logs`), { team: "System", action: "NETTOYAGE", details: "Tous les tirs ont été effacés de la carte.", timestamp: Date.now() });
        }
    };
} catch (e) {
    console.error("Firebase indisponible :", e);
    setNetStatus(false);
}

/* Codes d'équipe et orga, créés par le premier admin. Chaque code est une entrée à part qui renvoie vers la partie. */
async function ensureCodes(seed) {
    const codes = ref(db, `${seed}/settings/codes`);
    if ((await get(codes)).exists()) return;
    const c = { blue: newCode(), red: newCode(), orga: newCode() };
    await Promise.all(Object.keys(c).map(t => set(ref(db, `${c[t]}/settings/link`), { s: seed, r: t })));
    await set(codes, c);
}

function startNetwork(seed) {
    if (!db) return;

    /* Positions des mortiers — le rendu applique les règles de visibilité */
    onValue(ref(db, `${seed}/positions`), (snap) => {
        const d = snap.val() || {};
        ['blue', 'red'].forEach(t => {
            if (d[t]) {
                teams[t].pos = d[t];
                renderTeamMarker(t);
                updatePosDisplay(t);
            }
        });
    });

    /* Objectifs des organisateurs */
    onValue(ref(db, `${seed}/objectives`), (snap) => applyObjectives(snap.val()));

    /* Tirs — ingestion incrémentale par clé (les nouveaux sont animés) */
    onValue(ref(db, `${seed}/shots`), (snap) => {
        const present = new Set();
        if (snap.exists()) {
            snap.forEach(ch => {
                present.add(ch.key);
                if (!allShots[ch.key]) ingestShot(ch.key, ch.val());
            });
        }
        Object.keys(allShots).forEach(k => { if (!present.has(k)) removeShotByKey(k); });
    });

    /* Obus tirés par équipe (munitions, rechargement), à l'heure du serveur */
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => { clockOffset = snap.val() || 0; });
    onValue(ref(db, `${seed}/fired`), (snap) => applyFired(snap.val()));

    /* Joueurs */
    onValue(ref(db, `${seed}/players`), (snap) => {
        const list = document.getElementById('players-list-container');
        if (!list) return;
        let html = "";
        if (snap.exists()) snap.forEach(p => { html += playerRowHTML(p.val() || {}); });
        list.innerHTML = html || '<div class="hint" style="padding:8px;">Aucun joueur connecté.</div>';
    });

    /* Journal */
    onValue(ref(db, `${seed}/logs`), (snap) => {
        const c = document.getElementById('logs-container');
        if (!c) return;
        const entries = [];
        if (snap.exists()) snap.forEach(l => { const v = l.val(); if (v && typeof v === 'object') entries.push(v); });
        entries.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        c.innerHTML = entries.map(log => {
            try {
                const d = new Date(log.timestamp || 0);
                const ts = d.getHours().toString().padStart(2, '0') + ":" + d.getMinutes().toString().padStart(2, '0');
                const team = String(log.team || '');
                const cc = team === 'blue' ? 'log-blue' : (team === 'red' ? 'log-red' : '');
                const gps = (typeof log.lat === 'number' && typeof log.lng === 'number')
                    ? ' <a class="gps-mini" target="_blank" rel="noopener" href="' + gpsUrl(log.lat, log.lng) + '">' + icon('pin') + ' GPS</a>' : '';
                return '<div class="log-entry"><span class="log-time">[' + ts + ']</span> <span class="' + cc + '">[' + esc(team.toUpperCase()) + ']</span> <strong>' + esc(log.action) + '</strong><br><span class="log-details">' + esc(log.details) + '</span>' + gps + '</div>';
            } catch (e) { return ''; }
        }).join('') || '<div class="hint" style="padding:8px;">En attente de transmissions…</div>';
    });

    /* Arsenal partagé */
    ['mortars', 'shells'].forEach(type => onValue(ref(db, `${seed}/arsenal/${type}`), (snap) => {
        const added = [];
        if (snap.exists()) snap.forEach(ch => { added.push({ ...ch.val(), key: ch.key }); });
        setArsenal(type, added);
    }));

    /* Visées en cours — affichées chez les organisateurs */
    onValue(ref(db, `${seed}/aim`), (snap) => {
        const d = snap.val() || {};
        aimData = { blue: d.blue || null, red: d.red || null };
        renderAimZones();
    });

    /* Réglages globaux */
    onValue(ref(db, `${seed}/settings`), (snap) => {
        if (!snap.exists()) return;
        const s = snap.val();
        if (s.codes) applyTeamCodes(s.codes);
        if (s.weatherData) { wData = s.weatherData; updateWindUI(); refreshOwnAims(); }
        if (s.weather !== undefined) applySetting('weather', s.weather);
        if (s.dispersion !== undefined) applySetting('dispersion', s.dispersion);
        if (s.revealEnemy !== undefined) applySetting('revealEnemy', s.revealEnemy);
        if (s.counterBattery !== undefined) applySetting('counterBattery', s.counterBattery);
        if (s.decalMax !== undefined) applySetting('decalMax', s.decalMax);
        if (s.decalTtl !== undefined) applySetting('decalTtl', s.decalTtl);
        ['smokeMin', 'ammo', 'reload', 'cease', 'emp', 'gas', 'gasWind', 'gusts', ...Object.keys(FX_LIMITS), ...Object.keys(PLAYER_KIT)].forEach(k => { if (s[k] !== undefined) applySetting(k, s[k]); });
    });
}
