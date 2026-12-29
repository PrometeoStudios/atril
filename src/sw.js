const V = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('atril-') && k !== V).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  // Archivos compartidos desde WhatsApp, Gmail, etc.
  if (e.request.method === 'POST' && u.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const files = (await e.request.formData()).getAll('files').filter(f => f && f.name);
      const c = await caches.open('compartidos');
      for (let i = 0; i < files.length; i++)
        await c.put('./compartido-' + Date.now() + '-' + i, new Response(files[i], { headers: { 'x-name': encodeURIComponent(files[i].name) } }));
      return Response.redirect('./#/compartido', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(V);
    if (e.request.mode === 'navigate') return (await c.match('./index.html', { ignoreVary: true })) || fetch(e.request);
    return (await c.match(e.request, { ignoreSearch: true, ignoreVary: true })) || fetch(e.request);
  })());
});
