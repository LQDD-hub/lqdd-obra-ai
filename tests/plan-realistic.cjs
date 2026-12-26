const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 // A tiny CanvasTexture test double: actual Three scene, geometry/materials,
 // no hardware WebGL dependency in the normal test suite.
 const ctx2d={fillRect(){},strokeRect(){},beginPath(){},moveTo(){},bezierCurveTo(){},stroke(){},lineTo(){},closePath(){},fill(){},save(){},restore(){},translate(){},rotate(){}};
 global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx2d})};
 const renderer=await import('../src/modules/plans/plan-realistic.mjs');
 const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{},requestAnimationFrame:()=>1,cancelAnimationFrame(){}};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-designer.js'),'utf8'),ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,"window.test3d={enclosures,elementCatalog,realisticData,newElement,visualElementFaces,wallPalette,wallMaterials,floorFinishes,setRoomFinish,modelZoomAt,wallFaceKey,realisticWallPieces,humanPlacementMode,joystickLookAt,joystickVector,realisticCatalogGroups,realisticCatalogOptions,chooseRealisticCatalog,moveFixture(item){\n const nodes=new Map(),node=key=>{if(!nodes.has(key))nodes.set(key,{value:\"\",textContent:\"\",hidden:false,dataset:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},classList:{toggle(){}},querySelector:node});return nodes.get(key)};\n root={querySelector:node,querySelectorAll:()=>[],isConnected:true};document.querySelector=node;projectId=\"fixture\";window.LQDDPlanCreatorProjectId=()=>projectId;node(\"#planCreatorPanel\").open=true;node(\"#pcEditorDrawer\").dataset={panel:\"model\"};current=fresh();current.elements=[item];current.layers={};realisticEye=false;realisticOverviewEdit=true;modelViewPlanId=current.id;modelView={zoom:1,x:0,y:0};modelYaw=45;modelPitch=43;modelMode=\"realistic\";realisticSelected=item.id;realisticEdit=\"\";undoStack=[];redoStack=[];\n realisticModule={dispose(){},floorPoint:(canvas,x,y)=>({x,y}),validatePlacement:(canvas,data,o)=>o.x<0?\"Posición no válida\":\"\",pick:(canvas,x,y)=>x===2&&y===2?item.id:null,pickWallFace:(canvas,x)=>({roomKey:\"room\",key:x===1?\"w1\":x===2?\"w2\":\"w1-back\",wallId:x===2?\"wall2\":\"wall1\",side:x===3?\"negative\":\"positive\"})};\n draw=()=>{};drawModel=()=>{};renderSelection=()=>{};persist=()=>true;updateHistoryButtons=()=>{};\n const events=new Map(),cv=node(\"#pcRealisticCanvas\");Object.assign(cv,{id:\"pcRealisticCanvas\",isConnected:true,getBoundingClientRect:()=>({left:0,top:0,width:390,height:480}),setPointerCapture(){},addEventListener:(type,fn)=>events.set(type,fn)}); bindModelCanvasGesture(cv);const pointer=(type,x,y,pointerId=1)=>events.get(type)({type,pointerId,pointerType:\"touch\",button:0,clientX:x,clientY:y});\n return {pointer,human:()=>{realisticEye=true;realisticEdit=\"\";realisticWall=\"\"},back:window.LQDDPlanBack,drawer:()=>node(\"#pcEditorDrawer\").hidden,action:realisticAction,catalog:chooseRealisticCatalog,catalogState:()=>({type:node(\"#pcRealisticCatalog\").value,label:node(\"#pcRealisticCatalogLabel\").textContent,open:node(\"#pcRealisticCatalogMenu\").dataset.expanded===\"true\"}),brush:(color)=>{setWallBrush(color,\"matte\");applyWallBrush()},decor:()=>current.wallDecorFaces,tap:(x,y)=>realisticTap(node(\"#pcRealisticCanvas\"),x,y),state:()=>({mode:realisticEdit,eye:realisticEye,camera:realisticCameraOpen,yaw:modelYaw,zoom:modelView.zoom,item:current.elements[0],count:current.elements.length,selected:realisticSelected,pressed:node('[data-pc-real-edit=\"move\"]').attrs[\"aria-pressed\"]})};\n}};})();"),ctx);
 const nav=ctx.test3d.moveFixture({id:'c',type:'chair',x:2,y:2,width:.5,depth:.5,height:.8,angle:0});
 nav.action('paint');nav.tap(1,1);nav.brush('#22aabb');const decorBefore=JSON.stringify(nav.decor());
 nav.human();assert.equal(nav.state().eye,true);nav.action('paint');nav.tap(2,1);assert.equal(JSON.stringify(nav.decor()),decorBefore);assert.equal(nav.drawer(),false);
 assert.equal(nav.back(),true);assert.equal(nav.state().eye,false);assert.equal(nav.drawer(),false);assert.equal(JSON.stringify(nav.decor()),decorBefore);assert.equal(nav.state().mode,'');
 assert.equal(nav.back(),true);assert.equal(nav.drawer(),true);
 console.log('PASS phone back: human view to 3D overview, second back closes 3D drawer, decor retained.');
 const groups=ctx.test3d.realisticCatalogGroups(),byName=new Map(groups),ids=groups.flatMap(([,items])=>items.map(([id])=>id));
 const expected=Object.entries(ctx.test3d.elementCatalog).filter(([id,data])=>!['custom','upperCabinet','showerColumn','showerScreen'].includes(id)&&!['Construcción','Instalaciones'].includes(data[1])).map(([id])=>id);
 assert.equal(ids.length,expected.length);assert.equal(new Set(ids).size,expected.length);assert(expected.every(id=>ids.includes(id)));
 assert(byName.get('Salón').some(([id])=>id==='sofa'));assert(byName.get('Cocina').some(([id])=>id==='fridge'));assert(byName.get('Dormitorio y despacho').some(([id])=>id==='bed'));
 const html=ctx.test3d.realisticCatalogOptions();assert.equal((html.match(/<div class="pc-real-catalog-group"/g)||[]).length,groups.length);assert.equal((html.match(/data-pc-catalog-group aria-expanded="false"/g)||[]).length,groups.length);assert.equal((html.match(/pc-real-catalog-items" hidden/g)||[]).length,groups.length);
 const cat=ctx.test3d.moveFixture({id:'c',type:'chair',x:2,y:2,width:.5,depth:.5,height:.8,angle:0});cat.action('add');assert.equal(cat.catalogState().open,true);
 cat.catalog('sofa');assert.equal(cat.catalogState().type,'sofa');assert.equal(cat.catalogState().label,'Sofá');assert.equal(cat.catalogState().open,false);
 cat.catalog('pillar');assert.equal(cat.catalogState().type,'sofa');cat.tap(1,1);assert.equal(cat.state().count,2);
 cat.action('add');assert.equal(cat.catalogState().type,'');cat.tap(2,2);assert.equal(cat.state().selected,'c');assert.equal(cat.state().mode,'');assert.equal(cat.state().count,2);
 cat.action('move');assert.equal(cat.state().mode,'move');cat.action('move');cat.action('add');cat.catalog('sofa');cat.tap(2,2);assert.equal(cat.state().selected,'c');assert.equal(cat.state().count,2);
 assert.equal(cat.state().mode,'');
 cat.action('add');cat.catalog('sofa');const yaw0=cat.state().yaw;
 cat.pointer('pointerdown',30,40);cat.pointer('pointermove',90,45);cat.pointer('pointerup',90,45);
 assert.notEqual(cat.state().yaw,yaw0);assert.equal(cat.state().count,2);assert.equal(cat.state().mode,'add');
 const zoom0=cat.state().zoom;cat.pointer('pointerdown',100,100,1);cat.pointer('pointerdown',140,100,2);cat.pointer('pointermove',180,100,2);cat.pointer('pointerup',180,100,2);cat.pointer('pointerup',100,100,1);
 assert(cat.state().zoom>zoom0);assert.equal(cat.state().count,2);assert.equal(cat.state().mode,'add');
 cat.pointer('pointerdown',2,2);cat.pointer('pointerup',2,2);assert.equal(cat.state().selected,'c');assert.equal(cat.state().mode,'');
 cat.action('move');const turn=cat.state().yaw;cat.pointer('pointerdown',40,40);cat.pointer('pointermove',90,40);cat.pointer('pointerup',90,40);assert.notEqual(cat.state().yaw,turn);assert.equal(cat.state().item.x,2);assert.equal(cat.state().mode,'move');
 assert(fs.readFileSync(require.resolve('../src/modules/plans/workflow.css'),'utf8').includes('.pc-real-catalog-group{display:block;flex:0 0 auto;'));
 console.log('PASS folding room catalog, free-surface placement, selecting existing furniture from Add, category rows cannot shrink.');
 const plan=ctx.LQDDModelPreview.create('living'),[room]=ctx.test3d.enclosures(plan.walls);
 plan.elements=[];plan.roomUses[room.key]='livingKitchen';plan.roomNames[room.key]='Salón-cocina';
 const rooms=ctx.LQDDPlanDesigner.identify(plan,[room]);
 const layout=ctx.LQDDPlanDesigner.furnish(plan,rooms,ctx.test3d.elementCatalog,'comfort');
 plan.elements=layout.items.map((o,i)=>({...o,id:'placed'+i}));
 const before=JSON.stringify(plan),data=ctx.test3d.realisticData(plan,room),state=renderer.createSceneGraph(data);
 assert.equal(JSON.stringify(plan),before);assert.equal(data.rooms.length,1);
 for(const type of ['sofa','tv','fridge','sink','hob'])assert(plan.elements.some(o=>o.type===type),type);
 assert(state.walls.length>=4);assert(state.materials.size>8);assert(state.textures.size>=2);
 let count=0;state.world.traverse(o=>{if(!o.isMesh)return;count++;const a=o.geometry.attributes.position.array;assert(a.length>0&&a.every(Number.isFinite));});
 assert(count>12);assert.equal(renderer.updateView(state,{yaw:45,pitch:52,zoom:1,eye:false},390,480).eye,false);
 assert(state.walls.some(w=>w.full.visible)&&state.walls.some(w=>w.cut.visible));
 assert.equal(renderer.updateView(state,{yaw:45,pitch:52,zoom:1,eye:true},390,480).eye,true);
 assert(state.walls.every(w=>w.full.visible));assert(Math.abs(state.camera.position.y-1.58)<1e-6);assert(state.ceilings.visible);
 const anchor=state.camera.position.clone(),quaternion=state.camera.quaternion.clone();
 renderer.updateView(state,{yaw:100,pitch:57,zoom:1,eye:true},390,480);
 assert(state.camera.position.distanceTo(anchor)<1e-8);assert(state.camera.quaternion.angleTo(quaternion)>.2);
 // Whole-floor entry chooses a viable room even without a selected room.
 const other={key:'other',name:'Otro dormitorio',area:8,points:[{x:6,y:0},{x:8,y:0},{x:8,y:4},{x:6,y:4}],height:2.5,finish:'wood',color:'#d4ae83'};
 const multi=renderer.createSceneGraph({...data,rooms:[other,...data.rooms]});
 const eye=renderer.updateView(multi,{yaw:45,pitch:52,zoom:1,eye:true},390,480);
 assert(eye.eye);assert.equal(eye.roomName,'Salón-cocina');
 renderer.updateView(multi,{yaw:45,pitch:52,zoom:1,eye:false},360,700);
 assert(!multi.ceilings.visible);multi.camera.updateMatrixWorld(true);
 const b=multi.b,V=multi.camera.position.constructor;
 for(const x of [-b.width/2,b.width/2])for(const y of [0,b.height])for(const z of [-b.depth/2,b.depth/2]){const p=new V(x,y,z).project(multi.camera);assert(Math.abs(p.x)<1&&Math.abs(p.y)<1,'portrait fit')}

 // Portrait overview keeps the projected scene centered at all zoom levels.
 for(const yaw of [0,45,115,270])for(const zoom of [.98,2.45,4]){
  for(const [panX,panY] of [[0,0],[.12,-.08]]){
   renderer.updateView(multi,{yaw,pitch:52,zoom,eye:false,x:panX,y:panY},390,680);
   const pts=[];for(const x of [-b.width/2,b.width/2])for(const y of [0,b.height])for(const z of [-b.depth/2,b.depth/2])pts.push(new V(x,y,z).project(multi.camera));
   for(const [axis,expected] of [['x',2*panX],['y',-2*panY]]){
    const vals=pts.map(p=>p[axis]);assert(Math.abs((Math.min(...vals)+Math.max(...vals))/2-expected)<1e-8,'centered projection '+axis);
   }
  }
 }
 const pureZoom=ctx.test3d.modelZoomAt({zoom:1,x:0,y:0},2.45,{x:-.3,y:.1});assert.equal(pureZoom.x,0);assert.equal(pureZoom.y,0);
 const movedZoom=ctx.test3d.modelZoomAt({zoom:1,x:.12,y:-.09},2.45);assert.equal(movedZoom.x,.12);assert.equal(movedZoom.y,-.09);
 console.log('PASS centered portrait zoom and independent screen-space pan.');
 // Wide room with two tall cabinets near a corner: eye must be clear
 // of the furniture and look down an unobstructed ray into the usable room.
 const blocked={rooms:[{name:'Salón',area:25,height:2.5,points:[{x:0,y:0},{x:5,y:0},{x:5,y:5},{x:0,y:5}]}],boxes:[],panels:[],objects:[{type:'wardrobe',x:3.8,y:4.2,width:1.4,depth:.6,height:2.1,angle:0,faces:[]},{type:'wardrobe',x:4.4,y:3.5,width:1.4,depth:.6,height:2.1,angle:90,faces:[]}]};
 const safe=renderer.createSceneGraph(blocked);assert(renderer.updateView(safe,{yaw:45,pitch:52,zoom:1,eye:true},390,480).eye);
 const a=safe.eyeAnchor;
 for(const o of blocked.objects){const d=a.eye.x-o.x,e=a.eye.y-o.y,t=o.angle*Math.PI/180;assert(Math.hypot(Math.max(0,Math.abs(d*Math.cos(t)+e*Math.sin(t))-o.width/2),Math.max(0,Math.abs(-d*Math.sin(t)+e*Math.cos(t))-o.depth/2))>=.35)}
 assert(Math.hypot(a.target.x-a.eye.x,a.target.y-a.eye.y)>=1.15);
 // A two-room walkthrough passes the real doorway, not the solid wall.
 const rect=(name,x1,x2)=>({key:name,name,height:2.5,points:[{x:x1,y:0},{x:x2,y:0},{x:x2,y:4},{x:x1,y:4}]});
 const wall=(y1,y2,z0=0)=>({a:{x:4,y:y1},b:{x:4,y:y2},z0,z1:2.5,thickness:.15});
 const tourData={rooms:[rect('Salón',0,4),rect('Pasillo',4,8)],boxes:[wall(0,1.5),wall(2.5,4),wall(1.5,2.5,2.1)],panels:[],objects:[{type:'wardrobe',x:6.5,y:2,width:1,depth:1,height:2,angle:0,faces:[]}]};
 const tour=renderer.createSceneGraph(tourData),v={eye:true,yaw:0,pitch:52,zoom:1};
 const place=(x,y)=>{tour.eyeAnchor={eye:{x,y},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'}};
 place(3.5,2);assert(renderer.walkEye(tour,v,1,0,1).moved);assert.equal(tour.eyeAnchor.roomName,'Pasillo');
 renderer.updateView(tour,v,390,480);assert.equal(tour.camera.position.y,1.58);
 assert(renderer.walkEye(tour,v,1,0,1).moved);assert(renderer.walkEye(tour,v,1,0,1).blocked);assert(tour.eyeAnchor.eye.x<=5.82);
 place(3.5,.75);assert(renderer.walkEye(tour,v,1,0,1).blocked);assert(tour.eyeAnchor.eye.x<4);
 place(.5,2);assert(renderer.walkEye(tour,v,-1,0,1).blocked);assert(tour.eyeAnchor.eye.x>=.17);
 place(2,2);assert(renderer.walkEye(tour,v,0,1,.3).moved);assert(tour.eyeAnchor.eye.y>2);
 tourData.panels.push({kind:'door',a:{x:4,y:1.5},b:{x:4,y:2.5},z0:0,z1:2.1});
 place(3.5,2);assert(renderer.walkEye(tour,v,1,0,1).blocked);assert(tour.eyeAnchor.eye.x<4);
 // A narrow real door (60 cm), closed leaf and off-centre approach open
 // automatically in the virtual visit, without mutating the plan geometry.
 const leaf={kind:'door',wallId:'divider',a:{x:4,y:1.7},b:{x:4,y:2.3},jambA:{x:4,y:1.7},jambB:{x:4,y:2.3},tourLeaf:{x:4.6,y:1.7},z0:0,z1:2.1,thickness:.15};
 const narrowData={rooms:tourData.rooms,boxes:[{...wall(0,1.7),wallId:'divider'},{...wall(2.3,4),wallId:'divider'},{...wall(1.7,2.3,2.1),wallId:'divider'}],panels:[leaf],objects:[]};
 const original=JSON.stringify(narrowData),narrow=renderer.createSceneGraph(narrowData);
 narrow.eyeAnchor={eye:{x:3.4,y:2.19},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 const step=renderer.walkEye(narrow,v,1,0,1);assert(step.moved);assert(step.opened);assert.equal(narrow.eyeAnchor.roomName,'Pasillo');
 renderer.updateView(narrow,v,390,480);assert(narrow.camera.fov>85);assert(narrow.doorMeshes.get(leaf).some(m=>Math.abs(m.rotation.y)>1));
 assert.equal(JSON.stringify(narrowData),original);
 renderer.updateView(narrow,{...v,eye:false},390,480);assert.equal(narrow.openDoors.size,1);assert(narrow.doorMeshes.get(leaf).every(m=>Math.abs(m.rotation.y)>1));
 assert.equal(renderer.toggleDoorState(narrow,leaf).opened,false);assert.equal(narrow.openDoors.size,0);
 // Edit a door in the overhead view without an eye anchor, then walk past its open leaf.
 assert.equal(renderer.toggleDoorState(narrow,leaf).opened,true);
 narrow.eyeAnchor={eye:{x:4.34,y:1.88},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Pasillo'};
 const escape=renderer.walkEye(narrow,v,1,0,.50);assert(escape.moved&&!escape.blocked);assert(narrow.eyeAnchor.eye.x>4.8);
 // An imported gap between room polygons does not block a real open doorway.
 const separated=renderer.createSceneGraph({...narrowData,rooms:[rect('Salón',0,3.8),rect('Pasillo',4.2,8)]});
 separated.eyeAnchor={eye:{x:3.4,y:2},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 assert(renderer.walkEye(separated,v,1,0,1.1).moved);assert(separated.eyeAnchor.eye.x>4.4);assert.equal(separated.eyeAnchor.roomName,'Pasillo');
 const exterior=renderer.createSceneGraph({...narrowData,rooms:[rect('Salón',0,4)]});
 exterior.eyeAnchor={eye:{x:3.4,y:2},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 assert(renderer.walkEye(exterior,v,1,0,1).moved);assert(exterior.eyeAnchor.eye.x>4.3);assert.equal(exterior.eyeAnchor.roomName,'Acceso');
 assert(renderer.walkEye(exterior,v,1,0,2).blocked);assert(exterior.eyeAnchor.eye.x<5.15);
 assert(renderer.walkEye(exterior,v,-1,0,1.4).moved);assert.equal(exterior.eyeAnchor.roomName,'Salón');
 console.log('PASS real doorway threshold across separated room polygons and bounded exterior access.');
 // A diagonal collision against the wall must still allow tangential movement.
 place(3.74,.65);const sliding=renderer.walkEye(tour,v,1,1,.65);assert(sliding.moved);assert(tour.eyeAnchor.eye.x<4&&tour.eyeAnchor.eye.y>.95);

 assert.equal(JSON.stringify(plan),before);
 // New decor catalog renders finite, non-empty mesh sets and preserves element IDs.
 const modern=['chaise','sectional','bouclé','ottoman','nestingTable','sideboard','bookcase','console','fireplace','floorLamp','oliveTree','vase','designerRug','desk','officeChair','nightstand','dresser','upholsteredBed','diningOval','diningChair','barStool','outdoorChair','outdoorLounger'];
 for(const type of modern){const o=ctx.test3d.newElement(type,{x:2,y:2});assert(o,type);const faces=ctx.test3d.visualElementFaces(o);assert(faces.length>=7,type);assert(faces.every(f=>f.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite))),type)}
 const item={id:'chair',type:'chair',x:2,y:2,width:.5,depth:.5,height:.8,angle:0,faces:[]};
 const placement={...narrowData,objects:[item]};
 const check=o=>renderer.placementError(placement,o);
 assert.equal(check({...item,id:'new',x:1,y:1}),'');
 assert.match(check({...item,id:'new'}),/choca/);
 assert.equal(check({...item,angle:45}),'');
 assert.match(check({...item,x:4,y:2}),/dentro|puerta/);
 assert.match(check({...item,x:3.85,y:.8}),/dentro|muro/);
 assert.match(renderer.placementError(placement,{...item,x:1,y:1},{x:1,y:1}),/caminar/);
 assert.equal(check({...item,id:'rug',type:'designerRug',height:.025}),'');
 const savedDoorPlan=ctx.LQDDModelPreview.create('living'),savedDoor=savedDoorPlan.openings.find(o=>o.type==='door'),originalSwing=savedDoor.swingAngle;
 savedDoor.viewOpen=true;assert(ctx.test3d.realisticData(savedDoorPlan,null).panels.find(p=>p.openingId===savedDoor.id).initiallyOpen);
 savedDoor.viewOpen=false;assert(!ctx.test3d.realisticData(savedDoorPlan,null).panels.find(p=>p.openingId===savedDoor.id).initiallyOpen);assert.equal(savedDoor.swingAngle,originalSwing);
 const decorated=ctx.LQDDModelPreview.create('living');decorated.elements=[ctx.test3d.newElement('floorLamp',{x:1,y:1})];decorated.wallDecor={[decorated.walls[0].id]:{color:'#52765c',material:'wood'}};
 const rendered=ctx.test3d.realisticData(decorated,null);assert.equal(rendered.objects[0].id,decorated.elements[0].id);assert(rendered.boxes.some(b=>b.decor?.color==='#52765c'));
 const decoratedScene=renderer.createSceneGraph(rendered);assert(decoratedScene.materials.has('wood|#52765c|1'));assert(decoratedScene.objectGroups.has(decorated.elements[0].id));
 for(const preset of ['top','construction','interior','realistic']){
  renderer.updateView(decoratedScene,{eye:false,preset,yaw:45,pitch:preset==='top'?88:72,zoom:1},390,480);
  assert(decoratedScene.objectGroups.get(decorated.elements[0].id).visible);
  assert(decoratedScene.materials.has('wood|#52765c|1'));
  assert(!decoratedScene.ceilings.visible);
 }

 // Diagonal pressure against a wall slides along the free axis without crossing it.
 const slideData={rooms:[rect('Salón',0,4)],boxes:[{...wall(0,4),wallId:'divider'}],panels:[],objects:[]};
 const start={...item,x:3,y:1},slid=renderer.slidePlacement(slideData,start,{x:4.7,y:3.3});
 assert(slid.x<=3.677&&slid.y>3.18,JSON.stringify(slid));assert.equal(renderer.placementError(slideData,slid),'');
 const turned=renderer.nearestPlacement(slideData,{...item,x:3.65,y:2,angle:45},null,.45);
 assert(turned&&turned.x<3.65);assert.equal(renderer.placementError(slideData,turned),'');
 const viewRect={getBoundingClientRect:()=>({left:0,top:0,width:390,height:480})};
 const wallScene=renderer.createSceneGraph({...slideData,boxes:slideData.boxes.map(b=>({...b,decor:{color:'#196faf',material:'matte'}}))});
 wallScene.eyeAnchor={eye:{x:2,y:1},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 renderer.updateView(wallScene,{eye:true,yaw:0,pitch:52,zoom:1},390,480);
 assert.equal(renderer.wallAt(wallScene,viewRect,195,240),'divider');assert(wallScene.materials.has('matte|#196faf|1'));
 const doorScene=renderer.createSceneGraph(narrowData);doorScene.eyeAnchor={eye:{x:2,y:2},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 renderer.updateView(doorScene,{eye:true,yaw:0,pitch:52,zoom:1},390,480);
 const hitDoor=renderer.doorAt(doorScene,viewRect,195,240);assert.equal(hitDoor,leaf);
 assert.equal(renderer.toggleDoorState(doorScene,hitDoor).opened,true);assert(doorScene.openDoors.has(leaf));
 assert.equal(renderer.doorAt(doorScene,viewRect,195,240),leaf);
 assert.equal(renderer.toggleDoorState(doorScene,leaf).opened,false);assert(!doorScene.openDoors.has(leaf));
 const visualOpen={...leaf,openingId:'d',initiallyOpen:true};
 const visualScene=renderer.createSceneGraph({...narrowData,panels:[visualOpen]});
 renderer.updateView(visualScene,{...v,eye:false,preset:'top',pitch:88},390,480);assert(visualScene.openDoors.has(visualOpen));
 assert.equal(renderer.toggleDoorState(visualScene,visualOpen).opened,false);
 renderer.updateView(visualScene,{...v,eye:true},390,480);assert(!visualScene.openDoors.has(visualOpen));
 const savedOpen={...leaf,b:leaf.tourLeaf},openScene=renderer.createSceneGraph({...narrowData,panels:[savedOpen]});
 openScene.eyeAnchor={eye:{x:2,y:2},heading:Math.PI/2,yaw:0,pitch:52,roomName:'Salón'};
 renderer.updateView(openScene,{eye:true,yaw:0,pitch:52,zoom:1},390,480);
 assert(openScene.doorMeshes.get(savedOpen).some(m=>Math.abs(m.rotation.y)>1));
 renderer.toggleDoorState(openScene,savedOpen);assert(openScene.doorMeshes.get(savedOpen).every(m=>Math.abs(m.rotation.y)<.001));
 renderer.toggleDoorState(openScene,savedOpen);assert(openScene.doorMeshes.get(savedOpen).some(m=>Math.abs(m.rotation.y)>1));
 assert.equal(ctx.test3d.wallPalette.length,96);assert.equal(new Set(ctx.test3d.wallPalette.map(c=>c.color)).size,96);
 const paint=ctx.test3d.moveFixture({...item});paint.action('paint');paint.brush('#175adb');paint.tap(1,1);
 assert.equal(paint.decor().w1.color,'#175adb');assert.equal(paint.state().mode,'paint');
 paint.tap(2,1);assert.equal(paint.decor().w2.color,'#175adb');assert(!paint.decor()['w1-back']);paint.brush('#c7a19b');assert.equal(paint.decor().w2.color,'#c7a19b');
 paint.action('undo');assert.equal(paint.decor().w2.color,'#175adb');
 paint.action('paint');paint.action('paint');paint.tap(1,1);paint.brush('#2f8a47');assert.equal(paint.decor().w1.color,'#2f8a47');
 // Camera remains available and does not change modes while painting or changing flooring.
 const eyeBefore=paint.state().eye,yawBefore=paint.state().yaw;
 paint.action('camera');assert.equal(paint.state().eye,eyeBefore);assert.equal(paint.state().mode,'paint');assert.equal(paint.state().camera,true);
 paint.action('camera-right');assert.equal(paint.state().yaw,(yawBefore+15)%360);assert.equal(paint.state().mode,'paint');
 paint.action('camera-out');assert(paint.state().zoom<1);assert.equal(paint.state().mode,'paint');
 // New swatch after turning must not recolour a wall behind the camera.
 const paintedBefore=JSON.stringify(paint.decor());paint.brush('#aabbcc');assert.equal(JSON.stringify(paint.decor()),paintedBefore);
 paint.tap(3,1);assert.equal(paint.decor()['w1-back'].color,'#aabbcc');assert.equal(paint.decor().w1.color,'#2f8a47');
 assert(ctx.test3d.humanPlacementMode('move'));assert(!ctx.test3d.humanPlacementMode('add'));assert(!ctx.test3d.humanPlacementMode('paint'));assert(!ctx.test3d.humanPlacementMode('floor'));
 paint.action('floor');assert.equal(paint.state().mode,'floor');
 paint.action('camera-left');assert.equal(paint.state().yaw,yawBefore);assert.equal(paint.state().mode,'floor');
 paint.action('camera');assert.equal(paint.state().eye,false);assert.equal(paint.state().mode,'floor');
 // The joystick is analogue and diagonal movement has unit direction length.
 const stick=ctx.test3d.joystickVector,lookStick=ctx.test3d.joystickLookAt;
 assert(lookStick(1,52,stick(100,0,32),75).yaw>350);
 assert(lookStick(359,52,stick(-100,0,32),75).yaw<10);
 // Assert the real camera turns in screen space, not just numeric yaw.
 // At several headings, right/left must agree with camera local +X/-X.
 const controlScene=renderer.createSceneGraph({rooms:[rect('Control',0,8)],boxes:[],panels:[],objects:[]});
 for(const heading of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const start={eye:true,yaw:45,pitch:52,zoom:1};
  controlScene.eyeAnchor={eye:{x:4,y:2},heading,yaw:Math.PI/4,pitch:52,roomName:'Control'};
  renderer.updateView(controlScene,start,390,680);
  const camera=controlScene.camera,origin=camera.position.clone(),V=camera.position.constructor;
  const right=new V(1,0,0).applyQuaternion(camera.quaternion),up=new V(0,1,0).applyQuaternion(camera.quaternion);
  const forward=camera.getWorldDirection(new V());
  for(const [x,y,axis,sign] of [[100,0,right,1],[-100,0,right,-1],[0,-100,up,1],[0,100,up,-1]]){
   const next=lookStick(start.yaw,start.pitch,stick(x,y,32),75);
   renderer.updateView(controlScene,{...start,...next},390,680);
   const direction=camera.getWorldDirection(new V());
   assert(direction.clone().sub(forward).dot(axis)*sign>0,'Expected direction relative to the camera');
   assert(camera.position.distanceTo(origin)<1e-8);
  }
  renderer.updateView(controlScene,start,390,680);
  const beforeWalk={...controlScene.eyeAnchor.eye};
  assert(renderer.walkEye(controlScene,start,0,1,.3).moved);
  const delta=new V(controlScene.eyeAnchor.eye.x-beforeWalk.x,0,controlScene.eyeAnchor.eye.y-beforeWalk.y);
  assert(delta.dot(right)>.25,'Walking right must still follow camera right');
 }
 // Touch drag in human mode follows the same direction as the joystick.
 const humanControl=ctx.test3d.moveFixture({...item});humanControl.human();
 const initialYaw=humanControl.state().yaw;
 humanControl.pointer('pointerdown',100,100);humanControl.pointer('pointermove',140,100);humanControl.pointer('pointerup',140,100);
 assert((initialYaw-humanControl.state().yaw+360)%360>0&&(initialYaw-humanControl.state().yaw+360)%360<90);
 assert.equal(lookStick(0,77,stick(0,-100,32),75).pitch,78);
 assert.equal(lookStick(0,23,stick(0,100,32),75).pitch,22);
 assert.equal(stick(0,0,32).speed,0);assert.equal(stick(2,2,32).speed,0);
 assert(stick(0,-16,32).speed>0&&stick(0,-16,32).speed<1);
 assert.equal(stick(0,-100,32).forward,1);assert.equal(stick(100,0,32).strafe,1);
 const diag=stick(100,-100,32);assert.equal(diag.speed,1);assert(Math.abs(Math.hypot(diag.forward,diag.strafe)-1)<1e-9);
 place(2,2);assert(renderer.walkEye(tour,v,diag.forward,diag.strafe,.30).moved);
 assert(Math.abs(Math.hypot(tour.eyeAnchor.eye.x-2,tour.eyeAnchor.eye.y-2)-.30)<1e-8);
 assert(tour.eyeAnchor.eye.x>2&&tour.eyeAnchor.eye.y>2);
 const sizeFixture=ctx.test3d.moveFixture({...item});
 sizeFixture.action('move');sizeFixture.action('size-up');
 assert.equal(sizeFixture.state().item.width,.55);assert.equal(sizeFixture.state().item.depth,.55);assert.equal(sizeFixture.state().item.height,.88);
 assert.equal(sizeFixture.state().item.x,item.x);assert.equal(sizeFixture.state().mode,'move');
 sizeFixture.action('size-down');assert.equal(sizeFixture.state().item.width,.5);assert.equal(sizeFixture.state().item.height,.8);
 sizeFixture.action('undo');assert.equal(sizeFixture.state().item.width,.55);
 // A larger object cannot go through a wall or exceed the ceiling.
 assert(renderer.placementError(placement,{...item,x:3.85,width:.7}));
 assert(renderer.placementError(placement,{...item,height:3}));
 console.log('PASS proportional joystick, diagonal human walking, furniture sizing and undo.');
 const move=ctx.test3d.moveFixture({...item});
 move.action('move');assert.equal(move.state().mode,'move');assert.equal(move.state().pressed,'true');
 move.tap(1,1);assert.equal(move.state().item.x,1);assert.equal(move.state().mode,'move');assert.equal(move.state().pressed,'true');
 move.tap(3,2);assert.equal(move.state().item.x,3);assert.equal(move.state().mode,'move');
 move.tap(-1,2);assert.equal(move.state().item.x,3);assert.equal(move.state().mode,'move');
 move.action('right');assert.equal(move.state().item.angle,15);assert.equal(move.state().mode,'move');
 move.action('undo');assert.equal(move.state().item.angle,0);assert.equal(move.state().mode,'move');
 move.action('move');assert.equal(move.state().mode,'');assert.equal(move.state().pressed,'false');
 move.tap(2,2);assert.equal(move.state().item.x,3);
 // Wider horizontal field, bounded perspective and unchanged camera position.
 const cam=wallScene.camera.position.clone();
 renderer.updateView(wallScene,{eye:true,yaw:0,pitch:52,zoom:1},390,680);
 const fov1=wallScene.camera.fov;assert(fov1>110);
 renderer.updateView(wallScene,{eye:true,yaw:0,pitch:52,zoom:.4},390,680);
 assert(wallScene.camera.fov>fov1&&wallScene.camera.fov<=145);
 assert(wallScene.camera.position.distanceTo(cam)<1e-8);
 renderer.updateView(wallScene,{eye:true,yaw:0,pitch:52,zoom:1},390,480);
 assert.equal(renderer.wallAt(wallScene,viewRect,195,240),'divider');
 assert.equal(renderer.floorRoomAt(wallScene,viewRect,195,450),slideData.rooms[0].key);
 const newTypes=['wallClock','wallArt','wallMirrorRound','wallShelf','wallSconce','wallPanel','readingChair','glassTable','mediaUnit','displayCabinet','shoeCabinet','coatStand','wardrobeWhite','vanityDesk','crib','laundryTower','dishwasher','ovenTower','kitchenCart','bathCabinet','towelRack','freestandingTub','outdoorSet','patioTable','tallPlanter'];
 for(const type of newTypes){const o=ctx.test3d.newElement(type,{x:2,y:2}),faces=ctx.test3d.visualElementFaces(o);assert(faces.length>=1,type);assert(faces.every(f=>f.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite))),type);const d={...slideData,objects:[{...o,faces}]};assert(renderer.createSceneGraph(d).objectGroups.has(o.id),type);}
 const testPlan=ctx.LQDDModelPreview.create('living'),testRoom=ctx.test3d.enclosures(testPlan.walls)[0];
 assert(Object.keys(ctx.test3d.floorFinishes).length>=25);assert(Object.keys(ctx.test3d.wallMaterials).length>=16);
 for(const [finish,[,color,kind]] of Object.entries(ctx.test3d.floorFinishes)){
  if(finish==='none')continue;ctx.test3d.setRoomFinish(testPlan,testRoom.key,finish);
  const d=ctx.test3d.realisticData(testPlan,null);assert(d.rooms.some(r=>r.finish===kind&&r.color===color),finish);
  const scene=renderer.createSceneGraph(d);assert(scene.materials.has(kind+'|'+color+'|1'),finish);
 }
 for(const [material,[,tint]] of Object.entries(ctx.test3d.wallMaterials)){
  const color=tint||'#f3eee6';testPlan.wallDecor={[testPlan.walls[0].id]:{color,material}};
  assert(renderer.createSceneGraph(ctx.test3d.realisticData(testPlan,null)).materials.has(material+'|'+color+'|1'),material);
 }
 // Shared wall with two different rooms on one side and another room behind.
 const roomRect=(key,x1,y1,x2,y2)=>({key,name:key,height:2.5,points:[{x:x1,y:y1},{x:x2,y:y1},{x:x2,y:y2},{x:x1,y:y2}]});
 const faceRooms=[roomRect('bedroom',0,0,4,2),roomRect('bathroom',0,2,4,4),roomRect('hall',4,0,8,4)];
 const key=(side,room)=>ctx.test3d.wallFaceKey('divider',side,room);
 const facePlan={wallDecorFaces:{[key('positive','bedroom')]:{color:'#228844',material:'wood'},[key('negative','hall')]:{color:'#bb5533',material:'tile'}}};
 const faceBoxes=ctx.test3d.realisticWallPieces([{...wall(0,4),wallId:'divider'}],faceRooms,facePlan);
 assert.equal(faceBoxes.length,2);
 assert.equal(faceBoxes[0].wallFaces.positive.roomKey,'bedroom');assert.equal(faceBoxes[1].wallFaces.positive.roomKey,'bathroom');
 assert.equal(faceBoxes[0].wallFaces.negative.roomKey,'hall');assert.equal(faceBoxes[1].wallFaces.negative.roomKey,'hall');
 assert.equal(faceBoxes[0].wallFaces.positive.decor.color,'#228844');assert(!faceBoxes[1].wallFaces.positive.decor);
 const faceScene=renderer.createSceneGraph({rooms:faceRooms,boxes:faceBoxes,panels:[],objects:[]});
 assert(faceScene.materials.has('wood|#228844|1'));assert(faceScene.materials.has('tile|#bb5533|1'));assert(faceScene.materials.has('matte|#f3eee6|1'));
 const look=(x,y,heading)=>{faceScene.eyeAnchor={eye:{x,y},heading,yaw:0,pitch:52};renderer.updateView(faceScene,{eye:true,yaw:0,pitch:52,zoom:1},390,480);return renderer.wallFaceAt(faceScene,viewRect,195,240)};
 assert.equal(look(2,1,Math.PI/2).key,key('positive','bedroom'));
 assert.equal(look(2,3,Math.PI/2).key,key('positive','bathroom'));
 assert.equal(look(6,1,-Math.PI/2).key,key('negative','hall'));
 assert.equal(look(6,3,-Math.PI/2).key,key('negative','hall'));
 // Edit a room from the actual overhead camera, not only from eye height.
 const overhead=renderer.createSceneGraph({rooms:[faceRooms[0]],boxes:[faceBoxes[0]],panels:[],objects:[]});
 renderer.updateView(overhead,{eye:false,yaw:270,pitch:52,zoom:1},390,480);
 overhead.camera.updateMatrixWorld(true);
 const project=(x,y,z)=>{const v=overhead.camera.position.clone().set(x-overhead.b.x,y,z-overhead.b.y).project(overhead.camera);return [(v.x+1)*195,(1-v.y)*240]};
 assert.equal(renderer.wallFaceAt(overhead,viewRect,...project(4-.075,1.1,1))?.key,key('positive','bedroom'));
 assert.equal(renderer.floorRoomAt(overhead,viewRect,...project(2,0,1)),'bedroom');

 // Actual material group on positive/negative surfaces, not just stored metadata.
 const mesh=faceScene.walls[0].full.children.find(o=>o.userData.wallFaces?.positive.roomKey==='bedroom');
 assert(Array.isArray(mesh.material));assert.equal(mesh.material[1],faceScene.materials.get('wood|#228844|1'));assert.equal(mesh.material[2],faceScene.materials.get('tile|#bb5533|1'));
 console.log('PASS independent wall sides, room segmentation, raycast, material assignment, uninterrupted camera controls.');
 console.log('PASS wide portrait lens, floor picking, 25 new mesh objects, all floor and wall finish presets.');
 console.log('PASS wall sliding, real ray wall and door selection, open/close independent of original swing, palette and repeated paint with undo.');
 console.log('PASS latched move: repeated placement, rejection, rotation, undo, explicit deactivation.');
 console.log('PASS new interior catalog, metric placement, wall decoration, object selection IDs.');
 console.log('PASS Three.js scene: read-only geometry, physical materials, mixed furniture, cutaway and eye-height camera.');
})().catch(err=>{console.error(err);process.exit(1)});
