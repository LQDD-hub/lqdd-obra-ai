// Ejecutar con node --test obra.test.cjs desde la raíz.
const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const script=fs.readFileSync('app.js','utf8');
function app(withHistory=false,seed={},signedIn=true,rawLegacy=false,plansEnabled=true){
 const accountKeys=['lqdd-projects','lqdd-project-data-v1','lqdd-deleted-projects-v1','lqdd-project-tombstones-local-v1','lqdd-project-cloud-base-v1','lqdd-project-dirty-v1'];
 const storage=new Map(Object.entries(seed).map(([k,v])=>[!rawLegacy&&accountKeys.includes(k)?k+':account:user-test':k,v]));
 const nodes=new Map();
 function element(id){
  if(!nodes.has(id)) nodes.set(id,{
   id,style:{},dataset:{},events:{},value:'',classList:{add(){},remove(){},toggle(){},contains(){return false}},
   addEventListener(type,listener){(this.events[type]??=[]).push(listener)},
   querySelector:element,querySelectorAll:()=>[],closest(){return null},
   setAttribute(){},removeAttribute(){},scrollIntoView(){},append(){},insertAdjacentHTML(){},remove(){},close(){this.open=false},showModal(){this.open=true},focus(){},
  });
  return nodes.get(id)
 }
 const document=element('document');
 document.createElement=()=>element('temp');document.getElementById=k=>element('#'+k);document.body=element('body');
 const context={document,window:element('window'),navigator:{},CustomEvent:class{},structuredClone,TextEncoder,Blob,URL,console,queueMicrotask,setTimeout:()=>0,clearTimeout:()=>{},
  FormData:class{constructor(f){this.f=f}get(k){return this.f[k]??''}*[Symbol.iterator](){for(const k of Object.keys(this.f)){const v=this.f[k];if(['string','number'].includes(typeof v))yield [k,v]}}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),get length(){return storage.size},key:i=>[...storage.keys()][i]},alert:console.log,confirm:()=>true};
 context.window.print=()=>{};context.window.dispatchEvent=()=>{};context.window.scrollTo=(_x,y)=>{context.window.scrollY=y};
 if(withHistory){
  const entries=[];let cursor=-1;context.location={pathname:'/obra/',search:''};
  const move=delta=>{const next=cursor+delta;if(next<0||next>=entries.length)return;cursor=next;for(const listener of context.window.events.popstate||[])listener({state:structuredClone(entries[cursor])})};
  context.window.history={get state(){return structuredClone(entries[cursor])},pushState(v){entries.splice(cursor+1);entries.push(structuredClone(v));cursor++},replaceState(v){if(cursor<0){entries.push(structuredClone(v));cursor=0}else entries[cursor]=structuredClone(v)},back(){move(-1)},forward(){move(1)}};
 }
 vm.runInNewContext(fs.readFileSync('src/modules/measurements/parser.js','utf8'),context);
 vm.runInNewContext(fs.readFileSync('src/modules/plans/plan-surfaces.js','utf8'),context);
 vm.runInNewContext(script.replace(/const PLANOS_ENABLED=(?:true|false);/, 'const PLANOS_ENABLED='+plansEnabled+';').replace('return {render,mount,purchaseQuantity,genericMaterialName}', 'return {render,mount,purchaseQuantity,genericMaterialName,initial,setPiece,compute,quote,checkedPrices,layoutCuts,tileCatalog,matchingTiles,tileChoiceOptions,fields,restoreMaterialConfig,masonryFormats,choicePhoto,materialThumb,materialLinePhoto}').replace(/refreshProfileIdentity\(\);\nshowSessionScreen\(\);\ninitCloud[\s\S]+$/, `
 if(${signedIn})loadAccount({id:'user-test',email:'juan@example.test'});
 if(${signedIn}&&!${withHistory}&&!projects.length)projects.push({id:'test-project',name:'Proyecto de prueba'});selectedProjectId=projects[0]?.id||null;
 keepAppHistory();
 globalThis.api={prepareProfilePhoto,projectZones,zoneFor,activeZone,setProjectZone,createProjectZone,budgetZoneGroups,draftKey,INSTALL_PRODUCTS,installationTask,installationLabourSuggestions,renderPlanAnalysis,strongNewPassword,draftRecords,applyDraftRecords,cloudVersionData,recoverVersion,loadCloudVersions,persistData,persistProjects,hasAccount,loadAccount,lockAccount,accountKey,verifySession,initCloud,signOutAccount,migrateLegacyForAccount,startGoogleLogin,submitAuth,updateAuthForm,syncCloudFromRemote,syncCloudToRemote,setCloud:client=>{cloudClient=client},isProjectActive,purgeOrphanedActiveData,permanentlyDeleteProject,createProject,storageProjectId,saveDraft,costPlan,expenseReportRange,buildExpenseReport,readReceipt,expenseReceiptDialog,expenseReportDialog,closedCostAmounts,closeCostSelection,readClosingAmounts,closeCostField,needsPlanReview,materialNeedsReview,budgetNeedsReview,supply,shoppingTotals,workOrder,quoteAmounts,costs,validStatus,stamp,professionalStamp,saveProfessionalSignature,signature,renderControl,nextQuoteNumber,parseMeasurementSpeech,parseBatch,applyMeasurementSpeech,renderMeasurementReview,startVoiceEntry,resetMeasurementDraft,readMeasurementDraft,saveMeasurementToProject,materialsUI,dataFor,renderBudget,budgetPartGroups,budgetMeasurementId,renderProfessionalBudgetQuote,renderLabourArea,labourCategory,labourLinkIssue,labourMeasurementState,speechMeasurementMatch,readLabourForm,storeLabourJob,renderMeasurements,copyWork,spokenWorkName,openSection,project,showView,backToPrevious,routeState:()=>({currentView,activeWorkTab,selectedProjectId,viewingMeasurementId,activeRoute}),closeRouteDetail};
 globalThis.target=id=>{projects.push({id,name:id});chooseProject=callback=>callback({id,name:id})};
 })();`),context);
 return {...context.api,storage,element,target:context.target,history:context.window.history,window:context.window,importPlan:context.window.LQDDImportPlanMeasurements,setConfirm:fn=>context.confirm=fn,setPrompt:fn=>context.prompt=fn}
}
const draft={name:'Tabique de bloques de hormigón',unit:'m²',length:11,width:3,quantity:1,doorCount:1,doorWidth:1,doorHeight:2,querySelectorAll:()=>[]};
test('Medición, huecos, materiales, presupuesto y copia a otra obra',()=>{
 const a=app(),m=a.readMeasurementDraft(draft);
 assert.equal(m.result,31);assert.ok(m.valid);
 assert.ok(!a.readMeasurementDraft({...draft,doorCount:20}).valid);
 assert.ok(!a.readMeasurementDraft({...draft,doorHeight:0}).valid);
 a.openSection('mediciones');const d=a.dataFor();a.saveMeasurementToProject(d,m);
 assert.match(a.renderMeasurements(),/Tabique de bloques/);
 a.openSection('materiales');const root=a.element('#mc');root.mc.load(m.id);
 assert.match(a.element('#mcForm').innerHTML,/10568285" selected/);
 const click=mc=>root.events.click[0]({target:{closest:()=>({dataset:{mc}})}});
 root.isConnected=true;click('saveBudget');click('saveBudget');
 assert.equal(d.materials[0].calculated,407);assert.equal(d.budget.length,3);assert.ok(d.budget.every(x=>x.measurementId===m.id));
 const total=d.budget.reduce((n,x)=>n+x.quantity*x.unitPrice,0);
 console.log('Materiales',d.materials.map(x=>[x.name,x.calculated,x.unitPrice]),total);
 a.target('B');a.copyWork(d,'budget');a.copyWork(d,'budget');
 assert.equal(a.dataFor('B').budget.length,3);assert.equal(a.dataFor('B').measurements.length,1);
 a.saveMeasurementToProject(d,{...m,result:30});
 assert.equal(d.materials[0].calculated,407);assert.ok(d.materials[0].stale);
 assert.ok(!a.dataFor('B').materials[0].stale);
});
test('Las ocho familias calculan cantidades positivas',()=>{
 const {materialsUI:c}=app();
 for(const job of ['brick','block','drywall','tileWall','tileFloor','render','gypsum','concrete']){
  const s={...c.initial(),area:33,job,height:2.5};
  if(job==='block')c.setPiece(s,10568285);
  const items=c.compute(s).items;
  assert.ok(items.every(x=>Number.isFinite(x.calculated)&&x.calculated>0));
  if(job==='block')assert.equal(items[0].calculated,434);
 }
 for(const [id,[price,url]] of Object.entries(c.checkedPrices)){
  assert.ok(price>0&&url==='')
 }
});
test('Mano de obra y presupuesto con recargo, descuento e IVA',()=>{
 const a=app(),d=a.dataFor();
 assert.equal(a.labourCategory('Tabique de bloques'),'bloque');
 assert.equal(a.labourCategory('Tabique de pladur'),'pladur');
 assert.match(a.renderLabourArea(),/Fontanería/);
 d.budgetQuote={uplift:'10',discountRate:'5',vatRate:'21',style:'compact'};
 d.budgetQuoteReady=true;
 d.budget=[{type:'labor',name:'Interno',quantity:1,unitPrice:100},{name:'Trabajo',quantity:4,unitPrice:25}];
 const html=a.renderBudget();
 assert.match(html,/126,45/);assert.doesNotMatch(html,/Interno/);
});
test('Geometría de puertas y ventanas',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const o={id:1,t:.5,width:1,height:2,wallId:'w'};
 const ctx={current:{walls:[],openings:[o]}};
 vm.runInNewContext(script.slice(script.indexOf('function collinearOverlap('),script.indexOf('function groupGeometryValid('))+script.slice(script.indexOf('function fits('),script.indexOf('function selectElement')),ctx);
 assert.ok(ctx.wallFits({id:'w'},4));assert.ok(!ctx.wallFits({id:'w'},.8));
 assert.ok(!ctx.fits({...o,id:2,t:.6},4));assert.ok(ctx.fits({...o,id:2,t:.8},4))
});
test('Dictado con decimales y varias superficies',()=>{
 const rows=app().parseBatch('Tabique de bloques 4,50 por 3,20 otra medición Suelo 3 por 2');
 assert.equal(rows.length,2);
 assert.ok(Math.abs(rows[0].result-14.4)<1e-8);
 assert.equal(rows[1].result,6);assert.equal(rows[1].unit,'m²');
});
test('Plano importado · redimensionar sin girar y cota durante el arrastre',()=>{
 const src=fs.readFileSync('src/modules/plans/plan-editor.js','utf8');
 const sandbox={window:{},document:{addEventListener(){}}};
 vm.runInNewContext(src.replace('window.LQDDPlanEditor=',`
 window.resize=resizePath;
 window.label=(pts,initial)=>{
  let text;
  layer={width:500,height:300,getBoundingClientRect:()=>({width:500})};
  scale=.01;
  ctx={save(){},restore(){},measureText:()=>({width:60}),fillRect(){},fillText(s){text=s}};
  dimensionTag(pts,initial);
  return text;
 };
 window.LQDDPlanEditor=`),sandbox);
 const {resize,label}=sandbox.window;
 const path=[{x:20,y:10},{x:50,y:50}],edited=resize(path,1,.01);
 assert.equal(edited[1].x,80);
 assert.equal(edited[1].y,90);
 assert.equal(label(edited,.5),'1,00 m (+0,50 m)');
 assert.equal(label(path,1),'0,50 m (-0,50 m)');
 assert.equal(resize(path,2,0),null);
 assert.equal(resize([path[0],path[0]],2,.01),null);
});
test('Control · los cobros no son gastos y las partidas internas no se facturan dos veces',()=>{
 const a=app(),d=a.dataFor();
 d.budgetQuote={number:'LQDD-2026-00009',vatRate:21,uplift:10,discountRate:5};
 d.budget=[{type:'labor',quantity:1,unitPrice:900,costUnitPrice:900},{quantity:2,unitPrice:500}];
 d.journal=[{kind:'Cobro',units:1,rate:300},{kind:'Jornada',name:'Ana',units:8,area:25,rate:18},{kind:'Materiales',units:1,rate:250},{kind:'Transporte',removed:true,units:1,rate:50}];
 const result=a.costs(d);
 assert.equal(result.spent,394);assert.equal(result.paid,300);assert.equal(result.costTotal,2150);assert.equal(result.margin,-1105);assert.equal(result.q.total,1264.45);
 assert.match(a.renderControl(d),/Ana/);
 assert.equal(a.nextQuoteNumber(2026),'2026-00010');
 d.approval={state:'Aceptado',version:a.stamp(d)};assert.equal(a.validStatus(d),'Aceptado');
 d.budget[1].quantity=3;assert.equal(a.validStatus(d),'Borrador')
});
test('Compra · descontar existencias y redondear a bultos sin alterar el presupuesto',()=>{
 const a=app(),d=a.dataFor(),x={name:'Bloque',materialUnit:'ud',unitPrice:.67,calculated:434};
 const {key}=a.supply(x,d);d.inventory={[key]:{stock:40,pack:60}};
 const y=a.supply(x,d);assert.equal(y.packages,7);assert.equal(y.calculated,420);assert.equal(x.calculated,434);
 d.inventory[key].stock=500;assert.equal(a.supply(x,d).calculated,0)
});
test('Orden por voz · obra, bloque, puerta y mano de obra',()=>{
 const a=app(),o=a.workOrder('En la obra de Huelin, añade un tabique de bloque de once metros de largo por tres de alto, descuenta una puerta de noventa por dos diez, calcula los materiales y añade la mano de obra a veinticinco euros el metro');
 const p=a.parseMeasurementSpeech(o.measure);
 assert.equal(o.site,'Huelin');assert.equal(o.rate,25);assert.equal(o.unclear,false);
 assert.equal(o.holes.door.width,.9);assert.equal(o.holes.door.height,2.1);
 assert.equal(p.length*p.width,33);
 assert.equal(a.workOrder('dos ventanas de 1,20 por 1,10').holes.window.count,2)
});
test('Planos · unión de esquinas, separación de dos estancias y contornos abiertos',()=>{
 const src=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const walls=[[0,0,6,0],[6,0,6,4],[6,4,0,4],[0,4,0,0]].map(([x1,y1,x2,y2],id)=>({x1,y1,x2,y2,id}));
 const ctx={current:{walls},snapEnabled:true,scale:70};
 vm.runInNewContext(src.slice(src.indexOf('function enclosures'),src.indexOf('function planRooms')),ctx);
 assert.equal(ctx.enclosures(walls.slice(0,3)).length,0);
 assert.equal(ctx.enclosures(walls)[0].area,24);
 assert.equal(ctx.magnet(walls[0],2,5.97,.05).x,6);
 walls.push({id:4,x1:3,y1:0,x2:3,y2:4});
 const rooms=ctx.enclosures(walls);assert.equal(rooms.length,2);
 for(const room of rooms){assert.equal(room.area,12);assert.equal(room.perimeter,14)}
});
test('Despiece · aprovechar franjas en un rectángulo y conservar piezas enteras',()=>{
 const {layoutCuts}=app().materialsUI;
 const r=layoutCuts(2.25,4,1,1);
 assert.equal(r.grid,12);assert.equal(r.reused,9);
 assert.equal(layoutCuts(2,4,1,1).reused,8);
});
function editable(){
 const src=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const ctx={document:{addEventListener(){}},window:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(src.replace(/\}\)\(\);\s*$/,'globalThis.api={translatePlan,wallRuns,enclosures};})();'),ctx);
 return ctx.api
}
test('Plano importado · conversión a metros, muros compartidos y huecos con sentido',()=>{
 const {translatePlan,enclosures}=editable();
 const points=[{x:0,y:0},{x:600,y:0},{x:600,y:400},{x:0,y:400}];
 const objects=[{type:'wall',points:points.slice(0,2)},{type:'door',points:[{x:210,y:0},{x:120,y:0}],height:2.1,flip:true},{type:'window',points:[{x:400,y:400},{x:520,y:400}]},{type:'window',points:[{x:150,y:0},{x:200,y:0}]}];
 const data={width:600,height:400,ratio:.01,rooms:[{points,height:2.8}],objects},before=JSON.stringify(data);
 const {plan,skipped}=translatePlan(data);
 assert.equal(JSON.stringify(data),before);
 assert.equal(plan.walls.length,4);assert.equal(plan.walls[0].height,2.8);
 assert.equal(enclosures(plan.walls)[0].area,24);
 assert.equal(plan.openings.length,2);assert.equal(skipped,1);
 assert.ok(Math.abs(plan.openings[0].width-.9)<1e-6);
 assert.equal(plan.openings[0].right,true);assert.equal(plan.openings[0].outside,false);
 assert.equal(plan.openings[1].wallId,plan.walls[2].id)
});
test('Plano escaneado · detectar cuatro lados y omitir una cota fina',()=>{
 const {wallRuns,enclosures}=editable(),width=400,height=300,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 assert.equal(wallRuns(pixels,width,height,{width:8,height:6}).length,0);
 for(let y=47;y<=252;y++)for(let x=47;x<=352;x++){
  if(y<53||y>=247||x<53||x>=347||y===110)pixels.fill(0,4*(width*y+x),4*(width*y+x)+3)
 }
 const walls=wallRuns(pixels,width,height,{width:8,height:6});
 assert.equal(walls.length,4);
 assert.equal(enclosures(walls.map((w,id)=>({...w,id})))[0].area,24);
});
test('La PWA conserva los dos editores de la misma versión y ofrece el plano sin red',async()=>{
 const sw=fs.readFileSync('sw.js','utf8'),html=fs.readFileSync('index.html','utf8');
 const scope='https://example.test/obra/',events={},files=new Map();
 const cache={addAll:async list=>list.forEach(item=>files.set(item.url,item.url)),match:async q=>files.get(new URL(q.url||q,scope).href)};
 const self={location:new URL(scope),registration:{scope},addEventListener:(k,fn)=>events[k]=fn,skipWaiting(){}};
 class Request{constructor(url){this.url=new URL(url,scope).href}}
 vm.runInNewContext(sw,{self,URL,Request,caches:{open:async()=>cache},fetch:async()=>{throw Error('offline')}});
 let result;events.install({waitUntil:p=>result=p});await result;
 const scripts=[...html.matchAll(/src="([^"]*plan-(?:editor|creator)\.js\?v=(\d+(?:\.\d+)*))"/g)];
 assert.equal(scripts.length,2);assert.equal(scripts[0][2],scripts[1][2]);
 const assets=[...html.matchAll(/(?:src|href)="((?:app\.js|styles\.css)\?v=\d+(?:\.\d+)*)"/g)];
 assert.ok(assets.some(([,path])=>path.startsWith("app.js?v=")));assert.ok(assets.some(([,path])=>path.startsWith("styles.css?v=")));
 for(const [,path] of [...scripts,...assets]){
  const url=scope+path;
  events.fetch({request:{method:'GET',url},respondWith:p=>result=p});assert.equal(await result,url);
 }
 events.fetch({request:{method:'GET',url:scope+'?app',mode:'navigate'},respondWith:p=>result=p});
 assert.equal(await result,scope+'index.html')
});
test('Presupuesto móvil y PDF · descripción completa y céntimos en las dos vistas',()=>{
 const a=app(),d=a.dataFor();
 d.budgetQuote={vatRate:21};d.budgetQuoteReady=true;
 d.budget=[{name:'Alicatado de paredes',quantity:9.06,unit:'m²',unitPrice:15},{name:'Ladrillos · Tabique · Macizo perforado',quantity:383,unit:'ud',unitPrice:.18}];
 const html=a.renderBudget(),cards=html.split('class="quote-cards">')[1].split('class="quote-table-wrap"')[0],table=html.split('class="quote-table">')[1].split('</table>')[0];
 for(const view of [cards,table]){
  for(const word of ['Alicatado de paredes','Ladrillos · Tabique · Macizo perforado','135,90 €','68,94 €','0,18 €','15,00 €'])assert.ok(view.includes(word),word)
 }
 assert.match(cards,/9,06 m²/);assert.match(table,/Descripción de la partida/);
 assert.equal((table.match(/<td/g)||[]).length,12);
 // The print layout combines only components belonging to the same material calculation.
 d.budget=[{id:'m1',calculationGroupId:'g',name:'Tabique · Bloques',quantity:383,unit:'ud',unitPrice:.18},{id:'m2',calculationGroupId:'g',name:'Tabique · Mortero',quantity:2,unit:'saco',unitPrice:5},{id:'l1',name:'Colocación',quantity:9.06,unit:'m²',unitPrice:15}];
 const grouped=a.renderBudget();assert.match(grouped,/Tabique — Suministro de materiales: Bloques; Mortero/);
 assert.match(grouped,/78,94 €/);assert.match(grouped,/135,90 €/);assert.equal((grouped.match(/class="quote-item"/g)||[]).length,2)
});

test('Navegación Atrás y Adelante conserva obra, sección, medición y posición',()=>{
 const a=app(true);a.target('A');a.target('B');
 const m={id:'m1',name:'Tabique de bloques',unit:'m²',length:11,width:3,quantity:1,result:33};
 a.dataFor('A').measurements.push(m);
 a.showView('proyectos');
 a.openSection('resumen','A');
 a.openSection('mediciones','A');
 a.openSection('mediciones','A',{measurementId:'m1'});
 a.window.scrollY=250;
 a.openSection('materiales','A');a.element('#mc').mc.load('m1');
 assert.equal(a.history.state.workTab,'materiales');
 a.backToPrevious();assert.equal(a.history.state.workTab,'mediciones');
 assert.equal(a.routeState().viewingMeasurementId,'m1');assert.equal(a.routeState().selectedProjectId,'A');assert.equal(a.window.scrollY,250);
 a.history.back();assert.equal(a.routeState().viewingMeasurementId,null);
 a.history.back();assert.equal(a.routeState().activeWorkTab,'resumen');
 a.history.back();assert.equal(a.routeState().currentView,'proyectos');
 a.history.back();assert.equal(a.routeState().currentView,'inicio');
 a.history.forward();assert.equal(a.routeState().currentView,'proyectos');
});
test('Cambiar de obra desde una sección y volver conserva la obra original',()=>{
 const a=app(true);a.target('A');a.target('B');
 a.openSection('materiales','A');a.openSection('materiales','B');
 assert.equal(a.routeState().selectedProjectId,'B');a.backToPrevious();
 assert.equal(a.routeState().selectedProjectId,'A');assert.equal(a.routeState().activeWorkTab,'materiales');
 a.history.forward();assert.equal(a.routeState().selectedProjectId,'B');
});
test('Abrir el documento del presupuesto y volver restaura la lista de partidas',()=>{
 const a=app(true);a.target('A');a.dataFor('A').budget.push({id:'b',name:'Solado',quantity:4,unit:'m²',unitPrice:20});
 a.openSection('presupuestos','A',{quoteOpen:false});a.openSection('presupuestos','A',{quoteOpen:true});
 assert.equal(a.dataFor('A').budgetQuoteReady,true);a.closeRouteDetail({quoteOpen:false});
 assert.equal(a.dataFor('A').budgetQuoteReady,false);assert.equal(a.routeState().activeWorkTab,'presupuestos');
 a.history.forward();assert.equal(a.dataFor('A').budgetQuoteReady,true);assert.equal(a.dataFor('A').budget.length,1);
});
test('Los dos editores dibujan la hoja de la puerta a 0°, 45°, 90° y 180°, con ambas bisagras y giros',()=>{
 const editor=fs.readFileSync('src/modules/plans/plan-editor.js','utf8');
 const creator=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const make=(script,end)=>{const context={document:{addEventListener(){}},window:{addEventListener(){}},MutationObserver:class{}};vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api='+end+';})();'),context);return context.api};
 const old=make(editor,'{doorAngle,doorGeometry}'),next=make(creator,'{doorAngle,doorGeometry,translatePlan}');
 assert.equal(old.doorAngle(undefined),90);assert.equal(next.doorAngle(undefined),90);
 const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
 for(const swingAngle of [0,45,90,180])for(const reverse of [false,true])for(const flip of [false,true]){
  const a=old.doorGeometry({x:0,y:0},{x:2,y:0},{reverse,flip,swingAngle});
  const b=next.doorGeometry(1,0,1,0,1,{right:reverse,outside:flip!==reverse,swingAngle});
  near(a.pivot.x,b.hinge.x);near(a.leaf.x,b.leaf.x);near(a.leaf.y,b.leaf.y);
  near(Math.hypot(a.leaf.x-a.pivot.x,a.leaf.y-a.pivot.y),2);
  if(swingAngle===0){near(a.leaf.x,a.end.x);near(a.leaf.y,a.end.y)}
 }
 const {plan}=next.translatePlan({width:400,height:300,ratio:.01,rooms:[],objects:[{type:'wall',points:[{x:0,y:100},{x:400,y:100}]},{type:'door',points:[{x:100,y:100},{x:190,y:100}],swingAngle:0,reverse:true,flip:true}]});
 assert.equal(plan.openings[0].swingAngle,0);assert.equal(plan.openings[0].right,true);
});
test('Plano importado · cotas fuera del lienzo, actualización en vivo y rótulos conservados al exportar PNG',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-editor.js','utf8');
 const context={window:{},document:{addEventListener(){},querySelector(){return null}}};
 vm.runInNewContext(script.replace('window.LQDDPlanEditor={','globalThis.testCotas=()=>{const calls=[];ctx=new Proxy({measureText:()=>({width:50}),fillText:t=>calls.push(t)},{get:(o,k)=>o[k]??(()=>{})});layer={width:500,height:300,getBoundingClientRect:()=>({width:250})};scale=.01;objects=[{type:"wall",points:[{x:0,y:0},{x:200,y:0}]},{type:"window",points:[{x:250,y:0},{x:350,y:0}]}];rooms=[];draft=[];focusMeasure="o:0";drag={kind:"object",oi:0,start:1};const before=dimensionEntries();paint();const live=calls.slice();paint(true);return {before,live,exported:calls};};window.LQDDPlanEditor={'),context);
 const {before,live,exported}=context.testCotas();
 assert.equal(before[0].label,'Muro 1 · 2,00 m (+1,00 m)');assert.equal(before[1].label,'Ventana 1 · 1,00 m');
 assert.equal(live.length,0);assert.ok(exported.includes('2,00 m (+1,00 m)'));
});
test('Creador · la lectura de la cota mantiene ancho y eje al mover la puerta',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.live=()=>{current={walls:[{id:"w",x1:0,y1:0,x2:4,y2:0}],openings:[{id:"d",type:"door",wallId:"w",width:.9,t:.25,swingAngle:0}]};selected={kind:"opening",id:"d"};const before=selectedDimension().label;current.openings[0].t=.5;return [before,selectedDimension().label,selectedDimension().door.swingAngle]};})();'),context);
 assert.equal(JSON.stringify(context.live()),JSON.stringify(['Puerta · 0,90 m · eje 1,00 m','Puerta · 0,90 m · eje 2,00 m',0]));
});

test('Creador táctil · selección por hoja y arco con zoom reducido; sin cambiar el eje al tocar',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={findOpening,openingDragT,widthError,choosePiece,pieceOptions,setup:(p,z)=>{current=p;scale=z;pending="window";selected={kind:"opening",id:"window"};setTool=()=>{};renderSelection=()=>{};draw=()=>{}},selection:()=>({selected,pending})};})();'),context);
 const api=context.api,w={id:'w',x1:0,y1:0,x2:8,y2:0},v={id:'v',x1:4,y1:1,x2:4,y2:6};
 const door={id:'door',type:'door',wallId:'w',t:.25,width:1,swingAngle:90};
 const win={id:'window',type:'window',wallId:'v',t:.4,width:1.2};
 const plan={walls:[w,v],openings:[door,win]};
 api.setup(plan,12);
 assert.equal(api.findOpening({x:1.5,y:.94}).o.id,'door');
 assert.equal(api.findOpening({x:1.5+Math.SQRT1_2,y:Math.SQRT1_2}).o.id,'door');
 assert.equal(api.findOpening({x:4,y:3}).o.id,'window');
 assert.equal(api.findOpening({x:2,y:1.4}).o.id,'door');
 assert.equal(api.findOpening({x:20,y:20}),null);
 assert.equal(api.openingDragT(door,w,door.t,0,0),door.t);
 assert.equal(api.openingDragT(door,w,door.t,12,0),.375);
 assert.equal(api.openingDragT(door,w,door.t,0,12),door.t);
 assert.equal(api.widthError(door,.82),'');
 assert.match(api.widthError(door,5),/no cabe/);
 assert.match(api.widthError(door,0),/mayor que cero/);
 assert.equal(api.pieceOptions()[0].label,'Puerta 1 · 1,00 m');
 const original=JSON.stringify(plan);
 api.choosePiece('opening:door');
 assert.equal(api.selection().selected.id,'door');assert.equal(api.selection().pending,null);
 assert.equal(JSON.stringify(plan),original);
 door.swingAngle=0;door.right=true;
 assert.equal(api.findOpening({x:2,y:0}).o.id,'door');
 api.setup(plan,100);
 assert.equal(api.findOpening({x:2,y:.19}).o.id,'door');
 assert.equal(api.findOpening({x:2,y:.21}),null);
});
test('Dictado de planos · distingue puerta y ventana y separa frases conservando decimales',()=>{
 const voice=fs.readFileSync('src/modules/plans/voice-drawing.js','utf8'),creator=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(voice,context);
 vm.runInNewContext(creator.replace(/\}\)\(\);\s*$/,'globalThis.api={openingType,normalizeOpenings};})();'),context);
 const {commands,errors}=context.window.LQDDPlanVoice.parse('muro de 4,50 metros. puerta de ochenta centímetros a un metro del inicio. ventana de 1,20 metros a tres metros del inicio.');
 assert.equal(errors.length,0);assert.equal(commands.length,3);assert.equal(commands[0].length,4.5);
 assert.equal(context.api.openingType(commands[1].kind),'door');assert.equal(context.api.openingType(commands[2].kind),'window');
 assert.equal(commands[1].width,.8);assert.equal(commands[2].width,1.2);
 const legacy=context.api.normalizeOpenings({openings:[{type:'puerta',width:.8},{type:'ventana',width:1.2}]});
 assert.equal(legacy.openings[0].type,'door');assert.equal(legacy.openings[1].type,'window');
});
test('Visor original · las anotaciones se ocultan por defecto y vuelven al desplegar avanzadas',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-editor.js','utf8');
 const calls=[],nodes={'#lqddAdvanced':{open:false},'#lqddScaleState':{},'#lqddDimensionBar':{},'#lqddDoorQuick':{},'#lqddScaleForm':{hidden:true},'#lqddScaleMeters':{},'#lqddCalibrationCancel':{},'#lqddEditorStatus':{dataset:{}}};
 const context={window:{},document:{addEventListener(){},querySelector:k=>nodes[k]||null}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={paint,askScale,beginCalibration,resetViewer,state:()=>({mode,afterScale,scale,count:objects.length}),setup:(classes,ctx0)=>{stage={dataset:{},scrollIntoView(){}};base={};layer={width:500,height:300,classList:classes,dataset:{},style:{},getBoundingClientRect:()=>({width:500})};ctx=ctx0;scale=.01;objects=[{type:"wall",points:[{x:0,y:0},{x:200,y:0}]}];rooms=[];}};})();'),context);
 const api=context.api;
 const classes={toggle:(k,on)=>calls.push([k,on]),add(){},remove(){}};
 const ctx=new Proxy({measureText:()=>({width:50}),stroke:()=>calls.push('stroke')},{get:(o,k)=>o[k]??(()=>{})});
 api.setup(classes,ctx);api.paint();
 assert.ok(nodes['#lqddDimensionBar'].hidden);assert.ok(!calls.includes('stroke'));assert.deepEqual(calls.at(-1),['is-reference',true]);
 nodes['#lqddAdvanced'].open=true;api.paint();
 assert.equal(nodes['#lqddDimensionBar'].hidden,false);assert.ok(calls.includes('stroke'));
 nodes['#lqddAdvanced'].open=false;api.paint();assert.equal(api.state().count,1);
 nodes['#lqddScaleForm'].scrollIntoView=()=>{};
 api.askScale(true);assert.equal(nodes['#lqddScaleForm'].hidden,false);assert.equal(api.state().afterScale,true);
 api.beginCalibration('0');assert.equal(api.state().mode,'idle');
 api.beginCalibration('5,20');assert.equal(api.state().mode,'calibrate');assert.equal(nodes['#lqddCalibrationCancel'].hidden,false);assert.deepEqual(calls.at(-1),['is-reference',false]);
 api.resetViewer();assert.equal(api.state().mode,'idle');assert.equal(api.state().afterScale,false);assert.equal(api.state().scale,.01);assert.equal(api.state().count,1);
});
test('Dictado sencillo · acepta medidas sin unidad y decimales hablados',()=>{
 const context={window:{}};
 vm.runInNewContext(fs.readFileSync('src/modules/plans/voice-drawing.js','utf8'),context);
 const parse=context.window.LQDDPlanVoice.parse;
 for(const [text,expected] of [['Muro de 2,50',2.5],['muro de dos con cincuenta',2.5],['muro de dos coma cincuenta',2.5],['muro de 250 centímetros',2.5],['tabique de 3',3],['pared de 4.25 a 90 grados',4.25]]){
  const r=parse(text);assert.equal(r.errors.length,0,text);assert.equal(r.commands[0].length,expected,text)
 }
 assert.equal(parse('muro de 2,50 a 90 grados').commands[0].angle,90);
 assert.equal(parse('rectángulo de 5 por 4').commands[0].height,4);
 assert.equal(parse('puerta de 0,82 a 1 del inicio').commands[0].width,.82);
 assert.equal(parse('puerta de 0,82 a 1 del inicio').commands[0].offset,1);
});
test('Dictado de muro · selecciona y muestra la longitud, sale de Borrar',()=>{
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(fs.readFileSync('src/modules/plans/voice-drawing.js','utf8'),context);
 const s=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 vm.runInNewContext(s.replace(/\}\)\(\);\s*$/,'globalThis.run=()=>{current={walls:[],openings:[]};tool="delete";root={querySelector:s=>({value:s==="#pcVoiceText"?"Muro de 2,50":.15,style:{}})};setTool=t=>{tool=t};renderSelection=()=>{};draw=()=>{};fitPlan=()=>{};applyVoiceCommands();return {tool,selected,dimension:selectedDimension().label,wall:current.walls[0]}};})();'),context);
 const r=context.run();assert.equal(r.tool,'select');assert.equal(r.selected.kind,'wall');assert.equal(r.dimension,'Muro · 2,50 m');assert.equal(r.wall.x2-r.wall.x1,2.5);
});

