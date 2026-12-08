const CACHE='lqdd-obra-ai-v109';
const FILES=['./','./index.html','./styles.css','./app.js?v=107','./src/modules/measurements/parser.js?v=1','./src/modules/plans/plan-editor.js?v=17','./data/material-yields-es.js','./manifest.webmanifest','./assets/lqdd-mark.svg','./assets/app-icon.svg','./assets/lqdd-obra-ai.svg','./assets/favicon.svg','./assets/Logotipo%20obra%20ia.png'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const requestUrl=new URL(event.request.url);
 const isAppShell=requestUrl.pathname.endsWith('/app.js')||requestUrl.pathname.endsWith('/index.html')||requestUrl.pathname.endsWith('/styles.css')||requestUrl.pathname.endsWith('/plan-editor.js')||requestUrl.pathname.endsWith('/src/modules/plans/plan-editor.js')||requestUrl.pathname.endsWith('/src/modules/measurements/parser.js');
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
