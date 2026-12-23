const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8');
function api(){
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={joinPoint,joinTranslation,magnet,templateSegments,duplicateSegment,enclosures,furnitureFit,newElement,elementCorners,elementLocal,gapAtPoint,suggestOpeningOnWall,nearestOpeningT,pieceOptions,pickPiece,wallRuns,templateTap,rotateFurniture,alignFurniture,alignWallEnds,
  setup:(p,z=64)=>{current=p;scale=z;snapEnabled=true;snapStep=.1;selected=null;templateStart=null;undoStack=[];redoStack=[];root={querySelector:s=>({value:s==='#pcThickness'?'.15':'2.5'}),querySelectorAll:()=>[]};status=()=>{};renderSelection=()=>{};draw=()=>{};updateHistoryButtons=()=>{};setTool=()=>{templateStart=null};},
  template:k=>{templateKind=k;templateStart=null},select:(kind,id)=>selected={kind,id},filter:f=>pickFilter=f,history:()=>undoStack.length,plan:()=>current,
  smart:v=>snapEnabled=v};})();`),context);
 return context.api;
}
const wall=(id,x1,y1,x2,y2,kind='wall')=>({id,x1,y1,x2,y2,kind,thickness:.15,height:2.5});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
test('Plantillas generan perímetros cerrados, L, cuadrado y dos estancias sin cambiar los datos existentes',()=>{
 const a=api();for(const [kind,count,area,rooms] of [['rect',4,24,1],['square',4,16,1],['l',6,18,1],['split',5,24,2]]){
  const seg=a.templateSegments(kind,{x:0,y:0},{x:6,y:4}).map((x,i)=>({...x,id:'w'+i}));
  assert.equal(seg.length,count);const result=a.enclosures(seg);assert.equal(result.length,rooms);near(result.reduce((s,r)=>s+r.area,0),area);
 }
 const seg=a.templateSegments('rect',{x:6,y:4},{x:0,y:0});assert.equal(seg.length,4);assert.equal(a.templateSegments('rect',{x:0,y:0},{x:.1,y:4}).length,0);
 const p={walls:[],openings:[],elements:[]};a.setup(p);a.template('rect');a.templateTap({x:0,y:0});assert.equal(p.walls.length,0);a.templateTap({x:6,y:4});
 assert.equal(p.walls.length,4);assert.equal(a.history(),1);assert.equal(a.enclosures(p.walls).length,1);
 a.template('rect');a.templateTap({x:0,y:0});a.templateTap({x:6,y:4});assert.equal(p.walls.length,4);assert.equal(a.history(),1);
});
test('Encaje magnético: puntas, uniones en T, prolongación y traslación sin cambiar la longitud',()=>{
 const a=api(),w=wall('a',0,2,3,2),z=wall('b',4,0,4,5),corner=wall('c',4,5,7,5);
 a.setup({walls:[w,z,corner],openings:[],elements:[]},64);
 const j=a.joinPoint({x:3.88,y:2.08},[w,z],w,.4,{x:0,y:2});near(j.x,4);near(j.y,2);
 const end=a.joinPoint({x:4.15,y:4.87},[z,corner],null,.4);near(end.x,4);near(end.y,5);
 const moved=a.joinTranslation({...w},.85,.04,[w,z,corner],.4);near(w.x2+moved.x,4);near(Math.hypot((w.x2+moved.x)-(w.x1+moved.x),(w.y2+moved.y)-(w.y1+moved.y)),3);
 assert.equal(a.joinPoint({x:9,y:9},[w,z],null,.4),null);
 a.smart(false);const free=a.magnet(w,2,3.98,2.1);near(free.x,3.98);near(free.y,2.1);
 a.smart(true);const p={walls:[wall('a',0,2,3.8,2),z],openings:[],elements:[]};a.setup(p);a.select('wall','a');a.alignWallEnds();near(p.walls[0].x2,4);assert.equal(a.history(),1);
});
test('Sofá, sillón y silla giran en ambos sentidos, conservan dimensiones y encajan en la cara del muro',()=>{
 const a=api(),w=wall('w',0,0,6,0),v=wall('v',6,0,6,5),p={walls:[w,v],openings:[],elements:[]};a.setup(p);
 const sofa=a.newElement('sofa',{x:3,y:.62});p.elements.push(sofa);a.select('element',sofa.id);
 a.rotateFurniture(-90);near(sofa.angle,270);a.rotateFurniture(90);near(sofa.angle,0);a.rotateFurniture(180);near(sofa.angle,180);a.rotateFurniture(180);near(sofa.angle,0);
 const fit=a.furnitureFit(sofa,[w,v],[],.4);near(fit.x,3);near(fit.y,.51);near(fit.angle,0);
 a.alignFurniture();near(sofa.y,.51);near(sofa.width,2.10);near(sofa.depth,.85);
 assert.equal(a.furnitureFit({ ...sofa,y:.62},[w],[{wallId:'w',t:.5,width:.8}],.4),null);
 assert.equal(a.furnitureFit({...sofa,x:5.7,y:.62},[w,v],[],.4),null);
 const chair=a.newElement('chair',{x:5.6,y:2});const cf=a.furnitureFit(chair,[v],[],.4,true);near(cf.angle,90);near(cf.x,5.69);
 const arm=a.newElement('armchair',{x:3,y:.65});assert.equal(arm.width,.9);assert.equal(a.elementCorners(arm).length,4);
});
test('Huecos sugeridos entre tramos o desde el fondo: sin duplicar ni inventar tipo, y sin solapar',()=>{
 const a=api(),left=wall('left',0,0,2,0),right=wall('right',3.2,0,6,0),gap=a.gapAtPoint({x:2.6,y:.08},[left,right],.25);
 near(gap.width,1.2);near(gap.x1,2);near(gap.x2,3.2);
 assert.equal(a.gapAtPoint({x:2.6,y:.08},[left,right,wall('cover',2,0,3.2,0)],.25),null);
 const w=wall('w',0,0,6,0),o={id:'door',type:'door',wallId:'w',width:.82,t:.42};
 const proposed=a.suggestOpeningOnWall(gap,w,o,[]);near(proposed.width,1.2);near(proposed.t,2.6/6);assert.equal(proposed.type,'door');
 const occupied={id:'existing',wallId:'w',width:1,t:2.6/6};
 assert.equal(a.suggestOpeningOnWall(gap,w,o,[occupied]),null);
 const close={...o,t:.175,width:1},block={id:'b',wallId:'w',t:.33,width:1};
 const free=a.nearestOpeningT(close,w,[block],.4);near(free,(.33*6-1)/6);
 assert.equal(a.nearestOpeningT({...o,width:7},w,[],1),null);
});
test('El filtro de piezas limita también el selector y excluye contornos diminutos',()=>{
 const a=api(),w=wall('w',0,0,6,0),part=wall('t',0,1,6,1,'partition'),o={id:'o',type:'window',wallId:'w',t:.5,width:1},e=a.newElement('chair',{x:2,y:2});
 a.setup({walls:[w,part],openings:[o],elements:[e]});
 a.filter('openings');assert.deepEqual(Array.from(a.pieceOptions(),x=>x.value),['opening:o']);assert.equal(a.pickPiece({x:2,y:1},'openings'),null);
 a.filter('objects');assert.deepEqual(Array.from(a.pieceOptions(),x=>x.value),['element:'+e.id]);
 const microscopic=[wall('1',0,0,.05,0),wall('2',.05,0,.05,.05),wall('3',.05,.05,0,.05),wall('4',0,.05,0,0)];assert.equal(a.enclosures(microscopic).length,0);
});
test('Muros y huecos quedan editables inmediatamente; tocar fuera no altera geometría ni exige Terminar',()=>{
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={startPiece,onDown,
 setup:(p)=>{current=p;scale=50;panX=panY=0;selected=null;pending=null;tool='select';undoStack=[];redoStack=[];pickFilter='all';snapEnabled=false;
 const canvas={getBoundingClientRect:()=>({width:400,height:400,left:0,top:0})};
 root={querySelector:s=>s==='#pcCanvas'?canvas:{value:s==='#pcThickness'?'.15':s==='#pcDoorWidth'?'.82':s==='#pcDefaultDoorHeight'?'2.1':'2.5'},querySelectorAll:()=>[]};
 status=renderSelection=draw=updateHistoryButtons=closeEditorDrawer=()=>{};setTool=v=>tool=v;},
 mode:v=>tool=v,state:()=>({tool,selected,pending,history:undoStack.length})};})();`),context);
 const a=context.api,p={walls:[],openings:[],elements:[]};a.setup(p);
 const tap=(x,y)=>a.onDown({clientX:x,clientY:y,pointerId:1,currentTarget:{},button:0});
 a.startPiece('wall');tap(100,200);tap(300,200);
 assert.equal(p.walls.length,1);assert.equal(a.state().tool,'wall');assert.equal(a.state().pending,null);assert.equal(a.state().selected.id,p.walls[0].id);
 a.startPiece('wall');assert.equal(a.state().tool,'select');tap(350,350);assert.equal(a.state().selected,null);assert.equal(a.state().history,1);
 a.startPiece('door');tap(200,200);assert.equal(p.openings.length,1);assert.equal(a.state().selected.id,p.openings[0].id);assert.equal(a.state().tool,'door');assert.equal(a.state().pending,null);
 a.startPiece('door');assert.equal(a.state().tool,'select');tap(350,350);assert.equal(a.state().selected,null);assert.equal(a.state().history,2);
});
test('Vista inicial limpia, m² opcional y sin botón de terminar; controles secundarios se conservan',()=>{
 assert.match(source,/let roomOverlay=false/);assert.match(source,/\(roomOverlay\|\|clean\)&&!drag/);
 assert.doesNotMatch(source,/<button[^>]*data-pc-finish/);
 for(const id of ['templates','furniture','pieces','properties','more'])assert.ok(source.includes('data-pc-drawer="'+id+'"'));
 for(const marker of ['#pcDoorQuick','#pcInspector','#pcElementSelect','.pc-underlay','.pc-template-strip','.pc-catalog-bar'])assert.ok(source.includes(marker));
});
function groupAPI(){
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},confirm:()=>true};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={startTemplate,templateSegments,groupBounds,groupResize,groupTranslation,groupedWalls,groupGeometryValid,collinearOverlap,connectedGroupEdit,pickPiece,groupHandle,rotateGroup,duplicateGroup,groupOldContour,selectValid,choosePiece,onDown,onMove,onUp,enclosures,removeSelected,
 setup:(p,z=50)=>{current=p;scale=z;panX=panY=0;selected=null;pending=null;drag=null;tool='select';undoStack=[];redoStack=[];pickFilter='all';snapEnabled=false;snapStep=.1;
 const canvas={getBoundingClientRect:()=>({width:400,height:400,left:0,top:0})};
 root={querySelector:s=>s==='#pcCanvas'?canvas:{value:s==='#pcThickness'?'.15':'2.5'},querySelectorAll:()=>[]};
 status=renderSelection=draw=updateHistoryButtons=closeEditorDrawer=fitPlan=()=>{};setTool=v=>tool=v;},
 moveTool:()=>setTool('select'),state:()=>({selected,tool,history:undoStack.length,drag}), filter:f=>pickFilter=f, select:(kind,id)=>selected={kind,id},snap:v=>snapEnabled=v};})();`),context);
 return context.api;
}
const evt=(x,y)=>({clientX:x,clientY:y,pointerId:1,currentTarget:{},button:0});
// Las herramientas permanecen activas hasta que el usuario elige Mover.
function placeTemplate(a,kind){
 a.startTemplate(kind);a.onDown(evt(100,125));a.onDown(evt(300,275));
 assert.equal(a.state().tool,'template');a.moveTool();
}
test('Plantilla de dos esquinas: selecciona todo, arrastra desde dentro, deselecciona fuera y vuelve a seleccionar todo',()=>{
 const a=groupAPI(),p={walls:[],openings:[],elements:[]};a.setup(p);placeTemplate(a,'rect');
 assert.equal(p.walls.length,4);const group=p.walls[0].groupId;assert.ok(group);assert.ok(p.walls.every(w=>w.groupId===group));assert.equal(a.state().selected.kind,'group');assert.equal(a.state().history,1);
 let b=a.groupBounds(p.walls);near(b.width,4);near(b.height,3);
 a.onDown(evt(200,200));a.onMove(evt(250,225));a.onUp(evt(250,225));b=a.groupBounds(p.walls);near(b.x,1);near(b.y,.5);near(b.width,4);near(a.enclosures(p.walls)[0].area,12);
 a.onDown(evt(20,20));assert.equal(a.state().selected,null);a.onDown(evt(250,225));a.onUp(evt(250,225));assert.equal(a.state().selected.id,group);assert.equal(a.state().history,2);
 assert.equal(a.selectValid(p,a.state().selected).kind,'group');
 a.filter('walls');const w=p.walls[0];assert.equal(a.pickPiece({x:(w.x1+w.x2)/2,y:w.y1}).kind,'wall');
});
test('Redimensionar cuadrado con una esquina anclada: mantiene cuatro muros y lados iguales; L y dos habitaciones mantienen su estructura',()=>{
 const a=groupAPI(),p={walls:[],openings:[],elements:[]};a.setup(p);placeTemplate(a,'square');
 const old=a.groupBounds(p.walls),ids=p.walls.map(w=>w.id);const start=evt(200+old.right*50,200+old.bottom*50);
 a.onDown(start);assert.equal(a.state().drag.kind,'group-resize');a.onMove(evt(start.clientX+50,start.clientY+25));a.onUp(evt(start.clientX+50,start.clientY+25));
 const b=a.groupBounds(p.walls);near(b.width,old.width+1);near(b.height,b.width);near(b.left,old.left);near(b.top,old.top);assert.deepEqual(p.walls.map(w=>w.id),ids);
 for(const [kind,count,rooms] of [['l',6,1],['split',5,2]]){
  const q={walls:[],openings:[],elements:[]};a.setup(q);placeTemplate(a,kind);const z=a.groupBounds(q.walls),moved=a.groupResize(q.walls,z,'nw',-.5,-1,false);
  assert.equal(moved.length,count);assert.equal(a.enclosures(moved).length,rooms);near(a.groupBounds(moved).width,z.width+.5);near(a.groupBounds(moved).height,z.height+1);
 }
});
test('Puertas y ventanas conservan id, ancho y pared al mover o girar y bloquean reducciones incompatibles',()=>{
 const a=groupAPI(),p={walls:[],openings:[],elements:[]};a.setup(p);placeTemplate(a,'rect');const w=p.walls[0],opening={id:'door',wallId:w.id,type:'door',t:.5,width:.9,height:2.1,sill:0};p.openings.push(opening);
 const before=JSON.stringify(opening);a.onDown(evt(200,200));a.onMove(evt(250,250));a.onUp(evt(250,250));assert.equal(JSON.stringify(p.openings[0]),before);
 a.rotateGroup(90);assert.equal(JSON.stringify(p.openings[0]),before);near(a.groupBounds(p.walls).width,3);near(a.groupBounds(p.walls).height,4);
 const b=a.groupBounds(p.walls),tooSmall=a.groupResize(p.walls,b,'se',-b.width,-b.height,false);assert.equal(a.groupGeometryValid(tooSmall,[]),false);
 a.duplicateGroup();assert.equal(p.walls.length,8);assert.equal(p.openings.length,2);assert.notEqual(p.openings[1].wallId,opening.wallId);near(p.openings[1].width,.9);
});
test('Encaje magnético conserva el conjunto rígido y evita muros parcialmente superpuestos',()=>{
 const a=groupAPI(),p={walls:[],openings:[],elements:[]};a.setup(p);placeTemplate(a,'rect');a.snap(true);
 const b=a.groupBounds(p.walls),other=wall('other',b.right+1,b.top-2,b.right+1,b.top);
 const d=a.groupTranslation(p.walls,.88,.04,[other],.3);near(d.x,1);near(d.y,0);
 assert.equal(a.collinearOverlap(wall('1',0,0,4,0),wall('2',3,0,6,0)),true);
 assert.equal(a.collinearOverlap(wall('1',0,0,4,0),wall('2',4,0,6,0)),false);
});
test('Editar un muro del conjunto continúa uniendo sus esquinas y tabique en T, y permite agrupar una plantilla antigua sin adivinarla',()=>{
 const a=groupAPI(),p={walls:[],openings:[],elements:[]};a.setup(p);placeTemplate(a,'split');const w=p.walls[0],lines=a.connectedGroupEdit(p.walls,{...w,y1:w.y1-1,y2:w.y2-1});
 assert.equal(a.enclosures(lines).length,2);const tab=lines.find(z=>z.kind==='partition');near(tab.y1,w.y1-1);assert.equal(a.groupGeometryValid(lines,[]),true);
 const old={walls:a.templateSegments('l',{x:0,y:0},{x:4,y:3}).map((z,i)=>({...z,id:'old'+i,height:2.5,thickness:.15})),openings:[],elements:[]};a.setup(old);assert.equal(a.pickPiece({x:1,y:0}).kind,'wall');
 a.select('wall','old0');a.groupOldContour();assert.ok(old.walls.every(w=>w.groupId===old.walls[0].groupId));assert.equal(a.state().selected.kind,'group');assert.equal(a.enclosures(old.walls).length,1);
});
function sharedAPI(){
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={physicalPlan,modelGeometry,enclosures,wallMeasurements,openingCollision,doorGeometry,openingProjection,groupTranslation,groupGeometryValid,roomsWithoutAccess,removeWalls,rescaleImportedPlan,calibrated,templateSegments,
 setup:p=>{current=p;scale=50;snapEnabled=true;snapStep=.1}};})();`),context);
 return context.api;
}
const rect=(a,id,x1,y1,x2,y2)=>a.templateSegments('rect',{x:x1,y:y1},{x:x2,y:y2}).map((w,i)=>({...w,id:id+i,groupId:id,height:2.5,thickness:.15}));
test('Dos plantillas comparten una sola pared: conservan las figuras, dos estancias y no duplican mediciones',()=>{
 const a=sharedAPI(),left=rect(a,'a',0,0,4,3),right=rect(a,'b',4,0,8,3),p={id:'p',walls:[...left,...right],openings:[],elements:[]};a.setup(p);
 assert.equal(a.groupGeometryValid(right,left),true);
 assert.equal(p.walls.length,8);assert.equal(a.physicalPlan(p).walls.length,7);
 const rooms=a.enclosures(p.walls);assert.equal(rooms.length,2);near(rooms.reduce((s,r)=>s+r.area,0),24);
 near(a.wallMeasurements(p).reduce((s,w)=>s+w.length,0),25);
 const moved=right.map(w=>({...w,x1:w.x1+.8,x2:w.x2+.8}));assert.equal(a.physicalPlan({...p,walls:[...left,...moved]}).walls.length,8);
});
test('Muro parcialmente compartido y unido por un tramo puente: longitud sin duplicados y prioridad del muro anterior',()=>{
 const a=sharedAPI(),w=[wall('existing',0,0,4,0),wall('later',6,0,9,0),wall('bridge',7,0,2,0)];
 const p={id:'p',walls:w,openings:[],elements:[]};const physical=a.physicalPlan(p);
 assert.equal(physical.walls.length,1);assert.equal(physical.walls[0].id,'existing');near(physical.walls[0].x1,0);near(physical.walls[0].x2,9);
 near(a.wallMeasurements(p)[0].length,9);
 const left=rect(a,'l',0,0,4,4),right=rect(a,'r',4,1,7,3);const rooms=a.enclosures([...left,...right]);assert.equal(rooms.length,2);near(rooms.reduce((s,r)=>s+r.area,0),22);
});
test('Puerta en pared compartida: único hueco físico, cuatro giros, medición única y acceso para ambas estancias',()=>{
 const a=sharedAPI(),left=rect(a,'a',0,0,4,3),right=rect(a,'b',4,0,8,3),o={id:'door',type:'door',wallId:'b3',t:.4,width:1,height:2.1,sill:0,right:false,outside:false},p={id:'p',walls:[...left,...right],openings:[o],elements:[]};a.setup(p);
 const physical=a.physicalPlan(p),projected=physical.openings[0];assert.equal(projected.wallId,'a1');near(projected.t,.6);assert.equal(projected.right,true);assert.equal(projected.outside,true);
 const model=a.modelGeometry(p);assert.equal(model.panels.length,1);assert.equal(model.panels[0].kind,'door');
 near(a.wallMeasurements(p).reduce((s,w)=>s+w.openingArea,0),2.1);
 assert.equal(a.roomsWithoutAccess(a.enclosures(p.walls),p).length,0);
 assert.equal(a.openingCollision({...o,id:'duplicate',wallId:'a1',t:.6},p.walls,p.openings),true);
 for(const right of [false,true])for(const outside of [false,true]){
  const g=a.doorGeometry(0,0,1,0,.5,{right,outside,swingAngle:90});near(g.hinge.x,right?.5:-.5);near(g.leaf.y,outside?-1:1);
 }
 a.removeWalls(new Set(right.map(w=>w.id)));assert.equal(p.openings.length,1);assert.equal(p.openings[0].wallId,'a1');near(p.openings[0].t,.6);
});
test('El encaje prioriza el lado común completo y conserva el conjunto rígido',()=>{
 const a=sharedAPI(),left=rect(a,'a',0,0,4,3),right=rect(a,'b',5,0,9,3);a.setup({walls:[...left,...right],openings:[],elements:[]});
 const d=a.groupTranslation(right,-1.15,.02,left,.28);near(d.x,-1);near(d.y,0);
});
test('Calibración en el editor único escala el plano y el fondo juntos, no modifica alturas y marca confirmación',()=>{
 const a=sharedAPI(),p={id:'p',walls:[wall('w',0,0,4,0)],openings:[{wallId:'w',width:.8,height:2.1,t:.5}],elements:[{x:1,y:2,width:1,depth:2,height:.8}],background:{width:12,height:8,scaleConfirmed:false},sourceRoomLabels:[{x:1,y:2,text:'Cocina'}],scanReview:{gaps:[{x1:0,x2:1,y1:1,y2:1,width:1}]}};
 assert.equal(a.calibrated(p),false);assert.equal(a.rescaleImportedPlan(p,1.25),true);near(p.walls[0].x2,5);near(p.background.width,15);near(p.openings[0].width,1);near(p.openings[0].height,2.1);near(p.elements[0].depth,2.5);near(p.sourceRoomLabels[0].x,1.25);near(p.scanReview.gaps[0].width,1.25);assert.equal(a.calibrated(p),true);
 const importer=fs.readFileSync('src/modules/plans/plan-editor.js','utf8');const entry=importer.slice(importer.indexOf('async function sendToCreator'),importer.indexOf('function panel()'));
 assert.match(entry,/LQDDImportDrawing\(\{base,width,height,ratio,scaleConfirmed/);assert.doesNotMatch(entry,/askScale\(true\)/);assert.match(source,/const reopen=!!prev/);
});

test('Agrupar todo incluye interiores desconectados y mobiliario; el PDF es vectorial',()=>{
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={assignFullGroup,groupContents,moveGroupContents,technicalPlanSvg,newElement,visualElementFaces,isFullGroup};})();`),context);
 const a=context.api,p={walls:[wall('a',0,0,6,0),wall('b',6,0,6,4),wall('c',6,4,0,4),wall('d',0,4,0,0),wall('interior',2,1,2,3,'partition')],openings:[{id:'door',wallId:'a',t:.5,type:'door',width:.8,height:2.1,sill:0}],elements:[a.newElement('plant',{x:3,y:2})]};
 assert.ok(a.visualElementFaces(p.elements[0]).length>10);
 a.assignFullGroup(p,'full');assert.ok(a.isFullGroup('full',p));assert.ok(p.walls.every(w=>w.groupId==='full'));const contents=a.groupContents('full',p);a.moveGroupContents(contents,(x,y)=>({x:x+2,y:y-1}),0,p);near(p.elements[0].x,5);near(p.elements[0].y,1);assert.equal(p.openings[0].wallId,'a');
 const svg=a.technicalPlanSvg(p);assert.ok(svg.startsWith('<svg'));assert.match(svg,/<text /);assert.match(svg,/<line /);assert.doesNotMatch(svg,/data:image/);
});

test('Mover todo arrastra tabique separado y planta, pero permite editar un tramo individual',()=>{
 const a=groupAPI(),p={walls:[wall('a',0,0,6,0),wall('b',6,0,6,4),wall('c',6,4,0,4),wall('d',0,4,0,0),wall('interior',2,1,2,3,'partition')],openings:[{id:'door',wallId:'a',t:.5,type:'door',width:.8,height:2.1,sill:0}],elements:[{id:'plant',type:'plant',x:1,y:1,width:.55,depth:.55,height:1.15,angle:0}]};a.setup(p);a.select('wall','a');a.groupOldContour();a.onDown(evt(250,250));assert.equal(a.state().drag.kind,'group-move');a.onMove(evt(300,275));a.onUp(evt(300,275));near(p.walls[4].x1,3);near(p.walls[4].y1,1.5);near(p.elements[0].x,2);near(p.elements[0].y,1.5);assert.equal(p.openings[0].wallId,'a');a.filter('walls');assert.equal(a.pickPiece({x:3,y:2}).kind,'wall');
});

test('PDF técnico nativo A3: texto, escala, mediciones y descarga sin diálogo de impresión',()=>{
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},TextEncoder};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={buildTechnicalPlanPdf,newElement,enclosures};})();`),context);
 const a=context.api,p={name:'Vivienda Málaga',walls:[wall('a',0,0,10,0),wall('b',10,0,10,7),wall('c',10,7,0,7),wall('d',0,7,0,0),wall('part',6,0,6,7,'partition')],openings:[{id:'door',wallId:'a',t:.2,type:'door',width:.9,height:2.1,sill:0}],elements:[a.newElement('bed',{x:8,y:4})]};
 const pdf=Buffer.from(a.buildTechnicalPlanPdf(p,{projectName:'Reforma Málaga',date:'23/12/2026'})).toString('ascii');
 assert.match(pdf,/^%PDF-1\.4/);assert.match(pdf,/\/MediaBox \[0 0 1190\.551 841\.890\]/);assert.match(pdf,/\/Count 3\b/);assert.match(pdf,/ESCALA 1:40/);assert.match(pdf,/P01 0,90/);assert.match(pdf,/CUADROS DE MEDICIONES/);assert.doesNotMatch(pdf,/\/Subtype \/Image/);
 const offset=Number(pdf.match(/startxref\n(\d+)/)[1]);assert.equal(pdf.slice(offset,offset+4),'xref');
 const method=source.slice(source.indexOf('function printPlan(){'),source.indexOf('function draw(options={})'));assert.match(method,/application\/pdf/);assert.match(method,/a\.download/);assert.doesNotMatch(method,/window\.open|\.print\(/);
});