test('Modelo 3D · respeta espesor, altura, dinteles, alféizar y anchuras en metros',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={modelGeometry};})();'),context);
 const wall={id:'w',kind:'wall',x1:0,y1:0,x2:8,y2:0,height:2.7,thickness:.2},door={id:'d',type:'door',wallId:'w',t:.25,width:.8,height:2.1,sill:0,right:true,swingAngle:90},window={id:'v',type:'window',wallId:'w',t:.625,width:1.2,height:1.2,sill:.9};
 const m=context.api.modelGeometry({walls:[wall],openings:[door,window]});
 const volume=m.boxes.reduce((sum,b)=>sum+Math.hypot(b.b.x-b.a.x,b.b.y-b.a.y)*(b.z1-b.z0)*b.thickness,0);
 assert.ok(Math.abs(volume-(8*2.7-.8*2.1-1.2*1.2)*.2)<1e-8);
 assert.equal(m.panels.length,2);
 const d=m.panels.find(p=>p.kind==='door'),v=m.panels.find(p=>p.kind==='window');
 assert.ok(Math.abs(d.a.x-d.b.x)<1e-8);assert.ok(Math.abs(Math.abs(d.b.y-d.a.y)-.8)<1e-8);
 assert.equal(v.z0,.9);assert.equal(v.z1,2.1);assert.ok(Math.abs(v.b.x-v.a.x-1.2)<1e-8);
 assert.ok(m.boxes.every(b=>b.z0>=0&&b.z1<=2.7));
});
test('Inspector de ventana · nombre, anchura, altura, alféizar y eje; rechaza valores incompatibles',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const nodes=new Map();
 for(const [id,value] of Object.entries({pcElementName:'Ventana salón',pcOpeningSelectedWidth:'1.4',pcOH:'1.2',pcSill:'0.9',pcOpeningOffset:'2.0'}))nodes.set('#'+id,{value});
 nodes.set('#pcSelection',{innerHTML:''});nodes.set('#pcInspector',{hidden:true,open:false});nodes.set('#pcInspectorStatus',{hidden:true,dataset:{}});nodes.set('#pcStatus',{style:{}});
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={applyOpening,renderSelection,setup:(p,r)=>{current=p;root=r;selected={kind:"opening",id:"v"};draw=()=>{}},undo:()=>undoStack.length};})();'),context);
 const plan={walls:[{id:'w',x1:0,y1:0,x2:4,y2:0,height:2.5}],openings:[{id:'v',type:'window',wallId:'w',t:.5,width:1.2,height:1.2,sill:0}]};
 context.api.setup(plan,{querySelector:k=>nodes.get(k)||null});context.api.renderSelection();
 assert.equal(nodes.get('#pcInspector').hidden,false);assert.equal(nodes.get('#pcInspector').open,false);
 assert.match(nodes.get('#pcSelection').innerHTML,/Alféizar/);
 nodes.get('#pcSill').value='2';context.api.applyOpening();assert.equal(plan.openings[0].sill,0);assert.equal(context.api.undo(),0);assert.equal(nodes.get('#pcInspectorStatus').dataset.error,'true');
 nodes.get('#pcSill').value='.9';context.api.applyOpening();assert.equal(plan.openings[0].width,1.4);assert.equal(plan.openings[0].sill,.9);assert.equal(plan.openings[0].name,'Ventana salón');assert.equal(context.api.undo(),1);
});
test('Desplazar vista no modifica geometría y Deshacer/Rehacer recupera las medidas',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={setup:p=>{current=p;tool="pan";draw=()=>{};render=()=>{};renderSelection=()=>{};status=()=>{}},onDown,onMove,onUp,snapshot,historyStep,get:()=>({current,panX,panY})};})();'),context);
 const plan={walls:[{id:'w',x1:0,y1:0,x2:3,y2:0}],openings:[]},api=context.api;
 api.setup(plan);const e={pointerId:1,clientX:10,clientY:20,currentTarget:{setPointerCapture(){}}};api.onDown(e);api.onMove({...e,clientX:55,clientY:50});api.onUp(e);
 assert.equal(api.get().panX,45);assert.equal(api.get().panY,30);assert.equal(plan.walls[0].x2,3);
 api.snapshot();plan.walls[0].x2=5;api.historyStep(false);assert.equal(api.get().current.walls[0].x2,3);
 api.historyStep(true);assert.equal(api.get().current.walls[0].x2,5);
});

test('Compra · existencias y precio se editan de forma repetida sin reconstruir el formulario',()=>{
 const a=app(),d=a.dataFor();
 const x={name:'Adhesivo C2TE · 25 kg',materialUnit:'saco',unitPrice:11,calculated:4};
 const tile={name:'Azulejo 60×120 cm',materialUnit:'m²',unitPrice:15,calculated:8.64};
 d.materials=[x,tile];a.openSection('materiales');
 const root=a.element('#mc');root.isConnected=true;
 root.events.click[0]({target:{closest:()=>({dataset:{mc:'tab',key:'shop'}})}});
 const records=a.element('#mcRecords'),initialHTML=records.innerHTML;
 assert.match(initialHTML,/Necesitas<\/small><strong data-shop="required">4 sacos/);
 assert.match(initialHTML,/Precio de compra \(€ \/ saco\)/);
 assert.match(initialHTML,/15 € \/ m²/);
 const event=(field,value,pos=0,type='input')=>{
  const target={dataset:{stock:field,pos:String(pos)},value,setAttribute(){},removeAttribute(){}};
  for(const listener of root.events[type]||[])listener({target});
 };
 const key=a.supply(x,d).key;
 event('stock','6');assert.equal(a.supply(x,d).calculated,0);
 event('price','12,50');assert.equal(a.supply(x,d).unitPrice,12.5);
 event('stock','');assert.equal(a.supply(x,d).calculated,4);
 event('stock','2');assert.equal(a.supply(x,d).calculated,2);
 event('price','');event('price','13,25');assert.equal(a.supply(x,d).unitPrice,13.25);
 event('price','13,25',0,'change');assert.equal(d.inventory[key].price,'13.25');
 assert.equal(a.supply(x,d).calculated,2);assert.equal(x.unitPrice,11);assert.equal(x.calculated,4);
 assert.equal(a.supply(x,d).key,key);assert.ok(records.innerHTML===initialHTML,'No se sustituye ningún campo al escribir o cambiar de campo');
 assert.match(a.element('#mcShopTotal').textContent,/156,10/);
 event('price','0');assert.equal(a.supply(x,d).unitPrice,0);
 event('price','');assert.equal(a.supply(x,d).unitPrice,11);
 event('pack','3');assert.equal(a.supply(x,d).calculated,3);
 event('pack','2,5');assert.equal(a.supply(x,d).pack,3);
 event('pack','');assert.equal(a.supply(x,d).calculated,2);
 event('alt','9,50');assert.equal(a.supply(x,d).alt,'9.5');
 assert.equal(a.supply(x,d).unitPrice,11);
 event('price','17,5',1);assert.equal(a.supply(tile,d).unitPrice,17.5);
 assert.equal(a.supply(x,d).unitPrice,11);
 event('stock','7');event('stock','0');assert.equal(a.supply(x,d).calculated,4);
});
test('Compra · cantidades de envases y unidades sueltas, precio de origen y valor cero',()=>{
 const a=app(),d=a.dataFor(),x={name:'Bloque',materialUnit:'ud',unitPrice:1.2,calculated:5};
 const key=a.supply(x,d).key;d.inventory={[key]:{stock:'2.5',price:'0',pack:'',alt:'1'}};
 assert.equal(a.supply(x,d).calculated,3);
 assert.equal(a.supply(x,d).unitPrice,0);assert.equal(a.supply(x,d).originalUnitPrice,1.2);
 d.inventory[key].stock='5';assert.equal(a.supply(x,d).calculated,0);
 d.inventory[key].stock='0';d.inventory[key].price='';assert.equal(a.supply(x,d).unitPrice,1.2);
 assert.equal(a.supply(x,d).calculated,5);
});

test('Biblioteca técnica · 33 tipos, medidas reales, giro y representación 3D',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={elementCatalog,newElement,elementCorners,elementLocal,elementParts,validElement,modelGeometry};})();'),context);
 const api=context.api;
 assert.equal(Object.keys(api.elementCatalog).length,33);
 for(const type of ['plant','planter','tree','coffeeTable','bench'])assert.ok(api.elementCatalog[type],type);
 for(const type of Object.keys(api.elementCatalog)){
  const o=api.newElement(type,{x:3,y:4});assert.ok(api.validElement(o),type);assert.equal(o.x,3);assert.equal(o.y,4);
  const parts=api.elementParts(o);
  assert.equal(parts.length===0,!!api.elementCatalog[type][6]);
  assert.ok(parts.every(p=>p.z0>=0&&p.z1<=o.height+1e-8));
 }
 const bed=api.newElement('bed',{x:3,y:4});bed.angle=90;
 const corners=api.elementCorners(bed);const dx=Math.max(...corners.map(p=>p.x))-Math.min(...corners.map(p=>p.x)),dy=Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y));
 assert.ok(Math.abs(dx-2)<1e-8);assert.ok(Math.abs(dy-1.5)<1e-8);
 assert.equal(api.validElement({...bed,width:0}),false);
 const light=api.newElement('light',{x:1,y:1});assert.equal(api.validElement({...light,height:1}),false);
 const geometry=api.modelGeometry({walls:[],openings:[],elements:[bed,light]});
 assert.ok(geometry.objects.length>=3);assert.ok(geometry.objects.every(p=>p.elementId===bed.id));
});
test('Selección precisa · tabiques, huecos, mobiliario e instalaciones sin interferencias',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={newElement,findElement,pickPiece,setup:(p,z)=>{current=p;scale=z}};})();'),context);
 const a=context.api,bed=a.newElement('bed',{x:3,y:2}),switcher=a.newElement('switch',{x:1,y:0});
 const plan={walls:[{id:'m',kind:'wall',x1:0,y1:0,x2:5,y2:0,thickness:.15},{id:'t',kind:'partition',x1:0,y1:.12,x2:5,y2:.12,thickness:.08}],openings:[{id:'v',type:'window',wallId:'m',t:.5,width:.8}],elements:[bed,switcher]};
 a.setup(plan,50);
 assert.equal(a.pickPiece({x:1,y:.03},'partition').id,'t');
 assert.equal(a.pickPiece({x:1,y:.11},'wall').id,'m');
 assert.equal(a.pickPiece({x:2.5,y:0},'openings').id,'v');
 assert.equal(a.pickPiece({x:1,y:0},'installations').id,switcher.id);
 assert.equal(a.pickPiece({x:3,y:2},'objects').id,bed.id);
 assert.equal(a.pickPiece({x:3,y:2},'walls'),null);
 plan.layers={objects:false};
 assert.equal(a.pickPiece({x:3,y:2},'objects'),null);
 assert.equal(a.pickPiece({x:1,y:0},'installations').id,switcher.id);
});
test('Colocación, arrastre, inspector, duplicado, borrado y guardado independiente del plano',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const nodes=new Map(),storage=new Map();const get=k=>{if(!nodes.has(k))nodes.set(k,{style:{},dataset:{},value:'',classList:{toggle(){}},setAttribute(){},getBoundingClientRect:()=>({width:400,height:400,left:0,top:0})});return nodes.get(k)};
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},confirm:()=>true,getNode:get};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={onDown,onMove,onUp,applyElement,duplicateElement,removeSelected,persist,keepBeforeSwitch,historyStep,setTool,setup:p=>{current=p;root={querySelector:s=>getNode(s),querySelectorAll:()=>[]};catalogKind="bed";tool="element";scale=100;draw=()=>{};render=()=>{};renderSelection=()=>{};renderSaved=()=>{};status=()=>{}},state:()=>({current,selected,plans,undo:undoStack.length})};})();'),context);
 const api=context.api,plan={id:'p',name:'Plano de prueba',walls:[],openings:[],elements:[]};api.setup(plan);
 const pointer=(x,y)=>({clientX:x,clientY:y,pointerId:1,currentTarget:{setPointerCapture(){}}});
 api.onDown(pointer(300,300));assert.equal(plan.elements.length,1);const o=plan.elements[0];assert.equal(o.x,1);assert.equal(o.y,1);
 api.setTool('select');api.onDown(pointer(300,300));api.onMove(pointer(320,330));api.onUp(pointer(320,330));assert.ok(Math.abs(o.x-1.2)<1e-8);assert.ok(Math.abs(o.y-1.3)<1e-8);
 for(const [key,value] of Object.entries({pcElementName:'Cama principal',pcObjectWidth:'1,60',pcObjectDepth:'2.10',pcObjectHeight:'.60',pcObjectAngle:'90',pcObjectX:'2',pcObjectY:'3'}))get('#'+key).value=value;
 api.applyElement();assert.equal(o.name,'Cama principal');assert.equal(o.width,1.6);assert.equal(o.angle,90);
 get('#pcObjectWidth').value='0';api.applyElement();assert.equal(o.width,1.6);
 api.duplicateElement();assert.equal(plan.elements.length,2);assert.notEqual(plan.elements[0].id,plan.elements[1].id);
 api.removeSelected();assert.equal(plan.elements.length,1);
 assert.ok(api.persist());o.width=2;assert.equal(api.state().plans[0].elements[0].width,1.6);assert.ok(api.keepBeforeSwitch());assert.equal(api.state().plans[0].elements[0].width,2);
 api.historyStep(false);assert.equal(api.state().current.elements.length,2);

});
test('Medición interior · resta espesores, conserva superficie entre ejes y rechaza recintos no compatibles',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={enclosures,roomInterior};})();'),context);
 const a=context.api,rect=[[0,0],[6,0],[6,4],[0,4]];
 const walls=rect.map(([x1,y1],i)=>({id:'m'+i,x1,y1,x2:rect[(i+1)%rect.length][0],y2:rect[(i+1)%rect.length][1],thickness:.2}));
 const room=a.enclosures(walls)[0],inner=a.roomInterior(room,walls);
 assert.equal(room.area,24);assert.ok(Math.abs(inner.area-22.04)<1e-8);assert.ok(Math.abs(inner.perimeter-19.2)<1e-8);
 walls[0].thickness=.4;assert.ok(Math.abs(a.roomInterior(room,walls).area-21.46)<1e-8);
 const l=[[0,0],[6,0],[6,2],[3,2],[3,4],[0,4]];
 const lw=l.map(([x1,y1],i)=>({id:'l'+i,x1,y1,x2:l[(i+1)%l.length][0],y2:l[(i+1)%l.length][1],thickness:.15}));
 assert.equal(a.roomInterior(a.enclosures(lw)[0],lw),null);
});

test('Alzado · cotas reales de puerta, ventana, inicio, alféizar y área neta',()=>{
 const s=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(s.replace(/\}\)\(\);\s*$/,'globalThis.api={wallElevation,paintTechnical};})();'),ctx);
 const p={walls:[{id:'m',x1:3,y1:4,x2:3,y2:10,height:2.7,thickness:.2}],openings:[{id:'d',type:'door',wallId:'m',t:1/6,width:.8,height:2.1,sill:0},{id:'v',type:'window',wallId:'m',t:2/3,width:1.2,height:1.15,sill:.95}]};
 const m=ctx.api.wallElevation(p,'m');assert.equal(m.length,6);assert.equal(m.height,2.7);assert.equal(m.thickness,.2);
 assert.equal(m.openings[0].a,.6);assert.equal(m.openings[1].center,4);assert.ok(Math.abs(m.openings[1].z1-2.1)<1e-8);assert.ok(Math.abs(m.net-(6*2.7-.8*2.1-1.2*1.15))<1e-8);
 const calls=[],brush=new Proxy({}, {get:(_,key)=>(...args)=>calls.push([key,...args]),set:()=>true});const canvas={getBoundingClientRect:()=>({width:320,height:260}),getContext:()=>brush};
 ctx.api.paintTechnical(canvas,m,'elevation');assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]==='6,00 m'));assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]==='H2'));assert.equal(canvas.width,320);
 assert.equal(ctx.api.wallElevation(p,'missing'),null);
});
test('Sección A–A · corte transversal real, dintel, alféizar, muros en diagonal y objetos girados',()=>{
 const s=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(s.replace(/\}\)\(\);\s*$/,'globalThis.api={sectionGeometry,sectionInterval,newElement};})();'),ctx);
 const a=ctx.api,wall={id:'w',kind:'wall',x1:0,y1:0,x2:8,y2:0,height:2.7,thickness:.2},door={id:'d',type:'door',wallId:'w',t:.25,width:.8,height:2.1, swingAngle:0},window={id:'v',type:'window',wallId:'w',t:.625,width:1.2,height:1.2,sill:.9};
 const bed=a.newElement('bed',{x:3,y:2});bed.angle=90;
 const p={walls:[wall],openings:[door,window],elements:[bed]};
 const wallCut=a.sectionGeometry(p,'y',1).parts.filter(p=>p.kind==='wall');assert.equal(wallCut.length,1);assert.ok(Math.abs(wallCut[0].b-wallCut[0].a-.2)<1e-8);assert.equal(wallCut[0].z1,2.7);
 const d=a.sectionGeometry(p,'y',2).parts.filter(p=>p.kind==='wall');assert.equal(d.length,1);assert.equal(d[0].z0,2.1);
 const v=a.sectionGeometry(p,'y',5).parts.filter(p=>p.kind==='wall');assert.equal(v.length,2);assert.equal(v[0].z1,.9);assert.equal(v[1].z0,2.1);
 const obj=a.sectionGeometry(p,'x',2).parts.filter(p=>p.kind==='object');assert.ok(obj.length>=1);assert.ok(obj.some(p=>Math.abs(p.b-p.a-2)<1e-8));
 p.layers={objects:false};assert.ok(!a.sectionGeometry(p,'x',2).parts.some(p=>p.kind==='object'));
 const diagonal={walls:[{id:'diag',x1:0,y1:0,x2:4,y2:4,height:3,thickness:.2}],openings:[],elements:[]};
 const cut=a.sectionGeometry(diagonal,'x',2).parts[0];assert.ok(Math.abs(cut.b-cut.a-.2*Math.SQRT2)<1e-8);
 assert.equal(a.sectionGeometry(diagonal,'x',99).parts.length,0);assert.equal(a.sectionGeometry(diagonal,'z',2),null);
});
test('Mediciones de piezas · unidades estables, categorías, dimensiones, filtros y capas',()=>{
 const s=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(s.replace(/\}\)\(\);\s*$/,'globalThis.api={planPieceMeasurements,newElement};})();'),ctx);
 const a=ctx.api,bed=a.newElement('bed',{x:1,y:2}),switcher=a.newElement('switch',{x:0,y:0}),p={id:'p',walls:[{id:'w'}],openings:[{id:'d',wallId:'w',type:'door',width:.8,height:2.1}],elements:[bed,switcher],layers:{objects:false}};
 const all=a.planPieceMeasurements(p);assert.equal(all.length,3);assert.equal(all[0].elementId,'p-piece-d');assert.equal(all[0].length,.8);assert.equal(all[1].width,2);assert.equal(all[2].unit,'ud');assert.equal(a.planPieceMeasurements(p,'openings').length,1);assert.equal(a.planPieceMeasurements(p,'objects').length,2);assert.equal(a.planPieceMeasurements(p,'installations').length,1);
 bed.width=1.6;assert.equal(a.planPieceMeasurements(p)[1].elementId,all[1].elementId);assert.equal(a.planPieceMeasurements(p)[1].length,1.6);
});
test('Reenviar mediciones de plano · actualiza cotas aunque cantidad no cambie; protege presupuesto y evita duplicados',()=>{
 const a=app();const d=a.dataFor(),piece={elementId:'p-piece-d',planId:'p',category:'door',unit:'ud',name:'Puerta 1',length:.8,height:2.1,area:1.68},wall={elementId:'p-w',planId:'p',category:'wall',name:'Tabique',length:4,width:2.5,height:2.5,area:10};
 assert.ok(a.importPlan([piece,wall],'Plano').ok);assert.equal(d.measurements.length,2);
 const [door,prior]=d.measurements;assert.equal(door.result,1);assert.equal(door.unit,'ud');assert.equal(prior.result,10);
 assert.equal(a.importPlan([piece,wall],'Plano').count,0);
 d.materials=[{id:'mat',measurementId:prior.id,calculationGroupId:'group',calculationMode:'advanced-system',calculated:80}];
 d.budget=[{measurementId:door.id,name:'Puerta 1',quantity:1,unit:'ud',unitPrice:120},{measurementId:prior.id,name:'Tabique',quantity:10,unit:'m²',unitPrice:20},{measurementId:prior.id,materialId:'mat',quantity:80,unit:'ud',unitPrice:1},{measurementId:prior.id,calculationGroupId:'group',sourceId:'group',quantity:80,unit:'ud',unitPrice:1}];
 const change=[{...piece,length:.9,area:1.89,name:'Puerta terraza'},{...wall,length:5,area:12.5}];a.setConfirm(()=>false);
 assert.equal(a.importPlan(change,'Plano').ok,false);assert.equal(d.measurements[0].length,.8);
 a.setConfirm(()=>true);assert.equal(a.importPlan(change,'Plano').count,2);assert.equal(d.measurements.length,2);assert.equal(d.measurements[0].id,door.id);assert.equal(d.measurements[0].length,.9);assert.equal(d.measurements[0].name,'Puerta terraza');assert.equal(d.budget[0].unitPrice,120);assert.equal(d.budget[1].quantity,12.5);assert.equal(d.budget[2].quantity,80);assert.equal(d.budget[3].quantity,80);assert.equal(d.materials[0].stale,true);
 assert.equal(a.importPlan(change,'Plano').count,0);
});
test('v186 · assets, caché y registro de service worker coordinados',()=>{
 const html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');for(const path of ['styles.css','app.js','src/modules/plans/plan-editor.js','src/modules/plans/plan-import.js','src/modules/plans/plan-designer.js','src/modules/plans/plan-creator.js','src/modules/reports/expense-pdf.js']){assert.ok(html.includes(path+'?v=228'));assert.ok(sw.includes(path+'?v=228'));}
 assert.ok(sw.includes('lqdd-obra-ai-v228'));assert.ok(script.includes("register('./sw.js?v=228'"));
});

test('Valor de compra · existencias suficientes no anulan valor necesario, y no valoran sobrantes en almacén',()=>{
 const a=app(),d=a.dataFor(),tile={name:'Azulejo 60×120 cm',materialUnit:'m²',unitPrice:15,calculated:30.96},glue={name:'Adhesivo C2TE · 25 kg',materialUnit:'saco',unitPrice:11,calculated:6};
 d.inventory={[a.supply(tile,d).key]:{stock:'45'},[a.supply(glue,d).key]:{stock:'6'}};
 const t=a.supply(tile,d),g=a.supply(glue,d);assert.equal(t.requiredValue,464.4);assert.equal(t.stockValue,464.4);assert.equal(t.usedStock,30.96);assert.equal(t.stock,45);assert.equal(t.purchaseValue,0);assert.equal(g.requiredValue,66);assert.equal(g.purchaseValue,0);
 const total=a.shoppingTotals([t,g]);assert.equal(total.required,530.4);assert.equal(total.covered,530.4);assert.equal(total.purchase,0);
 d.inventory[t.key].stock='10';d.inventory[t.key].price='16,50';let v=a.supply(tile,d);assert.equal(v.requiredValue,510.84);assert.equal(v.stockValue,165);assert.equal(v.purchaseValue,345.84);
 d.inventory[t.key].pack='12';v=a.supply(tile,d);assert.equal(v.calculated,24);assert.equal(v.purchaseValue,396);assert.equal(v.requiredValue,510.84);assert.equal(v.stockValue,165);
 d.inventory[t.key].stock='0';d.inventory[t.key].pack='';d.inventory[t.key].price='0';v=a.supply(tile,d);assert.equal(v.calculated,30.96);assert.equal(v.requiredValue,0);assert.equal(v.purchaseValue,0);
 d.inventory[t.key].price='';v=a.supply(tile,d);assert.equal(v.requiredValue,464.4);assert.equal(v.purchaseValue,464.4);assert.equal(tile.unitPrice,15);assert.equal(tile.calculated,30.96);
});
test('Lista de compra · tarjeta y PDF conservan los tres importes y se actualizan sin reconstruir el formulario',()=>{
 const a=app(),d=a.dataFor(),tile={name:'Azulejo 60×120 cm',materialUnit:'m²',unitPrice:15,calculated:30.96};d.materials=[tile];d.budget=[{id:'p',quantity:30.96,unitPrice:15}];
 const key=a.supply(tile,d).key;d.inventory={[key]:{stock:'45'}};
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;
 const click=(mc,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 click('tab','shop');const records=a.element('#mcRecords'),initial=records.innerHTML;
 assert.match(initial,/id="mcShopRequired">464,40/);assert.match(initial,/id="mcShopCovered">464,40/);assert.match(initial,/id="mcShopTotal">0,00/);assert.match(initial,/data-shop="requiredValue">464,40/);assert.match(initial,/data-shop="stockValue">464,40/);
 const set=(field,value)=>root.events.input.forEach(fn=>fn({target:{dataset:{stock:field,pos:'0'},value,setAttribute(){},removeAttribute(){}}}));
 set('stock','10');set('price','16,5');assert.equal(records.innerHTML,initial);assert.match(a.element('#mcShopRequired').textContent,/510,84/);assert.match(a.element('#mcShopCovered').textContent,/165,00/);assert.match(a.element('#mcShopTotal').textContent,/345,84/);
 click('print');const print=a.element('temp').innerHTML;assert.match(print,/Valor total necesario: <strong>510,84/);assert.match(print,/Valor cubierto por stock: <strong>165,00/);assert.match(print,/Pendiente de comprar: 345,84/);assert.match(print,/10 m²<small>165,00/);assert.equal(d.budget[0].unitPrice,15);assert.equal(d.budget[0].quantity,30.96);
});


test('Borrador por proyecto · guarda selección, vista y geometría sin sustituir el plano confirmado',()=>{
 const s=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),storage=new Map(),badge={textContent:'',dataset:{}},ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
 vm.runInNewContext(s.replace(/\}\)\(\);\s*$/,'globalThis.api={draftRecord,restoreDraft,checkpoint,read,init:(p,s,id,r)=>{current=p;plans=s;projectId=id;root=r;scale=50;panX=21;panY=33;selected={kind:"wall",id:"w"};lastCheckpoint=""},state:()=>({current,selected,scale,panX,panY,restoredDraft})};})();'),ctx);
 const a=ctx.api,base={id:'p',name:'Plano',walls:[{id:'w',x1:0,y1:0,x2:3,y2:0}],openings:[],elements:[],updatedAt:'2026-12-20'},work=JSON.parse(JSON.stringify(base));work.walls[0].x2=4;
 const original={...base,id:'other'};
 a.init(work,[original,base],'obra-1',{isConnected:true,querySelector:()=>badge});assert.equal(a.checkpoint(true),true);assert.match(badge.textContent,/Borrador protegido/);
 const rec=JSON.parse(storage.get('lqdd-plan-creator-draft-v1:obra-1'));assert.equal(rec.plan.walls[0].x2,4);assert.equal(rec.view.selected.id,'w');assert.equal(base.walls[0].x2,3);
 assert.equal(a.restoreDraft([original,base],rec).plan.id,'p');assert.equal(a.restoreDraft([original,base],rec).plan.walls[0].x2,4);
 assert.equal(a.restoreDraft([original],rec),null);assert.equal(a.restoreDraft([{...base,updatedAt:'2026-12-21'}],rec).dirty,false);
 const pointer=a.draftRecord(base,base,{scale:50});assert.equal(pointer.plan,null);assert.equal(a.restoreDraft([original,base],pointer).plan.id,'p');
 a.init(base,[base],'obra-2',{isConnected:true,querySelector:()=>badge});assert.equal(a.checkpoint(true),true);assert.match(badge.textContent,/Plano guardado/);
 assert.equal(JSON.parse(storage.get('lqdd-plan-creator-draft-v1:obra-1')).plan.walls[0].x2,4);
});

test('Coherencia plano-medición-material-presupuesto · avisa sin alterar cantidades, tras actualizar mantiene el cálculo pendiente',()=>{
 const a=app(),d=a.dataFor(),wall={elementId:'p-w',planId:'p',category:'wall',name:'Tabique',length:4,width:2.5,height:2.5,area:10},changed={...wall,length:5,area:12.5};
 assert.ok(a.importPlan([wall],'Plano').ok);const id=d.measurements[0].id;
 d.materials=[{id:'material1',measurementId:id,calculationGroupId:'g',calculationMode:'advanced-system',calculated:80}];
 d.budget=[{id:'independent',quantity:2,unitPrice:3},{id:'line',calculationGroupId:'g',quantity:80,unitPrice:1},{id:'direct',measurementId:id,quantity:10,unitPrice:20}];
 assert.equal(a.window.LQDDMarkPlanChanges('test-project','p',[changed],'Plano').count,1);
 assert.equal(d.measurements[0].result,10);assert.equal(d.measurements[0].planSyncStatus,'changed');assert.equal(a.materialNeedsReview(d,d.materials[0]),true);assert.equal(a.budgetNeedsReview(d),true);assert.equal(a.budgetNeedsReview(d,[d.budget[0]]),false);assert.equal(d.budget[1].quantity,80);
 assert.match(a.renderMeasurements(),/pendientes de verificar con el plano/i);
 a.setConfirm(()=>false);assert.equal(a.importPlan([changed],'Plano').ok,false);assert.equal(d.measurements[0].result,10);
 a.setConfirm(()=>true);assert.equal(a.importPlan([changed],'Plano').count,1);assert.equal(d.measurements[0].result,12.5);assert.equal(d.measurements[0].id,id);assert.equal(a.needsPlanReview(d.measurements[0]),false);assert.equal(d.materials[0].stale,true);assert.equal(a.budgetNeedsReview(d,[d.budget[1]]),true);
 assert.equal(a.window.LQDDMarkPlanChanges('test-project','p',[],'Plano').count,1);assert.equal(d.measurements[0].planSyncStatus,'missing');assert.equal(d.measurements.length,1);assert.equal(d.measurements[0].result,12.5);
 assert.equal(a.window.LQDDMarkPlanChanges('test-project','p',[changed],'Plano').count,0);assert.equal(d.measurements[0].planSyncStatus,'current');
});


