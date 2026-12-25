// Mode hors ligne : garde une copie des fichiers de l'application (jamais des factures).
// À chaque mise à jour du code, changer VERSION pour que les téléphones prennent la nouvelle version.
const VERSION = 'mes-factures-1';
const FICHIERS = ['./', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/lecture.js', 'js/calculs.js', 'js/stockage.js',
  'js/excel.js', 'js/pdf.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'icons/icone-180.png', 'icons/icone-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((noms) => Promise.all(noms.filter((n) => n.startsWith('mes-factures-') && n !== VERSION).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