test('PDF técnico: estancia en L, superficie útil, numeración global y geometría intacta',()=>{
 const context={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{},TextEncoder};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,`globalThis.api={buildTechnicalPlanPdf,newElement,enclosures,pdfUsefulArea,pdfWallPoly,pdfWallJoins};})();`),context);
 const a=context.api,pts=[[0,0],[6,0],[6,3],[3,3],[3,6],[0,6]],walls=pts.map((p,i)=>({...wall('w'+i,...p,...pts[(i+1)%pts.length]),thickness:.2}));
 const room=a.enclosures(walls)[0],footprints=walls.map(w=>a.pdfWallPoly(w)).concat(a.pdfWallJoins(walls));
 near(room.area,27);near(a.pdfUsefulArea(room,footprints),24.64);
 const p={name:'origen.pdf',walls,openings:[],elements:Array.from({length:34},(_,i)=>a.newElement('chair',{x:.5+(i%5)*.4,y:.5+Math.floor(i/5)*.4}))};const before=JSON.stringify(p);
 const pdf=Buffer.from(a.buildTechnicalPlanPdf(p,{projectName:'Proyecto prueba',client:'Cliente prueba',author:'Autor prueba',address:'Direccion prueba',northAngle:30})).toString('ascii');
 assert.equal(JSON.stringify(p),before);assert.match(pdf,/\/Count 4\b/);for(let i=1;i<=4;i++)assert.match(pdf,new RegExp('Hoja 0'+i+'/04'));
 assert.match(pdf,/TOTAL ÚTIL|TOTAL \\332TIL/);assert.match(pdf,/24,64/);assert.match(pdf,/Cliente prueba/);assert.match(pdf,/Autor prueba/);assert.match(pdf,/Direccion prueba/);assert.doesNotMatch(pdf,/origen\.pdf|\/Subtype \/Image/);
});
