const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../src/modules/plans/plan-surfaces.js');
const I=require('../src/modules/plans/plan-import.js');
const V=require('../src/modules/plans/plan-pdf-vector.js');
const token=(text,x,y)=>({text,x,y,height:10,width:text.length*5});
test('PDF con dos plantas dibujadas y croquis: solo rótulos seguidos por m² en la misma columna',()=>{
 const rows=[['Salón - Cocina',125,160,'24,36 m2'],['C.de baño',355,80,'4,25 m2'],['Dormitorio 1',240,150,'7,01 m²'],['Dormitorio 2',345,150,'10,71 m2']];
 const tokens=rows.flatMap(([n,x,y,a])=>[token(n,x,y),token(n,x,y+250),token(a,x+1,y+12)]);
 tokens.push(token('Patio',540,80),token('53,21 m²',55,480));
 const areas=S.stackedAreas(tokens.reverse(),'PDF');
 assert.deepEqual(Object.fromEntries(areas.map(r=>[r.name,r.area])),{'Salón-Cocina':24.36,'baño':4.25,'Dormitorio 1':7.01,'Dormitorio 2':10.71});
 const w=600,h=500,pixels=new Uint8ClampedArray(w*h*4).fill(255);
 for(const offset of [0,250])for(let x=45;x<410;x++)for(let y=42;y<210;y++){
  if(x===45||x===409||y===42||y===209){const i=4*((y+offset)*w+x);pixels.fill(0,i,i+3)}
 }
 const crop=I.areaRegion(areas,.035,pixels,w,h);
 assert.ok(crop.x<45&&crop.width>365&&crop.x+crop.width<540&&crop.y<42&&crop.y+crop.height<290);
 assert.equal(I.areaRegion([...areas,{x:590,y:465}],.035,pixels,w,h),null);
});
test('No se asignan áreas desplazadas ni totales. Se conservan etiquetas OCR con unidades fragmentadas',()=>{
 const far=[token('Cocina',50,40),token('7,50 m2',135,52),token('Total 90 m²',50,52)];
 assert.deepEqual(S.stackedAreas(far,'PDF'),[]);
 const words=[token('Baño',50,40),token('4,30',44,52),token('m',59,52),token('2',65,51)];
 assert.equal(S.stackedAreas(words,'OCR posicionado')[0].area,4.3);
});
test('Escala de impresión ajustada al zoom. No se elige entre escalas incompatibles',()=>{
 const v={transform:[0,2,2,0,500,0]},labels=[token('E:1/75',20,30)];
 const scale=I.printedScale(labels,v);
 assert.ok(Math.abs(scale.ratio*2*72-75*.0254)<1e-8);
 assert.equal(I.printedScale([...labels,token('Escala 1:50',0,0)],v),null);
 assert.equal(I.printedScale([token('1/2',0,0)],v),null);
});
const line=(x,y,x2,y2)=>({a:{x,y},b:{x:x2,y:y2},width:.25});
const detect=lines=>V.detect({lines,polygons:[],curves:[]},{width:600,height:500,sourceRegion:{x:0,y:0},ratio:.01});
test('Cotas verticales y horizontales entre marcas sin texto digital. Se conservan medidas repetidas',()=>{
 const parts=[line(16,45,150,45),line(170,45,304,45),line(17,48,23,42),line(297,48,303,42)];
 const vertical=parts.map(({a,b})=>line(a.y,a.x,b.y,b.x));
 const result=detect([...parts,...vertical]);
 assert.deepEqual(result.dimensions.map(d=>[d.meters,d.vertical]),[[2.8,false],[2.8,true]]);
 assert.deepEqual(detect(parts.slice(0,3)).dimensions,[]);
});
test('El sombreado CAD genera un eje por muro y mantiene los huecos como propuestas para revisar',()=>{
 const lines=[];
 for(const n of [-4,-2,0,2,4]){
  for(const [a,b] of [[40,100],[190,370],[470,540]])lines.push(line(a,40+n,b,40+n));
  lines.push(line(40,440+n,540,440+n),line(40+n,40,40+n,440),line(540+n,40,540+n,440));
 }
 lines.push(line(100,38,190,38),line(100,44,190,44),line(470,40,470,135),line(466,40,466,135),line(466,135,470,135));
 const r=detect(lines);
 assert.equal(r.walls.length,4);assert.equal(r.hatched,true);
 assert.deepEqual(r.gaps.map(g=>[g.type,g.state]),[['window','pending'],['door','pending']]);
 assert.equal(r.gaps[1].right,true);assert.equal(r.gaps[1].outside,false);
});
