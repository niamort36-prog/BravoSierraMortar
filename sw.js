/* B.S.M. — Service worker : cache de l'app shell pour l'installation PWA.
   Incrémenter CACHE_NAME à chaque mise à jour des fichiers de l'appli. */

const CACHE_NAME = 'bsm-v62';
const APP_SHELL = [
    './',
    './index.html',
    './style.css',
    './kestrel.css',
    './calc.js',
    './icons.js',
    './kestrel.js',
    './home-terrain.webp',
    './bse-logo.png',
    './bse-logo-gold.png',
    './rapporteur.svg',
    './viseur.webp',
    './papier.webp',
    './fumee.webp',
    './fumee-vent.webp',
    './fumee-noire.webp',
    './cible-char.webp',
    './cible-blinde.webp',
    './cible-canon.webp',
    './cible-citerne.webp',
    './cible-radar.webp',
    './cible-bunker.webp',
    './cible-antenne.webp',
    './cible-baraque.webp',
    './cible-carburant.webp',
    './cible-sniper.webp',
    './cible-infanterie.webp',
    './cible-antichar.webp',
    './cible-radio.webp',
    './cible-tente.webp',
    './cible-tranchee.webp',
    './cible-mortier.webp',
    './cible-mitrailleuse.webp',
    './depart.webp',
    './obus.webp',
    './explosion.webp',
    './tir.mp3',
    './explosion.mp3',
    './cratere-0.webp',
    './cratere-1.webp',
    './cratere-2.webp',
    './fonts/rajdhani-latin-500-normal.woff2',
    './fonts/rajdhani-latin-600-normal.woff2',
    './fonts/rajdhani-latin-700-normal.woff2',
    './fonts/sofia-sans-condensed-latin-500-normal.woff2',
    './fonts/sofia-sans-condensed-latin-700-normal.woff2',
    './fonts/jetbrains-mono-latin-500-normal.woff2',
    './app.js',
    './net.js',
    './manifest.webmanifest',
    './image_7.png',
    './image_8.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/apple-touch-icon.png',
    './icons/favicon-32.png'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.allSettled(APP_SHELL.map(u => cache.add(u))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

/* Clic sur une notification de tir → ouvre le point d'impact dans le GPS */
self.addEventListener('notificationclick', (e) => {
    e.notification.close();
    const url = e.notification.data && e.notification.data.url;
    if (url) e.waitUntil(clients.openWindow(url));
});

/* Même origine : réseau d'abord (pour récupérer les mises à jour GitHub Pages),
   cache en secours (mode hors-ligne). Cross-origin (tuiles, Firebase, CDN) : direct. */
self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
    e.respondWith(
        fetch(e.request)
            .then(res => {
                const copy = res.clone();
                caches.open(CACHE_NAME).then(c => c.put(e.request, copy));
                return res;
            })
            .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
});
