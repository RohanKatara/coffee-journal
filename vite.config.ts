import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const base = process.env.COFFEE_BASE || '/'
const release = process.env.GITHUB_SHA || 'local'
const manifest = JSON.stringify({
  ...JSON.parse(readFileSync(new URL('./manifest.template.json', import.meta.url), 'utf8')),
  id: base,
})

export default defineConfig({
  base,
  define: { 'import.meta.env.COFFEE_RELEASE': JSON.stringify(release) },
  plugins: [{
    name: 'coffee-dev-manifest',
    configureServer(server) {
      server.middlewares.use(base + 'manifest.webmanifest', (_, response) => {
        response.setHeader('Content-Type', 'application/manifest+json')
        response.end(manifest)
      })
    },
  }, {
    name: 'coffee-offline-shell',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).sort()
      const icons = ['icon-192.png', 'icon-512.png']
      const hash = createHash('sha256')
      for (const file of files) {
        const output = bundle[file]
        hash.update(file).update(output.type === 'asset' ? output.source : output.code)
      }
      for (const icon of icons) hash.update(readFileSync(new URL('./public/' + icon, import.meta.url)))
      hash.update(manifest).update(process.env.COFFEE_BUILD || '')
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest })
      const revision = hash.digest('hex').slice(0, 16)
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const prefix = 'coffee-journal:' + self.registration.scope + ':';
const cacheName = prefix + '${revision}';
const shell = new URL('index.html', self.registration.scope).href;
const assets = ${JSON.stringify([...files.filter(file => file !== 'index.html'), ...icons, 'manifest.webmanifest'])}
  .map(file => new URL(file, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(shell, { cache: 'reload' });
    const html = await response.clone().text();
    const assetPath = new URL('assets/', self.registration.scope).pathname;
    const entries = assets.map(url => new URL(url).pathname).filter(path => path.startsWith(assetPath) && /[.](js|css)$/.test(path));
    if (!response.ok || !entries.every(path => html.includes(path))) {
      throw new Error('The app shell does not match this release.');
    }
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
    await cache.put(shell, response);

    // Older builds wait for a manual update. Upgrade a lone shelf automatically,
    // but leave editing sessions and other open tabs in control of activation.
    if (self.registration.active) {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const tabs = windows.filter(client => client.url.startsWith(self.registration.scope));
      if (tabs.length === 1) {
        const route = new URL(tabs[0].url).hash;
        if (!route || route === '#/bags') await self.skipWaiting();
      }
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'ACTIVATE') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const key = request.mode === 'navigate' ? shell : request.url;
  if (request.mode !== 'navigate' && !assets.includes(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => await cache.match(key) || fetch(request)));
});
` })
    },
  }],
})
