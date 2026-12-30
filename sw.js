// Cache only app shell; never cache authentication, API calls, or private data.
const CACHE='megasena-pro-v8-shell-8.7.5';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('megasena-pro-v5-')||k.startsWith('megasena-pro-v6-')||k.startsWith('megasena-pro-v7-')||k.startsWith('megasena-pro-v8-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(async r=>{if(r.ok){try{const c=await caches.open(CACHE);await c.put('./index.html',r.clone())}catch(_){}}return r}).catch(()=>caches.match('./index.html')));return;}
 if(['manifest.webmanifest','icon-192.png','icon-512.png'].some(n=>u.pathname.endsWith('/'+n)))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
