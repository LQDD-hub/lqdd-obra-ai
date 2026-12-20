// node tests/materials.cjs
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const data={materials:[],measurements:[],budget:[]};
const nodes={};
const $=key=>key==='#mcAll'?null:nodes[key]??= {isConnected:true,addEventListener(k,f){this[k]=f},scrollIntoView(){}};
const code=src.slice(src.indexOf('function createMaterialCalculator('),src.indexOf('const materialsUI=createMaterialCalculator')).replace('return {render,mount,purchaseQuantity};','return {render,mount,fields,compute,initial,setPiece,masonryFormats,block,quote,shopping,jobs};');
const helpers=src.match(/^function (esc|num|fmt|uid)\(.*$/gm).join('\n');
const api=Function('$','$$','dataFor','persistData','confirm','project',helpers+'\n'+code+'\nreturn createMaterialCalculator(()=>null)')($,()=>[],()=>data,()=>true,()=>true,()=>({name:'Prueba'}));
const s=(params={})=>({...api.initial(),area:'11,33',height:2.5,waste:0,...params});
const calc=p=>api.compute(s(p)).items;
for(const row of api.masonryFormats){
 const state=s({job:api.block(row)?'block':'brick'});
 api.setPiece(state,row[5]);
 assert.ok(api.fields(state,data).includes('value="'+row[5]+'" selected'));
 assert.ok(api.compute(state).items[0].calculated>0);
}
for(const job of Object.keys(api.jobs)){
 const state=s({job});assert.ok(api.fields(state,data));assert.ok(api.compute(state).items.length);
}
assert.equal(calc({Format:'10568285'})[0].calculated,142);
assert.equal(calc({Format:'10568285',waste:5})[0].calculated,149);
assert.equal(calc({Format:'block30'})[0].referencePrice,null);
assert.equal(calc({job:'drywall',board:'wet',area:12,sides:2})[0].calculated,8);
assert.equal(calc({job:'tileFloor',area:10,pack:10})[0].calculated,10.8);
assert.equal(calc({job:'concrete'}).length,1);
assert.equal(calc({job:'concrete',concreteType:'site'}).length,3);
assert.equal(api.compute(s({mode:'size',length:'4,5',open:2})).area,9.25);
assert.throws(()=>calc({open:12}),RangeError);
assert.throws(()=>calc({JointH:-1}),RangeError);
api.mount();
const click=(mc,key)=>$('#mc').click({target:{closest:()=>({dataset:{mc,key}})}});
const edit=(name,value,dataset={})=>$('#mc').input({target:{name,value,dataset,tagName:'INPUT'}});
click('job','block');edit('area','11,33');edit('','0',{price:'0'});click('save');click('save');
assert.equal(data.materials.length,3);assert.equal(data.materials[0].unitPrice,0);
const k=data.materials[0].calculationGroupId;
click('budget',k);click('edit',k);edit('area','20');click('save');click('budget',k);
assert.equal(data.budget.length,3);assert.equal(data.budget[0].quantity,263);
click('tab','shop');assert.ok($('#mcRecords').innerHTML.includes('Guardar PDF'));
click('delete',k);assert.equal(data.materials.length,0);assert.equal(data.budget.length,3);
click('undo');assert.equal(data.materials.length,3);
console.log(api.masonryFormats.length,'formatos. Cálculo, guardado, edición, compra, presupuesto y deshacer correctos.');
