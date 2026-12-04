const CACHE='lqdd-obra-ai-v36';
const FILES=['./','./index.html','./styles.css','./app.js','./manifest.webmanifest','./assets/lqdd-mark.svg','./assets/app-icon.svg','./assets/lqdd-obra-ai.svg','./assets/favicon.svg','./assets/Logotipo%20obra%20ia.png'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(
  caches.match(event.request).then(cached=>
   cached||fetch(event.request).then(response=>{
    const copy=response.clone();
    caches.open(CACHE).then(cache=>cache.put(event.request,copy));
    return response;
   }).catch(()=>caches.match('./index.html'))
  )
 );
});