test('Control · material necesario incluso con stock, precio de compra, personal y gastos reales sin duplicar partidas',()=>{
 const a=app(),d=a.dataFor();
 const tile={id:'tile',calculationGroupId:'g',name:'Azulejo',materialUnit:'m²',calculated:30,unitPrice:15},glue={id:'glue',calculationGroupId:'g',name:'Adhesivo',materialUnit:'saco',calculated:6,unitPrice:11};
 d.materials=[tile,glue];
 d.inventory={[a.supply(tile,d).key]:{stock:'45',price:'16,00'},[a.supply(glue,d).key]:{stock:'6'}};
 d.budgetQuote={vatRate:21,uplift:10,discountRate:0};
 d.budget=[{id:'m1',source:'materials-calculation',sourceId:'g',calculationGroupId:'g',quantity:30,unitPrice:15},{id:'m2',source:'materials-calculation',sourceId:'g',calculationGroupId:'g',quantity:6,unitPrice:11},{id:'job',type:'labor',quantity:3,unitPrice:120,costUnitPrice:120},{id:'l1',source:'labour',sourceId:'job',quantity:3,unitPrice:120},{id:'transport',name:'Transporte',quantity:1,unitPrice:25}];
 d.journal=[{kind:'Materiales',units:1,rate:300},{kind:'Jornada',units:8,rate:15},{kind:'Transporte',units:1,rate:30},{kind:'Cobro',units:1,rate:200},{kind:'Materiales',units:1,rate:999,removed:true},{kind:'Antes',units:1,rate:999}];
 let c=a.costs(d);
 assert.equal(c.value.required,546);assert.equal(c.value.covered,546);assert.equal(c.value.purchase,0);
 assert.equal(c.planned.materials,546);assert.equal(c.planned.labour,360);assert.equal(c.planned.transport,25);assert.equal(c.planned.other,0);assert.equal(c.unsentMaterials,0);assert.equal(c.unsentJobs,0);
 assert.equal(c.spent,450);assert.equal(c.journal.labour,120);assert.equal(c.paid,200);
 assert.equal(c.costTotal,936);assert.equal(c.q.base,991.1);assert.equal(c.margin,55.1);
 assert.match(a.renderControl(d),/Beneficio previsto/);assert.match(a.renderControl(d),/Materiales/);assert.match(a.renderControl(d),/>Personal<\/button>/);
 // Actual supera la previsión de materiales; no se suman los dos importes.
 d.journal[0].rate=600;c=a.costs(d);assert.equal(c.forecast.materials,600);assert.equal(c.costTotal,990);assert.equal(c.margin,1.1);
 // Un cierre antiguo no revisado nunca elimina costes. Los definitivos se confirman por categoría.
 d.costsComplete=true;c=a.costs(d);assert.equal(c.costTotal,990);assert.equal(c.complete,false);assert.equal(c.needsCloseReview,true);
 d.costClosure={basis:c.basis,amounts:{materials:600,labour:120,transport:30,other:0}};
 c=a.costs(d);assert.equal(c.costTotal,750);assert.equal(c.margin,241.1);assert.match(a.renderControl(d),/Resultado con costes cerrados/);
 assert.equal(a.closedCostAmounts({materials:599,labour:120,transport:30,other:0},c.journal),null);
 assert.equal(a.closedCostAmounts({materials:600,labour:'',transport:30,other:0},c.journal),null);
 d.journal.push({kind:'Jornada',units:1,rate:20});c=a.costs(d);assert.equal(c.complete,false);assert.equal(c.needsCloseReview,true);assert.equal(c.costTotal,990);
 assert.equal(d.budget.length,5);assert.equal(d.budget[0].unitPrice,15);
});
test('Control · todos los materiales guardados y partidas de origen borrado, sin contar dos veces labor ni suministro',()=>{
 const a=app(),d=a.dataFor();
 d.materials=[{id:'x',name:'Bloque',materialUnit:'ud',calculated:10,unitPrice:2},{id:'y',calculationGroupId:'g',name:'Arena',materialUnit:'kg',calculated:5,unitPrice:1}];
 d.budget=[{id:'sent',materialId:'x',quantity:10,unitPrice:2},{id:'old',source:'materials-calculation',sourceId:'gone',quantity:2,unitPrice:15},{id:'job',type:'labor',quantity:1,unitPrice:50,costUnitPrice:50},{id:'oldjob',source:'labour',sourceId:'deleted',quantity:1,unitPrice:40},{id:'manual',name:'Venta',quantity:1,unitPrice:200,costCategory:'sale'},{id:'manual2',name:'Material manual',quantity:1,unitPrice:12,costCategory:'materials'}];
 let c=a.costs(d);assert.equal(c.planned.materials,67);assert.equal(c.planned.labour,50);assert.equal(c.planned.other,0);assert.equal(c.unsentMaterials,1);assert.equal(c.unsentJobs,1);assert.equal(c.costTotal,117);
 assert.equal(c.q.base,302);assert.equal(c.margin,185);
 const markup=a.renderControl(d);assert.match(markup,/Clasificar partidas sin vincular/);assert.match(markup,/Solo venta/);assert.match(markup,/aún no facturados/);
 // Al reclasificar una partida, no cambia el documento ni el estado de aceptación.
 const stamp=a.stamp(d);d.budget.at(-1).costCategory='sale';assert.equal(a.stamp(d),stamp);assert.equal(a.costs(d).costTotal,105);
});
test('Control · ejemplo captura: los jornales se restan junto al material, y las obras sin presupuesto no muestran beneficio',()=>{
 const a=app(),d=a.dataFor();
 d.materials=[{id:'material',calculationGroupId:'g',name:'Material',materialUnit:'ud',calculated:1,unitPrice:1361.74}];
 d.budget=[{id:'1',source:'materials-calculation',sourceId:'g',quantity:1,unitPrice:1361.74}];d.budgetQuote={vatRate:21,uplift:2,discountRate:0};
 d.journal=[{kind:'Jornada',units:8,rate:15}];
 const c=a.costs(d);assert.equal(c.costTotal,1481.74);assert.equal(c.margin,-92.77);assert.match(a.renderControl(d),/ops-loss/);
 d.budget=[];assert.equal(a.costs(d).hasQuote,false);assert.match(a.renderControl(d),/Incorpora tus partidas al presupuesto/);
});

test('Control · captura de Juan: cerrar no omite los 977,24 € de material ni los 500 € de otros gastos',()=>{
 const a=app(),d=a.dataFor();
 d.materials=[{id:'m',name:'Material',materialUnit:'ud',calculated:1,unitPrice:977.24}];
 d.budget=[{type:'labor',id:'j',quantity:1,unitPrice:484.83,costUnitPrice:484.83},{id:'cost',name:'Otros',quantity:1,unitPrice:500},{id:'sale',quantity:1,unitPrice:1228.98,costCategory:'sale'}];
 d.budgetQuote={vatRate:21};d.journal=[{kind:'Jornada',units:8,rate:21}];
 let c=a.costs(d);assert.equal(c.costTotal,1962.07);assert.equal(c.q.base,1728.98);assert.equal(c.margin,-233.09);
 d.costsComplete=true;c=a.costs(d);assert.equal(c.margin,-233.09);assert.equal(c.complete,false);
 d.costClosure={basis:c.basis,amounts:{materials:977.24,labour:484.83,transport:0,other:500}};
 c=a.costs(d);assert.equal(c.complete,true);assert.equal(c.margin,-233.09);
 const html=a.renderControl(d);assert.match(html,/data-label="Definitivo"/);assert.match(html,/data-label="Previsto"/);assert.match(html,/data-label="Anotado"/);
 d.journal.push({kind:'Cobro',units:1,rate:100});assert.equal(a.costs(d).complete,true);
 d.materials[0].unitPrice=1100;assert.equal(a.costs(d).complete,false);assert.equal(a.costs(d).margin,-355.85);
});
test('Vista 3D: color de estancias y pavimento configurable, profundidad independiente del orden de caras',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),D=require('./src/modules/plans/plan-designer.js');
 const context={window:{addEventListener(){},LQDDPlanDesigner:D},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={modelFloorColor,paintDepthFaces,elementParts,newElement,roomsWithoutAccess,enclosures,roomLabelPlacement};})();'),context);
 const a=context.api;assert.equal(a.modelFloorColor({key:'r'},{designColors:true,roomUses:{r:'bedroom'}}),D.kinds.bedroom[1]);assert.equal(a.modelFloorColor({key:'r'},{designColors:true,roomUses:{r:'bedroom'},roomFinishes:{r:'wood'}}),'#b98b58');
 const W=12,H=12,rgba=new Uint8ClampedArray(W*H*4).fill(255),c={getImageData(){return{data:rgba}},putImageData(){}};
 const quad=(depth,color)=>({color,points:[{x:1,y:1,depth},{x:11,y:1,depth},{x:11,y:11,depth},{x:1,y:11,depth}]});
 for(const faces of [[quad(2,'#ff0000'),quad(1,'#00ff00')],[quad(1,'#00ff00'),quad(2,'#ff0000')]]){
  rgba.fill(255);a.paintDepthFaces(c,faces,0,0,1,1,W,H);assert.deepEqual([...rgba.slice((5*W+5)*4,(5*W+5)*4+4)],[255,0,0,255])
 }
 const o=a.newElement('sofa',{x:2,y:2});assert.ok(a.elementParts(o).length>7);assert.ok(a.elementParts(o).every(p=>p.z1<=o.height));
 const r={points:[{x:0,y:0},{x:4,y:0},{x:4,y:4},{x:0,y:4}]};
 const label=a.roomLabelPlacement(r,1,.4,[{x:2,y:2,width:1.5,depth:2,angle:0}],{});assert.equal(label.overlaps,0);
});
test('v181 · Mano de obra: acumular trabajos sin navegar, marcar mediciones y abrir presupuesto solo al pedirlo',async()=>{
 const a=app(true);a.target('Obra laboral');a.target('Otra obra');
 const d=a.dataFor('Obra laboral'),form=a.element('#labourForm');
 d.measurements=[{id:'m1',name:'Alicatado baño',unit:'m²',result:25},{id:'m2',name:'Solería',unit:'m²',result:12},{id:'m3',name:'Pintura',unit:'m²',result:8},{id:'m4',name:'Rodapié',unit:'ml',result:10}];
 const fields={name:{value:'Alicatado baño'},category:{value:'alicatado'},unit:{value:'m²'},quantity:{value:'25'},unitPrice:{value:'22.50'},costUnitPrice:{value:'12'},measurementId:{value:'m1'}};
 form.elements={namedItem:k=>fields[k]};form.reportValidity=()=>true;a.openSection('mano-obra','Obra laboral');
 const click=async(action,id)=>a.element('#projectWorkspace').events.click.find(fn=>fn.toString().includes('send-labour-direct'))({target:{closest:()=>({dataset:{action,id}})}});
 let html=a.renderLabourArea();
 assert.match(html,/data-action="calculate-labour">Calcular[\s\S]*data-action="send-labour-direct">Enviar a presupuesto[\s\S]*data-action="go-labour-budget">Ir a presupuesto/);
 assert.match(html,/<optgroup label="Pendientes">/);assert.doesNotMatch(html,/<optgroup label="Ya añadidas">/);
 await click('calculate-labour');assert.equal(d.budget.length,0);assert.match(a.element('#labourResultSlot').innerHTML,/562,5/);
 fields.unitPrice.value='24';await click('send-labour-direct');
 assert.equal(a.routeState().currentView,'mano-obra');assert.equal(a.routeState().selectedProjectId,'Obra laboral');assert.equal(d.budget.length,2);
 const job=d.budget.find(x=>x.type==='labor'),line=d.budget.find(x=>x.source==='labour');assert.equal(line.sourceId,job.id);assert.equal(line.quantity,25);assert.equal(line.unitPrice,24);assert.equal(job.sentToBudget,true);assert.equal(a.costPlan(d).planned.labour,300);
 html=a.renderLabourArea();assert.match(html,/<optgroup label="Ya añadidas">[\s\S]*Alicatado baño · 25 m² · ✓ En presupuesto/);assert.match(html,/name="quantity"[^>]*value=""/);
 // Repetir exactamente el mismo trabajo actualiza su línea si se confirma: no hay duplicados.
 await click('send-labour-direct');assert.equal(d.budget.length,2);assert.equal(d.budget.find(x=>x.source==='labour').id,line.id);
 // Seleccionar la medición pendiente rellena nombre, cantidad, categoría y tarifa sugerida.
 const change=a.element('#projectWorkspace').events.change.find(fn=>fn.toString().includes("selectLabourMeasurement"));
 fields.measurementId.value='m2';await change({target:{name:'measurementId',value:'m2',form,closest:selector=>selector==='#labourForm'?form:null}});
 assert.equal(fields.name.value,'Solería');assert.equal(fields.quantity.value,12);assert.equal(fields.category.value,'solado');
 fields.unitPrice.value='20';fields.costUnitPrice.value='0';await click('send-labour-direct');
 assert.equal(d.budget.length,4);assert.equal(a.routeState().currentView,'mano-obra');
 // Guardar sin enviar marca la medición, pero no la añade silenciosamente.
 fields.measurementId.value='m3';await change({target:{name:'measurementId',value:'m3',form,closest:selector=>selector==='#labourForm'?form:null}});
 await click('save-labour-draft');assert.equal(d.budget.length,5);html=a.renderLabourArea();assert.match(html,/Pintura · 8 m² · ✓ Guardado/);
 await click('go-labour-budget');assert.equal(a.routeState().activeWorkTab,'presupuestos');assert.equal(a.routeState().selectedProjectId,'Obra laboral');assert.equal(d.budget.length,5);
 assert.match(a.renderBudget(),/600 €/);assert.match(a.renderBudget(),/240 €/);assert.doesNotMatch(a.renderBudget(),/Pintura/);
 a.backToPrevious();assert.equal(a.routeState().currentView,'mano-obra');
 // El envío de pendientes se queda en el módulo y añade los guardados una sola vez.
 await click('send-labour-pending');assert.equal(a.routeState().currentView,'mano-obra');assert.equal(d.budget.length,6);
 await click('send-labour-pending');assert.equal(d.budget.length,6);
 assert.match(a.renderLabourArea(),/Pintura · 8 m² · ✓ En presupuesto/);
 // Editar el trabajo ya enviado conserva el id de su partida.
 await click('edit-labour',job.id);fields.measurementId.value='m1';fields.name.value='Alicatado baño';fields.category.value='alicatado';fields.unit.value='m²';fields.quantity.value='30';fields.unitPrice.value='24';fields.costUnitPrice.value='12';await click('send-labour-direct');
 assert.equal(d.budget.length,6);assert.equal(d.budget.find(x=>x.source==='labour'&&x.sourceId===job.id).id,line.id);assert.equal(d.budget.find(x=>x.source==='labour'&&x.sourceId===job.id).quantity,30);
 assert.equal(a.costPlan(d).planned.labour,360);assert.equal(a.dataFor('Otra obra').budget.length,0);
 await click('go-labour-budget');assert.equal(a.routeState().activeWorkTab,'presupuestos');assert.match(a.renderBudget(),/Pintura/);
});

test('Mano de obra · rechaza entrada inválida, conserva vínculo y admite tarifa cero expresamente introducida',()=>{
 const a=app(),d=a.dataFor(),fields={name:'Rodapié',category:'rodapie',unit:'ml',quantity:'',unitPrice:'7',measurementId:''};
 const form={reportValidity:()=>true,elements:{namedItem:k=>({value:fields[k]})}};
 assert.equal(a.readLabourForm(form,d),null);
 fields.quantity='10';fields.unitPrice='';assert.equal(a.readLabourForm(form,d),null);
 fields.unitPrice='0';let draft=a.readLabourForm(form,d);assert.equal(draft.unitPrice,0);
 d.measurements.push({id:'m',name:'Rodapié',unit:'ml',result:10,planSyncStatus:'changed'});fields.measurementId='m';assert.equal(a.readLabourForm(form,d),null);
 d.measurements[0].planSyncStatus='ok';fields.unitPrice='7';draft=a.readLabourForm(form,d);assert.equal(draft.measurementId,'m');
 const job=a.storeLabourJob(d,draft,false);assert.equal(d.budget.length,1);assert.equal(job.sentToBudget,false);
 a.storeLabourJob(d,{...draft,editingId:job.id},true);assert.equal(d.budget.length,2);assert.equal(d.budget[1].measurementId,'m');assert.equal(d.budget[1].sourceId,job.id);assert.equal(a.costPlan(d).planned.labour,0);
});


test('Inicio · sin proyectos recientes; el contador abre todos los proyectos y conserva el buscador',()=>{
 const a=app(true),counter=a.element('#projectCount'),stat=a.element('#projectStat'),link=a.element('#projectStatLink');
 counter.closest=()=>stat;stat.querySelector=()=>link;
 a.target('Obra A');a.target('Obra B');a.showView('proyectos');a.showView('inicio');
 assert.equal(counter.textContent,2);assert.equal(link.textContent,'Ver todos los proyectos →');
 assert.doesNotMatch(script,/Proyectos recientes|savedProjects/);
 assert.equal(typeof stat.onclick,'function');stat.onclick();
 assert.equal(a.routeState().currentView,'proyectos');
 const list=a.element('#projectWorkspace').innerHTML;
 assert.match(list,/Obra A/);assert.match(list,/Obra B/);assert.match(list,/id="projectSearch"/);
});


test('Trabajo propio · caso Juan: 270 € de venta + 20 % de recargo, sin coste de personal',()=>{
 const a=app(),d=a.dataFor();
 const jobs=[{id:'bloque',type:'labor',name:'Fábrica de bloque',unit:'m²',quantity:10,unitPrice:20},{id:'rodapie',type:'labor',name:'Colocación de rodapié',unit:'ml',quantity:10,unitPrice:7}];
 d.budget=[...jobs,...jobs.map(j=>({id:'v-'+j.id,source:'labour',sourceId:j.id,name:j.name,unit:j.unit,quantity:j.quantity,unitPrice:j.unitPrice}))];
 d.budgetQuote={vatRate:21,uplift:20,discountRate:0,number:'2026-00001',businessName:'Juan',clientName:'Cliente'};
 let c=a.costs(d);assert.equal(c.q.base,324);assert.equal(c.q.total,392.04);assert.equal(c.planned.labour,0);assert.equal(c.costTotal,0);assert.equal(c.margin,324);assert.equal(c.unconfirmedLabour,2);
 const control=a.renderControl(d);assert.match(control,/Beneficio previsto antes de impuestos/);assert.match(control,/sin coste de personal confirmado/);assert.match(control,/data-ops-labour-cost="bloque"/);assert.match(control,/Control interno/);
 const stamp=a.stamp(d);jobs[0].costUnitPrice=0;jobs[1].costUnitPrice=0;c=a.costs(d);
 assert.equal(c.unconfirmedLabour,0);assert.equal(c.margin,324);assert.equal(a.stamp(d),stamp);
 d.journal=[{kind:'Jornada',units:4,rate:25}];c=a.costs(d);assert.equal(c.costTotal,100);assert.equal(c.margin,224);
 jobs[0].costUnitPrice=20;jobs[1].costUnitPrice=7;c=a.costs(d);assert.equal(c.costTotal,270);assert.equal(c.margin,54);assert.equal(a.stamp(d),stamp);
 const pdf=a.renderProfessionalBudgetQuote(d,d.budget).split('<article class="quote-sheet"')[1];
 assert.match(pdf,/392,04/);assert.match(pdf,/240,00/);assert.match(pdf,/84,00/);
 assert.doesNotMatch(pdf,/costUnitPrice|Coste de personal|Beneficio previsto|Recargo sobre partidas|54,00|Control interno/);
});
test('Mano de obra · tarifa de venta y coste por unidad son independientes y validados',()=>{
 const a=app(),d=a.dataFor(),values={name:'Rodapié',category:'rodapie',quantity:'10',unit:'ml',unitPrice:'7',costUnitPrice:'3,25',measurementId:''};
 const form={reportValidity:()=>true,elements:{namedItem:k=>({value:values[k]})}};
 let draft=a.readLabourForm(form,d);assert.equal(draft.unitPrice,7);assert.equal(draft.costUnitPrice,3.25);
 const job=a.storeLabourJob(d,draft,true);assert.equal(a.costPlan(d).planned.labour,32.5);assert.equal(a.costs(d).q.base,70);assert.equal(a.costs(d).margin,37.5);assert.equal(d.budget[1].costUnitPrice,undefined);
 values.costUnitPrice='-1';assert.equal(a.readLabourForm(form,d),null);values.costUnitPrice='abc';assert.equal(a.readLabourForm(form,d),null);
 values.costUnitPrice='0';draft=a.readLabourForm(form,d);a.storeLabourJob(d,{...draft,editingId:job.id},true);assert.equal(a.costs(d).q.base,70);assert.equal(a.costPlan(d).planned.labour,0);
});


test('Cierre · cero gastos: no se pide rellenar campos y se confirma resultado total',()=>{
 const a=app(),d=a.dataFor();d.budget=[{type:'labor',id:'j',name:'Trabajo propio',quantity:1,unitPrice:270,costUnitPrice:0},{id:'v',source:'labour',sourceId:'j',quantity:1,unitPrice:270}];d.budgetQuote={vatRate:21,uplift:20};
 const c=a.costs(d),s=a.closeCostSelection(d,c);assert.deepEqual(Array.from(s.visible),[]);assert.equal(c.margin,324);
 const amounts=a.readClosingAmounts(s.visible,()=>{throw Error('No debe leer ningún campo')},c.journal);
 assert.equal(JSON.stringify(amounts),JSON.stringify({materials:0,labour:0,transport:0,other:0}));
 d.costsComplete=true;d.costClosure={basis:c.basis,amounts};assert.equal(a.costs(d).complete,true);assert.equal(a.costs(d).margin,324);
});
test('Cierre · solo aparecen costes positivos autocompletados, y los ocultos computan cero',()=>{
 const a=app(),d=a.dataFor();
 d.materials=[{id:'m',name:'Cemento',materialUnit:'saco',unitPrice:10,calculated:3}];d.journal=[{kind:'Jornada',units:3,rate:15}];
 const c=a.costs(d),s=a.closeCostSelection(d,c);assert.deepEqual(Array.from(s.visible),['materials','labour']);
 assert.equal(s.defaults.materials,30);assert.equal(s.defaults.labour,45);assert.equal(s.defaults.other,0);
 assert.match(a.closeCostField('materials',c,s.defaults.materials),/name="materials"[^>]+value="30.00"/);
 assert.match(a.closeCostField('labour',c,s.defaults.labour),/name="labour"[^>]+value="45.00"/);
 const amounts=a.readClosingAmounts(s.visible,k=>s.defaults[k],c.journal);assert.equal(amounts.other,0);assert.equal(amounts.labour,45);
 assert.equal(a.readClosingAmounts(s.visible,k=>k==='labour'?44:30,c.journal),null);
 assert.equal(a.readClosingAmounts([...s.visible,'other'],k=>k==='other'?12:s.defaults[k],c.journal).other,12);
});
test('Cierre · al reabrir se conservan gastos definitivos introducidos manualmente',()=>{
 const a=app(),d=a.dataFor();const before=a.costs(d);d.costClosure={basis:before.basis,amounts:{materials:0,labour:0,transport:55,other:0}};
 let c=a.costs(d),s=a.closeCostSelection(d,c);assert.deepEqual(Array.from(s.visible),['transport']);assert.equal(s.defaults.transport,55);
 d.journal=[{kind:'Transporte',units:1,rate:60}];c=a.costs(d);s=a.closeCostSelection(d,c);assert.equal(s.defaults.transport,60);assert.equal(s.defaults.other,0);
});

test('Navegación por apartados: Ir a conserva la obra y Atrás conserva la procedencia; medición al presupuesto sin duplicar',async()=>{
 const a=app(true);a.target('A');a.target('B');a.element('#labourForm').elements={namedItem:()=>({value:''})};a.openSection('mano-obra','A');
 const root=a.element('#projectWorkspace');
 const change=root.events.change.find(fn=>fn.toString().includes('workSection'));
 assert.match(root.innerHTML,/id="workSection"/);
 change({target:{id:'workSection',value:'mediciones'}});
 assert.equal(a.routeState().activeWorkTab,'mediciones');assert.equal(a.routeState().selectedProjectId,'A');
 const d=a.dataFor('A');d.measurements.push({id:'m-nav',name:'Pared',unit:'m²',result:12});
 const click=async(action,id)=>root.events.click.find(fn=>fn.toString().includes('send-labour-direct'))({target:{closest:()=>({dataset:{action,id}})}});
 await click('import-measurement','m-nav');assert.equal(a.routeState().activeWorkTab,'presupuestos');assert.equal(a.routeState().selectedProjectId,'A');
 assert.equal(d.budget.length,1);assert.equal(d.budget[0].quantity,12);assert.equal(a.dataFor('B').budget.length,0);
 a.backToPrevious();assert.equal(a.routeState().activeWorkTab,'mediciones');
 await click('import-measurement','m-nav');assert.equal(d.budget.length,1);assert.equal(a.routeState().activeWorkTab,'presupuestos');
 change({target:{id:'workSection',value:'control'}});assert.equal(a.routeState().activeWorkTab,'control');assert.doesNotMatch(root.innerHTML,/Ver informe de obra|value="informes"|data-tab="informes"|data-ops="report"/);
 change({target:{id:'workSection',value:'mediciones'}});assert.equal(a.routeState().activeWorkTab,'mediciones');
 a.backToPrevious();assert.equal(a.routeState().activeWorkTab,'control');a.backToPrevious();assert.equal(a.routeState().activeWorkTab,'presupuestos');
});

