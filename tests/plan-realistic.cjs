const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
(async()=>{
 // A tiny CanvasTexture test double: actual Three scene, geometry/materials,
 // no hardware WebGL dependency in the normal test suite.
 const ctx2d={fillRect(){},strokeRect(){},beginPath(){},moveTo(){},bezierCurveTo(){},stroke(){}};
 global.document={createElement:()=>({width:0,height:0,getContext:()=>ctx2d})};
 const renderer=await import('../src/modules/plans/plan-realistic.mjs');
 const ctx={console,document:{addEventListener(){}},addEventListener(){},MutationObserver:class{}};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-designer.js'),'utf8'),ctx);
 vm.runInContext(fs.readFileSync(require.resolve('../src/modules/plans/plan-creator.js'),'utf8').replace(/\}\)\(\);\s*$/,'window.test3d={enclosures,elementCatalog,realisticData};})();'),ctx);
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

 // Wide room with two tall cabinets near a corner: eye must be clear
 // of the furniture and look down an unobstructed ray into the usable room.
 const blocked={rooms:[{name:'Salón',area:25,height:2.5,points:[{x:0,y:0},{x:5,y:0},{x:5,y:5},{x:0,y:5}]}],boxes:[],panels:[],objects:[{type:'wardrobe',x:3.8,y:4.2,width:1.4,depth:.6,height:2.1,angle:0,faces:[]},{type:'wardrobe',x:4.4,y:3.5,width:1.4,depth:.6,height:2.1,angle:90,faces:[]}]};
 const safe=renderer.createSceneGraph(blocked);assert(renderer.updateView(safe,{yaw:45,pitch:52,zoom:1,eye:true},390,480).eye);
 const a=safe.eyeAnchor;
 for(const o of blocked.objects){const d=a.eye.x-o.x,e=a.eye.y-o.y,t=o.angle*Math.PI/180;assert(Math.hypot(Math.max(0,Math.abs(d*Math.cos(t)+e*Math.sin(t))-o.width/2),Math.max(0,Math.abs(-d*Math.sin(t)+e*Math.cos(t))-o.depth/2))>=.35)}
 assert(Math.hypot(a.target.x-a.eye.x,a.target.y-a.eye.y)>=1.15);
 assert.equal(JSON.stringify(plan),before);
 console.log('PASS Three.js scene: read-only geometry, physical materials, mixed furniture, cutaway and eye-height camera.');
})().catch(err=>{console.error(err);process.exit(1)});
