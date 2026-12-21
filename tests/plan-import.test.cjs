const test=require('node:test');
const assert=require('node:assert/strict');
const I=require('../src/modules/plans/plan-import.js');
const D=require('../src/modules/plans/plan-designer.js');
test('PDF girado: el centro de los rótulos sigue el eje real del texto',()=>{
 const labels=I.textPositions([{str:'Cocina',transform:[0,-6,6,0,100,200],width:20,height:6}],{convertToViewportPoint:(x,y)=>[600-y,600-x]});
 assert.equal(labels[0].x,410);
 assert.ok(Math.abs(labels[0].y-497.3)<1e-8);
 assert.equal(labels[0].height,6);
});
test('Escala de 0 a 4 solo si tiene una regla gráfica visible, no solo números',()=>{
 const w=600,h=400,pixels=new Uint8ClampedArray(w*h*4).fill(255);
 const labels=Array.from({length:5},(_,i)=>({text:String(i),x:100+i*60,y:100,height:10}));
 assert.equal(I.graphicalScale(labels,pixels,w,h),null);
 function ink(x,y){pixels.fill(80,(y*w+x)*4,(y*w+x)*4+3)}
 for(let x=100;x<=340;x++)ink(x,116);
 for(let i=0;i<5;i++)for(let y=110;y<=121;y++)ink(100+i*60,y);
 assert.ok(Math.abs(I.graphicalScale(labels,pixels,w,h).ratio-4/240)<1e-9);
 const bad=labels.map(l=>({...l}));bad[2].x+=20;
 assert.equal(I.graphicalScale(bad,pixels,w,h),null);
});
test('Se propone un recorte de la vivienda incluyendo la terraza y dejando fuera la tabla',()=>{
 const labels=[['Cocina',170,180],['Dormitorio 1',300,190],['Baño 1',280,250],['Salón',180,320],['Terraza',240,380],['Cocina',700,180],['Dormitorio',700,200],['Baño',700,220],['Salón',700,240]].map(([text,x,y])=>({text,x,y}));
 const crop=I.dwellingRegion(labels,.02,900,700,D.labelType);
 assert.ok(crop);assert.equal(crop.labels,5);assert.ok(crop.x<170&&crop.y<180&&crop.x+crop.width<700&&crop.y+crop.height>380);
});
test('Al recortar no se pierden trazos manuales ni se cambia el original',()=>{
 const data={width:1000,height:800,rooms:[{name:'Salón',points:[{x:350,y:250},{x:500,y:250},{x:400,y:400}]}],objects:[],labels:[{text:'Salón',x:400,y:280},{text:'Tabla',x:900,y:20}]};
 const crop={x:300,y:200,width:300,height:300};
 const result=I.croppedGeometry(data,crop);
 assert.equal(result.width,300);assert.equal(result.labels.length,1);assert.deepEqual(result.rooms[0].points[0],{x:50,y:50});assert.equal(data.rooms[0].points[0].x,350);
 assert.equal(I.croppedGeometry({...data,objects:[{points:[{x:800,y:10}]}]},crop),null);
});