test('v181 · Mediciones: una fila por partida, formulario plegado y acciones en la ficha',()=>{
 const a=app(true);a.target('A');a.openSection('mediciones','A');const d=a.dataFor('A');
 d.measurements=[{id:'uno',name:'Pladur',result:15.15,unit:'m²'},{id:'dos',name:'Tabique de pladur',result:8.96,unit:'m²'},{id:'tres',name:'Puerta 1',result:1,unit:'ud',elementId:'door',sourcePlan:'Plano'}];
 const html=a.renderMeasurements(),list=html.slice(html.indexOf('class="measurement-record-header"'));
 assert.match(html,/<details class="module-panel measurement-entry" ><summary><strong>Nueva medición/);
 assert.match(list,/Partida<\/span><span>Resultado/);
 assert.match(list,/<strong>Pladur<\/strong>(?:<small>Varios<\/small>)?<\/span><strong class="measurement-record-result">15,15 m²/);
 assert.match(list,/<strong>Tabique de pladur<\/strong>(?:<small>Varios<\/small>)?<\/span><strong class="measurement-record-result">8,96 m²/);
 assert.match(list,/measurement-record-result">1 ud/);
 assert.doesNotMatch(list,/<table|table-scroll|Guardar en proyecto|Más acciones/);
 assert.equal((list.match(/data-action="view-measurement"/g)||[]).length,3);
 a.openSection('mediciones','A',{measurementId:'uno'});const detail=a.renderMeasurements();
 assert.doesNotMatch(detail,/measurement-record-list|measurementForm/);
 for(const action of ['copy-measurement','edit-measurement','send-saved-measurement-materials','import-measurement','delete-measurement','measurement-labour'])assert.match(detail,new RegExp('data-action="'+action+'"'));
 a.backToPrevious();assert.match(a.renderMeasurements(),/measurement-record-list/);
 a.openSection('mediciones','A',{measurementId:'tres'});assert.doesNotMatch(a.renderMeasurements(),/send-saved-measurement-materials/);
});

test('v181 · Sin apartado duplicado de Informes; las rutas antiguas vuelven a Control de obra',()=>{
 const a=app(true);a.target('A');a.target('B');a.openSection('mediciones','A');const d=a.dataFor('A');
 d.measurements=[{id:'m',name:'Pared',result:15.15,unit:'m²'}];
 d.materials=[{name:'Material de prueba',calculated:12,materialUnit:'ud'}];
 d.budget=[{name:'Concepto de prueba',quantity:2,unitPrice:25}];d.budgetQuoteReady=false;
 const before=JSON.stringify(d),root=a.element('#projectWorkspace');
 a.openSection('informes','A');assert.equal(a.routeState().activeWorkTab,'control');assert.equal(a.routeState().selectedProjectId,'A');
 assert.match(root.innerHTML,/Resultado de obra/);
 assert.doesNotMatch(root.innerHTML,/data-tab="informes"|value="informes"|Ver informe de obra|data-ops="report"|printReport/);
 assert.equal(JSON.stringify(d),before);
 a.openSection('resumen','A');assert.doesNotMatch(root.innerHTML,/data-tab="informes"/);
 const html=fs.readFileSync('index.html','utf8');assert.doesNotMatch(html,/data-home-tab="informes"|data-view="informes"/);
 a.openSection('presupuestos','A');assert.match(root.innerHTML,/Presupuestos de esta obra/);assert.match(root.innerHTML,/Concepto de prueba/);
 a.history.pushState({lqddApp:true,routeVersion:2,view:'obra',workTab:'informes',projectId:'A',key:'old-report',depth:5});
 a.openSection('mediciones','B');a.history.back();
 assert.equal(a.routeState().activeWorkTab,'control');assert.equal(a.routeState().selectedProjectId,'A');assert.equal(a.history.state.workTab,'control');assert.equal(JSON.stringify(d),before);
});

test('v181 · Un solo control de navegación entre módulos, sin cabecera Atrás duplicada',()=>{
 const a=app(true);a.target('A');const root=a.element('#projectWorkspace');
 a.openSection('mediciones','A');
 assert.match(root.innerHTML,/id="workContext"/);assert.match(root.innerHTML,/id="workSection"/);
 assert.doesNotMatch(root.innerHTML,/work-section-heading|data-action="workspace-home"/);
 assert.match(root.innerHTML,/<details class="module-panel measurement-entry" open>/);
 a.openSection('control','A');assert.doesNotMatch(root.innerHTML,/work-section-heading|data-action="workspace-home"/);
 a.backToPrevious();assert.equal(a.routeState().activeWorkTab,'mediciones');
});

test('v182 · las partidas de medición reúnen materiales y mano de obra, también de versiones anteriores',()=>{
 const a=app(),d=a.dataFor();
 d.measurements=[{id:'b1',name:'Alicatado baño',result:20,unit:'m²'},{id:'b2',name:'Alicatado baño',result:10,unit:'m²'}];
 d.materials=[{id:'az',calculationGroupId:'g1',measurementId:'b1'},{id:'peg',calculationGroupId:'g1',measurementId:'b1'},{id:'mat2',measurementId:'b2'}];
 d.budget=[
  {id:'m1',measurementId:'b1',name:'Alicatado baño',quantity:20,unit:'m²',unitPrice:0},
  {id:'j1',type:'labor',name:'Colocación',measurementId:'b1',quantity:20,unit:'m²',unitPrice:25.5,costUnitPrice:12},
  {id:'v1',source:'labour',sourceId:'j1',name:'Colocación',quantity:20,unit:'m²',unitPrice:25.5},
  {id:'g1-1',source:'materials-calculation',sourceId:'g1',calculationGroupId:'g1',name:'Alicatado · Azulejo',quantity:20,unit:'m²',unitPrice:10},
  {id:'g1-2',source:'materials-calculation',sourceId:'g1',calculationGroupId:'g1',name:'Alicatado · Adhesivo',quantity:2,unit:'saco',unitPrice:15},
  {id:'j2',type:'labor',name:'Rejuntado',measurementId:'b1',quantity:20,unit:'m²',unitPrice:3},
  {id:'v2',source:'labour',sourceId:'j2',measurementId:'b1',name:'Rejuntado',quantity:20,unit:'m²',unitPrice:3},
  {id:'b2mat',materialId:'mat2',name:'Azulejo segundo baño',quantity:10,unit:'m²',unitPrice:10},
  {id:'j3',type:'labor',name:'Colocación',measurementId:'b2',quantity:10,unit:'m²',unitPrice:25},
  {id:'v3',source:'labour',sourceId:'j3',name:'Colocación',quantity:10,unit:'m²',unitPrice:25},
  {id:'j4',type:'labor',name:'Trabajo sin vincular',quantity:1,unit:'ud',unitPrice:50},
  {id:'v4',source:'labour',sourceId:'j4',name:'Trabajo sin vincular',quantity:1,unit:'ud',unitPrice:50},
  {id:'pendiente',type:'labor',name:'Solo calculado',measurementId:'b1',quantity:1,unit:'ud',unitPrice:999},
  {id:'transport',name:'Transporte',quantity:1,unit:'ud',unitPrice:20}
 ];
 d.budgetQuote={vatRate:21,uplift:10,discountRate:5};d.budgetQuoteReady=true;
 const before=JSON.stringify(d.budget),groups=a.budgetPartGroups(d,d.budget);
 assert.equal(groups.length,4);assert.deepEqual(Array.from(groups,g=>g.total),[800,350,50,20]);
 assert.deepEqual(Array.from(groups[0].items,x=>x.id),['m1','g1-1','g1-2','v1','v2']);
 assert.equal(groups[1].measurement.id,'b2');assert.equal(groups[2].measurement,undefined);
 const html=a.renderBudget(),cards=html.split('class="quote-cards">')[1].split('class="quote-table-wrap"')[0],table=html.split('class="quote-table">')[1].split('</table>')[0];
 for(const view of [cards,table]){
  assert.match(view,/Baño[\s\S]*Alicatado[\s\S]*Azulejo[\s\S]*Adhesivo[\s\S]*Mano de obra · Colocación[\s\S]*561,00 €[\s\S]*Mano de obra · Rejuntado[\s\S]*66,00 €[\s\S]*880,00 €/);
  assert.doesNotMatch(view,/Solo calculado|costUnitPrice|Coste de personal/);
 }
 assert.equal((cards.match(/class="quote-item(?: quote-item-grouped)?"/g)||[]).length,4);
 assert.match(html,/Sin medición vinculada/);assert.match(html,/Vincular medición/);assert.equal(JSON.stringify(d.budget),before);
 const expected=a.quoteAmounts(d.budgetQuote,d.budget);assert.equal(expected.subtotal,1342);assert.equal(a.budgetPartGroups(d,expected.entries).reduce((n,g)=>n+g.total,0),expected.subtotal);
 a.target('Destino');a.copyWork(d,'budget');a.copyWork(d,'budget');const dest=a.dataFor('Destino');
 assert.equal(dest.budget.filter(x=>x.type!=='labor').length,9);assert.equal(dest.budget.filter(x=>x.type==='labor').length,4);
 assert.equal(dest.measurements.length,2);assert.equal(a.budgetPartGroups(dest,dest.budget).reduce((n,g)=>n+g.total,0),1220);
});
test('v182 · no adivina vínculos por título ni por cálculos contradictorios; al editar la medición del trabajo cambia su partida',()=>{
 const a=app(),d=a.dataFor();d.measurements=[{id:'a',name:'Tabique',unit:'m²',result:10},{id:'b',name:'Tabique',unit:'m²',result:10}];
 d.materials=[{id:'x',calculationGroupId:'mixed',measurementId:'a'},{id:'y',calculationGroupId:'mixed',measurementId:'b'}];
 const mixed={id:'mix',calculationGroupId:'mixed',name:'Tabique · Placa',quantity:1,unitPrice:1};d.budget.push(mixed);
 assert.equal(a.budgetMeasurementId(d,mixed),null);
 const job=a.storeLabourJob(d,{name:'Tabique',category:'pladur',unit:'m²',quantity:10,unitPrice:20,measurementId:'a'},true);
 let groups=a.budgetPartGroups(d,d.budget);assert.equal(groups.length,2);assert.equal(groups[1].measurement.id,'a');
 a.storeLabourJob(d,{...job,editingId:job.id,measurementId:'b'},true);groups=a.budgetPartGroups(d,d.budget);assert.equal(groups.length,2);assert.equal(groups[1].measurement.id,'b');
 a.storeLabourJob(d,{...job,editingId:job.id,measurementId:null},true);groups=a.budgetPartGroups(d,d.budget);assert.equal(groups[1].measurement,undefined);assert.equal(d.budget.length,3);
});
test('v182 · vincular desde presupuesto y modificar precio de mano de obra conserva el cálculo original',async()=>{
 const a=app(true);a.target('Obra');const d=a.dataFor('Obra');
 d.measurements=[{id:'m',name:'Tabique de pladur',result:10,unit:'m²'}];
 const job=a.storeLabourJob(d,{name:'Colocación',category:'pladur',quantity:10,unit:'m²',unitPrice:20,costUnitPrice:8,measurementId:null},true),line=d.budget[1];
 const form=a.element('#labourForm'),fields={name:{value:job.name},category:{value:'pladur'},unit:{value:'m²'},quantity:{value:'10'},unitPrice:{value:'20'},costUnitPrice:{value:'8'},measurementId:{value:'m'}};
 form.elements={namedItem:k=>fields[k]};form.reportValidity=()=>true;a.openSection('presupuestos','Obra');
 const click=async(action,id)=>a.element('#projectWorkspace').events.click.find(fn=>fn.toString().includes('send-labour-direct'))({target:{closest:()=>({dataset:{action,id}})}});
 await click('link-budget-labour',job.id);assert.equal(a.routeState().currentView,'mano-obra');assert.match(a.renderLabourArea(),/value="Colocación"/);
 await click('send-labour-direct');assert.equal(d.budget.length,2);assert.equal(d.budget[1].id,line.id);assert.equal(d.budget[1].measurementId,'m');
 await click('go-labour-budget');const replies=['Colocación de pladur','10','22'];a.setPrompt(()=>replies.shift());await click('edit-budget',line.id);
 assert.equal(d.budget[0].unitPrice,22);assert.equal(d.budget[0].costUnitPrice,8);assert.equal(d.budget[1].unitPrice,22);assert.equal(a.budgetPartGroups(d,d.budget)[0].total,220);assert.equal(a.costPlan(d).planned.labour,80);
});

test('v183 · evita las vinculaciones de la captura y conserva los importes de los trabajos antiguos',()=>{
 const a=app(),d=a.dataFor();d.measurements=[{id:'p',name:'Pladur',result:15.151,unit:'m²'},{id:'p2',name:'Tabique de Pladur',result:8.96,unit:'m²'},{id:'a',name:'Alicatado - Cuarto de baño',result:20,unit:'m²'},{id:'wall',name:'Muro 1',result:21.56,unit:'m²'}];
 const job=a.storeLabourJob(d,{name:'Levantado de tabique de ladrillo',category:'tabique',measurementId:'p',quantity:15.151,unit:'m²',unitPrice:22.44},true);
 const job2=a.storeLabourJob(d,{name:'Colocación de azulejo / alicatado',category:'alicatado',measurementId:'p2',quantity:8.96,unit:'m²',unitPrice:25.5},true);
 const ok=a.storeLabourJob(d,{name:'Pladur',category:'pladur',measurementId:'p',quantity:15.151,unit:'m²',unitPrice:10.20},true);
 a.storeLabourJob(d,{name:'Muro 1',category:'tabique',measurementId:'wall',quantity:21.56,unit:'m²',unitPrice:22.44},true);
 d.materials=[{id:'placa',calculationGroupId:'g',measurementId:'p'}];d.budget.push({id:'s',calculationGroupId:'g',name:'Pladur · Placa hidrófuga',quantity:1,unitPrice:232.01});
 const before=JSON.stringify(d.budget);let gs=a.budgetPartGroups(d,d.budget);assert.equal(gs.filter(g=>g.issue).length,2);assert.equal(gs.find(g=>g.measurement?.id==='p').items.length,2);assert.equal(gs.find(g=>g.measurement?.id==='p').total,386.55);assert.equal(gs.find(g=>g.reviewJobId===job2.id).total,228.48);
 assert.equal(a.labourMeasurementState(d,'p').label,'⚠ Revisar vinculación');assert.equal(a.labourLinkIssue(ok,d.measurements[0]),null);
 d.budgetQuote={vatRate:21};d.budgetQuoteReady=true;const html=a.renderBudget();assert.match(html,/Revisar vinculación/);assert.match(html,/Placa hidrófuga/);assert.match(html,/Precio unitario/);assert.equal(JSON.stringify(d.budget),before);
 const beforeTotal=a.quoteAmounts(d.budgetQuote,d.budget).subtotal;
 a.storeLabourJob(d,{...job2,editingId:job2.id,measurementId:'a'},true);gs=a.budgetPartGroups(d,d.budget);assert.equal(gs.filter(g=>g.issue).length,1);assert.equal(gs.find(g=>g.measurement?.id==='a').total,228.48);assert.equal(a.quoteAmounts(d.budgetQuote,d.budget).subtotal,beforeTotal);
 assert.equal(a.labourCategory('Alicatado sobre tabique de pladur'),'alicatado');assert.equal(a.labourCategory('Pintura de muro de bloques'),'pintura');assert.equal(a.speechMeasurementMatch('Poner tabique de pladur',d.measurements).id,'p2');assert.equal(a.speechMeasurementMatch('tabique de pladur',[d.measurements[1],{...d.measurements[1],id:'otro'}]),null);
});
test('v183 · el envío exige confirmar un trabajo de tipo diferente y no conserva una aprobación para otro vínculo',async()=>{
 const a=app(true);a.target('Obra');const d=a.dataFor('Obra');d.measurements=[{id:'p',name:'Tabique de pladur',result:10,unit:'m²'},{id:'p2',name:'Pladur baño',result:10,unit:'m²'}];
 const form=a.element('#labourForm'),fields={name:{value:'Alicatado'},category:{value:'alicatado'},unit:{value:'m²'},quantity:{value:'10'},unitPrice:{value:'25'},costUnitPrice:{value:'0'},measurementId:{value:'p'}};form.elements={namedItem:k=>fields[k]};form.reportValidity=()=>true;a.openSection('mano-obra','Obra');
 const click=async(action,id)=>a.element('#projectWorkspace').events.click.find(fn=>fn.toString().includes('send-labour-direct'))({target:{closest:()=>({dataset:{action,id}})}});
 a.setConfirm(()=>false);await click('send-labour-direct');assert.equal(d.budget.length,0);
 a.setConfirm(()=>true);await click('send-labour-direct');assert.equal(d.budget.length,2);const job=d.budget[0];assert.ok(job.linkConfirmation);assert.equal(a.budgetPartGroups(d,d.budget)[0].measurement.id,'p');
 await click('edit-labour',job.id);fields.measurementId.value='p2';a.setConfirm(()=>false);await click('send-labour-direct');assert.equal(d.budget[0].measurementId,'p');
 fields.measurementId.value='p';fields.unitPrice.value='26';await click('send-labour-direct');assert.equal(d.budget[0].unitPrice,26);assert.equal(d.budget.length,2);assert.equal(a.budgetPartGroups(d,d.budget)[0].total,260);
});

test('v184 · sin proyecto no hay herramientas ni restos de borradores antiguos',()=>{
 const legacy='local-borradores',orphan='obra-borrada',draft='lqdd-draft:'+legacy+':measurement',creator='lqdd-plan-creator-v1:'+legacy,annotation='lqdd-plan-editor-v4:'+JSON.stringify([orphan,1,'plano.pdf',100])+'|Página 1 de 1';
 const a=app(true,{'lqdd-projects':'[]','lqdd-project-data-v1':JSON.stringify({[legacy]:{costClosing:{amount:690.46},budget:[{name:'Gasto viejo'}]},[orphan]:{measurements:[{}]}}),[draft]:'{}',[creator]:'[]',[annotation]:'{}','lqdd-plan-editor-v3:viejo':'{}','lqdd-user-profile-v1':'{"fullName":"Juan"}'});
 a.purgeOrphanedActiveData();assert.deepEqual(JSON.parse(a.storage.get('lqdd-project-data-v1:account:user-test')),{});
 for(const key of [draft,creator,annotation])assert.equal(a.storage.has(key),false);
 assert.equal(a.storage.get('lqdd-user-profile-v1'),'{"fullName":"Juan"}');
 assert.equal(a.dataFor(legacy),null);assert.equal(a.dataFor(orphan),null);
 for(const tab of ['resumen','planos','mediciones','materiales','presupuestos','control','mano-obra']){
  a.openSection(tab);assert.equal(a.routeState().currentView,'proyectos');assert.match(a.element('#projectWorkspace').innerHTML,/Crea tu primera obra/);
 }
 a.saveDraft(draft,{name:'residuo'});assert.equal(a.storage.has(draft),false);
 assert.equal(a.window.LQDDPlanCreatorProjectId(),null);
 const p=a.createProject('Nueva obra','Málaga');assert.ok(p.id);a.openSection('control',p.id);assert.equal(a.routeState().selectedProjectId,p.id);assert.equal(a.costs(a.dataFor()).costTotal,0);
});
test('v184 · eliminar definitivamente una obra mantiene las demás y bloquea rutas antiguas',async()=>{
 const a=app(true);a.target('A');a.target('B');a.openSection('mediciones','A');
 const da=a.dataFor('A'),db=a.dataFor('B');
 da.measurements.push({id:'m',name:'A'});da.materials.push({id:'mat'});da.budget.push({id:'b',quantity:1,unitPrice:690.46});da.journal=[{kind:'Materiales',units:1,rate:690.46}];
 db.measurements.push({id:'mB',name:'Otra obra'});db.budget.push({id:'bB',quantity:2,unitPrice:10});
 const keys=['lqdd-draft:A:measurement','lqdd-plan-creator-v1:A','lqdd-plan-creator-draft-v1:A','lqdd-plan-editor-v4:'+JSON.stringify(['A',1,'a.pdf',1])+'|Página 1 de 1'];
 for(const key of keys)a.storage.set(key,'{}');a.storage.set('lqdd-plan-creator-v1:B','[]');
 a.openSection('control','A');assert.equal(await a.permanentlyDeleteProject({id:'A'}),true);
 assert.equal(a.dataFor('A'),null);assert.equal(a.routeState().currentView,'proyectos');
 for(const key of keys)assert.equal(a.storage.has(key),false);
 assert.equal(a.storage.get('lqdd-plan-creator-v1:B'),'[]');assert.equal(a.dataFor('B').measurements.length,1);assert.equal(a.dataFor('B').budget.length,1);
 a.history.back();assert.equal(a.routeState().currentView,'proyectos');
 assert.ok(JSON.parse(a.storage.get('lqdd-project-tombstones-local-v1:account:user-test')).includes('A'));
 a.openSection('control','B');assert.equal(await a.permanentlyDeleteProject({id:'B'}),true);assert.deepEqual(JSON.parse(a.storage.get('lqdd-project-data-v1:account:user-test')),{});assert.equal(a.storage.has('lqdd-plan-creator-v1:B'),false);
 const p=a.createProject('Obra limpia','');a.openSection('control',p.id);assert.equal(a.costs(a.dataFor()).costTotal,0);
 assert.equal(a.dataFor().budget.length,0);
});
test('v184 · una obra eliminada en la nube o localmente no resucita al sincronizar',async()=>{
 const a=app(true,{'lqdd-projects':JSON.stringify([{id:'A',name:'A'},{id:'B',name:'B'}]),'lqdd-project-data-v1':JSON.stringify({A:{budget:[{name:'pasado'}]},B:{budget:[]}})});
 const sent=[],removed=[],tombstones=[{project_id:'A'}],remoteProjects=[{id:'A',name:'Eliminada'},{id:'B',name:'B'}],remoteData=[{project_id:'A',budget:[{name:'antigua'}]},{project_id:'B',budget:[{name:'vigente'}]},{project_id:'local-borradores',budget:[{name:'huérfano'}]}];
 a.setCloud({from(table){const state={result:[]};return {
  select(){state.result=table==='lqdd_project_tombstones'?tombstones:table==='lqdd_projects'?remoteProjects:remoteData;return this},
  eq(key,value){if(state.deleting)removed.push([table,key,value]);return this},order(){return this},
  delete(){state.deleting=true;return this},
  upsert(row){sent.push([table,row]);if(table==='lqdd_project_tombstones')tombstones.push({project_id:row.project_id});return Promise.resolve({error:null})},
  then(resolve,reject){return Promise.resolve({data:state.result,error:null}).then(resolve,reject)}
 } }});
 await a.syncCloudFromRemote();assert.equal(a.dataFor('A'),null);assert.equal(a.dataFor('local-borradores'),null);assert.equal(a.dataFor('B').budget[0].name,'vigente');
 await a.permanentlyDeleteProject({id:'B'});assert.ok(removed.some(([table,key,value])=>table==='lqdd_project_data'&&key==='project_id'&&value==='B'));
 await a.syncCloudFromRemote();assert.equal(a.dataFor('B'),null);assert.deepEqual(JSON.parse(a.storage.get('lqdd-project-data-v1:account:user-test')),{});
 assert.ok(!sent.some(([table,row])=>table!=='lqdd_project_tombstones'&&(row.id==='A'||row.id==='B'||row.project_id==='A'||row.project_id==='B')));
});

test('v185 · sin sesión no se puede crear ninguna obra ni abrir herramientas',()=>{
 const a=app(true,{'lqdd-projects':JSON.stringify([{id:'A',name:'Privada'}]),'lqdd-project-data-v1':JSON.stringify({A:{budget:[{name:'privado'}]}})},false);
 assert.equal(a.hasAccount(),false);assert.equal(a.createProject('Intrusa',''),null);assert.equal(a.dataFor('A'),null);
 for(const tab of ['resumen','planos','mediciones','materiales','presupuestos','control','mano-obra'])a.openSection(tab,'A');
 assert.equal(a.element('.app-shell').hidden,true);assert.equal(a.element('#authGate').hidden,false);
 assert.equal(a.importPlan([{name:'M',area:10}],'A').ok,false);
 assert.equal(a.storage.has('lqdd-projects:account:user-test'),true);
});
test('v185 · cerrar sesión y cambiar de cuenta no mezcla presupuestos ni borradores',()=>{
 const a=app(true),p=a.createProject('Obra privada de A','Málaga');
 a.openSection('control',p.id);a.dataFor().budget.push({name:'Privado',quantity:1,unitPrice:200});a.persistData();
 a.saveDraft('lqdd-draft:'+p.id+':measurement',{name:'Borrador A'});
 a.lockAccount();assert.equal(a.hasAccount(),false);assert.equal(a.dataFor(p.id),null);
 assert.equal(a.storage.has('lqdd-draft:'+p.id+':measurement'),true);
 assert.equal(a.element('#projectWorkspace').innerHTML,'');assert.equal(a.createProject('sin permiso',''),null);
 a.loadAccount({id:'B',email:'b@example.test'});assert.equal(a.dataFor(p.id),null);
 const b=a.createProject('Obra privada de B','');assert.ok(b);
 a.purgeOrphanedActiveData();assert.equal(a.storage.has('lqdd-draft:'+p.id+':measurement'),true);
 a.lockAccount();a.loadAccount({id:'user-test',email:'a@example.test'});
 assert.equal(a.dataFor(p.id).budget[0].name,'Privado');assert.equal(a.dataFor(b.id),null);
});
test('v185 · datos antiguos se vinculan únicamente cuando el servidor confirma la obra de esa cuenta',()=>{
 const a=app(true,{'lqdd-projects':JSON.stringify([{id:'A',name:'Coincidente'},{id:'B',name:'No identificada'}]),'lqdd-project-data-v1':JSON.stringify({A:{journal:[{name:'Coste A'}]},B:{budget:[{name:'Coste B'}]}})},true,true);
 a.migrateLegacyForAccount(['A']);
 assert.equal(a.dataFor('A').journal[0].name,'Coste A');assert.equal(a.dataFor('B'),null);
 const left=JSON.parse(a.storage.get('lqdd-projects'));assert.equal(left.length,1);assert.equal(left[0].id,'B');
 assert.equal(JSON.parse(a.storage.get('lqdd-project-data-v1')).B.budget[0].name,'Coste B');
});
test('v185 · Google usa OAuth y no finge una sesión de usuario si el proveedor no está activado',async()=>{
 const a=app(true,{},false);let options;
 a.setCloud({auth:{signInWithOAuth:async v=>{options=v;return {error:{message:'Unsupported provider: provider is not enabled'}}}}});
 await a.startGoogleLogin();assert.equal(options.provider,'google');assert.equal(options.options.redirectTo,'https://lqdd-hub.github.io/lqdd-obra-ai/');assert.equal(options.options.queryParams.prompt,'select_account');
 assert.equal(a.hasAccount(),false);assert.match(a.element('#authMessage').textContent,/Google aún no está activado/);
 assert.equal(a.element('#authGoogle').disabled,false);
});
test('v185 · se valida el usuario con el servidor y no se abre una sesión anónima o inválida',async()=>{
 const a=app(true,{},false);a.setCloud({auth:{getUser:async()=>({data:{user:{id:'A',is_anonymous:true}},error:null})}});
 assert.equal(await a.verifySession({user:{id:'A'}}),false);assert.equal(a.hasAccount(),false);assert.equal(a.element('.app-shell').hidden,true);
 a.setCloud({auth:{getUser:async()=>({data:{user:{id:'B'}},error:null})}});
 assert.equal(await a.verifySession({user:{id:'A'}}),false);assert.equal(a.hasAccount(),false);
});
test('v185 · espera la verificación real antes de habilitar una cuenta de Google',async()=>{
 const a=app(true,{},false);let finish;
 const client={auth:{getUser:()=>new Promise(resolve=>{finish=resolve})},from(){return {select(){return this},eq(){return this},order(){return this},then(resolve){return Promise.resolve({data:[],error:null}).then(resolve)}}}};
 a.setCloud(client);const verifying=a.verifySession({user:{id:'google-user'}});
 assert.equal(a.hasAccount(),false);assert.equal(a.createProject('Sin verificar',''),null);
 finish({data:{user:{id:'google-user',email:'google@example.test'}},error:null});
 assert.equal(await verifying,true);assert.equal(a.hasAccount(),true);assert.equal(a.element('.app-shell').hidden,false);assert.equal(a.element('#authGate').hidden,true);
 assert.ok(a.createProject('Obra nueva','Málaga'));
});
test('v185 · edición local pendiente no se pierde al volver a iniciar sesión con datos antiguos en nube',async()=>{
 const a=app(true),p=a.createProject('Obra pendiente','');a.dataFor(p.id).budget.push({name:'Nuevo',quantity:1,unitPrice:99});a.persistData();
 a.lockAccount();a.loadAccount({id:'user-test',email:'juan@example.test'});
 const rows={lqdd_projects:[{id:p.id,name:'Obra pendiente'}],lqdd_project_data:[{project_id:p.id,budget:[{name:'Antiguo'}],updated_at:'2026-12-22T12:00:00Z'}],lqdd_project_tombstones:[]},updates=[];
 a.setCloud({from(table){return {select(){return this},eq(){return this},order(){return this},upsert(row){updates.push(row);return Promise.resolve({error:null})},update(row){updates.push(row);return this},then(resolve){return Promise.resolve({data:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();assert.equal(a.dataFor(p.id).budget[0].name,'Nuevo');
 await a.syncCloudToRemote();assert.ok(updates.some(r=>r.project_id===p.id&&r.budget[0].name==='Nuevo'));
 assert.deepEqual(JSON.parse(a.storage.get('lqdd-project-dirty-v1:account:user-test')),[]);
});

test('v186 · sincroniza datos completos y planos guardados de una cuenta en otro dispositivo sin reescribir los proyectos limpios',async()=>{
 const stamp='2026-12-22T08:00:00Z',plan={id:'plano-1',name:'Planta',walls:[{id:'muro'}],openings:[]};
 const data={measurements:[{id:'m',name:'Tabique'}],materials:[{id:'mat'}],budget:[{id:'b'}],openings:[{id:'v'}],workspace_data:{journal:[{name:'Jornada'}],inventory:{x:{stock:2}},budgetQuote:{number:'P-1'},costClosure:{amount:50}},saved_plans:[plan],updated_at:stamp};
 const rows={lqdd_projects:[{id:'A',name:'A'}],lqdd_project_data:[{project_id:'A',...data}],lqdd_project_tombstones:[]};
 const writes=[];function client(){return {from(table){let update;return {select(){return this},eq(){return this},order(){return this},update(row){update=row;writes.push(row);return this},then(resolve){return Promise.resolve({data:update?[{updated_at:update.updated_at}]:rows[table],error:null}).then(resolve)}}}}}
 const a=app(true);a.setCloud(client());await a.syncCloudFromRemote();await a.syncCloudToRemote();
 assert.equal(writes.length,0);assert.equal(a.dataFor('A').journal[0].name,'Jornada');assert.equal(a.dataFor('A').openings[0].id,'v');assert.equal(a.dataFor('A').budgetQuote.number,'P-1');assert.deepEqual(JSON.parse(a.storage.get('lqdd-plan-creator-v1:A')),[plan]);
 a.dataFor('A').journal.push({name:'Segunda jornada'});a.persistData();
 a.storage.set('lqdd-plan-creator-v1:A',JSON.stringify([{...plan,name:'Plano actualizado'}]));a.window.LQDDPlanSavedInProject('A');
 await a.syncCloudToRemote();assert.equal(writes[0].workspace_data.journal.length,2);assert.equal(writes[0].saved_plans[0].name,'Plano actualizado');assert.equal(writes[0].openings[0].id,'v');
 const b=app(true);rows.lqdd_project_data=[writes[0]];b.setCloud(client());await b.syncCloudFromRemote();assert.equal(b.dataFor('A').journal.length,2);assert.equal(JSON.parse(b.storage.get('lqdd-plan-creator-v1:A'))[0].name,'Plano actualizado');
});
test('v186 · conflicto conserva la copia local pendiente y no modifica los metadatos de la obra',async()=>{
 const a=app(true);let updateCount=0;
 const rows={lqdd_projects:[{id:'A',name:'A'}],lqdd_project_data:[{project_id:'A',updated_at:'2026-12-22T08:00:00Z',workspace_data:{journal:[]},saved_plans:[]}],lqdd_project_tombstones:[]};
 a.setCloud({from(table){let updating=false;return {select(){return this},eq(){return this},order(){return this},update(){updating=true;updateCount++;return this},then(resolve){return Promise.resolve({data:updating?[]:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();a.dataFor('A').journal.push({name:'Trabajo sin conexión'});a.persistData();
 await a.syncCloudToRemote();assert.equal(updateCount,1);assert.equal(a.dataFor('A').journal[0].name,'Trabajo sin conexión');assert.ok(JSON.parse(a.storage.get('lqdd-project-dirty-v1:account:user-test')).includes('A'));assert.match(a.element('#cloudStatus').textContent,/otro dispositivo/);
});
test('v186 · migra los campos y planos antes solo locales sin perderlos',async()=>{
 const a=app(true,{'lqdd-projects':JSON.stringify([{id:'A',name:'A'}]),'lqdd-project-data-v1':JSON.stringify({A:{journal:[{name:'Local'}]}}),'lqdd-plan-creator-v1:A':'[{"id":"plano-local"}]'});
 const rows={lqdd_projects:[{id:'A',name:'A'}],lqdd_project_data:[{project_id:'A',updated_at:'2026-12-22T08:00:00Z',budget:[{name:'Nube'}],workspace_data:null,saved_plans:null}],lqdd_project_tombstones:[]};
 const writes=[];a.setCloud({from(table){let row;return {select(){return this},eq(){return this},order(){return this},update(v){row=v;writes.push(v);return this},then(resolve){return Promise.resolve({data:row?[{updated_at:row.updated_at}]:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();assert.equal(a.dataFor('A').journal[0].name,'Local');assert.equal(a.dataFor('A').budget[0].name,'Nube');await a.syncCloudToRemote();assert.equal(writes[0].workspace_data.journal[0].name,'Local');assert.equal(writes[0].saved_plans[0].id,'plano-local');
});
test('v186 · se puede conservar una copia ante un conflicto y recuperar la obra original',async()=>{
 const a=app(true);
 const rows={lqdd_projects:[{id:'A',name:'A'}],lqdd_project_data:[{project_id:'A',updated_at:'2026-12-22T08:00:00Z',workspace_data:{journal:[]},saved_plans:[]}],lqdd_project_tombstones:[]};
 a.setCloud({from(table){let updating=false;return {select(){return this},eq(){return this},order(){return this},update(){updating=true;return this},then(resolve){return Promise.resolve({data:updating?[]:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();a.dataFor('A').journal.push({name:'Copia pendiente'});a.persistData();
 await a.syncCloudToRemote();rows.lqdd_project_data[0].workspace_data.journal=[{name:'Versión más reciente de nube'}];rows.lqdd_project_data[0].updated_at='2026-12-22T08:10:00Z';
 await a.element('#cloudConflictCopy').events.click[0]();
 const localProjects=JSON.parse(a.storage.get('lqdd-projects:account:user-test'));const copy=localProjects.find(p=>p.name==='A (copia local)');
 assert.ok(copy);assert.equal(a.dataFor(copy.id).journal[0].name,'Copia pendiente');assert.equal(a.dataFor('A').journal[0].name,'Versión más reciente de nube');
});
test('v186 · una obra nueva se crea en nube una sola vez, incluidos datos y planos',async()=>{
 const a=app(true),rows={lqdd_projects:[],lqdd_project_data:[],lqdd_project_tombstones:[]};
 const writes=[];a.setCloud({from(table){return {select(){return this},eq(){return this},order(){return this},upsert(row){writes.push([table,row]);rows[table].push(row);return Promise.resolve({error:null})},insert(row){writes.push([table,row]);rows[table].push(row);return Promise.resolve({error:null})},then(resolve){return Promise.resolve({data:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();const p=a.createProject('Nueva obra','Málaga');a.dataFor(p.id).journal=[{name:'Trabajo'}];a.persistData();
 await a.syncCloudToRemote();assert.equal(writes.length,2);assert.equal(rows.lqdd_project_data[0].workspace_data.journal[0].name,'Trabajo');await a.syncCloudToRemote();assert.equal(writes.length,2);
});
test('v187 · los borradores de medición, materiales y editor se sincronizan y recuperan',async()=>{
 const a=app(true),stamp='2026-12-22T08:00:00Z';const rows={lqdd_projects:[{id:'A',name:'A'}],lqdd_project_data:[{project_id:'A',updated_at:stamp,workspace_data:{},saved_plans:[],draft_state:{measurement:{name:'Muro sin guardar'},materials:{value:12},plan:{id:'p',base:null,plan:{id:'p',walls:[]}}}}],lqdd_project_tombstones:[]};
 const writes=[];a.setCloud({from(table){let row;return{select(){return this},eq(){return this},order(){return this},update(v){row=v;writes.push(v);return this},then(resolve){return Promise.resolve({data:row?[{updated_at:row.updated_at}]:rows[table],error:null}).then(resolve)}}}});
 await a.syncCloudFromRemote();assert.equal(a.draftRecords('A').measurement.name,'Muro sin guardar');assert.equal(a.draftRecords('A').plan.plan.id,'p');
 a.saveDraft('lqdd-draft:A:measurement',{name:'Nuevo borrador'});await a.syncCloudToRemote();assert.equal(writes[0].draft_state.measurement.name,'Nuevo borrador');assert.equal(writes[0].draft_state.materials.value,12);
});
test('v187 · versión histórica se recupera con planos y borradores sin sustituir el original',()=>{
 const a=app(true,{'lqdd-projects':JSON.stringify([{id:'A',name:'A'}])});
 a.dataFor('A').budget.push({name:'Actual'});
 const snapshot={measurements:[],materials:[],budget:[{name:'Anterior'}],openings:[],workspace_data:{journal:[]},saved_plans:[{id:'p'}],draft_state:{measurement:{name:'Borrador'}}};
 const copy=a.recoverVersion('A',{data:a.cloudVersionData(snapshot),plans:snapshot.saved_plans,drafts:snapshot.draft_state,cloud:true});
 assert.ok(copy.id!=='A');assert.equal(a.dataFor('A').budget[0].name,'Actual');assert.equal(a.dataFor(copy.id).budget[0].name,'Anterior');assert.equal(JSON.parse(a.storage.get('lqdd-plan-creator-v1:'+copy.id))[0].id,'p');assert.equal(a.draftRecords(copy.id).measurement.name,'Borrador');
});
test('v187 · contraseñas nuevas largas, sin afectar a los inicios de sesión existentes',()=>{
 const a=app();assert.equal(a.strongNewPassword('123456789012'),false);assert.equal(a.strongNewPassword('aaaaaa'),false);assert.equal(a.strongNewPassword('Mi frase larga de prueba'),true);assert.equal(a.strongNewPassword('ñ'.repeat(40)),false);a.updateAuthForm('login');assert.equal(a.element('#authPassword').minLength,1);a.updateAuthForm('signup');assert.equal(a.element('#authPassword').minLength,12);
});

test('v188 · se muestran las ocho estancias con sus superficies sin inventar cotas, y la lista queda abierta',()=>{
 const a=app(),roomAreas=[['Cocina',9.07],['Salón-Comedor',20.06],['Dormitorio 1',13.24],['Dormitorio 2',8.64],['Distribuidor',5.12],['Baño 1',3.22],['Baño 2',3.44],['Terraza',4.79]].map(([name,area])=>({name,area,source:'PDF'}));
 a.renderPlanAnalysis('plan.pdf',{visualVersion:2,roomAreas,extracted:'Superficie útil de terraza: 4.00 m²',pagesRead:1,visual:{},usedOcr:false});
 const html=a.element('#planAnalysis').innerHTML;
 assert.match(html,/id="planRooms" open/);assert.match(html,/8 de 8 estancias/);assert.match(html,/62,79 m²/);assert.match(html,/4,79 m²/);
 for(const row of roomAreas){assert.ok(html.includes(row.name));assert.ok(html.includes('value="'+row.area+'"'))}
 assert.ok(html.includes('name="roomLength_0" value=""'));assert.ok(html.includes('name="roomWidth_0" value=""'));
});

test('Techo de Pladur: superficie horizontal, perímetro, modulación, barras y suspensiones',()=>{
 const {materialsUI:c}=app();
 const s={...c.initial(),job:'ceiling',mode:'size',length:'5',height:'4',waste:0,ceilingDrop:20};
 const b=c.compute(s),find=(re)=>b.items.find(x=>re.test(x.name));
 assert.equal(b.area,20);assert.equal(b.work,20);
 assert.match(b.note,/Perímetro 18 m/);assert.match(b.note,/11 líneas de T-45 \(55 m\), 66 cuelgues/);
 assert.equal(find(/^Placa/).calculated,7);
 assert.equal(find(/^Perfil T-45/).calculated,22);
 assert.equal(find(/^Clip perimetral/).calculated,8);
 assert.equal(find(/^Horquilla/).calculated,66);
 assert.equal(find(/^Empalme/).calculated,11);
 assert.equal(find(/^Varilla/).calculated,22);
 assert.equal(find(/^Anclaje de suspensión/).calculated,66);
 assert.equal(find(/^Fijación de perfil/).calculated,36);
 assert.equal(find(/^Lana mineral/).calculated,2);
 assert.ok(b.items.every(x=>Number.isFinite(x.calculated)&&x.calculated>0&&x.referencePrice>0));
 const direct=c.compute({...s,mode:'direct',area:'20',height:''});
 assert.deepEqual(JSON.parse(JSON.stringify(direct.items)),JSON.parse(JSON.stringify(b.items)));
 const decimal=c.compute({...s,length:'4,5',height:'3,2'});
 assert.equal(decimal.area,14.4);
 const waste=c.compute({...s,waste:10});assert.equal(waste.items[0].calculated,8);
 assert.equal(waste.items.find(x=>x.name.startsWith('Horquilla')).calculated,73);
 assert.equal(c.compute({...s,ceilingDrop:50}).items.find(x=>x.name.startsWith('Varilla')).calculated,66);
 assert.ok(!c.compute({...s,ceilingInsulate:false}).items.some(x=>x.name.startsWith('Lana')));
 assert.notEqual(c.compute({...s,ceilingDirection:'width'}).items.find(x=>x.name.startsWith('Perfil')).calculated,22);
 for(const invalid of [{length:''},{height:'0'},{ceilingDrop:'100'},{mode:'direct',area:'20',length:''}])assert.throws(()=>c.compute({...s,...invalid}),/length|height|ceilingDrop/);
});

test('Techo de Pladur: medición, edición de precios, guardado y presupuesto sin duplicación',()=>{
 const a=app(),d=a.dataFor(),m={id:'ceil-1',unit:'m²',name:'Techo de Pladur',result:20,length:5,width:4,quantity:1};
 d.measurements.push(m);a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load(m.id);
 const s=root.mc.snapshot().s;assert.equal(s.job,'ceiling');assert.equal(s.mode,'saved');assert.equal(s.length,5);
 assert.match(a.element('#mcForm').innerHTML,/Descuelgue \(cm\)/);assert.match(a.element('#mcPreview').innerHTML,/20 m² netos/);
 const input=(i,v)=>root.events.input.forEach(fn=>fn({target:{dataset:{price:String(i)},value:v}}));
 input(0,'9,50');
 const click=mc=>root.events.click[0]({target:{closest:()=>({dataset:{mc}})}});
 click('saveBudget');click('saveBudget');
 assert.equal(d.materials[0].unitPrice,9.5);assert.equal(d.materials[0].workArea,20);assert.equal(d.materials[0].system,'ceiling');
 assert.equal(d.budget.length,d.materials.length);assert.ok(d.budget.every(x=>x.measurementId===m.id));
 assert.ok(d.materials.some(x=>x.name.startsWith('Horquilla')));
 assert.ok(Math.abs(d.budget.reduce((n,x)=>n+x.quantity*x.unitPrice,0)-d.materials.reduce((n,x)=>n+x.calculated*x.unitPrice,0))<1e-8);
});

test('Lana mineral: coste por paquete completo, superficie neta, merma y precio editable',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const roof={...c.initial(),job:'ceiling',mode:'size',length:5,height:4,waste:5,ceilingInsulate:true};
 const get=s=>c.quote(s,d,c.compute(s)).items.find(x=>x.insulationPackArea);
 const r=get(roof);assert.equal(r.insulationArea,20);assert.equal(r.insulationPackArea,16.2);assert.equal(r.calculated,2);assert.equal(r.unitPrice,20.08);assert.equal(r.calculated*r.unitPrice,40.16);assert.equal(r.checkedPriceDate,'23/12/2026');assert.equal(r.priceLink,'');
 const wall={...c.initial(),job:'drywall',mode:'size',length:4,height:3,waste:5,sides:2,insulate:true,profile:48};
 const w=get(wall);assert.equal(w.insulationArea,12);assert.equal(w.calculated,1);assert.equal(w.unitPrice,38.56);
 const w70=get({...wall,profile:70});assert.equal(w70.calculated,2);assert.equal(w70.unitPrice,44.63);
 const override=get({...roof,prices:{[r.priceKey]:'21,50'}});assert.equal(override.unitPrice,'21,50');
 assert.equal(get({...roof,ceilingInsulate:false}),undefined);assert.equal(get({...wall,insulate:false}),undefined);
});

test('El logo del menú usa la imagen original embebida de 192×192, sin depender de una descarga de imagen adicional',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const match=html.match(/<img src="data:image\/png;base64,([A-Za-z0-9+/=]+)" alt="LQDD Obra AI" class="brand-mark"/);
 assert.ok(match);
 const img=Buffer.from(match[1],'base64');
 assert.equal(img.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(img.readUInt32BE(16),192);assert.equal(img.readUInt32BE(20),192);
 assert.equal(require('node:crypto').createHash('sha256').update(img).digest('hex'),'a0d75a42980bac2fd88ca5e624a30f3a58fcf8b54cc60f00fca20be3fede685a');
});

test('Cerámica de catálogo: cajas completas y precio por caja, sin mezclar m² y unidades',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const s={...c.initial(),job:'tileFloor',tileProduct:'25073697',mode:'size',length:5,height:5,waste:5,tileSpacing:'none'};
 const r=c.quote(s,d,c.compute(s)),tile=r.items[0];
 assert.equal(r.area,25);assert.equal(tile.calculated,19);assert.equal(tile.materialUnit,'ud');assert.equal(tile.unitPrice,11.25);
 assert.equal(tile.calculated*tile.unitPrice,213.75);assert.match(tile.packInfo,/27,36 m²/);
 assert.equal(c.quote({...s,prices:{[tile.priceKey]:'12,50'}},d,c.compute(s)).items[0].unitPrice,'12,50');
 const w={...s,job:'tileWall',tileProduct:'25106481',length:8,height:2.5,open:2,waste:10,tileSpacing:'cross3'};
 const wall=c.quote(w,d,c.compute(w));
 assert.equal(wall.area,18);assert.equal(wall.items[0].calculated,13);
 assert.equal(wall.items[0].unitPrice,15.4);assert.match(wall.items[0].packInfo,/21,06 m²/);
 assert.equal(wall.items.find(x=>x.ref===10482626).calculated,1);
 assert.ok(wall.items.every(x=>Number(x.unitPrice)>0));
});

test('Formato propio: área neta, merma única, cajas enteras, rejuntado y consumos editables',()=>{
 const c=app().materialsUI,s={...c.initial(),job:'tileWall',mode:'size',length:'4,5',height:'3,2',open:'1,4',waste:5,texture:'30x60',pack:9,tileSpacing:'cross2',tileDouble:true};
 const r=c.compute(s);
 assert.equal(r.area,13);assert.equal(r.items[0].materialUnit,'m²');assert.equal(r.items[0].calculated,14.58);
 assert.match(r.items[0].packInfo,/9 cajas de 9/);
 assert.equal(r.items.find(x=>x.name.startsWith('Adhesivo')).calculated,4);
 assert.equal(r.items.find(x=>x.name.startsWith('Rejuntado')).calculated,1);
 assert.ok(Math.abs(r.items.find(x=>x.name.startsWith('Rejuntado')).quantity*5-1.664)<1e-8);
 assert.equal(c.compute({...s,tileGroutMode:'manual',grout:1}).items.find(x=>x.name.startsWith('Rejuntado')).calculated,3);
 assert.throws(()=>c.compute({...s,pack:'2,5'}),/pack/);
});

test('Solería: remates separados, encolado, nivelación sin duplicar crucetas y cuñas reutilizables',()=>{
 const c=app().materialsUI,s={...c.initial(),job:'tileFloor',mode:'size',length:5,height:5,waste:5,texture:'60x60',tileSpacing:'level2',tileWedges:true,tileWorkArea:6,tilePliers:true,tileDouble:true,tileSkirtingLength:10,tileTrimLength:5,tileSealLength:12};
 const r=c.compute(s),items=r.items;
 const item=prefix=>items.find(x=>x.name.startsWith(prefix));
 assert.equal(r.area,25);assert.equal(item('Rodapié').calculated,5);assert.match(item('Rodapié').packInfo,/12 m lineales de compra/);
 assert.equal(item('Adhesivo').calculated,7);
 assert.equal(item('Calzos').calculated,1);assert.equal(item('Cuñas').calculated,1);assert.equal(item('Alicate').calculated,1);
 assert.ok(!item('Crucetas'));assert.equal(item('Cantonera').calculated,3);assert.equal(item('Sellador').calculated,2);
 assert.ok(!c.compute({...s,tileWedges:false,tilePliers:false}).items.some(x=>/^(Cuñas|Alicate)/.test(x.name)));
 assert.ok(!c.compute({...s,job:'tileWall'}).items.some(x=>x.name.startsWith('Rodapié')));
 assert.throws(()=>c.compute({...s,tileWorkArea:26}),/tileWorkArea/);
});

test('Solería desde mediciones: guarda accesorios y precios y envía el coste una sola vez al presupuesto',()=>{
 const a=app(),d=a.dataFor(),c=a.materialsUI;
 a.openSection('mediciones');
 a.saveMeasurementToProject(d,{...a.readMeasurementDraft({...draft,name:'Solería salón',length:5,width:4,doorCount:0}),name:'Solería salón'});
 const m=d.measurements[0];assert.equal(m.result,20);
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load(m.id);
 const state=root.mc.snapshot();
 root.mc.restore({...state,s:{...state.s,tileProduct:'25073697',tileSpacing:'level3',tileWedges:false,tileSkirtingLength:12}});
 assert.match(a.element('#mcForm').innerHTML,/Crucetas o calzos de nivelación/);
 assert.match(a.element('#mcPreview').innerHTML,/20 m² netos/);
 assert.match(a.element('#mcPreview').innerHTML,/caja 1,44 m²/);
 const click=mc=>root.events.click[0]({target:{closest:()=>({dataset:{mc}})}});
 click('saveBudget');click('saveBudget');
 assert.equal(d.materials[0].calculated,15);
 assert.ok(d.materials.some(x=>x.name.startsWith('Rodapié')));
 assert.equal(d.budget.length,d.materials.length);
 assert.ok(d.budget.every(x=>x.measurementId===m.id));
 assert.ok(Math.abs(d.budget.reduce((n,x)=>n+x.quantity*x.unitPrice,0)-d.materials.reduce((n,x)=>n+x.calculated*x.unitPrice,0))<1e-8);
});

test('Los cálculos de cerámica anteriores mantienen el consumo manual y no añaden accesorios al reabrirse',()=>{
 const a=app(),c=a.materialsUI;
 a.openSection('materiales');const root=a.element('#mc');
 const s={...c.initial(),job:'tileWall',area:10,grout:.8,texture:'30x60'};
 delete s.tileSpacing;delete s.tileGroutMode;
 root.mc.restore({s,tab:'calc'});
 const restored=root.mc.snapshot().s;
 assert.equal(restored.tileSpacing,'none');assert.equal(restored.tileGroutMode,'manual');
 assert.equal(restored.grout,.8);assert.ok(!c.compute(restored).items.some(x=>x.name.startsWith('Crucetas')));
});

test('Catálogo completo de cerámica: 83 referencias únicas, 30 de pared, 53 de suelo y todas las familias',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),catalog=Object.entries(c.tileCatalog);
 assert.equal(catalog.length,83);
 assert.equal(catalog.filter(([,p])=>p.job==='tileWall').length,30);
 assert.equal(catalog.filter(([,p])=>p.job==='tileFloor').length,53);
 assert.deepEqual([...new Set(catalog.map(([,p])=>p.family))].sort(),['blanca','gres','gresExt','porcel','porcelExt','roja']);
 assert.ok(catalog.every(([,p])=>p.name.includes('cm')));
 for(const [id,p] of catalog){
  assert.ok(p.pack>=1&&Number.isInteger(p.pack)&&p.coverage>0&&p.price>0);
  assert.ok(Math.abs(p.pack*p.w*p.h/10000-p.coverage)/p.coverage<.035);
  const s={...c.initial(),job:p.job,area:55,waste:5,tileProduct:id};
  const r=c.quote(s,d,c.compute(s));const tile=r.items[0];
  const expected=Math.ceil(57.75/p.coverage-1e-9);
  assert.equal(tile.calculated,expected,id);
  assert.equal(tile.tileBoxArea,p.coverage,id);
  assert.equal(tile.unitPrice,p.price,id);
  assert.equal(tile.checkedPrice,p.price,id);assert.equal(tile.priceLink,'',id);
  assert.ok(tile.calculated*p.coverage>=57.75-1e-8,id);
  assert.ok((tile.calculated-1)*p.coverage<57.75,id);
  assert.ok(r.items.every(x=>Number(x.unitPrice)>0&&x.calculated>0),id);
 }
});

test('Catálogo filtrable por tamaño, tipo, referencia y acabado; no mezcla alicatado y solería',()=>{
 const c=app().materialsUI,s={...c.initial(),job:'tileFloor'};
 assert.equal(c.matchingTiles(s).length,53);
 const q=(...others)=>c.matchingTiles(Object.assign({},s,...others));
 assert.equal(q({tileFamilyFilter:'porcelExt'}).length,12);
 assert.equal(q({tileFamilyFilter:'gres'}).length,5);
 assert.equal(q({tileQuery:'25073697'}).length,0);
 assert.ok(q({tileQuery:'60 × 60 gris'}).some(([id])=>id==='25073697'));
 assert.ok(q({tileQuery:'mármol'}).length>3);
 const wood=q({tileFinishFilter:'madera',tileQuery:'roble'});
 assert.ok(wood.length>1&&wood.every(([,p])=>p.tags.includes('madera')));
 assert.ok(q({tileFamilyFilter:'porcel',tileFormatFilter:'60x120'}).length>=8);
 assert.equal(q({tileQuery:'material inexistente'}).length,0);
 assert.equal(c.matchingTiles({...s,job:'tileWall',tileFamilyFilter:'roja'}).length,15);
 assert.ok(c.matchingTiles({...s,job:'tileWall',tileQuery:'porcelánico'}).length>0);
 const filtered={...s,tileProduct:'25073697',tileQuery:'material inexistente'};
 assert.equal(c.tileChoiceOptions(filtered).length,2);
 assert.equal(c.tileChoiceOptions(filtered)[1][0],'25073697'); // searching does not change calculation
});

test('Solería de 55 m²: cobertura real del fabricante, precio por caja y m² correctos',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const s={...c.initial(),job:'tileFloor',area:55,waste:5,tileProduct:'25106952',tileSpacing:'none'};
 const t=c.quote(s,d,c.compute(s)).items[0];
 assert.equal(t.tileBoxArea,1.118);
 assert.equal(t.calculated,52);assert.equal(Math.round(t.calculated*t.unitPrice*100)/100,505.44);
 assert.match(t.packInfo,/58,136 m²/);
 assert.match(t.name,/1,118 m²/);
 assert.match(t.packInfo,/aprox/);
 const overridden=c.quote({...s,prices:{[t.priceKey]:'10,50'}},d,c.compute(s)).items[0];
 assert.equal(overridden.unitPrice,'10,50'); assert.equal(overridden.calculated,t.calculated);
});

test('Cerámica propia: nombre, tamaño personalizado, cobertura real por caja y precios sin perder formato',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const s={...c.initial(),job:'tileFloor',area:55,waste:5,texture:'custom',tw:'23',th:'120',pack:4,tileManualName:'Mi gres',tileManualCoverage:'1,118'};
 const t=c.quote(s,d,c.compute(s)).items[0];
 assert.match(t.name,/Mi gres 23×120 cm/); assert.equal(t.materialUnit,'m²');
 assert.equal(t.calculated,58.136);assert.match(t.packInfo,/52 cajas de 4/);
 assert.equal(c.quote({...s,prices:{[t.priceKey]:'9,25'}},d,c.compute(s)).items[0].unitPrice,'9,25');
 assert.throws(()=>c.compute({...s,pack:''}),/tileManualCoverage/);
});

test('Buscar, elegir y presupuestar una referencia del catálogo desde los 55 m² guardados',()=>{
 const a=app(),d=a.dataFor(),c=a.materialsUI;
 a.openSection('mediciones');
 a.saveMeasurementToProject(d,{...a.readMeasurementDraft({...draft,name:'Solería',length:11,width:5,doorCount:0}),name:'Solería'});
 const m=d.measurements[0];assert.equal(m.result,55);
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load(m.id);
 assert.match(a.element('#mcForm').innerHTML,/53 opciones/);
 assert.match(a.element('#mcForm').innerHTML,/Buscar cerámica/);
 const change=(name,value)=>a.element('#mcForm').events.change[0]({target:{name,value,tagName:'SELECT'}});
 const input=(name,value)=>root.events.input.forEach(fn=>fn({target:{name,value,tagName:'INPUT',dataset:{}}}));
 change('texture','60x60');
 input('tileQuery','gris');
 assert.match(a.element('select[name="tileProduct"]').innerHTML,/25073697/);
 assert.doesNotMatch(a.element('select[name="tileProduct"]').innerHTML,/25106481/);
 change('tileProduct','25073697');
 assert.match(a.element('#mcPreview').innerHTML,/55 m² netos/);
 assert.match(a.element('#mcPreview').innerHTML,/41 cajas/);
 assert.match(a.element('#mcPreview').innerHTML,/€ \/ caja/);
 const price=(v)=>root.events.input.forEach(fn=>fn({target:{dataset:{price:'0'},value:v}}));
 price('12,50');
 assert.match(a.element('[data-tile-rate="0"]').textContent,/8,68/);
 input('tileQuery','algo que no existe'); // price and calculation remain selected
 assert.equal(root.mc.snapshot().s.tileProduct,'25073697');
 const click=(mc,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 click('saveBudget','');click('saveBudget','');
 assert.equal(d.materials[0].calculated,41);assert.equal(d.materials[0].unitPrice,12.5);
 assert.equal(d.budget[0].unit,'caja');assert.equal(d.budget[0].quantity,41);assert.equal(d.budget[0].unitPrice,12.5);
 assert.equal(d.budget.length,d.materials.length);
 assert.ok(d.budget.every(x=>x.measurementId===m.id));
 assert.ok(Math.abs(d.budget.reduce((n,x)=>n+x.quantity*x.unitPrice,0)-d.materials.reduce((n,x)=>n+x.calculated*x.unitPrice,0))<1e-8);
});

test('Calzos de 2 y 3 mm y cuñas independientes: la cuña nunca se compra por defecto',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'tileFloor',area:55,texture:'60x60',waste:5};
 assert.equal(s.tileWedges,false);
 const bill=options=>c.quote({...s,...options},d,c.compute({...s,...options})).items;
 const two=bill({tileSpacing:'level2'}),three=bill({tileSpacing:'level3'});
 assert.ok(two.some(x=>x.ref===10922814));assert.ok(!two.some(x=>x.ref===10922821||x.ref===25100809));
 assert.ok(three.some(x=>x.ref===10922821));assert.ok(!three.some(x=>x.ref===10922814||x.ref===25100809));
 const wedges=bill({tileSpacing:'none',tileWedges:true,tileWorkArea:5});
 assert.equal(wedges.find(x=>x.ref===25100809).calculated,1);assert.equal(wedges.find(x=>x.ref===25100809).unitPrice,17.36);
 assert.ok(!wedges.some(x=>x.name.startsWith('Calzos')));
 const combined=bill({tileSpacing:'level3',tileWedges:true,tileWorkArea:5});
 assert.equal(combined.find(x=>x.ref===25100809).calculated,1);
 assert.ok(combined.some(x=>x.ref===10922821));
 assert.equal(bill({tileSpacing:'level3',tileWedges:false,tileWorkArea:5}).some(x=>x.ref===25100809),false);
 a.openSection('materiales');const root=a.element('#mc');root.mc.restore({tab:'calc',s:{...s,tileSpacing:'level2'}});
 const form=a.element('#mcForm').innerHTML;
 assert.match(form,/Calzos de nivelación 2 mm/);assert.match(form,/Calzos de nivelación 3 mm/);
 assert.match(form,/Cuñas \(opcional\)/);assert.doesNotMatch(form,/calzos y cuñas/);
 assert.doesNotMatch(form,/name="tileWedges" checked/);
 root.mc.restore({tab:'calc',s:{...s,tileSpacing:'none'}});
 assert.match(a.element('#mcForm').innerHTML,/name="tileWedges"/);
});

test('Migración: cantidades de cuñas guardadas se conservan; no reaparecen en cálculos sin nivelación',()=>{
 const a=app(),c=a.materialsUI;
 a.openSection('materiales');const root=a.element('#mc');
 const prior={...c.initial(),job:'tileFloor',area:10,tileSpacing:'cross2',tileWedges:true};
 delete prior.tileWedgeChoiceVersion;
 root.mc.restore({s:prior,tab:'calc'});
 assert.equal(root.mc.snapshot().s.tileWedges,false);
 root.mc.restore({s:{...prior,tileSpacing:'level2'},tab:'calc'});
 assert.equal(root.mc.snapshot().s.tileWedges,true);
 assert.ok(c.compute(root.mc.snapshot().s).items.some(x=>x.ref===25100809));
 root.mc.restore({s:{...prior,tileSpacing:'none',tileWedgeChoiceVersion:1},tab:'calc'});
 assert.equal(root.mc.snapshot().s.tileWedges,true);
});

function restorationClient(user, getUser, getSession){
 return {
  auth:{getUser, getSession:getSession|| (async()=>({data:{session:user?{user}:null},error:null})),
   onAuthStateChange(callback){this.emit=callback;this.subscriptions=(this.subscriptions||0)+1}},
  from(){return {select(){return this},eq(){return this},order(){return this},then(resolve){return Promise.resolve({data:[],error:null}).then(resolve)}}}
 };
}
test('v194 · el arranque oculta el formulario desde el HTML y mantiene los datos privados',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/<section id="authRestore" class="auth-gate" aria-label="Recuperación de sesión">/);
 assert.match(html,/<section id="authGate"[^>]+hidden inert>/);
 assert.match(html,/<div class="app-shell" hidden inert>/);
});
test('v194 · recupera una sesión guardada sin mostrar el formulario ni duplicar la verificación',async()=>{
 const a=app(true,{},false),user={id:'google-user',email:'google@example.test'};
 let finish,started,reads=0;const start=new Promise(resolve=>started=resolve);
 const client=restorationClient(user,()=>{reads++;started();return new Promise(resolve=>finish=resolve)});
 // Exercise the actual SDK initialization options, not a bypass of the account check.
 let options;a.window.supabase={createClient(_url,_key,value){options=value;return client}};
 const restoring=a.initCloud();
 assert.equal(a.element('#authRestore').hidden,false);assert.equal(a.element('#authGate').hidden,true);
 await start;assert.equal(options.auth.persistSession,true);assert.equal(options.auth.autoRefreshToken,true);assert.equal(options.auth.detectSessionInUrl,true);
 assert.equal(a.hasAccount(),false);assert.equal(a.createProject('No verificada',''),null);assert.equal(a.element('#authGate').hidden,true);
 const simultaneous=a.verifySession({user});assert.equal(reads,1);
 finish({data:{user},error:null});
 assert.equal(await restoring,true);assert.equal(await simultaneous,true);
 assert.equal(a.element('.app-shell').hidden,false);assert.equal(a.element('#authRestore').hidden,true);assert.equal(a.element('#authGate').hidden,true);
 await a.initCloud();assert.equal(reads,1);assert.equal(client.auth.subscriptions,1);
});
test('v194 · sin sesión se muestra el formulario habilitado, no una pantalla de espera',async()=>{
 const a=app(true,{},false);const client=restorationClient(null,()=>{throw Error('No debe verificar')});a.setCloud(client);
 await a.initCloud();assert.equal(a.element('#authRestore').hidden,true);assert.equal(a.element('#authGate').hidden,false);assert.equal(a.element('#authGoogle').disabled,false);assert.equal(a.hasAccount(),false);
});
test('v194 · una mala conexión conserva el flujo de sesión y permite reintentar sin credenciales',async()=>{
 const a=app(true,{},false),user={id:'user-test',email:'juan@example.test'};let offline=true;
 const client=restorationClient(user,async()=>offline?{data:{user:null},error:{name:'AuthRetryableFetchError',status:503}}:{data:{user},error:null});
 a.setCloud(client);
 assert.equal(await a.initCloud(),false);assert.equal(a.hasAccount(),false);assert.equal(a.element('#authGate').hidden,true);assert.equal(a.element('#authRetry').hidden,false);
 offline=false;assert.equal(await a.initCloud(),true);assert.equal(a.hasAccount(),true);assert.equal(client.auth.subscriptions,1);assert.equal(a.element('#authRetry').events.click.length,1);assert.equal(a.element('#authRestore').hidden,true);
});
test('v194 · un fallo temporal al leer la sesión no solicita de nuevo el acceso',async()=>{
 const a=app(true,{},false),user={id:'user-test'};let offline=true;
 const client=restorationClient(user,async()=>({data:{user}}),async()=>offline?{data:{session:null},error:{status:503}}:{data:{session:{user}}});
 a.setCloud(client);await a.initCloud();assert.equal(a.element('#authGate').hidden,true);assert.equal(a.element('#authRetry').hidden,false);
 offline=false;assert.equal(await a.initCloud(),true);assert.equal(a.hasAccount(),true);
});
test('v194 · una sesión rechazada o cerrada no puede recuperar datos privados',async()=>{
 const a=app(true,{},false),user={id:'user-test'};
 a.setCloud(restorationClient(user,async()=>({data:{user:null},error:{status:401,code:'session_not_found'}})));
 await a.initCloud();assert.equal(a.hasAccount(),false);assert.equal(a.element('#authGate').hidden,false);assert.equal(a.element('#authRestore').hidden,true);
 const b=app(true,{},false);let finish,started;const start=new Promise(resolve=>started=resolve);
 const client=restorationClient(user,()=>{started();return new Promise(resolve=>finish=resolve)});b.setCloud(client);
 const restoring=b.initCloud();await start;client.auth.emit('SIGNED_OUT',null);
 finish({data:{user},error:null});assert.equal(await restoring,false);assert.equal(b.hasAccount(),false);assert.equal(b.element('.app-shell').hidden,true);assert.equal(b.element('#authGate').hidden,false);
});
test('v194 · una recuperación de contraseña no abre la obra desde una comprobación anterior',async()=>{
 const a=app(true,{},false),user={id:'user-test'};let finish,started;const start=new Promise(resolve=>started=resolve);
 const client=restorationClient(user,()=>{started();return new Promise(resolve=>finish=resolve)});a.setCloud(client);
 const restoring=a.initCloud();await start;client.auth.emit('PASSWORD_RECOVERY',{user});
 finish({data:{user},error:null});assert.equal(await restoring,false);assert.equal(a.hasAccount(),false);assert.equal(a.element('#authTitle').textContent,'Crea una nueva contraseña');assert.equal(a.element('#authGate').hidden,false);
});

test('v195 · caso real de 55 m²: 0,20 × 1,20 m equivale exactamente a 20 × 120 cm',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const s={...c.initial(),job:'tileFloor',area:55,waste:5,texture:'custom',tileDimensionUnit:'m',tw:'0,20',th:'1,20',tileSpacing:'cross2',tileJointDepth:2,glue:'C2TES1',glueRate:6};
 const result=c.quote(s,d,c.compute(s));
 const tile=result.items[0],cross=result.items.find(x=>x.ref===10482612),grout=result.items.find(x=>x.ref===25118307);
 assert.match(tile.name,/20×120 cm/);assert.match(tile.packInfo,/241 piezas/);assert.equal(tile.calculated,57.84);assert.equal(cross.calculated,2);assert.equal(cross.unitPrice,1.74);assert.match(cross.packInfo,/482 separadores/);assert.equal(grout.calculated,1);
 const cm=c.compute({...s,tileDimensionUnit:'cm',tw:'20',th:'120'});
 const preset=c.compute({...s,texture:'20x120'});
 assert.deepEqual(result.items.map(x=>[x.name,x.calculated]),cm.items.map(x=>[x.name,x.calculated]));
 assert.deepEqual(result.items.map(x=>[x.name,x.calculated]),preset.items.map(x=>[x.name,x.calculated]));
 assert.throws(()=>c.compute({...s,tileDimensionUnit:'cm'}),/tileDimensions/);
 assert.throws(()=>c.compute({...s,tw:0}),/tileDimensions/);
});
test('v195 · en móvil, el borrador antiguo incorrecto no genera partidas; permite corregir la unidad sin reescribir números',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();a.openSection('materiales');
 const root=a.element('#mc'),form=a.element('#mcForm'),preview=a.element('#mcPreview');root.isConnected=true;
 const state={...c.initial(),job:'tileFloor',area:55,texture:'custom',tw:'0,20',th:'1,20',tileSpacing:'cross2'};
 delete state.tileDimensionUnit;
 root.mc.restore({s:state,tab:'calc'});
 assert.match(preview.innerHTML,/tamaño de la baldosa no es válido/);
 assert.doesNotMatch(preview.innerHTML,/241 piezas|mcSave/);
 assert.match(form.innerHTML,/Estas medidas son metros: corregir unidad/);
 root.events.click[0]({target:{closest:()=>({dataset:{mc:'saveBudget'}})}});assert.equal(d.budget.length,0);
 root.events.click[0]({target:{closest:()=>({dataset:{mc:'tileUseMetres'}})}});
 assert.equal(root.mc.snapshot().s.tileDimensionUnit,'m');assert.equal(root.mc.snapshot().s.tw,'0,20');assert.equal(root.mc.snapshot().s.th,'1,20');
 assert.match(preview.innerHTML,/241 piezas/);assert.match(preview.innerHTML,/2 bolsas/);assert.match(preview.innerHTML,/€ \/ bolsa/);
 const change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 change('tileDimensionUnit','cm');assert.equal(root.mc.snapshot().s.tw,'20');assert.equal(root.mc.snapshot().s.th,'120');
 assert.match(preview.innerHTML,/241 piezas/);
 change('texture','20x120');change('texture','custom');
 assert.equal(root.mc.snapshot().s.tileDimensionUnit,'m');assert.match(form.innerHTML,/Ancho \(m\)/);assert.match(form.innerHTML,/20 × 120 cm/);
});
test('v195 · un cálculo erróneo de una versión anterior requiere revisión, incluidas sus líneas vinculadas',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const bad={id:'bad',calculationGroupId:'g',mcConfig:{...c.initial(),job:'tileFloor',area:55,texture:'custom',tw:0.2,th:1.2},calculated:57.75},cross={id:'cross',calculationGroupId:'g',calculated:16042};
 d.materials.push(bad,cross);d.budget.push({id:'b',materialId:cross.id,calculationGroupId:'g'});
 assert.equal(a.materialNeedsReview(d,bad),true);assert.equal(a.materialNeedsReview(d,cross),true);assert.equal(a.budgetNeedsReview(d),true);
 bad.mcConfig.tileDimensionUnit='m';
 assert.equal(a.materialNeedsReview(d,bad),false);assert.equal(a.materialNeedsReview(d,cross),false);
});

test('v198 · las repeticiones dictadas llegan completas a la medición, los materiales y el presupuesto',()=>{
 const a=app(),d=a.dataFor(),p=a.parseMeasurementSpeech('Alicatado de cocina 2 x 2,5 x4');
 const result=a.readMeasurementDraft({...draft,name:'Alicatado de cocina',length:p.length,width:p.width,height:p.height,quantity:p.quantity,unit:p.unit,doorCount:0});
 assert.equal(result.result,20);assert.equal(result.quantity,4);assert.equal(result.valid,true);
 a.saveMeasurementToProject(d,result,false);
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load(result.id);
 assert.equal(root.mc.snapshot().s.area,20);assert.match(a.element('#mcPreview').innerHTML,/Elige el formato/);
 a.element('#mcForm').events.change[0]({target:{name:'texture',value:'30x60',tagName:'SELECT'}});
 assert.match(a.element('#mcPreview').innerHTML,/20 m² netos/);
 root.events.click[0]({target:{closest:()=>({dataset:{mc:'saveBudget'}})}});
 assert.ok(d.budget.length>0);assert.ok(d.materials.every(x=>x.workArea===20));
 const batch=a.parseBatch('Alicatado de cocina 2 x 2,5 x4; Suelo de terraza 3 x 2 x 2');
 assert.deepEqual(Array.from(batch,m=>m.result),[20,12]);
 assert.deepEqual(Array.from(batch,m=>m.quantity),[4,2]);
});

test('v198 · alicatado de todas las familias, incluso porcelánico; cajas y precios orientativos editables',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'tileWall',area:20,waste:5};
 assert.equal(c.matchingTiles(s).length,83);
 assert.equal(new Set(c.matchingTiles(s).map(([,p])=>p.family)).size,6);
 for(const [id,p] of c.matchingTiles(s)){
  const r=c.quote({...s,tileProduct:id},d,c.compute({...s,tileProduct:id}));
  assert.equal(r.items[0].calculated,Math.ceil(21/p.coverage-1e-9));
  assert.equal(r.items[0].unitPrice,p.price);assert.equal(r.items[0].priceLink,'');
  assert.ok(r.items.every(x=>Number(x.unitPrice)>0));
 }
 const options=c.tileChoiceOptions(s).map(([,label])=>label).join(' ');
 assert.match(options,/Porcelánico/);assert.match(options,/Gres/);assert.doesNotMatch(options,/Evian|Obramat|25073697/);
 const own={...s,tileManualFamily:'porcel',texture:'60x120'};
 assert.match(c.compute(own).items[0].name,/Porcelánico interior/);
});

test('v198 · no proveedores ni enlaces comerciales y conserva precios con clave anterior',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'tileWall',area:20,tileProduct:'25073697',tileSpacing:'level2',tileWedges:true};
 const r=c.quote(s,d,c.compute(s));
 const oldKey=JSON.stringify(['Tienda antigua',r.items[0].priceKey]);
 d.materialPriceDefaults={[oldKey]:7.25};
 assert.equal(c.quote(s,d,c.compute(s)).items[0].unitPrice,7.25);
 assert.equal(c.quote({...s,prices:{[r.items[0].priceKey]:'0'}},d,c.compute(s)).items[0].unitPrice,'0');
 assert.doesNotMatch(c.genericMaterialName('Evian gris porcelánico · 60×60 cm'),/Evian/);
 assert.doesNotMatch(c.genericMaterialName('Lana mineral de roca Sonorock Eco · 60 mm'),/Sonorock/);
 const m={id:'wall-neutral',unit:'m²',name:'Alicatado',result:20,length:5,width:4,quantity:1};
 d.measurements.push(m);a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load(m.id);
 const html=a.element('#mcForm').innerHTML+a.element('#mcPreview').innerHTML;
 assert.match(html,/Porcelánico/);
 assert.doesNotMatch(html,/Obramat|Proveedor|newSupplier|providerAdd|Evian|https:\/\//i);
});

test('v198 · todas las familias principales con precios iniciales y cantidades positivas',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 for(const job of ['brick','block','drywall','ceiling','tileWall','tileFloor','render','gypsum','concrete']){
  const s={...c.initial(),job,mode:'size',length:5,height:2.5};
  if(job==='block')c.setPiece(s,10568285);
  const items=c.quote(s,d,c.compute(s)).items;
  assert.ok(items.every(x=>Number(x.unitPrice)>0&&x.calculated>0),job);
 }
 for(const s of [{...c.initial(),job:'block',area:20,Format:'block30'},{...c.initial(),job:'block',area:20,Format:'custom',PieceL:42,PieceH:20,PieceT:15},{...c.initial(),job:'concrete',area:20,concreteType:'site'}]){
  assert.ok(c.quote(s,d,c.compute(s)).items.every(x=>Number(x.unitPrice)>0&&x.calculated>0));
 }
});

test('v198 · el tipo y formato se eligen una sola vez y calculan aunque no exista una caja de catálogo',()=>{
 const a=app(),d=a.dataFor(),c=a.materialsUI;
 d.measurements.push({id:'wall-format',unit:'m²',name:'Alicatado',result:20,length:5,width:4,quantity:1});
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load('wall-format');
 const form=a.element('#mcForm'),change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 change('tileManualFamily','porcel');change('texture','60x120');change('tileFinishFilter','decorativo');
 const html=form.innerHTML;
 assert.equal((html.match(/name="texture"/g)||[]).length,1);
 assert.equal((html.match(/name="tileManualFamily"/g)||[]).length,1);
 assert.doesNotMatch(html,/name="tileFamilyFilter"|name="tileFormatFilter"/);
 assert.match(a.element('#mcTileCount').textContent,/0 de 83/);
 const s=root.mc.snapshot().s;
 assert.equal(s.tileManualFamily,'porcel');assert.equal(s.texture,'60x120');assert.equal(s.tileProduct,'manual');
 const t=c.quote(s,d,c.compute(s)).items[0];assert.match(t.name,/Porcelánico interior 60×120 cm/);assert.equal(t.calculated,21.6);assert.ok(t.unitPrice>0);
 const click=(mc,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 click('tileClear','');assert.equal(root.mc.snapshot().s.texture,'60x120');
 const compatible=c.matchingTiles({...s,tileFamilyFilter:'porcel',tileFormatFilter:'60x120',tileFinishFilter:''})[0];
 change('tileProduct',compatible[0]);assert.equal(root.mc.snapshot().s.texture,'60x120');assert.equal(root.mc.snapshot().s.tileManualFamily,'porcel');
 assert.match(a.element('#mcPreview').innerHTML,/€ \/ caja/);
 change('texture','30x60');assert.equal(root.mc.snapshot().s.tileProduct,'manual');assert.equal(root.mc.snapshot().s.texture,'30x60');
});

test('v198 · al recuperar una cerámica de catálogo anterior se muestra su formato y tipo una sola vez',()=>{
 const a=app(),c=a.materialsUI;a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;
 root.mc.restore({tab:'calc',s:{...c.initial(),job:'tileFloor',area:55,tileProduct:'25073697',texture:'30x60',tileManualFamily:''}});
 const s=root.mc.snapshot().s;assert.equal(s.texture,'60x60');assert.equal(s.tileManualFamily,'porcel');
 assert.equal(s.tileProduct,'25073697');assert.match(a.element('#mcPreview').innerHTML,/41 cajas/);
 assert.equal((a.element('#mcForm').innerHTML.match(/name="texture"/g)||[]).length,1);
});

test('v198 · otra medición de solería inicia un cálculo independiente sin reutilizar formato, dimensiones ni envases',()=>{
 const a=app(),d=a.dataFor(),c=a.materialsUI;
 d.measurements.push({id:'s1',name:'Solería salón',unit:'m²',length:11,width:5,result:55,quantity:1},
  {id:'s2',name:'Solería dormitorio',unit:'m²',length:4,width:3,result:12,quantity:1},
  {id:'s3',name:'Solería cocina',unit:'m²',length:3,width:2,result:6,quantity:1});
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load('s1');
 const form=a.element('#mcForm'),change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 const input=(name,value)=>root.events.input.forEach(fn=>fn({target:{name,value,tagName:'INPUT',dataset:{}}}));
 const click=(mc,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 change('tileManualFamily','porcel');change('texture','custom');input('tw','0,20');input('th','1,20');input('pack','5');input('tileManualName','Porcelánico propio');
 // Al entrar directamente al formato personalizado se conservan centímetros, no se confunden con metros.
 change('tileDimensionUnit','m');input('tw','0,20');input('th','1,20');
 assert.match(a.element('#mcPreview').innerHTML,/55 m² netos/);click('save','');
 const first=d.materials[0],saved=JSON.stringify(d.materials);assert.equal(first.measurementId,'s1');assert.equal(first.mcConfig.texture,'custom');
 root.mc.load('s2');let state=root.mc.snapshot();
 assert.equal(state.editing,'');assert.equal(state.submitted,'');assert.equal(state.s.measurement,'s2');assert.equal(state.s.area,12);assert.equal(state.s.length,4);assert.equal(state.s.height,3);
 assert.equal(state.s.texture,'');assert.equal(state.s.tw,'');assert.equal(state.s.th,'');assert.equal(state.s.pack,'');assert.equal(state.s.tileManualFamily,'');assert.equal(state.s.tileManualName,'');assert.match(a.element('#mcPreview').innerHTML,/Elige el formato/);
 change('tileManualFamily','gres');change('texture','60x60');assert.match(a.element('#mcPreview').innerHTML,/12 m² netos/);
 change('measurement','s3');state=root.mc.snapshot();
 assert.equal(state.s.area,6);assert.equal(state.s.length,3);assert.equal(state.s.height,2);assert.equal(state.s.texture,'');assert.equal(state.s.tileManualFamily,'');
 assert.equal(JSON.stringify(d.materials),saved);
 click('edit',first.calculationGroupId);state=root.mc.snapshot();assert.equal(state.s.measurement,'s1');assert.equal(state.s.texture,'custom');assert.equal(state.s.pack,'5');assert.equal(state.s.tileManualFamily,'porcel');
 assert.match(a.element('#mcPreview').innerHTML,/55 m² netos/);
});

test('v199 · Control de obra paga una jornada, no sus horas, y conserva los costes históricos',async()=>{
 const a=app(true);a.target('Obra diaria');a.openSection('control','Obra diaria');
 const d=a.dataFor('Obra diaria'),root=a.element('#projectWorkspace');
 d.budget=[{id:'job',type:'labor',name:'Solería',quantity:55,unit:'m²',unitPrice:25,costBasis:'day',costDays:2,costDailyRate:120},{id:'sale',source:'labour',sourceId:'job',quantity:55,unit:'m²',unitPrice:25}];
 const html=a.renderControl(d);assert.match(html,/Horas trabajadas/);assert.match(html,/Descripción del trabajo realizado/);assert.match(html,/Coste diario del equipo/);assert.doesNotMatch(html,/m² ejecutados|Objetivo del equipo|Coste por hora|m²\/día/);
 const submit=root.events.submit.find(fn=>fn.toString().includes("f.id!=='opsEntry'"));
 const change=root.events.change.find(fn=>fn.toString().includes("f?.id!=='opsEntry'"));
 const fields=Object.fromEntries(['hours','description','rate','concept'].map(k=>[k,{parentElement:{},value:''}]));
 change({target:{form:{id:'opsEntry',elements:{namedItem:k=>fields[k],concept:fields.concept}},name:'kind',value:'Jornada',dataset:{}}});
 assert.equal(fields.hours.disabled,false);assert.equal(fields.description.disabled,false);assert.equal(a.element('#opsRate').textContent,'Coste por jornada (€)');
 const button={disabled:false},form={id:'opsEntry',kind:'Jornada',date:'2026-12-23',concept:'Ana',hours:'8',rate:'120',description:'Preparación y colocación de solería',memo:'',isConnected:true,querySelector:()=>button};
 const save=()=>submit({target:form,preventDefault(){}});
 await save();assert.equal(d.journal.length,1);assert.equal(d.journal[0].units,1);assert.equal(d.journal[0].hours,8);assert.equal(d.journal[0].rate,120);assert.equal(d.journal[0].description,form.description);assert.equal(a.costs(d).journal.labour,120);assert.equal(a.costs(d).forecast.labour,240);
 const id=d.journal[0].id;form.concept=' ana ';form.hours='6';form.description='Remates y limpieza';await save();assert.equal(d.journal.length,1);assert.equal(d.journal[0].id,id);assert.equal(d.journal[0].hours,6);assert.equal(a.costs(d).journal.labour,120);
 form.date='2026-12-24';form.description='';await save();assert.equal(d.journal.length,1);form.description='Rejuntado';form.rate='110';await save();assert.equal(d.journal.length,2);assert.equal(a.costs(d).journal.labour,230);
 d.journal.push({id:'historic',kind:'Jornada',date:'2026-12-20',name:'Ana',units:8,area:15,rate:15,memo:'Registro antiguo'});
 assert.equal(a.costs(d).journal.labour,350);assert.equal(a.costs(d).forecast.labour,350);assert.equal(a.costs(d).margin,1025);
 const final=a.renderControl(d);assert.match(final,/Remates y limpieza/);assert.match(final,/Rejuntado/);assert.match(final,/Registro antiguo/);assert.match(final,/Pago por día/);assert.doesNotMatch(final,/m² ejecutados|m²\/día/);
});
test('v199 · Previsión de personal por días independiente de los metros de venta y del presupuesto al cliente',async()=>{
 const a=app(true);a.target('A');a.openSection('control','A');const d=a.dataFor('A');
 const fields={name:'Solado',category:'solado',quantity:'55',unit:'m²',unitPrice:'25',costDays:'3',costDailyRate:'150',measurementId:''};
 const f={reportValidity:()=>true,elements:{namedItem:k=>({value:fields[k]})}};
 const draft=a.readLabourForm(f,d);assert.equal(draft.costBasis,'day');assert.equal(draft.costDays,3);assert.equal(draft.costDailyRate,150);
 const saved=a.storeLabourJob(d,draft,true);assert.equal(a.costPlan(d).planned.labour,450);assert.equal(a.costs(d).q.base,1375);
 const quoteStamp=a.stamp(d);assert.equal(d.budget[1].costDailyRate,undefined);assert.equal(d.budget[1].costDays,undefined);
 const days={value:'4',reportValidity:()=>true},rate={value:'125',reportValidity:()=>true};
 const panel={querySelector:s=>s==='[data-ops-days]'?days:rate},b={dataset:{ops:'save-labour-plan',opsLabourCost:saved.id},closest:()=>panel};
 const click=a.element('#projectWorkspace').events.click.find(fn=>fn.toString().includes("op==='save-labour-plan'"));await click({target:{closest:()=>b}});
 assert.equal(a.costPlan(d).planned.labour,500);assert.equal(a.stamp(d),quoteStamp);assert.equal(a.costs(d).q.base,1375);
 d.budget[0].quantity=75;assert.equal(a.costPlan(d).planned.labour,500);
 fields.costDays='0';assert.equal(a.readLabourForm(f,d),null);fields.costDailyRate='0';assert.equal(a.readLabourForm(f,d).costDailyRate,0);
 fields.costDays='-1';assert.equal(a.readLabourForm(f,d),null);
 const legacy={type:'labor',id:'legacy',quantity:20,unit:'m²',unitPrice:25,costUnitPrice:10};d.budget.push(legacy);assert.equal(a.costPlan(d).planned.labour,700);assert.match(a.renderControl(d),/Previsión anterior: 200/);
 const html=a.renderLabourArea();assert.match(html,/name="costDays"/);assert.match(html,/name="costDailyRate"/);assert.doesNotMatch(html,/Coste de personal contratado por unidad|Unidades por jornada/);
});

test('v200 · enfoscado: preparado, cemento y arena, sacos, sacas y granel sin duplicar la merma',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'render',area:5};
 let r=c.quote(s,d,c.compute(s));assert.equal(r.items[0].name,'Mortero de enfoscado · 25 kg');assert.equal(r.items[0].calculated,6);assert.equal(r.items[0].unitPrice,4.8);
 for(const type of ['hydro','fine','lime']){r=c.compute({...s,renderType:type});assert.equal(r.items.length,1);assert.ok(r.items[0].referencePrice>0);}
 const mix={...s,renderType:'site'};
 r=c.compute(mix);assert.equal(r.items.length,2);assert.match(r.items[0].name,/Cemento gris/);assert.match(r.items[1].name,/Arena fina 0–2 mm/);assert.equal(r.items[0].calculated,2);assert.equal(r.items[1].calculated,6);
 r=c.compute({...mix,renderSandFormat:'big'});assert.equal(r.items[1].calculated,1);assert.equal(r.items[1].materialUnit,'saca');
 r=c.compute({...mix,renderSandFormat:'bulk'});assert.equal(r.items[1].calculated,.09);assert.equal(r.items[1].materialUnit,'m³');
 r=c.compute({...mix,renderCementType:'white',renderSandGrade:'coarse',renderMix:'1:3'});assert.match(r.items[0].name,/Cemento blanco/);assert.match(r.items[1].name,/Arena 0–4 mm/);
 assert.throws(()=>c.compute({...mix,renderMix:'1:0'}),/renderMix/);assert.throws(()=>c.compute({...mix,renderSandDensity:0}),/renderSandDensity/);
 const html=c.fields(mix,d);assert.match(html,/Preparar en obra · cemento y arena/);assert.match(html,/Sacas de 1.000 kg/);assert.match(html,/A granel/);assert.match(html,/Dosificación cemento : arena/);assert.doesNotMatch(html,/Proveedor|Obramat/i);
});
test('v200 · hormigón: planta, seco, áridos separados y mezcla; formatos de compra por separado',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'concrete',area:5};
 let r=c.compute(s);assert.equal(r.items.length,1);assert.equal(r.items[0].calculated,.53);assert.equal(r.items[0].name,'Hormigón preparado');
 r=c.compute({...s,concreteType:'dry'});assert.equal(r.items.length,1);assert.match(r.items[0].name,/Hormigón seco predosificado/);assert.equal(r.items[0].calculated,47);
 const site={...s,concreteType:'site',concreteSandFormat:'small',concreteGravelFormat:'small'};
 r=c.compute(site);assert.equal(r.items.length,3);assert.equal(r.items[0].calculated,7);assert.equal(r.items[1].calculated,17);assert.equal(r.items[2].calculated,26);
 assert.match(r.items[1].name,/Arena 0–4 mm/);assert.match(r.items[2].name,/Grava 6–12 mm/);
 r=c.compute({...site,concreteSandFormat:'big',concreteGravelFormat:'bulk',concreteGravelGrade:'medium'});assert.equal(r.items[1].calculated,1);assert.equal(r.items[1].materialUnit,'saca');assert.equal(r.items[2].calculated,.42);assert.match(r.items[2].name,/Grava 12–20 mm/);
 r=c.compute({...s,concreteType:'mixed',concreteMixedFormat:'small'});assert.equal(r.items.length,2);assert.equal(r.items[1].calculated,44);assert.match(r.items[1].name,/Mezcla de arena y grava/);
 assert.throws(()=>c.compute({...site,concreteGravelDensity:'0'}),/concreteGravelDensity/);assert.throws(()=>c.compute({...site,concreteType:'inventado'}),/concreteType/);
 const html=c.fields(site,d);assert.match(html,/Hormigón seco · sacos preparados/);assert.match(html,/Mezcla en obra · cemento, arena y grava/);assert.match(html,/Compra de arena/);assert.match(html,/Compra de grava/);assert.match(html,/No acredita resistencia/);
});
test('v200 · yesos: normal, retardado, fino, aligerado, proyectado y acabado independiente',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s={...c.initial(),job:'gypsum',area:10};
 for(const [type,part] of [['normal','Yeso normal'],['retarded','Yeso retardado'],['fine','Yeso fino'],['light','Yeso manual aligerado'],['projected','Yeso de proyección']]){const r=c.compute({...s,gypsumType:type});assert.equal(r.items.length,1);assert.ok(r.items[0].name.includes(part));assert.ok(r.items[0].referencePrice>0);}
 let r=c.compute({...s,gypsumFinish:true});assert.equal(r.items.length,2);assert.equal(r.items[0].calculated,6);assert.equal(r.items[1].calculated,2);assert.match(r.items[1].name,/Yeso fino de enlucido/);
 r=c.compute({...s,gypsumType:'fine',gypsumDepth:.2,gypsumRate:10,gypsumFinish:true});assert.equal(r.items.length,1);assert.equal(r.items[0].calculated,2);
 const html=c.fields({...s,gypsumFinish:true},d);assert.match(html,/Yeso retardado \/ controlado/);assert.match(html,/Yeso normal \/ rápido/);assert.match(html,/Yeso fino de enlucido/);assert.match(html,/Peso del saco de yeso fino/);
});
test('v200 · reabrir cálculos anteriores de yeso, enfoscado y hormigón conserva referencias, cantidades y precios',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const legacyGypsum=c.restoreMaterialConfig({job:'gypsum',area:5,gypsumDepth:1,gypsumRate:8.5});
 let r=c.quote(legacyGypsum,d,c.compute(legacyGypsum));assert.equal(r.items[0].name,'Yeso · 17 kg');assert.equal(r.items[0].ref,10975314);assert.equal(r.items[0].calculated,3);assert.equal(r.items[0].unitPrice,1.41);
 const legacyConcrete=c.restoreMaterialConfig({job:'concrete',area:5,depth:10,concreteType:'site',cement:300,sand:.5,gravel:.8});
 r=c.compute(legacyConcrete);assert.equal(r.items[1].name,'Arena a granel (estimación propia)');assert.equal(r.items[2].name,'Grava a granel');assert.equal(r.items[2].referencePrice,25);
 const legacyRender=c.restoreMaterialConfig({job:'render',area:5,renderDepth:1.5,renderRate:18});r=c.compute(legacyRender);assert.equal(r.items[0].name,'Mortero de enfoscado · 25 kg');assert.equal(r.items[0].calculated,6);
});
test('v200 · elegir, editar precio, guardar, enviar al presupuesto y abrir otra medición de mezcla',()=>{
 const a=app(),d=a.dataFor();d.measurements.push({id:'r1',name:'Enfoscado salón',unit:'m²',result:5,length:2,width:2.5},{id:'r2',name:'Enfoscado cocina',unit:'m²',result:15,length:6,width:2.5});
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;root.mc.load('r1');
 const form=a.element('#mcForm'),change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 const click=(mc,key)=>root.events.click.find(fn=>fn.toString().includes("const {mc:a,key:k}"))({target:{closest:()=>({dataset:{mc,key}})}});
 change('renderType','site');change('renderSandFormat','small');
 assert.match(form.innerHTML,/name="renderSandFormat"/);assert.match(a.element('#mcPreview').innerHTML,/Cemento gris/);assert.match(a.element('#mcPreview').innerHTML,/Arena fina 0–2 mm/);
 const input=root.events.input.find(fn=>fn.toString().includes('field.dataset.price'));
 input({target:{dataset:{price:'1'},value:'1,75'}});
 click('saveBudget');assert.equal(d.materials.length,2);assert.equal(d.budget.length,2);assert.equal(d.materials[1].unitPrice,1.75);assert.equal(d.budget[1].unitPrice,1.75);assert.equal(d.materials[0].measurementId,'r1');
 const key=d.materials[0].calculationGroupId;
 a.openSection('materiales');root.isConnected=true;click('edit',key);let state=root.mc.snapshot().s;assert.equal(state.renderType,'site');assert.equal(state.renderSandFormat,'small');
 root.mc.load('r2');state=root.mc.snapshot().s;assert.equal(state.measurement,'r2');assert.equal(state.renderType,'standard');assert.equal(root.mc.snapshot().editing,'');assert.equal(d.materials.length,2);
});

test('v201 · Conceptos de gastos unificados, categorías y precios del ejemplo real',async()=>{
 const a=app(true);a.target('Obra');a.openSection('control','Obra');const d=a.dataFor('Obra'),root=a.element('#projectWorkspace');
 d.materials=[{id:'mat',name:'Material de obra',calculated:1,materialUnit:'ud',unitPrice:816.02}];
 d.journal=[{id:'p',kind:'Jornada',name:'Manuel',date:'2026-12-23',units:1,hours:8,rate:50,paymentBasis:'day',description:'Tabique',memo:'Muy flojo'},{id:'t',kind:'Transporte',name:'Ibiza',date:'2026-12-23',units:1,rate:150,memo:'Gasolina',photo:'data:image/jpeg;base64,abc'},{id:'n',kind:'Antes',name:'Foto de antes',rate:999,units:1,photo:'data:image/jpeg;base64,def'},{id:'c',kind:'Cobro',name:'Anticipo',units:1,rate:100}];
 let c=a.costs(d);assert.equal(c.costTotal,1016.02);assert.equal(c.spent,200);assert.equal(c.journal.transport,150);assert.equal(c.journal.other,0);assert.equal(c.journal.labour,50);assert.equal(c.paid,100);
 let html=a.renderControl(d);
 const options=html.match(/<select name="kind">([\s\S]*?)<\/select>/)[1];
 assert.equal(options,'<option value="Jornada">Personal</option><option value="Transporte">Transporte</option><option value="Otros gastos">Otros gastos</option>');
 assert.match(html,/Conceptos y gastos/);assert.doesNotMatch(html,/<h3>Por trabajador|<h3>Diario/);
 assert.equal((html.match(/data:image\/jpeg;base64,abc/g)||[]).length,1);
 assert.match(html,/id="ops-category-transport" hidden><td colspan="4"><details class="ops-expense"><summary><span>Ibiza<\/span><strong>150 €/);
 assert.match(html,/Gasolina/);assert.match(html,/Tabique/);assert.match(html,/Foto de antes/);assert.match(html,/Registrar o consultar cobros/);
 const click=root.events.click.find(fn=>fn.toString().includes("op==='toggle-category'")),invoke=async(ops,key)=>{const b={dataset:{ops,key},setAttribute(k,v){this[k]=v}};await click({target:{closest:()=>b}});return b};
 const opened=await invoke('toggle-category','transport');assert.equal(opened['aria-expanded'],'true');assert.equal(a.element('#ops-category-transport').hidden,false);
 const closed=await invoke('toggle-category','transport');assert.equal(closed['aria-expanded'],'false');assert.equal(a.element('#ops-category-transport').hidden,true);
 const submit=root.events.submit.find(fn=>fn.toString().includes("f.id!=='opsEntry'")),button={disabled:false},form={id:'opsEntry',kind:'Transporte',date:'2026-12-23',concept:'Peaje',rate:'20',memo:'Autopista',isConnected:true,querySelector:()=>button};
 await submit({target:form,preventDefault(){}});c=a.costs(d);assert.equal(c.journal.transport,170);assert.equal(c.journal.other,0);assert.equal(c.costTotal,1036.02);
 html=a.renderControl(d);assert.match(html,/id="ops-category-transport"><td/);assert.equal((html.match(/<span>Peaje<\/span>/g)||[]).length,1);
 await invoke('trash','t');assert.equal(a.costs(d).journal.transport,20);await invoke('restore','t');assert.equal(a.costs(d).journal.transport,170);
 form.kind='Otros gastos';form.concept='Herramientas';form.rate='12';await submit({target:form,preventDefault(){}});assert.equal(a.costs(d).journal.other,12);
 form.id='opsPayment';form.concept='Segundo pago';form.rate='200';await submit({target:form,preventDefault(){}});assert.equal(a.costs(d).paid,300);assert.equal(a.costs(d).spent,232);
 assert.match(a.renderControl(d),/Segundo pago/);
});

test('v201 · cierre antiguo: no duplica el importe combinado de transporte y otros',()=>{
 const a=app(),d=a.dataFor();
 d.journal=[{kind:'Otros gastos',units:1,rate:15}];
 d.costsComplete=true;d.costClosure={basis:JSON.stringify([[0,0,0],[0,0,15],0,0,0]),amounts:{materials:0,labour:0,other:40}};
 let c=a.costs(d);assert.equal(c.complete,true);assert.equal(c.costTotal,40);
 d.journal.push({kind:'Transporte',units:1,rate:150});
 d.costClosure={basis:JSON.stringify([[0,0,0],[0,0,165],0,0,0]),amounts:{materials:0,labour:0,other:180}};
 c=a.costs(d);assert.equal(c.complete,false);assert.equal(c.needsCloseReview,true);
 const s=a.closeCostSelection(d,c);assert.equal(s.defaults.transport,150);assert.equal(s.defaults.other,30);
 assert.equal(s.defaults.transport+s.defaults.other,180);
 assert.equal(d.costClosure.amounts.other,180);assert.equal(d.costClosure.amounts.transport,undefined);
 d.costClosure={basis:c.basis,amounts:a.readClosingAmounts(s.visible,k=>s.defaults[k],c.journal)};
 assert.equal(a.costs(d).complete,true);assert.equal(a.costs(d).costTotal,180);
});

test('v202 · informe por periodo y por obra, con IVA real informado y sin mezclar previsiones ni cobros',()=>{
 const a=app(true);a.target('Obra A');a.target('Obra B');a.openSection('control','Obra A');
 const da=a.dataFor('Obra A'),db=a.dataFor('Obra B');
 da.materials=[{id:'m',name:'Material de obra',calculated:1,materialUnit:'ud',unitPrice:816.02}];
 da.journal=[
  {id:'m',kind:'Materiales',name:'Compra de cemento',date:'2026-10-01',units:1,rate:120,receipt:{issuer:'Comercio',issuerTaxId:'X000',document:'F-1',vat:25.2,date:'2026-10-02'}},
  {id:'p',kind:'Jornada',name:'Manuel',date:'2026-12-23',units:1,hours:8,rate:50,paymentBasis:'day',description:'Tabique',receipt:{vat:0}},
  {id:'t',kind:'Transporte',name:'Ibiza',date:'2026-12-31',units:1,rate:150,memo:'Gasolina'},
  {kind:'Otros gastos',name:'Anterior',date:'2026-09-30',units:1,rate:30},
  {kind:'Otros gastos',name:'Sin fecha',units:1,rate:10},
  {kind:'Otros gastos',name:'Eliminado',date:'2026-12-01',units:1,rate:200,removed:true},
  {kind:'Cobro',name:'Anticipo',date:'2026-11-01',units:1,rate:500},
  {kind:'Antes',name:'Primera foto',date:'2026-12-01',units:1,rate:999}
 ];
 db.journal=[{kind:'Otros gastos',name:'Herramienta',date:'2026-12-20',units:1,rate:20,receipt:{vat:4.2}}];
 const range=a.expenseReportRange('quarter','','','2026-12-23');assert.equal(range.from,'2026-10-01');assert.equal(range.to,'2026-12-31');
 const r=a.buildExpenseReport(false,range,{holder:'Juan Pérez',taxId:'TEST'});
 assert.equal(r.total,320);assert.equal(r.rows.length,3);assert.equal(r.vatKnown,25.2);assert.equal(r.vatUnknown,1);assert.equal(r.undated,1);assert.equal(r.rows[1].vat,0);assert.equal(r.rows[2].vat,null);
 assert.equal(r.rows[0].document,'F-1');assert.equal(r.rows[0].receiptDate,'2026-10-02');
 assert.equal(r.projects[0].categories[0].forecast,816.02);assert.equal(r.projects[0].categories[0].journal,120);
 const all=a.buildExpenseReport(true,range);assert.equal(all.total,340);assert.equal(all.vatKnown,29.4);assert.equal(all.projects.length,2);
 const historic=a.buildExpenseReport(false,a.expenseReportRange('all'));assert.equal(historic.total,360);assert.equal(historic.rows.length,5);
 assert.equal(a.expenseReportRange('custom','2026-02-31','2026-03-01'),null);
 assert.equal(a.expenseReportRange('custom','2026-12-31','2026-12-01'),null);
 assert.equal(a.expenseReportRange('month','','','2028-02-15').to,'2028-02-29');
 assert.match(a.renderControl(da),/Exportar gastos a PDF/);assert.match(a.renderControl(da),/Registrar compra real de materiales/);
 assert.equal(da.journal.length,8);assert.equal(db.journal.length,1);
});

test('v202 · anotar y corregir justificantes conserva el gasto y mantiene tres tipos generales',async()=>{
 const a=app(true);a.target('Obra');a.openSection('control','Obra');const d=a.dataFor('Obra');
 d.materials=[{id:'m',name:'Cemento',calculated:1,materialUnit:'ud',unitPrice:300}];
 const submit=a.element('#projectWorkspace').events.submit.find(fn=>fn.toString().includes("f.id!=='opsEntry'")),button={disabled:false};
 const form={id:'opsEntry',kind:'Transporte',date:'2026-12-23',concept:'Gasolina',rate:'100',receiptIssuer:'Gasolinera',receiptTaxId:'TEST-NIF',receiptDocument:'F-10',receiptVat:'21,00',receiptDate:'2026-12-23',isConnected:true,querySelector:()=>button};
 await submit({target:form,preventDefault(){}});assert.equal(d.journal.length,1);assert.equal(d.journal[0].receipt.vat,21);assert.equal(a.costs(d).journal.transport,100);
 form.receiptVat='-1';await submit({target:form,preventDefault(){}});assert.equal(d.journal.length,1);
 a.expenseReceiptDialog(d,d.journal[0]);const f=a.element('form');Object.assign(f,{receiptIssuer:'Gasolinera',receiptTaxId:'TEST-NIF',receiptDocument:'F-10-C',receiptVat:'20',receiptDate:'2026-12-23'});
 await f.onsubmit({preventDefault(){}});assert.equal(d.journal.length,1);assert.equal(d.journal[0].receipt.document,'F-10-C');assert.equal(a.costs(d).journal.transport,100);
 a.expenseReceiptDialog(d);Object.assign(f,{date:'2026-12-23',concept:'Cemento',rate:'150',memo:'Compra efectiva',receiptDocument:'MAT-1',receiptVat:'31.5',receiptIssuer:'Comercio'});
 await f.onsubmit({preventDefault(){}});assert.equal(d.journal.length,2);assert.equal(d.journal[0].kind,'Materiales');assert.equal(d.journal[0].receipt.vat,31.5);assert.equal(a.costs(d).journal.materials,150);assert.equal(a.costs(d).forecast.materials,300);
 const html=a.renderControl(d);assert.match(html,/MAT-1/);assert.match(html,/F-10-C/);assert.match(html,/<select name="kind"><option value="Jornada">Personal<\/option><option value="Transporte">Transporte<\/option><option value="Otros gastos">Otros gastos<\/option><\/select>/);
});

test('v202 · el botón descarga un PDF local real con el periodo seleccionado',async()=>{
 const a=app(true);a.target('Obra PDF');a.openSection('control','Obra PDF');const d=a.dataFor('Obra PDF');
 d.journal=[{kind:'Transporte',date:'2026-12-23',name:'Gasolina',units:1,rate:50,receipt:{vat:10.5}}];
 const form=a.element('form');Object.assign(form,{scope:'project',period:'custom',from:'2026-12-01',to:'2026-12-31',holder:'Juan Pérez',taxId:'TEST',photos:'on',elements:{namedItem:k=>({value:form[k]})}});
 a.window.LQDDExpensePdf=require('./src/modules/reports/expense-pdf.js');
 const anchor=a.element('temp');let clicked=0;anchor.click=()=>clicked++;
 const root=a.element('#projectWorkspace'),click=root.events.click.find(fn=>fn.toString().includes("op==='export-expenses'"));
 await click({target:{closest:()=>({dataset:{ops:'export-expenses'}})}});
 form.onsubmit({preventDefault(){}});assert.equal(clicked,1);assert.match(anchor.download,/^Gastos-Obra-PDF-\d{4}-\d{2}-\d{2}\.pdf$/);
 const response=await fetch(anchor.href),contents=Buffer.from(await response.arrayBuffer());URL.revokeObjectURL(anchor.href);
 assert.equal(response.headers.get('content-type'),'application/pdf');assert.equal(contents.subarray(0,8).toString(),'%PDF-1.4');
 assert.ok(contents.toString('latin1').includes(Buffer.from('Gasolina').toString('hex')));
 assert.equal(d.journal.length,1);
});

test('v204 · todas las familias y dimensiones de ladrillo y bloque tienen miniatura válida',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const valid=photo=>photo&&['masonry','supplies'].includes(photo[0])&&Number.isInteger(photo[1])&&photo[1]>=0&&photo[1]<30;
 for(const row of c.masonryFormats){
  const job=row[0].startsWith('Bloque')||row[0]==='Hormigón celular'?'block':'brick';
  const s={...c.initial(),job,area:15};c.setPiece(s,row[5]);
  assert.ok(valid(c.choicePhoto(s,'family',s.family)),row[0]);
  assert.ok(valid(c.choicePhoto(s,'Format',s.Format)),row[0]);
  assert.ok(valid(c.materialLinePhoto(c.compute(s).items[0])),row[0]);
  const html=c.fields(s,d);
  assert.match(html,/data-visual-field="family"/);assert.match(html,/data-visual-field="Format"/);
  assert.match(html,/class="mc-material-thumb mc-masonry"/);
 }
 for(const [id,p] of Object.entries(c.tileCatalog))assert.ok(valid(c.choicePhoto({...c.initial(),job:p.job},'tileProduct',id)),id);
 for(const [field,values] of Object.entries({board:['normal','long','thick','wet','short','fire'],tileManualFamily:['blanca','roja','gres','gresExt','porcel','porcelExt'],renderType:['standard','hydro','fine','lime','site'],gypsumType:['normal','retarded','fine','light','projected'],concreteType:['plant','dry','site','mixed'],concreteCementType:['grey','grey42','white'],concreteSandGrade:['fine','coarse'],concreteGravelGrade:['small','medium'],concreteMixedGrade:['small','medium']})){
  for(const value of values)assert.ok(valid(c.choicePhoto(c.initial(),field,value)),field+' '+value);
 }
 assert.equal(c.materialThumb(c.choicePhoto(c.initial(),'family','A medida')),'');
 assert.equal(c.materialThumb(c.choicePhoto(c.initial(),'tileProduct','manual')),'');
});
test('v204 · pulsar la miniatura cambia la referencia real, recalcula y rechaza valores ajenos al selector',()=>{
 const a=app(),c=a.materialsUI;a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;
 root.mc.restore({tab:'calc',s:{...c.initial(),job:'block',area:31}});
 const select=a.element('select[name="Format"]');select.name='Format';select.tagName='SELECT';select.options=[{value:'10568285'},{value:'10568292'}];select.value='10568292';
 const click=(field,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc:'visual-select',field,key}})}});
 click('Format','10568285');const s=root.mc.snapshot().s;
 assert.equal(s.Format,'10568285');assert.match(a.element('#mcPreview').innerHTML,/mc-material-thumb mc-masonry/);
 assert.equal(c.compute(s).items[0].calculated,407);
 click('Format','invalid');assert.equal(root.mc.snapshot().s.Format,'10568285');
 const sw=fs.readFileSync('sw.js','utf8'),css=fs.readFileSync('styles.css','utf8');
 for(const path of ['assets/materials-masonry.webp','assets/materials-supplies.webp']){
  const asset=fs.readFileSync(path);assert.equal(asset.toString('ascii',8,12),'WEBP');assert.ok(asset.length<100000);
  assert.ok(sw.includes(path));assert.ok(css.includes(path));
 }
});

test('v205 · las placas y todos los accesorios del tabique y techo tienen miniaturas, sin cambios de cálculo',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const valid=photo=>photo&&['masonry','supplies','drywall'].includes(photo[0])&&Number.isInteger(photo[1])&&photo[1]>=0&&photo[1]<30;
 const ceiling={...c.initial(),job:'ceiling',mode:'size',length:5,height:4,waste:5,ceilingInsulate:true};
 const roof=c.compute(ceiling).items;
 assert.ok(roof.length>=16);assert.ok(roof.every(x=>valid(c.materialLinePhoto(x))),roof.filter(x=>!valid(c.materialLinePhoto(x))).map(x=>x.name).join(', '));
 const roofPhotos=roof.map(x=>JSON.stringify(c.materialLinePhoto(x)));
 assert.equal(new Set(roofPhotos).size,roof.length,'Cada accesorio del techo debe ser reconocible por su foto');
 assert.match(c.fields(ceiling,d),/Ver componentes del techo/);assert.match(c.fields(ceiling,d),/Horquilla T-45/);
 for(const profile of [48,70,90]){
  for(const board of ['normal','long','thick','wet','short','fire']){
   const state={...c.initial(),job:'drywall',area:24,height:2.5,profile,board,insulate:true};
   const items=c.compute(state).items;
   assert.ok(items.every(x=>valid(c.materialLinePhoto(x))),items.filter(x=>!valid(c.materialLinePhoto(x))).map(x=>x.name).join(', '));
   assert.match(c.fields(state,d),/Ver componentes del tabique/);
   assert.match(c.fields(state,d),new RegExp('Canal U · '+profile+' mm'));
   assert.notDeepEqual(c.materialLinePhoto(items.find(x=>x.name.startsWith('Montante'))),c.materialLinePhoto(items.find(x=>x.name.startsWith('Canal'))));
  }
 }
 const profiles=[48,70,90].map(v=>JSON.stringify(c.choicePhoto(c.initial(),'profile',v)));
 assert.equal(new Set(profiles).size,3);
 const tiles={...c.initial(),job:'tileFloor',area:20,texture:'60x60',tileManualFamily:'porcel',tileSpacing:'level2',tileWedges:true,tilePliers:true,tileSkirtingLength:10,tileTrimLength:2,tileSealLength:2};
 const items=c.compute(tiles).items;
 assert.ok(items.every(x=>valid(c.materialLinePhoto(x))),items.filter(x=>!valid(c.materialLinePhoto(x))).map(x=>x.name).join(', '));
 const asset='assets/materials-drywall.webp';
 assert.equal(fs.readFileSync(asset).toString('ascii',8,12),'WEBP');
 assert.ok(fs.statSync(asset).size<100000);
 assert.ok(fs.readFileSync('sw.js','utf8').includes(asset));
 assert.ok(fs.readFileSync('styles.css','utf8').includes(asset));
});

test('v206 · el lado del techo se explica claramente y el cálculo de 31,45 m² conserva sus dimensiones',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const state={...c.initial(),job:'ceiling',mode:'direct',area:31.45,length:3.7,waste:5};
 const html=c.fields(state,d);
 assert.match(html,/Medida de uno de los lados del techo \(m\)/);
 assert.match(html,/Mide de pared a pared \(no la altura\)/);
 assert.doesNotMatch(html,/Largo real de la estancia/);
 const calculated=c.compute(state),rectangle=c.compute({...state,mode:'size',height:8.5});
 assert.deepEqual(calculated.items.map(x=>[x.name,x.calculated,x.referencePrice]),rectangle.items.map(x=>[x.name,x.calculated,x.referencePrice]));
 assert.ok(calculated.items.every((x,i)=>Math.abs(x.quantity-rectangle.items[i].quantity)<1e-8));
});

test('v207 · rozas y superficies compuestas se guardan y revisan con la unidad correcta',()=>{
 const a=app(),d=a.dataFor();
 const rows=a.parseBatch('Rozas un metro con cincuenta más 50 centímetros más dos con ochenta y seis; Suelo 2 x 3 más 4 x 5; Tabique 2 más 50 cm todo por 2,50');
 assert.equal(rows.length,3);assert.equal(rows[0].name,'Rozas');assert.equal(rows[0].unit,'ml');assert.equal(rows[0].result,4.86);
 assert.equal(rows[1].unit,'m²');assert.equal(rows[1].directTotal,26);assert.equal(rows[1].result,26);assert.equal(rows[1].length,0);assert.equal(rows[1].width,0);
 assert.equal(rows[2].result,6.25);
 const raw={name:'Suelo de varias estancias',unit:'m²',length:'',width:'',height:'',quantity:1,directTotal:26,doorCount:0,querySelectorAll:()=>[],dataset:{order:JSON.stringify({calculation:'2 × 3 + 4 × 5',calculationResult:26})}};
 const m=a.readMeasurementDraft(raw);assert.ok(m.valid);assert.equal(m.result,26);assert.equal(m.calculation,'2 × 3 + 4 × 5');
 assert.equal(a.readMeasurementDraft({...raw,length:2,width:3}).valid,false);
 assert.equal(a.readMeasurementDraft({...raw,unit:'ml'}).valid,false);
 assert.equal(a.readMeasurementDraft({...raw,quantity:2}).valid,false);
 assert.equal(a.readMeasurementDraft({...raw,directTotal:0}).valid,false);
 a.saveMeasurementToProject(d,m,false);assert.equal(d.measurements[0].directTotal,26);
 a.openSection('materiales');const root=a.element('#mc');root.isConnected=true;
 root.mc.restore({tab:'calc',s:{...a.materialsUI.initial(),job:'ceiling',mode:'saved',measurement:m.id,length:5}});
 assert.match(a.element('#mcPreview').innerHTML,/una sola estancia rectangular/);
 const invalid=a.parseBatch('Rozas 1,50 más; Suelo 2 por 3');
 assert.equal(invalid[0].result,0);assert.ok(invalid[0].calculationError);
});

test('v207 · el dictado rellena el formulario, muestra la operación y no arrastra dimensiones antiguas',()=>{
 const a=app();a.openSection('mediciones');const form=a.element('#measurementForm');
 const inputs={};
 for(const k of ['id','voiceText','name','unit','length','width','height','quantity','directTotal','doorCount','doorWidth','doorHeight','windowCount','windowWidth','windowHeight']){
  inputs[k]={value:''};Object.defineProperty(form,k,{enumerable:true,configurable:true,get:()=>inputs[k].value});
 }
 form.elements={namedItem:k=>inputs[k]||null};inputs.quantity.value='1';inputs.width.value='99';
 inputs.voiceText.value='rosas un metro con cincuenta más 50 centímetros más dos con ochenta y seis';
 a.applyMeasurementSpeech();a.renderMeasurementReview();
 assert.equal(inputs.name.value,'Rozas');assert.equal(inputs.unit.value,'ml');assert.equal(inputs.length.value,'4.86');assert.equal(inputs.width.value,'');
 assert.match(a.element('#measurementReview').innerHTML,/4,86 ml/);assert.match(a.element('#measurementReview').innerHTML,/Operación:/);
 inputs.voiceText.value='Suelo 2 por 3 más 4 por 5';a.applyMeasurementSpeech();a.renderMeasurementReview();
 assert.equal(inputs.directTotal.value,'26');assert.equal(inputs.length.value,'');assert.equal(inputs.width.value,'');assert.match(a.element('#measurementReview').innerHTML,/26 m²/);
 inputs.voiceText.value='Rozas 1,50 más';a.applyMeasurementSpeech();a.renderMeasurementReview();
 assert.equal(inputs.directTotal.value,'');assert.equal(inputs.quantity.value,'0');assert.match(a.element('#measurementReview').innerHTML,/Revisión pendiente/);
 assert.equal(a.readMeasurementDraft(form).valid,false);
});

test('v208 · Borrar y empezar de nuevo detiene el dictado, borra el borrador y descarta eventos tardíos',()=>{
 const a=app(),d=a.dataFor();d.measurements.push({id:'saved',name:'Medición conservada',unit:'ml',length:7,width:0,height:0,quantity:1,result:7});
 const saved=JSON.stringify(d.measurements);
 a.openSection('mediciones');const form=a.element('#measurementForm'),button=a.element('[data-action="voice-measurement"]');
 const inputs={};
 for(const k of ['id','voiceText','name','unit','length','width','height','quantity','directTotal','doorCount','doorWidth','doorHeight','windowCount','windowWidth','windowHeight']){
  inputs[k]={value:'',dataset:{},focus(){},blur(){}};Object.defineProperty(form,k,{enumerable:true,configurable:true,get:()=>inputs[k].value});
 }
 form.elements={namedItem:k=>inputs[k]||null};form.reset=()=>{for(const input of Object.values(inputs))input.value='';};
 const nativeQuery=form.querySelector;form.querySelector=k=>k==='[data-action^="voice-"]'||k==='[data-action="voice-measurement"]'?button:nativeQuery(k);
 const instances=[];
 a.window.SpeechRecognition=class{constructor(){instances.push(this)}start(){}stop(){this.onend?.()}abort(){this.aborted=true;this.onerror?.({error:'aborted'});this.onend?.()}};
 const speechEvent=text=>({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal:true})]});
 a.startVoiceEntry('measurementForm');const previous=instances[0];
 previous.onresult(speechEvent('Rozas 1,50 más 50 centímetros'));assert.match(inputs.voiceText.value,/Rozas/);
 inputs.name.value='Borrador';inputs.length.value='24';inputs.width.value='5';inputs.directTotal.value='7';inputs.doorCount.value='2';
 form.dataset.order='{}';form.dataset.batch='old';form.dataset.interpreted='old';
 const draftKey='lqdd-draft:test-project:measurement';a.saveDraft(draftKey,{voiceText:'borrador'});
 a.resetMeasurementDraft(form);
 assert.equal(previous.aborted,true);assert.equal(inputs.voiceText.value,'');assert.equal(inputs.length.value,'');assert.equal(inputs.width.value,'');assert.equal(inputs.directTotal.value,'');assert.equal(inputs.doorCount.value,'0');assert.equal(inputs.quantity.value,'1');
 assert.equal(a.storage.has(draftKey),false);assert.equal(a.element('#measurementReview').hidden,true);assert.equal(form.dataset.batch,undefined);assert.equal(form.dataset.order,undefined);
 assert.equal(button.textContent,'🎙 Dictar medición');assert.equal(a.element('#measurementLiveTotal').textContent,'Resultado: pendiente de dimensiones');
 previous.onresult(speechEvent('texto antiguo'));previous.onend();assert.equal(inputs.voiceText.value,'');
 a.startVoiceEntry('measurementForm');const next=instances[1];
 next.onresult(speechEvent('Rozas 2 más 50 centímetros'));previous.onresult(speechEvent('texto antiguo'));
 assert.equal(inputs.voiceText.value,'Rozas 2 más 50 centímetros');next.onend();assert.equal(inputs.length.value,'2.5');assert.equal(inputs.unit.value,'ml');
 assert.equal(JSON.stringify(d.measurements),saved);
 const html=a.renderMeasurements();assert.match(html,/data-action="voice-measurement"[^>]*>[^<]+<\/button><button[^>]*data-action="clear-measurement-draft">Borrar y empezar de nuevo/);
});

test('v209 · instalaciones: calcula metros, unidades, envases y tarifas sin convertirlos en m²',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor(),s=c.restoreMaterialConfig({job:'electricity',installRows:[
  {id:'a',product:'wire-15',amount:10,repeat:2,pack:25,waste:5},
  {id:'b',product:'wire-15',amount:3,repeat:1,pack:25,waste:5},
  {id:'c',product:'socket-1',amount:4,repeat:1,pack:1,waste:0},
  {id:'d',product:'corr-20',amount:.3,repeat:1,pack:1,waste:0}
 ]});
 const bill=c.quote(s,d,c.compute(s));
 assert.equal(bill.area,0);assert.equal(bill.installation,true);
 assert.equal(bill.items.length,3);assert.equal(bill.items[0].calculated,1);assert.equal(bill.items[0].unitPrice,6.25);
 assert.equal(bill.items[1].calculated,4);assert.equal(bill.items[2].calculated,.3);
 assert.deepEqual(Array.from(c.materialLinePhoto(bill.items[0])),['installations',0]);
 assert.match(c.fields(s,d),/Familia de materiales/);assert.doesNotMatch(c.fields(s,d),/Superficie \(m²\)/);
 assert.match(a.renderLabourArea(),/optgroup label="Fontanería"/);assert.match(a.renderLabourArea(),/value="pl-water-point"/);
 assert.equal(a.labourCategory('Punto de agua'),'pl-water-point');assert.equal(a.labourCategory('Punto de enchufe'),'el-socket');
 assert.throws(()=>c.compute({...s,installRows:[{product:'socket-1',amount:1.5,repeat:1,pack:1,waste:0}]}),/installQuantity/);
 assert.throws(()=>c.compute({...s,installRows:[{product:'multi-16',amount:3,repeat:1,pack:1,waste:5}]}),/installQuantity/);
});
test('v209 · lista de fontanería enlazada: guardar, actualizar medición, editar precios y presupuestar sin duplicados',()=>{
 const a=app(),d=a.dataFor();d.measurements.push({id:'m1',name:'Tubería de agua',result:12,unit:'ml',length:12,quantity:1});
 a.openSection('materiales');const root=a.element('#mc'),form=a.element('#mcForm');root.isConnected=true;
 const click=(mc,key='')=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 const change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 const input=(name,value)=>root.events.input.forEach(fn=>fn({target:{name,value,tagName:'INPUT',dataset:{},type:'text'}}));
 root.mc.load('m1');assert.equal(root.mc.snapshot().s.job,'plumbing');assert.match(form.innerHTML,/Usar 12 ml/);
 click('installUseMeasure');change('installPack','25');click('installAdd');
 assert.equal(root.mc.snapshot().s.installRows[0].amount,12);
 assert.match(a.element('#mcPreview').innerHTML,/Compra calculada/);assert.doesNotMatch(a.element('#mcPreview').innerHTML,/data-mc="compare"/);
 change('installFamily','valve');input('installAmount','3');click('installAdd');
 assert.equal(root.mc.snapshot().s.installRows.length,2);
 root.events.input.forEach(fn=>fn({target:{dataset:{price:'0'},value:'20'}}));
 click('saveBudget');assert.equal(d.materials.length,2);assert.equal(d.budget.length,2);
 const key=d.materials[0].calculationGroupId;
 assert.equal(d.materials[0].unitPrice,20);assert.equal(d.materials[0].calculated,1);
 a.saveMeasurementToProject(d,{...d.measurements[0],result:26,length:26},false);
 assert.ok(d.materials.every(x=>x.stale));a.openSection('materiales');root.isConnected=true;click('edit',key);
 assert.equal(root.mc.snapshot().s.installRows[0].amount,26);assert.equal(root.mc.snapshot().s.installRows[1].amount,3);
 click('saveBudget');assert.equal(d.materials.length,2);assert.equal(d.materials[0].calculated,2);assert.equal(d.budget.length,2);
 assert.equal(d.budget[0].quantity,2);assert.equal(d.budget[0].unitPrice,20);
});

test('v210 · todos los materiales de instalaciones tienen un trabajo asociado; sin merma ni accesorios duplicados',()=>{
 const a=app(),d=a.dataFor(),c=a.materialsUI;
 assert.ok(Object.values(a.INSTALL_PRODUCTS).length>=190);
 for(const p of Object.values(a.INSTALL_PRODUCTS).filter(p=>p.job!=='miscellaneous'))assert.ok(a.installationTask(p)?.[0],p.id);
 const electric=c.compute(c.restoreMaterialConfig({job:'electricity',installRows:[
  {id:'w',product:'wire-15',amount:12,repeat:3,pack:25,waste:10},
  {id:'e',product:'socket-1',amount:4,repeat:1,pack:1,waste:0},
  {id:'c',product:'connector-3',amount:9,repeat:1,pack:1,waste:0}
 ]})).items;
 const water=c.compute(c.restoreMaterialConfig({job:'plumbing',installRows:[
  {id:'m',product:'multi-16',amount:8,repeat:2,pack:25,waste:10},
  {id:'f',product:'press16-elbow',amount:6,repeat:1,pack:1,waste:0},
  {id:'t',product:'basin-tray',amount:2,repeat:1,pack:1,waste:0,variant:true,customName:'Plato de ducha modelo especial',customPrice:190,dimensions:[140,90]}
 ]})).items;
 d.materials.push(...electric,...water);
 const suggestions=a.installationLabourSuggestions(d),get=key=>suggestions.find(x=>x.category===key);
 assert.equal(get('el-wire').quantity,36);assert.equal(get('el-socket').quantity,4);assert.equal(get('el-box').quantity,'');
 assert.equal(get('pl-pipe').quantity,16);assert.equal(get('pl-pipe').accessories,true);
 assert.equal(get('pl-tray').quantity,2);assert.equal(get('pl-tray').rate,140);
 assert.match(a.renderLabourArea(),/Trabajos de los materiales de esta obra/);
 assert.match(a.renderLabourArea(),/select-installation-labour" data-id="pl-tray"/);
 assert.match(a.renderLabourArea(),/Plato de ducha modelo especial/);
 assert.doesNotMatch(c.fields(c.restoreMaterialConfig({job:'bathroom',installFamily:'shower',installProduct:'basin-tray'}),d),/Tarifas de mano de obra/);
 assert.equal(d.budget.length,0);
});
test('v210 · plato, mampara e inodoro conservan modelo, medidas y precio hasta el presupuesto',()=>{
 const a=app(),d=a.dataFor();a.openSection('materiales');const root=a.element('#mc'),form=a.element('#mcForm');root.isConnected=true;
 const click=(mc,key='')=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 const change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 const input=(name,value)=>root.events.input.forEach(fn=>fn({target:{name,value,tagName:'INPUT',dataset:{},type:'text'}}));
 click('job','bathroom');change('installFamily','shower');change('installProduct','basin-tray');
 assert.match(form.innerHTML,/Plato de ducha/);assert.doesNotMatch(form.innerHTML,/Lavabo \/ bidé · plato/);
 assert.match(form.innerHTML,/mc-shower/);assert.match(form.innerHTML,/Largo \(cm\)/);assert.match(form.innerHTML,/Ancho \(cm\)/);
 input('installName','Plato resina blanco modelo A');input('installDimA','147,5');input('installDimB','85');input('installUnitPrice','199,90');input('installAmount','1');click('installAdd');
 change('installProduct','basin-screen');assert.match(form.innerHTML,/Alto \(cm\)/);
 input('installName','Mampara corredera modelo B');input('installDimA','145');input('installDimB','200');input('installUnitPrice','220');input('installAmount','1');click('installAdd');
 change('installFamily','sanitary');change('installProduct','wc-complete');input('installName','Inodoro marca y modelo del cliente');input('installUnitPrice','139');input('installAmount','2');click('installAdd');
 assert.equal(root.mc.snapshot().s.installRows.length,3);click('saveBudget');
 assert.equal(d.materials.length,3);assert.equal(d.budget.length,3);
 assert.match(d.materials[0].name,/Plato resina blanco modelo A · 147,5 × 85 cm/);assert.equal(d.materials[0].unitPrice,199.9);
 assert.match(d.materials[1].name,/Mampara corredera modelo B · 145 × 200 cm/);
 assert.equal(d.materials[1].unitPrice,220);assert.equal(d.materials[2].name,'Inodoro marca y modelo del cliente');
 assert.ok(d.budget.some(x=>x.name.includes('Inodoro marca y modelo del cliente')&&x.unitPrice===139&&x.quantity===2));
 assert.deepEqual(Array.from(a.materialsUI.materialLinePhoto(d.materials[0])),['shower',0]);assert.deepEqual(Array.from(a.materialsUI.materialLinePhoto(d.materials[1])),['shower',1]);
 assert.equal(a.installationLabourSuggestions(d).find(x=>x.category==='pl-wc').quantity,2);
 const key=d.materials[0].calculationGroupId;
 a.openSection('materiales');root.isConnected=true;click('edit',key);
 const row=root.mc.snapshot().s.installRows[0];click('installEdit',row.id);
 assert.match(form.innerHTML,/value="147.5"/);assert.match(form.innerHTML,/value="199,9"/);
 input('installUnitPrice','215');input('installDimA','150');click('installAdd');click('saveBudget');
 assert.equal(d.materials.length,3);assert.equal(d.budget.length,3);assert.equal(d.materials[0].unitPrice,215);
 assert.match(d.budget[0].name,/150 × 85 cm/);
});
test('v210 · pulsar trabajo sugerido rellena el formulario de Mano de obra, sin guardar ni mezclar otros proyectos',async()=>{
 const a=app(true);a.target('A');a.target('B');
 const d=a.dataFor('A');d.materials=[{id:'one',name:'Mampara modelo cliente',ref:'install-basin-screen-1-X',installProductId:'basin-screen',installPack:1,installNet:2,quantity:2,calculated:2,unitPrice:180,materialUnit:'ud'}];
 a.dataFor('B').materials=[{id:'other',name:'Inodoro',ref:'install-wc-complete-1',quantity:1,materialUnit:'ud'}];
 a.element('#labourForm').elements={namedItem:()=>({value:''})};a.openSection('mano-obra','A');
 let html=a.renderLabourArea();assert.match(html,/select-installation-labour" data-id="pl-screen"/);assert.doesNotMatch(html,/select-installation-labour" data-id="pl-wc"/);
 const click=a.element('#projectWorkspace').events.click.find(fn=>fn.toString().includes('select-installation-labour'));
 await click({target:{closest:()=>({dataset:{action:'select-installation-labour',id:'pl-screen'}})}});
 html=a.renderLabourArea();
 assert.match(html,/value="pl-screen" selected/);assert.match(html,/name="quantity"[^>]*value="2"/);
 assert.match(html,/name="unitPrice"[^>]*value="90"/);assert.match(html,/value="ud" selected/);
 assert.equal(d.budget.length,0);assert.equal(a.dataFor('B').budget.length,0);
 const old=a.materialsUI.compute(a.materialsUI.restoreMaterialConfig({job:'plumbing',installRows:[{id:'legacy',product:'basin-screen',amount:1,repeat:1,pack:1,waste:0}]})).items[0];
 assert.equal(old.ref,'install-basin-screen-1');assert.equal(old.name,'Mampara · 120 cm de ancho');
});
test('v210 · mobiliario separado y varios: material libre con unidad, precio y nombre exacto; históricos mixtos editables',()=>{
 const a=app(),c=a.materialsUI,d=a.dataFor();
 const plumbing=c.fields(c.restoreMaterialConfig({job:'plumbing'}),d);
 assert.doesNotMatch(plumbing,/Muebles, espejos y complementos/);
 const bathroom=c.fields(c.restoreMaterialConfig({job:'bathroom',installFamily:'bathFurniture',installProduct:'mirror-simple'}),d);
 assert.match(bathroom,/Espejo/);assert.match(bathroom,/Muebles, espejos y complementos/);
 const legacy=c.restoreMaterialConfig({job:'plumbing',installRows:[{id:'p',product:'basin-tray',amount:1,repeat:1,pack:1,waste:0},{id:'v',product:'multi-16',amount:6,repeat:1,pack:1,waste:5}]});
 assert.equal(c.compute(legacy).items.length,2);assert.match(c.fields(legacy,d),/Platos de ducha y mamparas/);
 a.openSection('materiales');const root=a.element('#mc'),form=a.element('#mcForm');root.isConnected=true;
 const click=(mc,key='')=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 const change=(name,value)=>form.events.change[0]({target:{name,value,tagName:'SELECT'}});
 const input=(name,value)=>root.events.input.forEach(fn=>fn({target:{name,value,tagName:'INPUT',dataset:{},type:'text'}}));
 click('job','miscellaneous');assert.match(form.innerHTML,/Varios \/ otros materiales/);
 assert.match(form.innerHTML,/name="installName"[^>]*value=""/);assert.match(form.innerHTML,/name="installUnitPrice"[^>]*value=""/);
 input('installAmount','1');click('installAdd');assert.equal(root.mc.snapshot().s.installRows.length,0);
 input('installName','Espejo antiguo recuperado');input('installUnitPrice','55');click('installAdd');
 change('installProduct','misc-custom-kg');input('installName','Material a granel');input('installUnitPrice','2,5');input('installAmount','3,5');click('installAdd');
 click('saveBudget');assert.equal(d.materials.length,2);assert.equal(d.budget.length,2);
 assert.ok(d.budget.some(x=>x.name.includes('Espejo antiguo recuperado')&&x.unitPrice===55));
 assert.ok(d.budget.some(x=>x.name.includes('Material a granel')&&x.quantity===3.5&&x.unit==='kg'&&x.unitPrice===2.5));
 assert.equal(a.installationLabourSuggestions(d).length,0);
});

test('v211 · total final del micrófono calcula y muestra revisión con nombre de electricidad y metros lineales, sin guardar',()=>{
 const a=app(),d=a.dataFor();a.openSection('mediciones');const form=a.element('#measurementForm'),button=a.element('[data-action="voice-measurement"]');
 const inputs={};
 for(const k of ['id','voiceText','name','unit','length','width','height','quantity','directTotal','doorCount','doorWidth','doorHeight','windowCount','windowWidth','windowHeight']){
  inputs[k]={value:'',dataset:{},focus(){},blur(){}};Object.defineProperty(form,k,{enumerable:true,configurable:true,get:()=>inputs[k].value});
 }
 form.elements={namedItem:k=>inputs[k]||null};
 const query=form.querySelector;form.querySelector=k=>k==='[data-action^="voice-"]'?button:query(k);
 const instances=[];
 a.window.SpeechRecognition=class{constructor(){instances.push(this)}start(){}stop(){this.stopped=true;this.onend?.()}};
 const speechEvent=(text,isFinal)=>({resultIndex:0,results:[Object.assign([{transcript:text}],{isFinal})]});
 a.startVoiceEntry('measurementForm');const rec=instances[0];
 rec.onresult(speechEvent('uno con cincuenta más dos con 50 más 3 más 0.50 más 1 más 0,48',true));
 assert.equal(inputs.voiceText.value,'1,50 más 2,50 más 3 más 0,50 más 1 más 0,48');
 assert.equal(rec.stopped,undefined);
 rec.onresult(speechEvent('electricidad casa total',false));assert.equal(rec.stopped,undefined);
 rec.onresult(speechEvent('electricidad casa total',true));assert.equal(rec.stopped,true);
 assert.equal(inputs.name.value,'Electricidad - Casa');assert.equal(inputs.length.value,'8.98');
 assert.equal(inputs.unit.value,'ml');assert.equal(inputs.width.value,'');
 assert.match(a.element('#measurementReview').innerHTML,/8,98 ml/);
 assert.equal(d.measurements.length,0);
 const m=a.readMeasurementDraft(form);assert.equal(m.valid,true);assert.equal(m.result,8.98);
 a.saveMeasurementToProject(d,m,false);assert.equal(d.measurements[0].name,'Electricidad - Casa');assert.equal(d.measurements[0].unit,'ml');
 const rows=a.parseBatch('1 más 2 electricidad cuarto total; 1,50 más 50 cm todo por 2,50 total');
 assert.equal(rows[0].name,'Electricidad - Cuarto');assert.equal(rows[0].result,3);assert.equal(rows[0].unit,'ml');assert.equal(rows[1].result,5);assert.equal(rows[1].unit,'m²');
});

test('v212 · cada obra tiene zonas propias, un contexto de trabajo y borradores separados',()=>{
 const a=app(),d=a.dataFor();
 assert.deepEqual(Array.from(a.projectZones(d)),['Cocina','Baño','Salón','Dormitorios','Terraza']);
 assert.equal(a.createProjectZone(d,'  Baño principal  '),'Baño principal');
 assert.equal(a.createProjectZone(d,'BAÑO PRINCIPAL'),'Baño principal');
 assert.equal(d.zones.length,1);
 a.setProjectZone(d,'Cocina');
 a.openSection('mediciones');
 a.saveDraft(a.draftKey('measurement'),{name:'Borrador cocina'});
 const m={id:'k',name:'Tabique',unit:'m²',length:4,width:2.5,height:0,quantity:1,result:10};
 assert.ok(a.saveMeasurementToProject(d,m,false));assert.equal(d.measurements[0].zone,'Cocina');
 a.setProjectZone(d,'Baño principal');
 assert.notEqual(a.draftKey('measurement'),'lqdd-draft:test-project:measurement@Cocina');
 a.saveMeasurementToProject(d,{...m,id:'b',name:'Alicatado',result:10},false);
 assert.equal(d.measurements[1].zone,'Baño principal');
 assert.match(a.renderMeasurements(),/Alicatado/);assert.doesNotMatch(a.renderMeasurements(),/>Tabique<\/strong>/);
 const drafts=a.draftRecords('test-project');assert.equal(drafts['measurement@Cocina'].name,'Borrador cocina');
 a.target('otra');assert.ok(!a.projectZones(a.dataFor('otra')).includes('Baño principal'));
 a.copyWork(d,'measurement','b');assert.equal(a.dataFor('otra').measurements[0].zone,'Baño principal');
 assert.ok(a.projectZones(a.dataFor('otra')).includes('Baño principal'));
});

test('v212 · medición, materiales y mano de obra heredan estancia y presupuesto desglosa sin repetirla',()=>{
 const a=app(),d=a.dataFor();
 a.setProjectZone(d,'Salón');a.openSection('mediciones');
 const m={id:'sal',name:'Salón · Tabique · Salón',unit:'m²',length:4,width:2.5,height:0,quantity:1,result:10};
 a.saveMeasurementToProject(d,m,false);
 a.openSection('materiales');const root=a.element('#mc');root.mc.load(m.id);root.isConnected=true;
 root.events.click[0]({target:{closest:()=>({dataset:{mc:'saveBudget'}})}});
 assert.ok(d.materials.length>0);assert.ok(d.materials.every(x=>x.zone==='Salón'&&x.measurementId===m.id));
 assert.ok(d.budget.every(x=>a.zoneFor(d,x)==='Salón'));
 a.setProjectZone(d,'Cocina');
 const job=a.storeLabourJob(d,{name:'Tabique salón',measurementId:m.id,unit:'m²',quantity:10,unitPrice:25,category:'tabique'},true);
 assert.equal(a.zoneFor(d,job),'Salón');assert.equal(job.zone,'Salón');
 a.saveMeasurementToProject(d,{...m,id:'c',name:'Alicatado Cocina'},false);
 d.budget.push({id:'c1',measurementId:'c',name:'Alicatado Cocina',quantity:10,unit:'m²',unitPrice:30});
 const z=a.budgetZoneGroups(d,d.budget);assert.equal(z.length,2);
 assert.equal(Math.round(z.reduce((n,x)=>n+x.total,0)*100),Math.round(a.quoteAmounts({vatRate:0},d.budget).subtotal*100));
 d.budgetQuote={vatRate:21};d.budgetQuoteReady=true;
 const quote=a.renderProfessionalBudgetQuote(d,d.budget.filter(x=>x.type!=='labor'));
 const mobile=quote.split('class="quote-cards">')[1].split('class="quote-table-wrap"')[0];
 assert.equal((mobile.match(/class="quote-zone-title">Salón<\/h3>/g)||[]).length,1);
 assert.equal((mobile.match(/class="quote-zone-title">Cocina<\/h3>/g)||[]).length,1);
 assert.doesNotMatch(mobile,/Salón · Tabique · Salón|Alicatado Cocina/);
 assert.match(mobile,/10 m²/);assert.match(mobile,/250,00 €/);
});

test('v212 · conserva marcas, dimensiones y cantidades del mobiliario sin confundirlas con la zona',()=>{
 const a=app(),d=a.dataFor();d.activeZone='Baño';
 d.materials=[{id:'p',zone:'Baño',calculationName:'Baño · Mobiliario',calculationGroupId:'g',calculationMode:'advanced-system',installProductId:'shower-tray',name:'Plato de ducha Teka 120 × 80 cm'}];
 d.budget=[{id:'v',zone:'Baño',source:'materials-calculation',sourceId:'g',calculationGroupId:'g',installProductId:'shower-tray',name:'Baño · Mobiliario · Plato de ducha Teka 120 × 80 cm',quantity:1,unit:'ud',unitPrice:160},{id:'v2',zone:'Cocina',name:'Cocina · Montaje',quantity:2,unit:'ud',unitPrice:50}];
 const html=a.renderProfessionalBudgetQuote(d,d.budget);
 assert.match(html,/Plato de ducha Teka 120 × 80 cm/);
 assert.doesNotMatch(html,/Baño · Mobiliario · Plato de ducha/);
 assert.equal(a.zoneFor(d,{name:'Mobiliario de baño · Lista de compra'}),'Varios');
 assert.equal(a.zoneFor(d,{name:'Suelo · Cocina'}),'Cocina');
 assert.equal(a.zoneFor(d,{zone:'Varios',name:'Suelo · Cocina'}),'Varios');
});

test('v213 · elección compacta de obra y zona desde Proyectos y desde cualquier apartado',async()=>{
 const a=app(true);a.target('A');a.target('B');const root=a.element('#projectWorkspace');
 a.createProjectZone(a.dataFor('A'),'Baño principal');a.setProjectZone(a.dataFor('A'),'Baño principal');
 a.createProjectZone(a.dataFor('B'),'Patio interior');
 a.showView('proyectos');
 assert.match(root.innerHTML,/data-action="open-project" data-project-id="A"/);
 const click=root.events.click.find(fn=>fn.toString().includes("action==='open-project'"));
 await click({target:{closest:()=>({dataset:{action:'open-project',projectId:'A'}})}});
 const html=root.innerHTML;
 assert.ok(html.indexOf('id="activeProject"')<html.indexOf('id="workZone"'));
 assert.equal((html.match(/id="workZone"/g)||[]).length,1);
 assert.match(html,/value="Baño principal" selected/);
 assert.match(html,/Añadir zona nueva/);
 assert.doesNotMatch(html,/project-zone-grid|data-action="enter-zone"|value="Varios"|Patio interior|active-project-title/);
 assert.match(html,/data-action="delete-project"/);
 a.openSection('planos','A');
 assert.equal((root.innerHTML.match(/id="workZone"/g)||[]).length,1);
 assert.match(root.innerHTML,/value="Baño principal" selected/);
 const change=root.events.change.find(fn=>fn.toString().includes("e.target.id==='workZone'"));
 change({target:{id:'workContext',value:'B'}});
 assert.match(root.innerHTML,/Patio interior/);
 assert.doesNotMatch(root.innerHTML,/Baño principal/);
 change({target:{id:'workZone',value:'Patio interior'}});
 assert.equal(a.activeZone(a.dataFor('B')),'Patio interior');
 a.openSection('mediciones','B');
 assert.match(root.innerHTML,/value="Patio interior" selected/);
 a.setPrompt(()=> 'Garaje');
 await click({target:{closest:()=>({dataset:{action:'create-zone'}})}});
 assert.equal(a.activeZone(a.dataFor('B')),'Garaje');
 assert.match(root.innerHTML,/value="Garaje" selected/);
 assert.ok(!a.projectZones(a.dataFor('A')).includes('Garaje'));
});

test('v213 · los registros antiguos de Varios siguen disponibles aunque ya no exista esa zona fija',()=>{
 const a=app(),d=a.dataFor();
 assert.ok(!a.projectZones(d).includes('Varios'));
 d.measurements.push({id:'m',name:'Pared',zone:'Varios',result:6,unit:'m²'});
 a.openSection('mediciones');
 assert.match(a.element('#projectWorkspace').innerHTML,/value="Varios"[^>]*>Sin zona asignada/);
 assert.equal(a.zoneFor(d,d.measurements[0]),'Varios');
 assert.ok(a.setProjectZone(d,'Varios'));
 assert.match(a.renderMeasurements(),/Pared/);
 assert.equal(d.measurements.length,1);
});

test('v214 · imágenes de perfil completas, también al guardar una foto rectangular',()=>{
 const a=app();
 for(const [w,h,expectedW,expectedH] of [[1200,600,192,96],[600,1200,96,192],[800,800,192,192],[50,30,50,30]]){
  const img={naturalWidth:w,naturalHeight:h},calls=[];
  const canvas={getContext:()=>({fillRect(){},drawImage:(...args)=>calls.push(args)}),toDataURL:(type)=>type};
  assert.equal(a.prepareProfilePhoto(img,canvas),'image/jpeg');
  assert.equal(canvas.width,expectedW);assert.equal(canvas.height,expectedH);
  assert.deepEqual(calls,[[img,0,0,expectedW,expectedH]]);
 }
 assert.throws(()=>a.prepareProfilePhoto({naturalWidth:0,naturalHeight:20},{}));
 const css=fs.readFileSync('styles.css','utf8');
 assert.match(css,/\[data-profile-avatar\] img,\.profile-avatar-preview img\{[^}]*object-fit:contain;[^}]*border-radius:0/);
 assert.doesNotMatch(css,/\[data-profile-avatar\] img[^}]*object-fit:cover/);
});

test('v216 · accesos ordenados según el flujo real de una obra',()=>{
 const a=app(),expected=['mediciones','materiales','mano-obra','presupuestos','control','planos'],root=a.element('#projectWorkspace');
 a.openSection('resumen');
 assert.deepEqual([...root.innerHTML.matchAll(/class="work-shortcut" data-action="workspace-tab" data-tab="([^"]+)"/g)].map(m=>m[1]),expected);
 a.openSection('mediciones');
 const section=root.innerHTML.split('id="workSection"')[1].split('</select>')[0];
 assert.deepEqual([...section.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]),['resumen',...expected]);
 const home=fs.readFileSync('index.html','utf8');
 assert.deepEqual([...home.matchAll(/class="tool-card compact-tool" data-(?:home-tab|view)="([^"]+)"/g)].map(m=>m[1]),expected);
});

test('v217 · Planos queda en preparación sin abrir el editor ni perder datos',()=>{
 const a=app(true,{},true,false,false);a.target('A');
 a.openSection('resumen','A');const root=a.element('#projectWorkspace'),d=a.dataFor('A');
 d.measurements.push({id:'m',name:'Plano de prueba',sourcePlan:'plano',elementId:'e',planId:'p',result:5,unit:'m²'});
 const before=JSON.stringify(d);
 assert.match(root.innerHTML,/Planos<\/strong><small>Próximamente/);
 assert.doesNotMatch(root.innerHTML,/data-tab="planos"/);
 a.openSection('mediciones','A');
 assert.doesNotMatch(root.innerHTML.split('id="workSection"')[1].split('</select>')[0],/value="planos"/);
 a.openSection('planos','A');assert.equal(a.routeState().activeWorkTab,'resumen');
 assert.equal(JSON.stringify(d),before);
 a.showView('inicio');assert.equal(a.element('#plansHomeShortcut').hidden,true);assert.equal(a.element('#plansComingSoon').hidden,false);
 assert.match(script,/const PLANOS_ENABLED=true;/);
});

test('v218 · firmas independientes del profesional y cliente, guardadas y visibles en el documento',()=>{
 const a=app(),d=a.dataFor();
 d.budgetQuote={number:'2026-00001',businessName:'Juan',clientName:'Ana',vatRate:21};
 d.budget=[{id:'p',name:'Instalación',zone:'Cocina',unit:'ud',quantity:1,unitPrice:200}];
 const ink='data:image/png;base64,PROFESSIONAL';
 assert.ok(a.saveProfessionalSignature(d,a.professionalStamp(d),ink));
 assert.equal(a.validStatus(d),'Borrador');
 assert.match(a.signature(d,'professional'),/PROFESSIONAL/);
 assert.equal(a.signature(d),'');
 d.approval={state:'Aceptado',version:a.stamp(d),ink:'data:image/png;base64,CLIENT',date:'23/12/2026'};
 const html=a.renderProfessionalBudgetQuote(d,d.budget);
 assert.match(html,/data-ops="sign-professional"/);assert.match(html,/Firma del profesional \/ empresa[\s\S]*PROFESSIONAL[\s\S]*Aceptación del cliente[\s\S]*CLIENT/);
 const saved=JSON.parse(a.storage.get('lqdd-project-data-v1:account:user-test'));assert.equal(saved['test-project'].professionalSignature.ink,ink);
 const old=a.professionalStamp(d);d.budget[0].unitPrice=300;
 assert.equal(a.signature(d,'professional'),'');assert.equal(a.signature(d),'');
 assert.equal(a.saveProfessionalSignature(d,old,ink),false);
});

test('v219 · Mano de obra manual sin micrófono, conservando el selector de mediciones',()=>{
 const a=app(),html=a.renderLabourArea();
 assert.doesNotMatch(html,/voice-labour|parse-labour|voiceText|Dictar trabajo/);
 assert.match(html,/name="measurementId"/);assert.match(html,/name="quantity"/);assert.match(html,/name="unitPrice"/);
});
test('v219 · modificar cantidad de compra, guardar, reabrir y excluir material a cero',()=>{
 const a=app(),d=a.dataFor(),m=a.readMeasurementDraft({...draft,name:'Tabique de pladur'});
 a.saveMeasurementToProject(d,m);a.openSection('materiales');const root=a.element('#mc');root.mc.load(m.id);root.isConnected=true;
 const click=(mc,key)=>root.events.click[0]({target:{closest:()=>({dataset:{mc,key}})}});
 const input=(i,value)=>root.events.input.forEach(fn=>fn({target:{dataset:{purchaseQuantity:String(i)},value,setAttribute(){},removeAttribute(){}}}));
 assert.match(a.element('#mcPreview').innerHTML,/data-purchase-quantity="0"/);
 input(0,'0');input(1,'1');click('save');
 assert.equal(d.materials[0].calculated,0);assert.equal(d.materials[1].calculated,1);
 const id=d.materials[0].calculationGroupId;
 click('edit',id);assert.match(a.element('#mcPreview').innerHTML,/data-purchase-quantity="0"[^>]*value="0"/);
 click('saveBudget');assert.ok(d.budget.length>0);assert.ok(d.budget.every(x=>x.quantity>0));assert.equal(d.budget[0].quantity,1);
});
test('v219 · los cobros aparecen en presupuesto y documento sin modificar base o IVA',()=>{
 const a=app(),d=a.dataFor();d.budget=[{id:'p',name:'Trabajo',quantity:1,unitPrice:1000}];
 d.budgetQuote={vatRate:21,discountRate:0,uplift:0};
 d.journal=[{kind:'Cobro',name:'Primer pago',date:'2026-12-01',units:1,rate:300},{kind:'Cobro',name:'Segundo pago',date:'2026-12-10',units:1,rate:200},{kind:'Cobro',name:'Eliminado',units:1,rate:50,removed:true},{kind:'Transporte',name:'Gasto interno',units:1,rate:20}];
 const html=a.renderBudget();assert.match(html,/Primer pago/);assert.match(html,/Segundo pago/);assert.match(html,/710,00/);assert.doesNotMatch(html,/Eliminado|Gasto interno/);
 const pdf=a.renderProfessionalBudgetQuote(d,d.budget);assert.match(pdf,/PENDIENTE DE PAGO/);assert.match(pdf,/710,00/);assert.match(pdf,/210,00/);assert.equal(a.quoteAmounts(d.budgetQuote,d.budget).total,1210);
});

test('v220 · mallas detalladas dentro de huella y altura reales, con las piezas técnicas intactas',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={elementCatalog,newElement,elementLocal,elementParts,visualElementFaces,litModelColor,validElement};})();'),context);
 const a=context.api;
 for(const type of Object.keys(a.elementCatalog)){
  const o=a.newElement(type,{x:4,y:3});o.angle=37;
  const old=JSON.stringify(o),parts=JSON.stringify(a.elementParts(o));
  for(const detail of [true,false]){
   const faces=a.visualElementFaces(o,detail);assert.equal(faces.length===0,!!a.elementCatalog[type][6]);
   for(const f of faces){assert.ok(f.points.length>=3);assert.ok(/^#[0-9a-f]{6}$/i.test(f.color));assert.ok(f.alpha>0&&f.alpha<=1);
    for(const p of f.points){const local=a.elementLocal(o,p);assert.ok(Number.isFinite(p.z)&&p.z>=-1e-8&&p.z<=o.height+1e-8,type+' altura '+p.z);assert.ok(Math.abs(local.x)<=o.width/2+1e-8&&Math.abs(local.y)<=o.depth/2+1e-8,type+' huella '+JSON.stringify(local))}
   }
  }
  assert.equal(JSON.stringify(o),old);assert.equal(JSON.stringify(a.elementParts(o)),parts);
 }
 const wc=a.newElement('toilet',{x:0,y:0}),glass=a.newElement('showerScreen',{x:0,y:0});assert.ok(a.visualElementFaces(wc).length>100);assert.ok(a.visualElementFaces(glass).some(f=>f.alpha<1));
 assert.ok(a.validElement(a.newElement('tv',{x:0,y:0})));
});
test('v220 · transparencia respeta profundidad, la mampara no tapa objetos de delante',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');const ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(script.replace(/\}\)\(\);\s*$/,'globalThis.api={paintDepthFaces};})();'),ctx);
 const W=12,H=12,rgba=new Uint8ClampedArray(W*H*4).fill(255),c={getImageData(){return{data:rgba}},putImageData(){}};
 const quad=(depth,color,alpha=1)=>({color,alpha,depth,points:[{x:1,y:1,depth},{x:11,y:1,depth},{x:11,y:11,depth},{x:1,y:11,depth}]});
 const pixel=()=>Array.from(rgba.slice((5*W+7)*4,(5*W+7)*4+4));
 ctx.api.paintDepthFaces(c,[quad(2,'#ff0000'),quad(1,'#0000ff',.25)],0,0,1,1,W,H);assert.deepEqual(pixel(),[255,0,0,255]);
 ctx.api.paintDepthFaces(c,[quad(2,'#ff0000'),quad(3,'#0000ff',.25)],0,0,1,1,W,H);assert.deepEqual(pixel(),[191,0,64,255]);
});
test('v220 · la muestra es independiente de las obras y se reactiva el editor',()=>{
 const script=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),D=require('./src/modules/plans/plan-designer.js');
 const context={window:{addEventListener(){},LQDDPlanDesigner:D},document:{addEventListener(){}},MutationObserver:class{}};vm.runInNewContext(script,context);
 const preview=context.window.LQDDModelPreview,a=preview.create('bathroom'),b=preview.create('living');
 assert.equal(a.walls.length,4);assert.ok(a.elements.some(o=>o.type==='showerScreen'));assert.ok(a.elements.some(o=>o.type==='toilet'));assert.ok(a.elements.some(o=>o.type==='basin'));assert.ok(b.elements.some(o=>o.type==='tv'));
 assert.notEqual(a.id,b.id);assert.match(fs.readFileSync('index.html','utf8'),/href="vista-3d.html"/);assert.match(fs.readFileSync('sw.js','utf8'),/vista-3d\.html/);assert.match(fs.readFileSync('app.js','utf8'),/const PLANOS_ENABLED=true/);assert.match(fs.readFileSync('vista-3d.html','utf8'),/No crea ni guarda proyectos/);
});

