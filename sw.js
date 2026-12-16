const CACHE = 'climb-training-shell-v1-1';
const SHELL = ['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('climb-training-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
 const r=e.request; if(r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
 if(r.mode === 'navigate') { e.respondWith(fetch(r).then(response => { if(response.ok){const copy=response.clone(); caches.open(CACHE).then(c=>c.put('./index.html',copy)).catch(()=>{});} return response; }).catch(()=>caches.match('./index.html'))); return; }
 e.respondWith(caches.match(r).then(hit=>hit || fetch(r)));
});
