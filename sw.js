const CACHE='lqdd-obra-ai-v138';
const FILES=['./','./index.html','./styles.css?v=138','./src/modules/measurements/parser.js?v=138','./app.js?v=138','./src/modules/plans/plan-editor.js?v=24','./src/modules/plans/voice-drawing.js?v=1','./src/modules/plans/plan-creator.js?v=138','./data/material-yields-es.js','./manifest.webmanifest','./assets/lqdd-mark.svg','./assets/app-icon.svg','./assets/lqdd-obra-ai.svg','./assets/favicon.svg','./assets/launch-192.png','./assets/launch-512.png','./assets/obra-192.png','./assets/obra-512.png'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("lqdd-obra-ai-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const requestUrl=new URL(event.request.url);
 // Keep Android's installed branding current while retaining an offline copy.
 if(requestUrl.pathname.endsWith('/manifest.webmanifest')||requestUrl.pathname.endsWith('/assets/app-icon.svg')){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   try{
    const response=await fetch(event.request,{cache:'no-store'});
    if(response.ok){await cache.put(event.request,response.clone()).catch(()=>{});return response}
    return (await cache.match(event.request))||response;
   }catch(error){
    const cached=await cache.match(event.request);
    if(cached)return cached;
    throw error;
   }
  })());
  return;
 }
 const isAppShell=requestUrl.pathname.endsWith('/app.js')||requestUrl.pathname.endsWith('/index.html')||requestUrl.pathname.endsWith('/styles.css')||requestUrl.pathname.endsWith('/plan-editor.js');
 if(isAppShell){
  event.respondWith(fetch(event.request,{cache:'no-store'}).then(response=>{
   if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy))}
   return response;
  }).catch(()=>caches.match(event.request).then(cached=>cached||caches.match('./index.html'))));
  return;
 }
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