test('v221 · huecos numerados sin renumerar al revisar; selección en plano y ampliación',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'globalThis.scanApi={scanEntries,scanMarkers,hitScanMarker,activeScanEntry,scanPreviewProjection,scanOpeningGeometry,mergeScan};})();'),context);
 const api=context.scanApi,gap=(id,x,y,type)=>({id,x1:x,y1:y,x2:x+1,y2:y,width:1,type,state:'pending'});
 const plan={id:'p',background:{width:12,height:8},walls:[{id:'wall',x1:-4,y1:0,x2:4,y2:0,height:2.5,thickness:.15}],openings:[],scanReview:{pending:true,gaps:[gap('first',-3,0,null),gap('second',0,0,'door'),gap('third',2,1,null)]}};
 const ids=()=>Array.from(api.scanEntries(plan),e=>e.number);
 assert.deepEqual(ids(),[1,2,3]);assert.equal(api.activeScanEntry(plan).gap.id,'first');
 const p=api.scanPreviewProjection(plan,api.activeScanEntry(plan),320,200,false);
 const markers=api.scanMarkers(plan,p.project,320,200,'first');
 assert.equal(markers.length,3);for(const m of markers)assert.equal(api.hitScanMarker(markers,m.label).gap.id,m.gap.id);
 const zoom=api.scanPreviewProjection(plan,api.activeScanEntry(plan),320,200,true);
 const midpoint=zoom.project({x:-2.5,y:0});assert.equal(midpoint.x,160);assert.equal(midpoint.y,100);assert.ok(zoom.k>p.k);
 const opening=api.scanOpeningGeometry(plan,plan.scanReview.gaps[0],'door');assert.ok(opening);assert.equal(opening.opening.width,1);
 plan.scanReview.gaps[0].state='accepted';assert.deepEqual(ids(),[2,3]);assert.equal(api.activeScanEntry(plan).number,2);
 plan.scanReview.gaps[1].state='ignored';assert.deepEqual(ids(),[3]);
 api.mergeScan(plan,{walls:[],gaps:[gap('new',4,2,null)]});assert.deepEqual(ids(),[3,4]);
 assert.match(source,/Sin clasificar/);assert.match(source,/No se descartan sugerencias automáticamente/);assert.match(source,/scanGapNumber:number/);
 assert.doesNotMatch(source,/filter\(g=>g.state==='pending'\)\.forEach\(g=>g.state='ignored'\)/);
 const a=app(true);a.target('A');a.openSection('mediciones','A');a.showView('inicio');assert.equal(a.element('#plansHomeShortcut').hidden,false);assert.equal(a.element('#plansComingSoon').hidden,true);
});

