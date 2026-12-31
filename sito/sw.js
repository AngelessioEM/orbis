/* Service worker di Orbis: tiene l'app disponibile anche senza internet.
   Strategia: prima la rete (così gli aggiornamenti arrivano subito), se manca internet usa la copia salvata. */
const CACHE = 'orbis-v11';
const FILE = ['./', 'index.html', 'style.css', 'app.js', 'creafile.js', 'qr.js', 'strumenti.js', 'obiettivi.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method === 'POST' && u.origin === self.location.origin && /\/condividi$/.test(u.pathname)) { e.respondWith(ricevi(r)); return; }
  if (r.method !== 'GET' || u.origin !== self.location.origin) return; // le richieste all'IA non si toccano
  e.respondWith(
    fetch(r.mode === 'navigate' ? r : new Request(r, { cache: 'no-cache' })).then(resp => {
      if (resp && resp.ok) { const copia = resp.clone(); caches.open(CACHE).then(c => c.put(r, copia)); }
      return resp;
    }).catch(() => caches.match(r).then(m => m || caches.match('index.html')))
  );
});
/* ---- notifiche ad app chiusa: il server manda solo la sveglia, il testo si legge dal telefono ---- */
function idb(modo, f) {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('orbis-avvisi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onerror = () => ko(r.error);
    r.onsuccess = () => { const db = r.result, t = db.transaction('k', modo), q = f(t.objectStore('k')); t.oncomplete = () => { db.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { db.close(); ko(t.error); }; };
  });
}
async function mostraPronti() {
  const ora = Date.now();
  let piano = [], visti = {};
  try { piano = (await idb('readonly', o => o.get('piano'))) || []; visti = (await idb('readonly', o => o.get('mostrati'))) || {}; } catch (e) { /* memoria non disponibile */ }
  const passati = piano.filter(x => x.q <= ora + 45000 && x.q > ora - 3 * 36e5), nuovi = passati.filter(x => !visti[x.k]);
  const op = x => ({ body: x.c, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: x.k, data: { vai: x.v }, vibrate: [200, 100, 200] });
  if (nuovi.length) {
    await Promise.all(nuovi.slice(-6).map(x => self.registration.showNotification(x.t, op(x))));
    nuovi.forEach(x => { visti[x.k] = ora; });
    try { await idb('readwrite', o => o.put(visti, 'mostrati')); } catch (e) { /* niente */ }
    return;
  }
  // il browser pretende sempre una notifica: si ripete in silenzio l'ultima, che prende il posto di quella gia' visibile
  const x = passati[passati.length - 1] || { k: 'orbis', t: 'Orbis', c: 'Apri per vedere i tuoi promemoria.', v: 'oggi' };
  const o = op(x); delete o.vibrate; o.silent = true;
  await self.registration.showNotification(x.t, o);
}
self.addEventListener('push', e => e.waitUntil(mostraPronti()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const vai = (e.notification.data && e.notification.data.vai) || 'oggi';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => {
    if (l.length) { l[0].postMessage({ vai }); return l[0].focus(); }
    return self.clients.openWindow('./#vai=' + vai);
  }));
});

/* ---- "Condividi" del telefono: l'immagine resta sul telefono finche' non la invii in chat ---- */
async function ricevi(r) {
  try {
    const d = await r.formData(), f = d.get('immagine'), testo = ['title', 'text', 'url'].map(k => d.get(k)).filter(x => typeof x === 'string' && x).join('\n');
    const c = { ts: Date.now(), testo };
    if (f && f.size && f.size < 40e6) { c.buf = await f.arrayBuffer(); c.tipo = f.type || 'image/jpeg'; }
    if (c.buf || testo) await idb('readwrite', o => o.put(c, 'condiviso'));
  } catch (e) { /* si apre Orbis e basta */ }
  return Response.redirect('./', 303);
}
