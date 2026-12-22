const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../src/modules/plans/plan-surfaces.js');
const schedule=[['Cocina','9.07'],['Salón-Comedor','20.06'],['Dormitorio 1','13.24'],['Dormitorio 2','8.64'],['Distribuidor','5.12'],['Baño 1','3.22'],['Baño 2','3.44'],['Terraza','4.79']];
test('Cuadro de superficies: nombres y cifras en dos columnas de PDF, desorden de extracción y baños numerados',()=>{
 const make=(str,x,y)=>({str,transform:[12,0,0,12,x,y],width:str.length*5,height:12});
 const items=[...schedule.map(([name],i)=>make(name,45,210-i*16-(i===7?85:0))),...schedule.flatMap(([,area],i)=>{const y=210-i*16-(i===7?85:0);return [make(area,425,y),make('m²',455,y)]}),make('Superficie útil de vivienda:',45,-40),make('63.00 m²',425,-40),make('Superficie útil de terraza:',45,-60),make('4.00 m²',425,-60)];
 const tokens=S.pdfTokens(items,{convertToViewportPoint:(x,y)=>[x,1000-y]});
 const result=S.readRows(S.groupRows(tokens),'PDF');
 assert.deepEqual(result.map(r=>[r.name,r.area]),schedule.map(([name,area])=>[name,Number(area)]));
 assert.equal(result.length,8);assert.ok(Math.abs(result.slice(0,7).reduce((a,r)=>a+r.area,0)-62.79)<1e-8);
});
test('OCR con palabras separadas y ligero desnivel conserva nombres y cifras',()=>{
 const words=[];const add=(text,x,y)=>words.push({text,bbox:{x0:x,x1:x+text.length*8,y0:y,y1:y+14}});
 for(let i=0;i<schedule.length;i++){const [n,a]=schedule[i],y=100+i*24;let x=40;for(const token of n.split(' ')){add(token,x,y);x+=token.length*8+5}add(a.replace('.',','),480,y+3);add('m',520,y+3);add('2',532,y+2)}
 const result=S.readRows(S.groupRows(S.ocrTokens({words:words.reverse()})),'OCR posicionado');
 assert.deepEqual(result.map(r=>[r.name,r.area]),schedule.map(([name,area])=>[name,Number(area)]));
});
test('No relacionar la cocina con un número de otra fila ni inventar largo o ancho',()=>{
 const tokens=[{text:'Cocina',x:10,y:30,height:10},{text:'9.07 m²',x:200,y:50,height:10}];
 assert.deepEqual(S.readRows(S.groupRows(tokens),'PDF'),[]);
 assert.deepEqual(S.readRows(['Cocina 9.07 m² Dormitorio 13.24 m²','Cocina 9.07','Superficie útil de terraza: 4.00 m²'],'PDF'),[]);
 const result=S.combineRooms([{name:'Cocina',area:9.07,source:'PDF'}],[{name:'Cocina',area:99,length:11,width:9},{name:'Baño 1',area:null}]);
 assert.equal(result[0].area,9.07);assert.equal(result[0].length,null);assert.equal(result[0].width,null);assert.equal(result[1].area,null);
});
test('Conflicto OCR/PDF se señala, y menciones sin numeración no duplican las estancias',()=>{
 const rows=S.mergeSurfaces([{name:'Baño 1',area:3.22,source:'PDF'}],[{name:'Baño 1',area:8.22,source:'Texto OCR'}]);
 assert.equal(rows[0].area,3.22);assert.equal(rows[0].conflict,true);
 const rooms=S.combineRooms([...rows,{name:'Baño 2',area:3.44,source:'PDF'},{name:'Salón-Comedor',area:20.06,source:'PDF'}],[{name:'Baño'},{name:'salón'},{name:'Comedor'}]);
 assert.equal(rooms.length,3);
});
test('Una superficie entera no convierte el número en un identificador de estancia',()=>{
 assert.deepEqual(S.readRows(['Terraza 4 m²','Baño 1 3 m²','Dormitorio 12 m²'],'PDF').map(r=>[r.name,r.area]),[['Terraza',4],['Baño 1',3],['Dormitorio',12]]);
});