test('v224 · Atrás del móvil cierra 3D y editor antes de abandonar Planos; conserva la ruta',()=>{
 const a=app(true);a.target('A');a.openSection('planos','A');
 const original=a.routeState().activeRoute,key=original.key;let levels=['editor','3D'];
 a.window.LQDDPlanBack=()=>{if(!levels.length)return false;levels.pop();return true};
 a.history.back();assert.deepEqual(levels,['editor']);assert.equal(a.routeState().activeWorkTab,'planos');assert.equal(a.history.state.key,key);
 a.history.back();assert.deepEqual(levels,[]);assert.equal(a.routeState().activeWorkTab,'planos');assert.equal(a.history.state.key,key);
 a.history.back();assert.equal(a.routeState().currentView,'inicio');
 a.openSection('planos','A');levels=['editor','3D'];a.backToPrevious();assert.deepEqual(levels,['editor']);assert.equal(a.routeState().activeWorkTab,'planos');
 a.backToPrevious();assert.deepEqual(levels,[]);assert.equal(a.routeState().activeWorkTab,'planos');a.backToPrevious();assert.equal(a.routeState().currentView,'inicio');
 const creator=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
 assert.match(creator,/window\.LQDDPlanBack=/);assert.match(creator,/closeEditorDrawer\(\);draw\(\);return true/);assert.match(creator,/checkpoint\(true\)/);
});

