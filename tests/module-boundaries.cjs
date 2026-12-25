// Run: node tests/module-boundaries.cjs [previous-app.js]
// Tests using an isolated simulated DOM/account; no network or user data.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const index=read('index.html'),sw=read('sw.js');
const paths=[...index.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.startsWith('http'));
const core=paths.slice(0,paths.findIndex(x=>x.startsWith('app.js')));
for(const p of core.filter(x=>x.includes('v=230')))assert(sw.includes("'./"+p+"'"),'offline asset '+p);
const fixture={measurements:[{id:'m1',name:'Cocina solería',unit:'m²',length:4,width:3,height:0,quantity:1,result:12,zone:'Cocina'}],materials:[{id:'mat1',name:'Azulejo ejemplo',measurementId:'m1',quantity:13,calculated:13,materialUnit:'m²',unitPrice:10,zone:'Cocina'}],budget:[{id:'b1',name:'Suministro',materialId:'mat1',measurementId:'m1',quantity:13,unit:'m²',unitPrice:10}],zones:['Garaje'],journal:[{kind:'Cobro',units:1,rate:30,date:'2026-01-01'}]};
function loadApp(source,scriptPaths){
 const instrument=s=>s.replace('return {render,mount,purchaseQuantity,genericMaterialName};','return {render,mount,purchaseQuantity,genericMaterialName,initial,compute,normalizeInstallation};');
 const nodes=new Map(),storage=new Map();
 class Elem{constructor(){this.hidden=false;this.inert=false;this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.innerHTML='';this.value='';this.elements={namedItem:()=>new Elem()}}addEventListener(){}setAttribute(){}removeAttribute(){}querySelector(s){return node(s)}querySelectorAll(){return []}closest(){return this}focus(){}scrollIntoView(){}}
 function node(s){if(!nodes.has(s))nodes.set(s,new Elem());return nodes.get(s)}
 const document={querySelector:node,querySelectorAll:()=>[],getElementById:node,addEventListener(){},createElement:()=>new Elem(),body:new Elem(),documentElement:new Elem()};
 const ctx={document,console,navigator:{},location:{pathname:'/',search:'',hash:'',href:'http://local/'},history:{replaceState(){},pushState(){}},addEventListener(){},setTimeout,clearTimeout,structuredClone,URL,TextEncoder,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),get length(){return storage.size},key:i=>[...storage.keys()][i]},sessionStorage:{getItem(){return null},setItem(){}}};
 ctx.window=ctx;vm.createContext(ctx);
 for(const p of scriptPaths)vm.runInContext(instrument(read(p.split('?')[0])),ctx,{filename:p});
 // Keep the real application initialization and factories but substitute only the
 // final async authentication call with a verified test account and synthetic project.
 assert(source.includes('refreshProfileIdentity();\nshowSessionScreen();\ninitCloud();'));
 const bridge=`cloudUser={id:'test',email:'test@example.invalid',user_metadata:{}};accountReady=true;projects=[{id:'p1',name:'Obra de pruebas',location:'Málaga'}];selectedProjectId='p1';projectData={p1:${JSON.stringify(fixture)}};globalThis.testHooks={fixture:()=>structuredClone(dataFor()),renderMeasurements,renderMaterials,renderLabourArea,renderBudget,renderControl:()=>renderControl(dataFor()),renderPlans,quoteAmounts,costs,measurementResult,activeZone,projectZones,zoneFor,materialGroups,aggregateShopping,labourCostAmount,materialPurchaseUnit,budgetZoneGroups,budgetPayments,purchaseQuantity:materialsUI.purchaseQuantity,genericMaterialName:materialsUI.genericMaterialName,calc:(options)=>materialsUI.compute({...materialsUI.initial(),...options}),catalogueSize:Object.keys(INSTALL_PRODUCTS).length};`;
 vm.runInContext(instrument(source).replace('refreshProfileIdentity();\nshowSessionScreen();\ninitCloud();',bridge),ctx,{filename:'app.js'});
 return ctx.testHooks;
}
const current=loadApp(read('app.js'),core);
const snapshot=h=>{
 const d=h.fixture(),renders={},calculations={};
 for(const job of ['brick','block','drywall','tileFloor','tileWall','render','gypsum','concrete','ceiling']){const options={job,area:12,mode:'size',length:4,height:3};if(job==='block')Object.assign(options,{Format:'10568285',family:'Bloque gris'});if(job.startsWith('tile'))Object.assign(options,{pack:1,tileManualCoverage:1});const result=h.calc(options);assert(result.items?.length||result.length||Object.keys(result).length>2,job);calculations[job]=result;console.log('PASS cálculo '+job);}
 for(const [job,product,pack,waste] of [['electricity','wire-25',25,5],['plumbing','multi-20',1,5],['bathroom','vanity-base',1,0]]){const result=h.calc({job,installRows:[{id:'row',product,amount:2,repeat:1,pack,waste}]});assert.equal(result.items.length,1);calculations[job]=result;console.log('PASS catálogo '+job);}
 for(const fn of ['renderMeasurements','renderMaterials','renderLabourArea','renderBudget','renderControl','renderPlans']){const html=h[fn]();assert(typeof html==='string'&&html.length>50,fn);renders[fn]=html;console.log('PASS '+fn)}
 return JSON.parse(JSON.stringify({renders,calculations,catalogueSize:h.catalogueSize,measure:[h.measurementResult('m²',4,3,0,2),h.measurementResult('m³',4,3,.1,1)],quote:h.quoteAmounts({vatRate:21,discountRate:0},[{quantity:10,unitPrice:10}]),costs:h.costs(d),zones:h.projectZones(d),zone:h.zoneFor(d,d.materials[0]),labour:h.labourCostAmount({costBasis:'day',costDays:2,costDailyRate:100}),payments:h.budgetPayments(d,121),groups:h.budgetZoneGroups(d,d.budget),purchase:h.purchaseQuantity(12,10,'ud'),name:h.genericMaterialName('Azulejo ejemplo'),unchanged:h.fixture()}));
};
const output=snapshot(current);assert.equal(output.measure[0],24);assert.equal(output.quote.total,121);assert.equal(output.zone,'Cocina');assert.equal(output.labour,200);assert.equal(output.payments.pending,91);assert.deepEqual(output.unchanged,fixture);
if(process.argv[2]){const old=loadApp(fs.readFileSync(process.argv[2],'utf8'),core.filter(p=>!p.includes('v=230')));const before=snapshot(old);assert.deepEqual(output,before,'exact output parity with previous application');console.log('PASS exact previous/new render and calculation parity')}
console.log('PASS module loading, data unmodified, calculations and offline cache');
