// Run: node tests/module-boundaries.cjs [previous-app.js previous-index.html]
// Tests using an isolated simulated DOM/account; no network or user data.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const index=read('index.html'),sw=read('sw.js');
const paths=[...index.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.startsWith('http'));
const core=paths.slice(0,paths.findIndex(x=>x.startsWith('app.js')));
for(const p of core.filter(x=>/v=23[012]/.test(x)))assert(sw.includes("'./"+p+"'"),'offline asset '+p);
const fixture={measurements:[{id:'m1',name:'Cocina solería',unit:'m²',length:4,width:3,height:0,quantity:1,result:12,zone:'Cocina'}],materials:[{id:'mat1',name:'Azulejo ejemplo',measurementId:'m1',quantity:13,calculated:13,materialUnit:'m²',unitPrice:10,zone:'Cocina'}],budget:[{id:'b1',name:'Suministro',materialId:'mat1',measurementId:'m1',quantity:13,unit:'m²',unitPrice:10}],zones:['Garaje'],budgetQuoteReady:true,budgetQuote:{number:'2026-00001',date:'2026-12-25',businessName:'Empresa ejemplo',vatRate:21,discountRate:0,paymentTerms:'A convenir'},journal:[{kind:'Cobro',units:1,rate:30,date:'2026-01-01'}]};
function loadApp(source,scriptPaths){
 const instrument=s=>s.replace('return {render,mount,purchaseQuantity,genericMaterialName};','return {render,mount,purchaseQuantity,genericMaterialName,initial,compute,normalizeInstallation};');
 const nodes=new Map(),storage=new Map();
 class Elem{constructor(){this.hidden=false;this.inert=false;this.dataset={};this.style={};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.innerHTML='';this.value='';this.elements={namedItem:()=>new Elem()}}addEventListener(){}setAttribute(){}removeAttribute(){}querySelector(s){return node(s)}querySelectorAll(){return []}closest(){return this}focus(){}scrollIntoView(){}}
 function node(s){if(!nodes.has(s))nodes.set(s,new Elem());return nodes.get(s)}
 const document={querySelector:node,querySelectorAll:()=>[],getElementById:node,addEventListener(){},createElement:()=>new Elem(),body:new Elem(),documentElement:new Elem()};
 const ctx={document,console,navigator:{},location:{pathname:'/',search:'',hash:'',href:'http://local/'},history:{replaceState(){},pushState(){}},addEventListener(){},setTimeout,clearTimeout,structuredClone,URL,TextEncoder,FormData:class{constructor(form){this.fields=form.fields}get(key){return this.fields[key]??null}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k),get length(){return storage.size},key:i=>[...storage.keys()][i]},sessionStorage:{getItem(){return null},setItem(){}}};
 ctx.window=ctx;vm.createContext(ctx);
 for(const p of scriptPaths)vm.runInContext(instrument(read(p.split('?')[0])),ctx,{filename:p});
 // Keep the real application initialization and factories but substitute only the
 // final async authentication call with a verified test account and synthetic project.
 assert(source.includes('refreshProfileIdentity();\nshowSessionScreen();\ninitCloud();'));
 const bridge=`cloudUser={id:'test',email:'test@example.invalid',user_metadata:{}};accountReady=true;projects=[{id:'p1',name:'Obra de pruebas',location:'Málaga'}];selectedProjectId='p1';projectData={p1:${JSON.stringify(fixture)}};globalThis.testHooks={fixture:()=>structuredClone(dataFor()),renderMeasurements,renderMaterials,renderLabourArea,renderBudget,renderControl:()=>renderControl(dataFor()),renderPlans,classifyPlanText,readMeasurementDraft,updateMeasurementLinks,parseMeasurementSpeech,readLabourForm,storeLabourJob,labourSaleLine,quoteAmounts,costs,measurementResult,activeZone,projectZones,zoneFor,materialGroups,aggregateShopping,labourCostAmount,materialPurchaseUnit,budgetZoneGroups,budgetPayments,purchaseQuantity:materialsUI.purchaseQuantity,genericMaterialName:materialsUI.genericMaterialName,calc:(options)=>materialsUI.compute({...materialsUI.initial(),...options}),catalogueSize:Object.keys(INSTALL_PRODUCTS).length};`;
 vm.runInContext(instrument(source).replace('refreshProfileIdentity();\nshowSessionScreen();\ninitCloud();',bridge),ctx,{filename:'app.js'});
 return ctx.testHooks;
}
const current=loadApp(read('app.js'),core);
const snapshot=h=>{
 const d=h.fixture(),renders={},calculations={};
 for(const job of ['brick','block','drywall','tileFloor','tileWall','render','gypsum','concrete','ceiling']){const options={job,area:12,mode:'size',length:4,height:3};if(job==='block')Object.assign(options,{Format:'10568285',family:'Bloque gris'});if(job.startsWith('tile'))Object.assign(options,{pack:1,tileManualCoverage:1});const result=h.calc(options);assert(result.items?.length||result.length||Object.keys(result).length>2,job);calculations[job]=result;console.log('PASS cálculo '+job);}
 for(const [job,product,pack,waste] of [['electricity','wire-25',25,5],['plumbing','multi-20',1,5],['bathroom','vanity-base',1,0]]){const result=h.calc({job,installRows:[{id:'row',product,amount:2,repeat:1,pack,waste}]});assert.equal(result.items.length,1);calculations[job]=result;console.log('PASS catálogo '+job);}
 for(const fn of ['renderMeasurements','renderMaterials','renderLabourArea','renderBudget','renderControl','renderPlans']){const html=h[fn]();assert(typeof html==='string'&&html.length>50,fn);renders[fn]=html;console.log('PASS '+fn)}
 assert(renders.renderBudget.includes('PRESUPUESTO DE EJECUCIÓN DE OBRA'));
 const fields={name:'Cocina solería',category:'solado',quantity:'12',unit:'m²',unitPrice:'25',costDays:'2',costDailyRate:'100',measurementId:'m1'};
 const draft=h.readLabourForm({reportValidity:()=>true,elements:{namedItem:n=>({value:fields[n]})}},d);
 assert(draft);const job=h.storeLabourJob(d,draft,true),sale=h.labourSaleLine(d,job);assert(job.sentToBudget&&sale);assert.equal(sale.quantity*sale.unitPrice,300);assert.equal(h.labourCostAmount(job),200);assert.equal(sale.measurementId,'m1');console.log('PASS guardar mano de obra y enlazar presupuesto');
 const measured=h.readMeasurementDraft({fields:{id:'m1',name:'Cocina solería',unit:'m²',length:'4',width:'3',quantity:'1',doorCount:'1',doorWidth:'1',doorHeight:'2'},dataset:{},querySelectorAll:()=>[]});
 assert(measured.valid);assert.equal(measured.result,10);assert.equal(measured.openingArea,2);
 const linked=h.fixture();linked.materials[0].calculationMode='advanced-system';linked.budget.push({id:'m-linked',measurementId:'m1',name:'Cocina solería',unit:'m²',quantity:12,unitPrice:25});
 h.updateMeasurementLinks(linked,linked.measurements[0],measured);assert.equal(linked.materials[0].stale,true);assert.equal(linked.budget.at(-1).quantity,10);assert.equal(linked.budgetQuoteReady,false);
 const planText=h.classifyPlanText('Cocina 12,00 m² 4 x 3 m\nBaño 5,00 m²\n2 puertas; 3 ventanas');assert.equal(planText.rooms[0].area,12);assert.equal(planText.rooms[1].area,5);assert.equal(planText.openings.length,2);
 const voice=h.parseMeasurementSpeech('solería cocina 4 metros por 3 metros');console.log('PASS medición neta, revisión de materiales, presupuesto y texto de plano');
 const action={measured,linked,planText,voice,draft,sale:{name:sale.name,quantity:sale.quantity,unitPrice:sale.unitPrice,zone:sale.zone,measurementId:sale.measurementId},sent:job.sentToBudget};
 return JSON.parse(JSON.stringify({action,renders,calculations,catalogueSize:h.catalogueSize,measure:[h.measurementResult('m²',4,3,0,2),h.measurementResult('m³',4,3,.1,1)],quote:h.quoteAmounts({vatRate:21,discountRate:0},[{quantity:10,unitPrice:10}]),costs:h.costs(h.fixture()),zones:h.projectZones(d),zone:h.zoneFor(d,d.materials[0]),labour:h.labourCostAmount({costBasis:'day',costDays:2,costDailyRate:100}),payments:h.budgetPayments(d,121),groups:h.budgetZoneGroups(h.fixture(),h.fixture().budget),purchase:h.purchaseQuantity(12,10,'ud'),name:h.genericMaterialName('Azulejo ejemplo'),unchanged:h.fixture()}));
};
const output=snapshot(current);assert.equal(output.measure[0],24);assert.equal(output.quote.total,121);assert.equal(output.zone,'Cocina');assert.equal(output.labour,200);assert.equal(output.payments.pending,91);assert.deepEqual(output.unchanged,fixture);
if(process.argv[2]){const prevIndex=process.argv[3]?fs.readFileSync(process.argv[3],'utf8'):null;const prevPaths=prevIndex?[...prevIndex.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.startsWith('http')&&!x.startsWith('app.js')).filter(x=>core.some(y=>y.split('?')[0]===x.split('?')[0])).filter(x=>!x.includes('/plans/plan-editor')&&!x.includes('/plans/voice-drawing')&&!x.includes('/plans/plan-import')&&!x.includes('/plans/plan-designer')&&!x.includes('/plans/plan-creator')&&!x.includes('/plans/plan-dxf')&&!x.includes('/plans/plan-pdf-vector')):core.filter(p=>!/v=23[012]/.test(p));const old=loadApp(fs.readFileSync(process.argv[2],'utf8'),prevPaths);const before=snapshot(old);assert.deepEqual(output,before,'exact output parity with previous application');console.log('PASS exact previous/new render and calculation parity')}
console.log('PASS module loading, data unmodified, calculations and offline cache');
