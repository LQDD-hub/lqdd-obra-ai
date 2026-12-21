const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
function api(confirmValue=true){
 const storage=new Map(),marked=[],questions=[];
 const ctx={window:{addEventListener(){},LQDDMarkPlanChanges:(...a)=>marked.push(a)},document:{addEventListener(){},querySelector(){return null}},MutationObserver:class{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:q=>{questions.push(q);return confirmValue}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={recognizeRaster,mergeScan,scanOpeningGeometry,scanInk,pairedLineWalls,scanGaps,classifyScanGap,enclosures,deleteSavedPlan,storedPlans};})();`),ctx);
 return {...ctx.api,storage,marked,questions};
}
function raster(w=600,h=400){
 const pix=new Uint8ClampedArray(w*h*4).fill(255);
 return {pix,w,h,ref:{width:w*.01,height:h*.01},paint:(x0,y0,x1,y1,value=0)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){if(x<0||y<0||x>=w||y>=h)continue;const i=(y*w+x)*4;pix[i]=pix[i+1]=pix[i+2]=value;}}};
}
test('Plano raster calibrado: cuatro paredes gruesas, una cota fina ignorada y superficie coherente',()=>{
 const a=api(),r=raster();r.paint(46,46,554,54);r.paint(46,346,554,354);r.paint(46,46,54,354);r.paint(546,46,554,354);r.paint(100,110,500,110);
 const before=Buffer.from(r.pix);const result=a.recognizeRaster(r.pix,r.w,r.h,r.ref);
 assert.equal(result.walls.length,4);assert.equal(result.gaps.length,0);assert.deepEqual(Buffer.from(r.pix),before);
 const plan={walls:[],openings:[],elements:[]};a.mergeScan(plan,result);assert.equal(plan.scanReview.pending,true);assert.equal(plan.walls.length,4);const rooms=a.enclosures(plan.walls);assert.equal(rooms.length,1);assert.ok(Math.abs(rooms[0].area-15)<.2);
 const second=a.mergeScan(plan,result);assert.equal(second.walls,0);assert.equal(plan.walls.length,4);
});
test('Reconocimiento de paredes delineadas por líneas paralelas y rechazo de líneas aisladas',()=>{
 const a=api(),r=raster();
 for(const x of [40,55,545,560])r.paint(x,40,x,360);
 for(const y of [40,55,345,360])r.paint(40,y,560,y);
 r.paint(100,160,480,160);r.paint(100,190,480,190);
 const detected=a.recognizeRaster(r.pix,r.w,r.h,r.ref);
 assert.ok(detected.walls.length>=4&&detected.walls.length<=6,JSON.stringify(detected.walls));
 assert.ok(detected.walls.some(w=>w.thickness>=.1&&w.thickness<=.2));
 assert.ok(!detected.walls.some(w=>Math.abs(w.y1+.25)<.08&&Math.abs(w.y2+.25)<.08));
});
test('Hueco alineado queda pendiente hasta elegir puerta o ventana; su aceptación crea un único soporte y hueco editable',()=>{
 const a=api(),r=raster();
 r.paint(46,46,249,54);r.paint(341,46,554,54);r.paint(46,346,554,354);r.paint(46,46,54,354);r.paint(546,46,554,354);
 const detected=a.recognizeRaster(r.pix,r.w,r.h,r.ref);
 assert.ok(detected.gaps.length>=1,JSON.stringify(detected));const gap=detected.gaps.find(g=>g.width>.8&&g.width<1.1);assert.ok(gap);assert.equal(gap.type,null);
 const p={walls:[],openings:[],elements:[]};a.mergeScan(p,detected);const suggestion=p.scanReview.gaps[0];assert.equal(suggestion.state,'pending');assert.equal(p.openings.length,0);
 const accepted=a.scanOpeningGeometry(p,suggestion,'door');assert.ok(accepted?.wall);assert.equal(accepted.opening.type,'door');assert.ok(accepted.opening.width>.8);
 p.walls.push(accepted.wall);p.openings.push(accepted.opening);assert.equal(a.scanOpeningGeometry(p,suggestion,'door'),null);
});
test('Símbolo de ventana sobre hueco se propone como tipo, pero sigue pendiente de revisión',()=>{
 const a=api(),r=raster();
 r.paint(46,46,249,54);r.paint(341,46,554,54);r.paint(46,346,554,354);r.paint(46,46,54,354);r.paint(546,46,554,354);
 r.paint(250,47,340,47);r.paint(250,53,340,53);
 const detected=a.recognizeRaster(r.pix,r.w,r.h,r.ref);
 assert.ok(detected.gaps.some(g=>g.type==='window'&&g.state==='pending'),JSON.stringify(detected));
});
test('Eliminar exige confirmar, mantiene otros planos y originales y no resucita un borrador de la copia eliminada',()=>{
 const key='lqdd-plan-creator-v1:obra',draft='lqdd-plan-creator-draft-v1:obra',original='original:obra',other='lqdd-plan-creator-v1:otra';
 const items=[{id:'a',name:'Plano A',walls:[],openings:[]},{id:'b',name:'Plano B',walls:[],openings:[]}, {legacy:'sin convertir'}];
 for(const answer of [false,true]){
  const a=api(answer);a.storage.set(key,JSON.stringify(items));a.storage.set(draft,JSON.stringify({id:'a'}));a.storage.set(original,'pdf original');a.storage.set(other,JSON.stringify(items));
  assert.equal(a.deleteSavedPlan('obra','a'),answer);assert.match(a.questions[0],/¿Seguro que quieres eliminar.*Plano A/);
  const remaining=JSON.parse(a.storage.get(key));assert.equal(remaining.length,answer?2:3);assert.ok(remaining.some(p=>p.id==='b'));assert.ok(remaining.some(p=>p.legacy));
  assert.equal(a.storage.has(draft),!answer);assert.equal(a.storage.get(original),'pdf original');assert.equal(a.storage.get(other),JSON.stringify(items));assert.equal(a.marked.length,answer?1:0);
 }
 const a=api();a.storage.set(key,JSON.stringify(items));a.storage.set(draft,JSON.stringify({id:'b',plan:items[1]}));a.deleteSavedPlan('obra','a');assert.ok(a.storage.has(draft));
});
