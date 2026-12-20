const CACHE='climb-v3-preview-14';
const SHELL=['./','./index.html','./engine.js?v=calendar1','./app.js?v=calendar1','./manifest.webmanifest','../icon-192.png','../icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('climb-v3-preview-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{let r=e.request,u=new URL(r.url),scope=new URL(self.registration.scope);if(r.method!=='GET'||u.origin!==scope.origin)return;if(r.mode==='navigate'&&u.pathname.startsWith(scope.pathname)){e.respondWith(fetch(r).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return;}if(u.pathname.startsWith(scope.pathname)||u.pathname.endsWith('/icon-192.png')||u.pathname.endsWith('/icon-512.png'))e.respondWith(caches.open(CACHE).then(c=>c.match(r)).then(hit=>hit||fetch(r)));});

// Clicking a locally generated rest notification returns to the existing training app.
self.addEventListener('notificationclick',e=>{
 if(!e.notification.data?.climbRestAlert)return;
 e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  const existing=list.find(c=>c.url.startsWith(self.registration.scope));
  return existing?existing.focus():self.clients.openWindow(self.registration.scope);
 }));
});
