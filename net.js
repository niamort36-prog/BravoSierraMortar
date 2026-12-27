/* ════════════════════════════════════════════════════════════
   B.S.M. — Module réseau (Firebase Realtime Database)
   Charge après app.js ; expose window.BSMNet.
   ════════════════════════════════════════════════════════════ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set, onValue, push } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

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

        join(seed, pseudo, role) {
            const id = Date.now() + Math.random().toString().slice(2, 5);
            set(ref(db, `${seed}/players/${id}`), { name: pseudo, role: role, joinedAt: Date.now() })
                .then(() => {
                    push(ref(db, `${seed}/logs`), { team: "System", action: "CONNEXION", details: `${pseudo} (${role}) a rejoint la session.`, timestamp: Date.now() });
                    enterGame(seed, pseudo, role, true);
                    startNetwork(seed);
                })
                .catch(err => {
                    toast("Erreur réseau (" + err.message + ") — bascule en mode local", "err");
                    startLocal(seed, pseudo, role);
                });
        },

        sendShot(shot) {
            if (!db || !currentSeed) return;
            push(ref(db, `${currentSeed}/shots`), shot);
            const msg = `${shot.by} · Az:${shot.az}° El:${shot.el}° → [${shot.end.lat.toFixed(4)}, ${shot.end.lng.toFixed(4)}] · ${shot.dist}m · TdV:${shot.time}s`;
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

        addArsenal(type, obj) {
            if (!db || !currentSeed) return;
            push(ref(db, `${currentSeed}/arsenal/${type}`), obj);
        },

        updateWeather(data) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/settings/weatherData`), data);
        },

        updateSettings(key, val) {
            if (!db || !currentSeed) return;
            set(ref(db, `${currentSeed}/settings/${key}`), val);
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
    onValue(ref(db, `${seed}/arsenal/mortars`), (snap) => {
        if (!snap.exists()) return;
        snap.forEach(s => { const m = s.val(); if (m && m.name && !mortars.find(x => x.name === m.name)) mortars.push(m); });
        updateLists();
    });
    onValue(ref(db, `${seed}/arsenal/shells`), (snap) => {
        if (!snap.exists()) return;
        snap.forEach(s => { const sh = s.val(); if (sh && sh.name && !shells.find(x => x.name === sh.name)) shells.push(sh); });
        updateLists();
    });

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
        if (s.weatherData) { wData = s.weatherData; updateWindUI(); refreshOwnAims(); }
        if (s.weather !== undefined) applySetting('weather', s.weather);
        if (s.dispersion !== undefined) applySetting('dispersion', s.dispersion);
        if (s.revealEnemy !== undefined) applySetting('revealEnemy', s.revealEnemy);
        if (s.counterBattery !== undefined) applySetting('counterBattery', s.counterBattery);
        if (s.decalMax !== undefined) applySetting('decalMax', s.decalMax);
        if (s.decalTtl !== undefined) applySetting('decalTtl', s.decalTtl);
    });
}
