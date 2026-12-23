const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const V=require('../src/modules/plans/plan-pdf-vector.js');
const OPS=Object.fromEntries(['save','restore','transform','constructPath','stroke','fill','closeStroke','moveTo','lineTo','rectangle','closePath','setLineWidth','setStrokeRGBColor','setFillRGBColor','clip','endPath','paintFormXObjectBegin','paintFormXObjectEnd','curveTo','setDash','beginAnnotation','endAnnotation'].map((k,i)=>[k,i+1]));
const make=(rows)=>({fnArray:rows.map(r=>OPS[r[0]]),argsArray:rows.map(r=>r[1]||[])});
const path=(ops,args)=>['constructPath',[ops.map(k=>OPS[k]),args]];
const line=(x,y,x2,y2)=>path(['moveTo','lineTo'],[x,y,x2,y2]);
const viewport={transform:[2,0,0,-2,0,400],width:400,height:400};
test('PDF 4.x · coordenadas vectoriales transformadas, paths pintados y rectángulos gruesos',()=>{
 const rows=[['save'],['transform',[1,0,0,1,10,20]],['setLineWidth',[3]],line(10,30,70,30),['stroke'],['restore'],
 ['setStrokeRGBColor',['#ffffff']],line(10,100,60,100),['stroke'],['setStrokeRGBColor',['#000000']],
 ['paintFormXObjectBegin',[[1,0,0,1,20,0],null]],path(['rectangle'],[20,20,40,4]),['fill'],['paintFormXObjectEnd'],
 line(30,40,50,40),['clip'],['endPath'],['beginAnnotation'],line(0,0,50,50),['stroke'],['endAnnotation']];
 const v=V.extract(make(rows),viewport,OPS);assert.equal(v.lines.length,1);assert.deepEqual(v.lines[0].a,{x:40,y:300});assert.deepEqual(v.lines[0].b,{x:160,y:300});assert.equal(v.lines[0].width,6);assert.equal(v.polygons.length,1);
 const result=V.detect(v,{width:400,height:400,ratio:.02},[]);assert.equal(result.walls.length,2);
 assert.ok(result.walls.some(w=>Math.abs(w.thickness-.12)<1e-8));assert.ok(result.walls.some(w=>Math.abs(w.thickness-.16)<1e-8));
 const cropped=V.detect(v,{width:180,height:110,ratio:.02,sourceRegion:{x:10,y:215}},[]);assert.equal(cropped.walls.length,1);assert.ok(Math.abs(cropped.walls[0].x1+1.2)<1e-8);
});
test('PDF · pares de líneas en muro conectado, sin convertir una cota aislada en muro',()=>{
 const l=(x,y,x2,y2)=>({a:{x,y},b:{x:x2,y:y2},width:1});
 const doc={lines:[l(30,30,200,30),l(30,40,200,40),l(190,40,190,140),l(200,40,200,140),l(50,200,150,200),l(50,210,150,210)],polygons:[],curves:[]};
 const result=V.detect(doc,{width:300,height:300,ratio:.02},[]);
 assert.equal(result.walls.length,2);assert.ok(result.walls.every(w=>Math.abs(w.thickness-.20)<1e-8));
 assert.equal(V.detect({lines:[],polygons:[],curves:[]},{width:300,height:300,ratio:.02}).walls.length,0);
});
test('PDF · arco y hoja de puerta vectoriales, ventana sin inventar clasificación',()=>{
 const g={x1:0,y1:0,x2:1,y2:0,width:1};
 const arc=Array.from({length:17},(_,i)=>({x:Math.cos(i*Math.PI/32),y:Math.sin(i*Math.PI/32)}));
 assert.equal(V.classify(g,{curves:[arc],lines:[{a:{x:0,y:0},b:{x:0,y:1}}]}),'door');
 assert.equal(V.classify(g,{curves:[],lines:[{a:{x:0,y:.05},b:{x:1,y:.05}},{a:{x:0,y:-.05},b:{x:1,y:-.05}}]}),'window');
 assert.equal(V.classify(g,{curves:[arc],lines:[]} ),null);
});
test('3D · zoom relativo al gesto, desplazamiento, límites y ajuste; módulos en caché',()=>{
 const source=fs.readFileSync('src/modules/plans/plan-creator.js','utf8'),ctx={window:{addEventListener(){}},document:{addEventListener(){}},MutationObserver:class{}};
 vm.runInNewContext(source.replace(/\}\)\(\);\s*$/,'globalThis.zoom=modelZoomAt;})();'),ctx);
 const view={zoom:1,x:0,y:0},a=ctx.zoom(view,2,{x:.2,y:-.1},{x:.3,y:.1});assert.equal(a.zoom,2);assert.ok(Math.abs(a.x+.1)<1e-9);assert.ok(Math.abs(a.y-.3)<1e-9);
 assert.equal(ctx.zoom(view,100).zoom,5);assert.equal(ctx.zoom(view,0).zoom,.65);assert.match(source,/data-pc-model-zoom="reset"/);assert.match(source,/pointerdown/);assert.match(source,/kind:'pinch'/);
 assert.match(fs.readFileSync('app.js','utf8'),/page.getOperatorList/);assert.match(fs.readFileSync('src/modules/plans/plan-editor.js','utf8'),/lqddReadVectors/);
 assert.match(fs.readFileSync('sw.js','utf8'),/plan-pdf-vector\.js\?v=225/);
});