test('v225 · herramientas persistentes: tramos repetidos, huecos, mobiliario, borrar y desactivar',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),nodes=new Map();
 function get(k){if(!nodes.has(k))nodes.set(k,{style:{},dataset:{},value:'',classList:{toggle(){}},setAttribute(){},getBoundingClientRect:()=>({width:400,height:400,left:0,top:0,right:400,bottom:400})});return nodes.get(k)}
 const ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},confirm:()=>true,getNode:get};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'globalThis.api={onDown,onUp,onMove,toggleDrawingTool,startTemplate,setup:p=>{current=p;root={querySelector:s=>getNode(s),querySelectorAll:()=>[]};catalogKind="bed";tool="select";scale=100;draw=()=>{};renderSelection=()=>{};status=()=>{}},mode:()=>tool};})();'),ctx);
 const a=ctx.api,p={id:'p',walls:[],openings:[],elements:[]};a.setup(p);
 const pointer=(x,y,id=1,extra={})=>({clientX:x,clientY:y,pointerId:id,currentTarget:{setPointerCapture(){}},...extra});
 get('#pcThickness').value='.15';get('#pcDefaultHeight').value='2.5';get('#pcDoorWidth').value='.6';get('#pcDefaultDoorHeight').value='2.1';
 const tap=(x,y)=>a.onDown(pointer(x,y));
 assert.equal(a.toggleDrawingTool('wall'),'wall');assert.equal(p.walls.length,0);
 tap(100,200);assert.equal(p.walls.length,0);tap(300,200);assert.equal(p.walls.length,1);assert.equal(a.mode(),'wall');
 tap(300,200);tap(300,100);assert.equal(p.walls.length,2);assert.equal(a.mode(),'wall');
 // Pressing the same tool ends its operation; changing to another tool is explicit.
 assert.equal(a.toggleDrawingTool('wall'),'select');assert.equal(a.toggleDrawingTool('partition'),'partition');
 tap(100,300);tap(300,300);assert.equal(p.walls.at(-1).kind,'partition');assert.equal(a.mode(),'partition');
 assert.equal(a.toggleDrawingTool('door'),'door');tap(200,200);tap(200,300);assert.equal(p.openings.length,2);assert.equal(a.mode(),'door');
 assert.equal(a.toggleDrawingTool('element'),'element');tap(60,60);tap(60,340);assert.equal(p.elements.length,2);assert.equal(a.mode(),'element');
 a.toggleDrawingTool('delete');const before=p.elements.length;
 // A second finger cancels the queued destructive tap; a lone tap commits on release.
 a.onDown(pointer(60,60,1,{pointerType:'touch',isPrimary:true}));a.onDown(pointer(65,65,2,{pointerType:'touch',isPrimary:false}));a.onUp(pointer(60,60,1,{pointerType:'touch',isPrimary:true,type:'pointerup'}));assert.equal(p.elements.length,before);
 a.onDown(pointer(60,60,1,{pointerType:'touch',isPrimary:true}));assert.equal(p.elements.length,before);
 a.onUp(pointer(60,60,1,{pointerType:'touch',isPrimary:true,type:'pointerup'}));assert.equal(p.elements.length,before-1);assert.equal(a.mode(),'delete');
 tap(60,340);assert.equal(p.elements.length,0);assert.equal(a.mode(),'delete');
 assert.equal(a.toggleDrawingTool('delete'),'select');
 a.startTemplate('rect');assert.equal(a.mode(),'template');tap(320,240);tap(380,310);assert.equal(a.mode(),'template');a.startTemplate('rect');assert.equal(a.mode(),'select');
});

