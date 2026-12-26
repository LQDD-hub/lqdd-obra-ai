const CACHE='lqdd-obra-ai-v294-interior-selection-navigation';
const FILES=['./src/modules/plans/plan-realistic.mjs?v=291','./vendor/three/three.module.min.js','./vendor/three/three.core.min.js','./','./index.html','./vista-3d.html','./privacidad.html','./condiciones.html','./legal.css?v=1','./styles.css?v=282','./src/modules/account/workflow.css?v=279','./src/modules/budget/workflow.css?v=243','./src/modules/control/workflow.css?v=245','./src/modules/projects/zone-picker.css?v=260','./src/modules/plans/workflow.css?v=294','./src/modules/measurements/parser.js?v=235','./src/services/cloud-files.js?v=228','./src/modules/plans/plan-surfaces.js?v=258','./src/modules/reports/expense-pdf.js?v=228','./src/shared/values.js?v=230','./src/modules/measurements/geometry.js?v=230','./src/modules/materials/quantities.js?v=242','./src/modules/projects/zones.js?v=243','./src/modules/projects/deletion.js?v=259','./src/modules/labour/costs.js?v=230','./src/modules/materials/installations.js?v=230','./src/modules/budget/totals.js?v=230','./src/modules/control/costs.js?v=242','./src/modules/materials/lintels.js?v=277','./src/modules/materials/calculator.js?v=277','./src/modules/labour/controller.js?v=244','./src/modules/control/controller.js?v=245','./src/modules/budget/controller.js?v=244','./src/modules/measurements/controller.js?v=244','./src/modules/plans/controller.js?v=284','./app.js?v=294','./src/modules/plans/plan-editor.js?v=272','./src/modules/plans/voice-drawing.js?v=3','./src/modules/plans/plan-import.js?v=272','./src/modules/plans/plan-designer.js?v=292','./src/modules/plans/plan-creator.js?v=294','./src/modules/plans/plan-dxf.js?v=228','./src/modules/plans/plan-pdf-vector.js?v=272','./data/material-yields-es.js','./manifest.webmanifest','./assets/lqdd-mark.svg','./assets/app-icon.svg','./assets/lqdd-obra-ai.svg','./assets/favicon.svg','./assets/launch-192.png','./assets/launch-512.png','./assets/obra-192.png','./assets/obra-512.png','./assets/materials-masonry.webp','./assets/materials-supplies.webp','./assets/materials-drywall.webp','./assets/materials-installations.webp','./assets/materials-shower.webp'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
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
 // Una navegación carga el HTML actualizado. Los módulos de una versión
 // instalada se sirven juntos desde la misma caché, también sin conexión.
 const navigation=event.request.mode==='navigate';
 const resource=FILES.find(path=>new URL(path,self.registration.scope).pathname===requestUrl.pathname);
 if(!navigation&&!resource)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const local=await cache.match(event.request);
  if(!navigation&&local)return local;
  try{
   const response=await fetch(event.request,{cache:'no-store'});
   if(response.ok)return response;
   if(!local&&!navigation)return response
  }catch{}
  return local||(navigation?await cache.match('./index.html'):null)||Response.error()
 })())
});