test('v226 · editar tramos agrupados modifica solo el seleccionado; uniones y conjunto entero siguen disponibles',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),nodes=new Map();
 function get(k){if(!nodes.has(k))nodes.set(k,{style:{},dataset:{},value:'',classList:{toggle(){}},setAttribute(){},getBoundingClientRect:()=>({width:600,height:600,left:0,top:0,right:600,bottom:600})});return nodes.get(k)}
 const ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},confirm:()=>true,getNode:get};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'globalThis.api={onDown,onMove,onUp,editGroupWalls,selectGroupMode,toggleWallLinks,applyWall,choosePiece,setup:p=>{current=p;root={querySelector:s=>getNode(s),querySelectorAll:()=>[]};selected=null;linkedWallGroup="";pickFilter="all";tool="select";scale=100;snapEnabled=false;draw=()=>{};renderSelection=()=>{};status=()=>{};inspectorStatus=()=>{}},state:()=>({selected,pickFilter,linkedWallGroup})};})();'),ctx);
 const a=ctx.api,fixture=()=>({id:'p',walls:[[-2,-1,2,-1],[2,-1,2,1],[2,1,-2,1],[-2,1,-2,-1]].map(([x1,y1,x2,y2],i)=>({id:'w'+i,groupId:'g',groupKind:'rect',kind:'wall',x1,y1,x2,y2,height:2.5,thickness:.15})),openings:[],elements:[]});
 const xy=w=>[w.x1,w.y1,w.x2,w.y2],ptr=(x,y)=>({clientX:x,clientY:y,pointerId:1,currentTarget:{setPointerCapture(){}}}),drag=(x,y,x2,y2)=>{a.onDown(ptr(x,y));a.onMove(ptr(x2,y2));a.onUp(ptr(x2,y2))};
 let p=fixture();a.setup(p);a.editGroupWalls();assert.equal(a.state().pickFilter,'walls');assert.equal(a.state().linkedWallGroup,'');
 const original=p.walls.map(xy);drag(300,400,300,440);assert.deepEqual(xy(p.walls[2]),[2,1.4,-2,1.4]);for(const i of [0,1,3])assert.deepEqual(xy(p.walls[i]),original[i]);assert.ok(p.walls.every(w=>w.groupId==='g'));
 a.selectGroupMode();assert.equal(a.state().selected.kind,'group');const before=p.walls.map(xy);drag(300,440,350,460);for(let i=0;i<4;i++){const expected=before[i].map((v,j)=>v+(j%2?.2:.5));xy(p.walls[i]).forEach((v,j)=>assert.ok(Math.abs(v-expected[j])<1e-8))}
 // Linked endpoint adjustment is opt-in and can be switched off without dissolving the group.
 p=fixture();a.setup(p);a.editGroupWalls();a.onDown(ptr(300,400));a.onUp(ptr(300,400));a.toggleWallLinks();assert.equal(a.state().linkedWallGroup,'g');
 drag(300,400,300,440);assert.equal(p.walls[1].y2,1.4);assert.equal(p.walls[3].y1,1.4);
 a.toggleWallLinks();const linked=p.walls.map(xy);drag(300,440,300,470);assert.equal(a.state().linkedWallGroup,'');assert.equal(p.walls[2].y1,1.7);for(const i of [0,1,3])assert.deepEqual(xy(p.walls[i]),linked[i]);
 // The piece picker and exact dimensions also operate independently.
 p=fixture();a.setup(p);a.choosePiece('wall:w2');assert.equal(a.state().pickFilter,'walls');const beforeExact=p.walls.map(xy);
 for(const [k,v] of Object.entries({pcLength:'4',pcSelectedThickness:'.15',pcAngle:'180',pcX1:'2',pcY1:'1.5',pcWallHeight:'2.5',pcElementName:'Tramo'}))get('#'+k).value=v;
 a.applyWall();assert.equal(p.walls[2].y1,1.5);for(const i of [0,1,3])assert.deepEqual(xy(p.walls[i]),beforeExact[i]);
 assert.match(source,/data-pc-wall-links/);assert.match(source,/Uniones desactivadas/);
});
