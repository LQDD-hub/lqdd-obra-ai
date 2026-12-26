/* LQDD OBRA AI — controlador del departamento; lógica y datos existentes. */
(() => {
'use strict';
function createPlansController(context){
const {$,activeZone,dataFor,deleteFile,ensureFileBlob,esc,fmt,getFiles,inferZone,isProjectActive,num,openDb,openMaterialMeasurement,openSection,persistData,sameAccount,saveFile,setProjectZone,uid}=context;
function renderPlans(){
 return '<section class="module-panel plan-workspace"><div class="panel-heading"><div><h3>Planos y documentos</h3><p>Visualiza el documento completo, corrige su geometría y revisa las mediciones.</p></div><span class="beta-tag">PDF · JPG · PNG · DXF</span></div><label class="upload-button" for="projectFiles">＋ Subir planos o fotografías</label><input id="projectFiles" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" multiple hidden><label class="upload-button dxf-upload" for="projectDxfFile">＋ Importar DXF (AutoCAD)</label><input id="projectDxfFile" type="file" accept=".dxf,application/dxf,application/x-dxf" hidden><section id="dxfImportPanel" class="dxf-import-panel" hidden></section><p class="field-help">PDF e imágenes: máximo 20 MB por archivo. Los originales se guardan de forma privada en tu cuenta cuando hay conexión; sin conexión, quedan pendientes en este dispositivo.</p><section class="pc-saved-overview"><h4>Planos editables guardados</h4><div id="pcSavedOverview" class="plan-creator-saved"><p class="field-help">Cargando planos…</p></div></section><h4 class="pc-original-heading">Documentos originales</h4><div id="projectFileList" class="file-list"><p class="empty-projects">Cargando documentos…</p></div><details class="plan-creator-panel" id="planCreatorPanel"><summary>Crear plano o abrir copias editables</summary><div id="planCreatorMount"></div></details><section id="planViewer" class="plan-viewer" hidden aria-label="Visor de planos"><div class="plan-viewer-toolbar"><strong id="planViewerName">Plano</strong><div class="plan-viewer-controls"><button type="button" class="small-button" data-viewer="prev" aria-label="Página anterior">‹</button><span id="planViewerPage">Página 1</span><button type="button" class="small-button" data-viewer="next" aria-label="Página siguiente">›</button><button type="button" class="small-button" data-viewer="fit">Ajustar</button><button type="button" class="small-button" data-viewer="zoom-out" aria-label="Reducir">−</button><button type="button" class="small-button" data-viewer="zoom-in" aria-label="Ampliar">＋</button><button type="button" class="small-button" data-viewer="fullscreen">Pantalla completa</button><button type="button" class="small-button" data-viewer="download">Descargar original</button><button type="button" class="small-button" data-viewer="close">Cerrar</button></div></div><strong id="planViewerSheetTitle" class="field-help" hidden></strong><div id="planViewerStage" class="plan-viewer-stage"><p class="field-help">Cargando plano…</p></div><p class="field-help">«Ajustar» muestra la página completa. Amplía y desplázate para revisar detalles; el original permanece intacto.</p></section><div id="planAnalysis" class="plan-analysis" aria-live="polite"></div></section>';
}
let analysisRequest=0,analysisTask=Promise.resolve(),viewerRequest=0;
function classifyPlanText(text){
 const raw=String(text||'').replace(/\r/g,'\n');
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 const lines=[...new Set(raw.split(/\n+/).map(v=>v.replace(/\s+/g,' ').trim()).filter(v=>v.length>2))];
 const rooms=[],roomMap=new Map(),openings=[],walls=[],notes=[];
 const roomRx=/\b(sal[oó]n(?:\s*[-–]\s*(?:cocina|comedor))?|comedor|cocina|dormitorio(?:\s+(?:principal|doble|individual)|\s*\d+(?![\d.,]))?|habitaci[oó]n(?:\s*\d+(?![\d.,]))?|ba[nñ]o(?:\s*\d+(?![\d.,]))?|aseo(?:\s*\d+(?![\d.,]))?|distribuidor|pasillo|recibidor|lavadero|terraza(?:\s*[/–—-]\s*porche|\s*\d+(?![\d.,]))?|porche(?:\s*[/–—-]\s*terraza)?|garaje|trastero|vestidor|balc[oó]n|patio)\b/gi;
 const ignored=/\b(leyenda|cuadro de estancias|estancia dimensiones|superficie|proyecto:|plano:|escala grafica|unidades:|documento ficticio|codigo de tabique|pagina\s+\d+)\b/i;
 const addUnique=(target,value)=>{const v=String(value||'').replace(/\s+/g,' ').trim(),k=normalize(v);if(v&&k&&!target.some(x=>normalize(x)===k))target.push(v)};
 for(const line of lines){
  if(/^\s*(?:plano de prueba|plano de vivienda|proyecto de vivienda)\b/i.test(line))continue;
  if(/\bsuperficie\s+(?:[uú]til|constr|construida|total)|\bsuma\s+de\s+superficies/i.test(line))continue;
  const matches=[...line.matchAll(roomRx)];
  for(let i=0;i<matches.length;i++){
   const m=matches[i],start=m.index+m[0].length,end=i+1<matches.length?matches[i+1].index:line.length;
   const segment=line.slice(start,end);
   const areaMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*m(?:²|2|\*)/i);
   const dimMatch=segment.match(/(\d{1,3}(?:[.,]\d{1,3})?)\s*[x×]\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*m\b/i);
   const area=areaMatch?Number(areaMatch[1].replace(',','.')):null;
   const length=dimMatch?Number(dimMatch[1].replace(',','.')):null;
   const width=dimMatch?Number(dimMatch[2].replace(',','.')):null;
   const name=m[0].replace(/\s*[-–—/]\s*/g,'-').replace(/\s+/g,' ').trim();
   const key=normalize(name).replace(/[\s_-]+/g,'');
   const existing=roomMap.get(key);
   if(!existing){const room={name,area:area>0&&area<1000?area:null,length:length>0?length:null,width:width>0?width:null};roomMap.set(key,room);rooms.push(room)}
   else if((!existing.area||existing.area<=0)&&area>0&&area<1000){existing.area=area;existing.length=length>0?length:existing.length;existing.width=width>0?width:existing.width}
  }
  if(ignored.test(line))continue;
  if(/\b(escala|normativa|nota|observacion|cota|unidades)\b/i.test(line))addUnique(notes,line.slice(0,220));
  const clauses=line.split(/\s*[•·;]\s*/).map(v=>v.trim()).filter(Boolean);
  for(const clause of clauses){
   if(ignored.test(clause))continue;
   const countWords={uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
   const counts=[...clause.matchAll(/\b(\d+|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(puertas?|ventanas?|tabiques?)\b/gi)];
   let foundOpening=false,foundWall=false;
   for(const item of counts){
    const amount=countWords[item[1].toLowerCase()]||Number(item[1]),kind=item[2].toLowerCase();
    if(kind.startsWith('puerta')){addUnique(openings,amount+' '+(amount===1?'puerta':'puertas')+' mencionadas en el plano; ubicación pendiente de comprobar');foundOpening=true}
    else if(kind.startsWith('ventana')){addUnique(openings,amount+' '+(amount===1?'ventana':'ventanas')+' mencionadas en el plano; ubicación pendiente de comprobar');foundOpening=true}
    else{addUnique(walls,amount+' '+(amount===1?'tabique':'tabiques')+' mencionados en el plano; trazado pendiente de revisar');foundWall=true}
   }
   if(/\b(puerta|ventana)\b/i.test(clause)&&!foundOpening){const hit=clause.match(/\b(puerta|ventana)s?\b/i);if(hit){const kind=hit[1].toLowerCase();addUnique(openings,(kind==='puerta'?'Puerta':'Ventana')+' · mención OCR sin cantidad confirmada');}}
   if(/\b(tabique|muro|fachada|cerramiento)\b/i.test(clause)&&!foundWall&&clause.length<=150)addUnique(walls,clause);
  }
 }
 return {rooms:rooms.slice(0,40),openings:openings.slice(0,30),walls:walls.slice(0,30),notes:notes.slice(0,30),dimensions:extractDimensionCandidates(raw).slice(0,60)};
}

let analysisSource='',analysisFile=null,analysisPage=null;
const deletedSources=new Set();
const fileKey=f=>JSON.stringify([f.projectId,f.id,f.name,f.size]);
// Reviewed values are independent from OCR and survive re-analysis and navigation.
const reviewForms=new WeakMap(),originalNames=new Map();
const reviewKey=(f,page)=>JSON.stringify([f.cloudId?'cloud:'+f.cloudId:'local:'+f.id,page||0]);
const reviewName=v=>String(v||'').trim().toLowerCase();
const openingKinds=['Puertas','Ventanas'];
function savedReview(d,file,scope,sourcePlan){
 const stored=d?.planReviews?.[reviewKey(file,scope)]||d?.planReviews?.[JSON.stringify(['local:'+file.id,scope||0])];
 if(stored)return stored;
 // Recover the old "Guardar selección" rows, only for an unambiguous original.
 if(originalNames.get(JSON.stringify([file.projectId,file.name]))!==1)return null;
 const matches=row=>row.reviewed&&reviewName(row.sourcePlan)===reviewName(sourcePlan)&&!row.reviewSourceKey;
 const openings={},rooms={};
 for(const row of d?.openings||[])if(matches(row))for(const kind of openingKinds)if(row.name===kind+' · Recuento revisado'&&Number.isInteger(Number(row.quantity))&&Number(row.quantity)>=0)openings[kind]={quantity:Number(row.quantity),selected:Number(row.quantity)>0};
 for(const row of d?.measurements||[])if(matches(row)&&row.category==='estancia'&&row.unit==='m²')rooms[reviewName(row.name)]={area:Number(row.result)||0,selected:true};
 return Object.keys(openings).length||Object.keys(rooms).length?{openings,rooms}:null;
}

window.addEventListener('lqdd:plan-geometry-updated',({detail})=>{
 const box=$('#planGeometrySummary');if(!box)return;
 box.innerHTML=detail.source===analysisSource&&(!analysisFile||detail.fileKey===analysisFile)&&(!analysisPage||String(detail.pageKey).startsWith('Página '+analysisPage+' de '))?esc(detail.pageKey)+' · Editor: '+detail.doors+' puertas · '+detail.windows+' ventanas':'';
});
function renderPlanAnalysis(name,analysis,file,scope=null){
 analysisSource=file?.name||name;analysisFile=file?fileKey(file):null;analysisPage=scope;
 const {extracted='',pagesRead=0,usedOcr=false,ocrConfidence=null}=analysis,clean=String(extracted||'').trim(),parsed=classifyPlanText(analysis.roomText??clean),out=$('#planAnalysis');
 if(!out)return;
 const sourcePlan=scope&&file?file.name+' · Página '+scope:name,review=file?savedReview(context.projectData[file.projectId],file,scope,sourcePlan):null;
 const rooms=window.LQDDPlanSurfaces?.combineRooms(analysis.roomAreas||[],parsed.rooms)||parsed.rooms;
 const knownAreas=rooms.filter(r=>r.area>0),interior=knownAreas.filter(r=>!/(terraza|balc[oó]n|patio|porche)/i.test(r.name)),exterior=knownAreas.filter(r=>!interior.includes(r));
 const sumAreas=rows=>rows.reduce((n,r)=>n+Number(r.area),0);
 const areaSummary=knownAreas.length?'<p class="field-help"><strong>'+knownAreas.length+' de '+rooms.length+' estancias con superficie leída.</strong> Suma de superficies interiores: '+fmt(sumAreas(interior))+' m²'+(exterior.length?' · Exteriores: '+fmt(sumAreas(exterior))+' m²':'')+'. Revisa las cifras con el plano original.</p>':'<p class="field-help">No se han podido asociar superficies a las estancias. Introduce las medidas comprobadas; no se inventarán dimensiones.</p>';
 const visual={...(analysis.visual||{})};
 // Single-page references can be compared without confusing repeated codes across drawings.
 const refs=pagesRead===1?window.LQDDPlanSurfaces?.openingReferences(clean):visual.labelRefs;
 if(refs?.doors?.length)visual.doors=refs.doors.length;
 if(refs?.windows?.length)visual.windows=refs.windows.length;
 const kinds=openingKinds;
 const labels=kinds.map((kind,i)=>{
  const count=i?visual.windows:visual.doors;
  const hints=parsed.openings.filter(x=>x.toLowerCase().includes(kind.toLowerCase().slice(0,-1))&&/^\d+ /.test(x));
  const references=i?refs?.windows:refs?.doors;
  return references?.length?kind+' · '+count+' referencias '+(i?'V':'P')+' numeradas'+(pagesRead>1?' en una hoja (no total del documento)':'')+((i?analysis.visual?.windows:analysis.visual?.doors)&&count!==(i?analysis.visual?.windows:analysis.visual?.doors)?' · '+(i?analysis.visual.windows:analysis.visual.doors)+' candidatos por trazos; comprobar':' · comprobar ubicación'):count?kind+' · '+count+' posibles en el dibujo':kind+(hints.length?' · Texto: '+hints.join(' / '):' · Recuento manual');
 });
 const roomRows=rooms.map((r,i)=>{const saved=review?.rooms?.[reviewName(r.name)],checked=saved?saved.selected:!r.conflict&&!!(r.area||(r.length&&r.width)),area=saved?saved.area:r.area||(r.length&&r.width?Number((r.length*r.width).toFixed(2)):'');return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="roomSelected" value="'+i+'" '+(checked?'checked':'')+'><span><strong>'+esc(r.name)+'</strong><small>'+(r.area?(r.conflict?'Las lecturas difieren · comprobar':esc(r.source||'Superficie detectada')+' · confirmar'):'Superficie pendiente de confirmar')+'</small></span></label><label>Superficie (m²)<input type="number" name="roomArea_'+i+'" min="0" step="0.01" value="'+area+'" placeholder="Introduce m²"></label><input type="hidden" name="roomLength_'+i+'" value="'+(r.length||'')+'"><input type="hidden" name="roomWidth_'+i+'" value="'+(r.width||'')+'"></div>'}).join('');
 const detected=[visual.doors||0,visual.windows||0];
 const openingRow=(label,i)=>{const saved=review?.openings?.[kinds[i]],qty=saved?saved.quantity:detected[i];return '<div class="plan-review-row"><label class="plan-review-check"><input type="checkbox" name="openingSelected" value="'+i+'" '+(saved?.selected?'checked':'')+'><span><strong>'+kinds[i]+'</strong><small>'+esc(label)+' · Marca para incluir en Mediciones.</small></span></label><label>Unidades<input type="number" name="openingQty_'+i+'" min="0" step="1" value="'+qty+'"></label></div>'};

 const accordion=(id,title,items,body,empty)=>'<details class="plan-accordion" id="'+id+'"'+(id==='planRooms'?' open':'')+'><summary><span>'+title+'</span><small>'+items+'</small></summary><div class="plan-accordion-body">'+(body||'<p class="field-help">'+empty+'</p>')+'</div></details>';
 const dims=[...(parsed.dimensions||[]),...(visual.dimensions||[]).map(d=>(d.text?'':d.vertical?'↕ ':'↔ ')+Number(d.meters).toFixed(2).replace('.',',')+' m')];
 const drawn=visual.walls||[],wallCount=drawn.length+parsed.walls.length;
 const measureNote=visual.scale?'<p class="field-help">'+esc(visual.scale)+' · Comprueba la escala. Las cotas con flechas se miden entre las marcas del dibujo.</p>':'';
 const roomBody=areaSummary+roomRows;
 const wallsBody=(drawn.length?'<p class="field-help">Tramos estimados entre ejes. Revisa los extremos y el espesor de cada muro en el editor.</p><ol>'+drawn.map(w=>'<li>'+(visual.scaleConfirmed?fmt(w.length)+' m · espesor aprox. '+fmt(w.thickness*100)+' cm':'Trazo de muro · escala pendiente')+'</li>').join('')+'</ol>':'')+(parsed.walls.length?'<ul class="plan-detected-list">'+parsed.walls.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'');
 const techBody=measureNote+(dims.length?'<h4>Cotas detectadas</h4><div class="dimension-chips">'+dims.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>':'<p class="field-help">No se han detectado cotas claras.</p>')+(parsed.notes.length?'<h4>Notas del documento</h4><ul class="plan-detected-list">'+parsed.notes.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+'<details class="plan-raw-text"><summary>Ver texto OCR original</summary><pre class="extracted-plan-text">'+(clean?esc(clean.slice(0,100000)):'No se ha podido extraer texto legible.')+'</pre></details>';
 out.innerHTML='<div class="panel-heading"><div><h3>Lectura de textos y símbolos</h3><p>'+esc(name)+'</p><p>'+pagesRead+' página(s) · '+(usedOcr?'texto digital y OCR':'texto digital')+(ocrConfidence!==null?' · confianza OCR '+Math.round(ocrConfidence)+' %':'')+'</p></div><span class="beta-tag" id="planReviewBadge">'+(review?'REVISIÓN GUARDADA':'LECTURA PRELIMINAR')+'</span></div><div class="assistant-explainer"><strong>Lectura preliminar, no es el plano editable.</strong> Se leen superficies junto al nombre o debajo de él. Los huecos son propuestas. Un guion indica que no se ha identificado la cantidad. Revisa las cifras antes de guardarlas. Para cambiar la posición o añadir huecos en el dibujo, usa «Convertir a plano editable».</div><div class="plan-summary-strip"><span><b>'+rooms.length+'</b> estancias</span><span id="planDoorSummary"><b>'+(visual.doors||'—')+'</b> puertas detectadas</span><span id="planWindowSummary"><b>'+(visual.windows||'—')+'</b> ventanas detectadas</span><span><b>'+wallCount+'</b> '+(drawn.length?'tramos y referencias a muros':'referencias a muros en texto')+'</span></div>'+(visual.unclassified?'<p class="field-help">'+visual.unclassified+' posibles huecos pendientes de clasificar en el editor.</p>':'')+(visual.unmatchedDoorArcs?'<p class="field-help">'+visual.unmatchedDoorArcs+' arco(s) sin hueco asociado · revisar en el editor; no se cuentan como puertas.</p>':'')+'<div id="planGeometrySummary" class="field-help"></div><p class="plan-opening-unit-totals">Unidades confirmadas tras revisar: Puertas <strong id="planDoorUnitCount">0</strong> · Ventanas <strong id="planWindowUnitCount">0</strong></p><form id="planReviewForm" class="data-form plan-review-accordion-form"><input type="hidden" name="sourcePlan" value="'+esc(sourcePlan)+'">'+accordion('planRooms','Estancias',rooms.length,roomBody,'No se han identificado estancias. Puedes dibujarlas en el editor.')+accordion('planDoors','Puertas',visual.doors||'—',openingRow(labels[0],0),'')+accordion('planWindows','Ventanas',visual.windows||'—',openingRow(labels[1],1),'')+accordion('planWalls',drawn.length?'Muros y tabiques':'Referencias escritas de muros',wallCount,wallsBody,'No se han detectado referencias claras. Puedes dibujar y medir los tabiques en el editor.')+accordion('planTechnical','Cotas y notas',dims.length+parsed.notes.length,techBody,'No hay datos técnicos adicionales.')+'<div class="plan-review-actions"><button class="primary-button" type="submit" value="save">Guardar revisión</button><button type="submit" class="small-button" value="send">Enviar a Mediciones</button><button type="button" class="small-button" data-plan-convert>Convertir a plano editable</button></div><p id="planReviewStatus" class="field-help" role="status">'+(review?'Revisión guardada. Puedes seguir corrigiendo o enviar a Mediciones.':'Corrige las cifras y guarda la revisión sin salir del plano.')+'</p></form><p class="field-help">Las superficies aparecen abiertas para que puedas revisarlas de inmediato. Los demás apartados son desplegables. El texto original queda guardado dentro de «Cotas y notas». Las cantidades de puertas y ventanas se calculan sumando las unidades de las filas marcadas; si falta algún hueco, introdúcelo manualmente y el resumen se actualizará.</p>';
 const reviewForm=$('#planReviewForm');
 if(reviewForm&&file)reviewForms.set(reviewForm,{file,scope,sourcePlan,owner:context.cloudUser?.id,epoch:context.authEpoch});
 // Open the file being reviewed, even if the viewer still shows another one.
 const convert=reviewForm?.querySelector?.('[data-plan-convert]');
 if(convert&&file)convert.onclick=async()=>{
  if(convert.disabled)return;
  convert.disabled=true;
  try{if(await openPlanViewer(file,scope||chosenSheet(file)))await window.LQDDPlanEditor?.startCopy()}
  finally{convert.disabled=false}
 };
 const updateOpeningTotals=()=>{
  for(let i=0;i<2;i++){
   const check=reviewForm?.querySelector('input[name="openingSelected"][value="'+i+'"]'),input=reviewForm?.elements.namedItem('openingQty_'+i);
   if(!check||!input)continue;
   const qty=Math.max(0,Math.floor(num(input.value))),checked=check.checked,changed=checked||qty!==detected[i],prefix=i?'Window':'Door';
   const total=$('#plan'+prefix+'UnitCount'),summary=$('#plan'+prefix+'Summary'),badge=$((i?'#planWindows':'#planDoors')+' summary small');
   if(total)total.textContent=checked?qty:0;
   if(summary)summary.innerHTML='<b>'+(changed?qty:detected[i]||'—')+'</b> '+(i?'ventanas':'puertas')+(changed?' revisadas':' detectadas');
   if(badge)badge.textContent=changed?qty:detected[i]||'—';
  }
 };
 reviewForm?.addEventListener('input',event=>{if(/^openingQty_/.test(event.target.name)){const index=event.target.name.replace('openingQty_',''),checkbox=reviewForm.querySelector('input[name="openingSelected"][value="'+index+'"]');if(checkbox)checkbox.checked=num(event.target.value)>0;updateOpeningTotals()}else if(event.target.name==='openingSelected')updateOpeningTotals()});
 reviewForm?.addEventListener('change',event=>{if(event.target.name==='openingSelected'||event.target.name.startsWith('openingQty_'))updateOpeningTotals()});

 updateOpeningTotals();
}

async function saveFileAnalysis(id,analysis){
 const owner=context.cloudUser?.id,epoch=context.authEpoch,active=()=>sameAccount(owner,epoch);const db=await openDb();if(!active()){db.close();return}return new Promise((resolve,reject)=>{
  const tx=db.transaction('files','readwrite'),store=tx.objectStore('files'),request=store.get(Number(id));let saved=false;
  request.onsuccess=()=>{if(active()&&request.result&&request.result.cloudState!=='deleted'&&(!request.result.ownerId||request.result.ownerId===owner)&&isProjectActive(request.result.projectId)){request.result.analysis=analysis;store.put(request.result);saved=true}};
  tx.oncomplete=()=>{db.close();resolve(saved)};tx.onerror=()=>{db.close();reject(tx.error)};
 });
}
function extractDimensionCandidates(text){
 const matches=[...text.matchAll(/\b\d{1,4}(?:[.,]\d{1,3})?\s*(?:mm|cm|m)\b|\b\d{1,4}(?:[.,]\d{1,3})?\s*[x×]\s*\d{1,4}(?:[.,]\d{1,3})?\s*(?:mm|cm|m)?/gi)].map(m=>m[0].replace(/\s+/g,' ').trim());
 return [...new Set(matches)].slice(0,100);
}
async function loadPdfJs(){
 const mod=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs');
 mod.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs';
 return mod;
}
async function loadOcr(){
 if(window.Tesseract?.createWorker)return window.Tesseract;
 if(window.__lqddOcrLoading)return window.__lqddOcrLoading;
 window.__lqddOcrLoading=new Promise((resolve,reject)=>{
  const existing=document.querySelector('script[data-lqdd-tesseract]');
  if(existing){existing.addEventListener('load',()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(new Error('Tesseract se cargó sin la función createWorker.')),{once:true});existing.addEventListener('error',()=>reject(new Error('No se pudo descargar el motor OCR. Comprueba la conexión.')),{once:true});return}
  const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.async=true;script.dataset.lqddTesseract='true';
  script.onload=()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(new Error('El motor OCR no ha expuesto createWorker. Recarga la aplicación y vuelve a intentarlo.'));
  script.onerror=()=>reject(new Error('No se pudo descargar el motor OCR. Comprueba la conexión.'));
  document.head.append(script);
 });
 try{return await window.__lqddOcrLoading}finally{window.__lqddOcrLoading=null}
}
async function createSpanishOcrWorker(){
 const api=await loadOcr();
 const worker=await api.createWorker('spa',1,{
  workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
  langPath:'https://tessdata.projectnaptha.com/4.0.0',
  corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'
 });
 await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',user_defined_dpi:'300'});return worker;
}
// OCR fallback for scanned drawings, performed once on demand before conversion.
async function enrichPlanLabels(canvas){
 const S=window.LQDDPlanSurfaces;if(!S)return;
 const digital=canvas.lqddRoomLabels||[];
 if(digital.length>=8&&digital.filter(t=>S.names(t.text).length).length>=2)return;
 if(!canvas.lqddLabelPromise)canvas.lqddLabelPromise=(async()=>{let worker;try{worker=await createSpanishOcrWorker();const result=await worker.recognize(canvas,{}, {text:true,blocks:true});const tokens=S.ocrTokens(result.data).filter(t=>t.height>0),merged=[...digital];for(const t of tokens){if(!digital.some(d=>Math.abs(d.x-t.x)<Math.max(d.width,t.width)/2&&Math.abs(d.y-t.y)<Math.max(d.height,t.height)*.7))merged.push(t)}for(const a of S.stackedAreas(merged,'OCR / PDF')){const label=merged.find(t=>Math.abs(t.x-a.x)<.5*t.height&&Math.abs(t.y-a.y)<.5*t.height&&S.names(t.text).some(r=>S.key(r.name)===S.key(a.name)));if(label&&!label.pdfArea)label.pdfArea=a.area}canvas.lqddRoomLabels=[...merged,...S.stackedAreas(merged,'OCR / PDF',true).map(a=>({text:a.name,x:a.x,y:a.y,width:a.width,height:a.height,pdfArea:a.area,positionedRoom:true}))];}catch(e){console.warn('No se pudo completar el OCR; se conserva el texto digital.',e)}finally{await worker?.terminate()}})();
 await canvas.lqddLabelPromise;
}
window.LQDDReadPlanLabels=enrichPlanLabels;
// Analysis and editing must use exactly the same page coordinates and scale.
function preparePdfPlan(canvas,items,viewport,vectors=null){
 const S=window.LQDDPlanSurfaces,I=window.LQDDPlanImport;
 const tokens=S.pdfTokens(items,viewport),areas=S.stackedAreas(tokens,'PDF');
 canvas.lqddRoomLabels=tokens;
 for(const a of areas){
  const label=tokens.find(t=>Math.abs(t.x-a.x)<.5*t.height&&Math.abs(t.y-a.y)<.5*t.height&&S.names(t.text).some(r=>S.key(r.name)===S.key(a.name)));
  if(label)label.pdfArea=a.area;
 }
 const positionLabels=region=>{
  const local=region?tokens.filter(t=>t.x>=region.x&&t.x<=region.x+region.width&&t.y>=region.y&&t.y<=region.y+region.height):tokens;
  const found=S.stackedAreas(local,'PDF',true);
  canvas.lqddRoomLabels=[...tokens,...found.map(a=>({text:a.name,x:a.x,y:a.y,width:a.width,height:a.height,pdfArea:a.area,positionedRoom:true}))];
 };
 positionLabels(null);
 if(!I)return {tokens,areas};
 const printed=I.printedScale(tokens,viewport),rulers=I.scaleCandidates(tokens);
 const {width:w,height:h}=canvas;
 const dimension=()=>window.LQDDPlanPdfVector?.dimensionScale(vectors,tokens);
 if(!printed&&!rulers.length&&!vectors)return {tokens,areas};
 const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 const written=dimension(),fallback=I.resolvePdfScale(printed,rulers.length?I.graphicalScale(tokens,pixels,w,h):null);
 const scale=written?.verified?written:(fallback?{...fallback,verified:false}:written);
 if(!scale)return {tokens,areas};
 canvas.lqddGraphicalScale=scale;
 const region=I.areaRegion(areas,scale.ratio,pixels,w,h);
 canvas.lqddAreaRegion=region;if(region)positionLabels(region);
 const crop=region||I.dwellingRegion(tokens,scale.ratio,w,h,window.LQDDPlanDesigner?.labelType);
 return {tokens,areas,scale,crop,region};
}
function recordPlanScan(visual,detected){
 visual.scopedPages++;visual.unmatchedDoorArcs=(visual.unmatchedDoorArcs||0)+(detected.unmatchedDoorArcs?.length||0);
 for(const w of detected.walls){
  if(visual.walls.length>=160)break;
  visual.walls.push({length:Math.hypot(w.x2-w.x1,w.y2-w.y1),thickness:w.thickness});
 }
 for(const g of detected.gaps||[]){
  if(g.type==='door')visual.doors++;else if(g.type==='window')visual.windows++;else visual.unclassified++;
 }
}
function analyzePlanFile(file,force=false,requestedPage=chosenSheet(file)){
 const out=$('#planAnalysis');
 if(!out||!file||deletedSources.has(fileKey(file))||!isProjectActive(file.projectId)||file.projectId!==context.selectedProjectId)return Promise.resolve(false);
 const scope=isPdf(file)?Math.max(1,Math.floor(requestedPage)||1):null,key=fileKey(file),owner=context.cloudUser?.id,epoch=context.authEpoch;
 // Immediately invalidate the previous reading, even while a download/OCR is pending.
 const viewer=context.activePlanViewer,panel=$('#planViewer');
 if(viewer&&panel&&!panel.hidden&&(fileKey(viewer.file)!==key||scope&&viewer.page!==scope))closePlanViewer();
 const ticket=++analysisRequest;
 analysisFile=key;analysisSource=file.name;analysisPage=scope;
 const displayName=scope?file.name+' · Página '+scope+(sheetName(file,scope)?' · '+sheetName(file,scope):''):file.name;
 out.innerHTML='<div class="assistant-explainer" role="status">Preparando lectura de «'+esc(displayName)+'»…</div>';
 // Open the matching original immediately; both operations share one download.
 const ready=Promise.resolve().then(()=>ensureFileBlob(file));
 const preview=openPlanViewer(file,scope||1,{ready,quiet:true});
 // Serialize expensive OCR work; a superseded request skips its entire reading.
 return Promise.all([preview,ready]).then(()=>{
  // Do not block a newer document behind an older, slow file download.
  if(ticket!==analysisRequest)return false;
  const task=analysisTask.catch(()=>{}).then(()=>performPlanAnalysis({file,force,scope,key,owner,epoch,ticket,out,displayName,ready}));
  analysisTask=task;return task;
 }).catch(error=>{
  if(ticket===analysisRequest&&$('#planAnalysis')===out&&out.isConnected!==false)out.innerHTML='<div class="check-list">No se pudo analizar «'+esc(displayName)+'». '+esc(error.message||String(error))+'</div>';
  return false;
 });
}
async function performPlanAnalysis(request){
 let {file,force,scope,key,owner,epoch,ticket,out,displayName,ready}=request;
 const active=()=>ticket===analysisRequest&&sameAccount(owner,epoch)&&isProjectActive(file.projectId)&&context.selectedProjectId===file.projectId&&!deletedSources.has(key)&&out.isConnected!==false&&$('#planAnalysis')===out;
 const visible=()=>active()&&analysisFile===key&&analysisPage===scope;
 const showProgress=message=>{if(visible())out.innerHTML='<div class="assistant-explainer" role="status">'+esc(message)+'</div>'};
 if(!active())return false;
 try{file=await ready}catch{if(visible())showProgress('No se pudo abrir «'+displayName+'». Comprueba tu conexión.');return false}
 if(!active()||fileKey(file)!==key)return false;
 const {id,name,blob}=file;
 const record=(file.cloudId?context.projectData[file.projectId]?.planTextAnalyses?.[file.cloudId]:null)||file.analysis;
 const cached=scope?record?.pageAnalyses?.[scope]:record;
 if(!force&&cached?.visualVersion===10){if(visible())renderPlanAnalysis(displayName,cached,file,scope);return true}
 if(blob.size>20*1024*1024){showProgress('El archivo supera el límite de 20 MB.');return false}
 try{
  const visual={doors:0,windows:0,scopedPages:0,unclassified:0,walls:[],dimensions:[]},surfaceReader=window.LQDDPlanSurfaces,surfaceLists=[];
  function scan(canvas,tokens,proposal,region,vectors=null){
   const ratio=Math.min(1,1500/Math.max(canvas.width,canvas.height));
   if(!window.LQDDPlanImport||!window.LQDDPlanScanCanvas)return;
   try{
    const detectedScale=proposal||window.LQDDPlanImport.graphicalScale(tokens,canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
    const scale=detectedScale||{ratio:12/Math.max(canvas.width,canvas.height),source:'Escala sin confirmar · reconocimiento orientativo'};
    visual.scale=scale.source;visual.scaleConfirmed=scale.verified===true;
    const applyWritten=detected=>{const I=window.LQDDPlanImport,axes=I.axesScale(tokens,detected.walls),thickness=I.writtenThickness(tokens);if(axes&&(!scale.verified||Math.abs(axes.factor-1)<=.025)){visual.scale=axes.source;visual.scaleConfirmed=true;for(const w of detected.walls)for(const k of ['x1','y1','x2','y2','thickness'])w[k]*=axes.factor;for(const d of detected.dimensions||[])d.meters*=axes.factor}else if(axes){visual.scaleConfirmed=false;visual.scale='Cotas contradictorias · calibra la escala'}if(thickness)for(const w of detected.walls)w.thickness=thickness;return detected};
    const complete=vectors&&window.LQDDPlanPdfVector?.detect(vectors,{width:canvas.width,height:canvas.height,ratio:scale.ratio,labels:tokens},[],true);if(complete?.masked){complete.unmatchedDoorArcs=window.LQDDPlanPdfVector.matchDoorArcs(complete.gaps,complete);recordPlanScan(visual,applyWritten(complete));return}
    const crop=region||(detectedScale?window.LQDDPlanImport.dwellingRegion(tokens,scale.ratio,canvas.width,canvas.height,window.LQDDPlanDesigner?.labelType):null)||{x:0,y:0,width:canvas.width,height:canvas.height};
    const work=document.createElement('canvas');work.width=Math.max(1,Math.round(crop.width*ratio));work.height=Math.max(1,Math.round(crop.height*ratio));
    try{
     work.getContext('2d').drawImage(canvas,crop.x,crop.y,crop.width,crop.height,0,0,work.width,work.height);
     const ref={width:crop.width*scale.ratio,height:crop.height*scale.ratio};
     const geometry={width:crop.width,height:crop.height,sourceRegion:crop,ratio:scale.ratio,labels:tokens.filter(t=>t.x>=crop.x&&t.x<=crop.x+crop.width&&t.y>=crop.y&&t.y<=crop.y+crop.height).map(t=>({...t,x:t.x-crop.x,y:t.y-crop.y}))};
     const detected=window.LQDDPlanRecognizePdf?.(work,ref,vectors,geometry)||window.LQDDPlanScanCanvas(work,ref);
     recordPlanScan(visual,applyWritten(detected));
     for(const d of detected.dimensions||[])if(visual.dimensions.length<80&&visual.scaleConfirmed)visual.dimensions.push({vertical:d.vertical,meters:d.meters});
    }finally{work.width=work.height=0}
   }catch(error){console.warn('Geometría preliminar no disponible',error)}
  }
  let roomText='',extracted='',pagesRead=0,usedOcr=false;const ocrConfidences=[];
  if(blob.type==='application/pdf'||/\.pdf$/i.test(name)){
   const pdfjs=await loadPdfJs();const pdf=await pdfjs.getDocument({data:await blob.arrayBuffer()}).promise;
   let worker=null,ocrAttempted=false;
   try{
    for(let pageNo=scope||1;pageNo<=Math.min(pdf.numPages,scope||pdf.numPages);pageNo++){
     if(!active())return;
     showProgress('Leyendo textos, cotas y trazos de la página '+pageNo+' de '+pdf.numPages+' de «'+name+'»…');
     const page=await pdf.getPage(pageNo),canvas=document.createElement('canvas');
     try{
      const textContent=await page.getTextContent(),size=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(3.2,4000/Math.max(size.width,size.height))});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext('2d',{willReadFrequently:true}),viewport}).promise;
      if(!active())return;
      let vectors=null;try{vectors=window.LQDDPlanPdfVector?.extract(await page.getOperatorList({annotationMode:0}),viewport,pdfjs.OPS)}catch{}
      const {tokens,areas,scale,crop,region}=preparePdfPlan(canvas,textContent.items,viewport,vectors);
      const local=t=>!region||(t.x>=region.x&&t.x<=region.x+region.width&&t.y>=region.y&&t.y<=region.y+region.height);
      const rows=arr=>surfaceReader.groupRows(arr).map(row=>row.text);
      const digitalRows=rows(tokens),roomRows=region?rows(tokens.filter(local)):digitalRows;
      surfaceLists.push(areas, surfaceReader.stackedAreas(tokens.filter(local),'PDF',true), surfaceReader.readRows(roomRows,'PDF'));
      const pageRefs=surfaceReader.openingReferences(digitalRows.join(' '));
      for(const kind of ['doors','windows'])if(pageRefs[kind].length>(visual.labelRefs?.[kind]?.length||0)){visual.labelRefs??={};visual.labelRefs[kind]=pageRefs[kind]}
      if(scale)for(const t of tokens){if(/^\d{1,3}[.,]\d{1,3}$/.test(t.text.trim())&&visual.dimensions.length<80)visual.dimensions.push({meters:Number(t.text.replace(',','.')),vertical:false,text:true})}
      // Avoid downloading and running OCR when the labelled drawing is already complete.
      const complete=tokens.length>=8&&tokens.filter(t=>surfaceReader.names(t.text).length).length>=2;
      let ocrText='',ocrTokens=[];
      if(!complete){
       if(!active())return;
       if(!ocrAttempted){
        ocrAttempted=true;
        try{worker=await createSpanishOcrWorker()}catch(error){console.warn('OCR no disponible. Se conserva el texto digital.',error)}
       }
       if(worker&&active())try{
        const result=await worker.recognize(canvas,{}, {text:true,blocks:true});usedOcr=true;
        ocrText=String(result.data.text||'').trim();const fullOcr=surfaceReader.ocrTokens(result.data);ocrTokens=fullOcr.filter(local);
        if(!sheetName(file,pageNo)){const title=surfaceReader.sheetTitle(fullOcr,canvas.width,canvas.height);if(title&&active()){const list=indexedSheets(file)||Array.from({length:pdf.numPages},(_,i)=>({page:i+1,title:''}));storeSheets(file,list.map(r=>r.page===pageNo?{...r,title}:r));paintSheetPicker()}}
        surfaceLists.push(surfaceReader.stackedAreas(ocrTokens,'OCR posicionado',true),surfaceReader.readRows(rows(ocrTokens),'OCR posicionado'));
        if(!region)surfaceLists.push(surfaceReader.readRows(ocrText.split(/\r?\n/),'Texto OCR'));
        const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
       }catch(error){console.warn('OCR de página no disponible',error)}
      }
      if(!active())return;
      scan(canvas,tokens.length?tokens:ocrTokens,scale,crop,vectors);
      roomText+='\n'+roomRows.join('\n')+'\n'+(region?rows(ocrTokens).join('\n'):ocrText);
      extracted+='\n[PÁGINA '+pageNo+' · TEXTO DIGITAL]\n'+digitalRows.join('\n')+(ocrText?'\n[PÁGINA '+pageNo+' · OCR]\n'+ocrText:'');
      pagesRead++;
     }finally{canvas.width=canvas.height=0;page.cleanup?.()}
    }
   }finally{await worker?.terminate();await pdf.destroy?.()}
  }else{
   usedOcr=true;showProgress('Preparando la imagen «'+name+'» para reconocer textos, números y cotas…');
   const worker=await createSpanishOcrWorker();
   try{
    const bitmap=await createImageBitmap(blob);
    try{
     const canvas=document.createElement('canvas');const scale=Math.min(3.5,3600/Math.max(bitmap.width,bitmap.height));
     canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
     showProgress('Reconociendo el contenido de la imagen…');await new Promise(resolve=>setTimeout(resolve,0));
     const result=await worker.recognize(canvas,{}, {text:true,blocks:true});extracted=String(result.data.text||'');
     const ocrTokens=surfaceReader.ocrTokens(result.data);
     surfaceLists.push(surfaceReader.stackedAreas(ocrTokens,'OCR posicionado',true),surfaceReader.readRows(surfaceReader.groupRows(ocrTokens),'OCR posicionado'),surfaceReader.readRows(extracted.split(/\r?\n/),'Texto OCR'));scan(canvas,ocrTokens);
     const confidence=Number(result.data.confidence);if(Number.isFinite(confidence))ocrConfidences.push(confidence);
     pagesRead=1;canvas.width=0;canvas.height=0;
    }finally{bitmap.close();}
   }finally{await worker.terminate();}
  }
  const averageConfidence=ocrConfidences.length?ocrConfidences.reduce((sum,value)=>sum+value,0)/ocrConfidences.length:null;
  const analysis={visualVersion:10,page:scope,...(roomText?{roomText:roomText.slice(0,100000)}:{}),visual,roomAreas:surfaceReader.mergeSurfaces(...surfaceLists),extracted:extracted.trim().slice(0,100000),pagesRead,usedOcr,ocrConfidence:averageConfidence,ocrPages:ocrConfidences.length,analyzedAt:new Date().toISOString()};
  if(!active())return;const stored=scope?{...record,pageAnalyses:{...record?.pageAnalyses,[scope]:analysis}}:analysis;const saved=await saveFileAnalysis(id,stored);if(!active()||!saved)return;file.analysis=stored;
  if(file.cloudId){const d=dataFor(file.projectId);if(d){d.planTextAnalyses??={};d.planTextAnalyses[file.cloudId]=stored;persistData()}}
  if(visible()&&context.selectedProjectId===file.projectId&&out.isConnected)renderPlanAnalysis(displayName,analysis,file,scope);
 }catch(error){if(visible()&&out.isConnected)out.innerHTML='<div class="check-list">No se pudo leer este archivo. Comprueba que el PDF no esté protegido y que tengas conexión para cargar las bibliotecas gratuitas de lectura. Detalle: '+esc(error.message||String(error))+'</div>'}

}
const sheetIndexes=new Map(),sheetTasks=new Map();
let sheetFiles=[],sheetProject='',sheetListTicket=0;
const isPdf=f=>f?.type==='application/pdf'||/\.pdf$/i.test(f?.name||'');
const sheetCacheKey=f=>'lqdd-sheet-index-v1:'+JSON.stringify([context.cloudUser?.id||'',f.projectId,f.cloudId||f.id,f.name,f.size]);
const sheetValue=(f,page)=>JSON.stringify([f.id,page]);
function indexedSheets(file){
 if(!isPdf(file))return [{page:1,title:'Imagen original'}];
 const key=sheetCacheKey(file);
 if(sheetIndexes.has(key))return sheetIndexes.get(key);
 try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(Array.isArray(saved)&&saved.length&&saved.every((r,i)=>r.page===i+1&&typeof r.title==='string')){sheetIndexes.set(key,saved);return saved}}catch{}
 return null;
}
function storeSheets(file,sheets){
 if(deletedSources.has(fileKey(file)))return;
 const key=sheetCacheKey(file);sheetIndexes.set(key,sheets);try{localStorage.setItem(key,JSON.stringify(sheets))}catch{}
}
function sheetName(file,page){return indexedSheets(file)?.find(r=>r.page===page)?.title||''}
function chosenSheet(file){
 const state=context.activePlanViewer,panel=$('#planViewer');
 return state&&fileKey(state.file)===fileKey(file)&&panel&&!panel.hidden?state.page:1;
}
function paintSheetPicker(){
 const select=$('#workPlanSheet');if(!select||sheetProject!==context.selectedProjectId)return;
 const state=context.activePlanViewer,panel=$('#planViewer'),value=state&&panel&&!panel.hidden?sheetValue(state.file,state.page):select.value;
 select.innerHTML='<option value="">'+(sheetFiles.length?'Seleccionar hoja…':'Sube un plano o PDF')+'</option>'+sheetFiles.map(f=>{
  const rows=indexedSheets(f);
  return '<optgroup label="'+esc(f.name)+'">'+(rows?rows.map(r=>'<option value="'+esc(sheetValue(f,r.page))+'">'+esc(String(r.page).padStart(2,'0')+' · '+(r.title||'Hoja '+r.page))+'</option>').join(''):'<option value="'+esc(sheetValue(f,1))+'">Abrir documento · leer hojas</option>')+'</optgroup>';
 }).join('');
 select.disabled=!sheetFiles.length;
 select.value=value||'';if(select.selectedIndex<0)select.value='';
 select.onchange=async()=>{if(!select.value)return;let pair;try{pair=JSON.parse(select.value)}catch{return}const file=sheetFiles.find(f=>String(f.id)===String(pair[0]));if(file)await openPlanViewer(file,Number(pair[1]));};
}
async function pdfBookmarks(pdf){
 const byPage=new Map();let visited=0;
 async function walk(items){
  for(const node of items||[]){if(++visited>350)return;
   try{const dest=typeof node.dest==='string'?await pdf.getDestination(node.dest):node.dest;
    if(Array.isArray(dest)&&dest.length){const p=(typeof dest[0]==='number'?dest[0]:await pdf.getPageIndex(dest[0]))+1;if(!byPage.has(p)&&node.title)byPage.set(p,node.title)}
   }catch{}
   if(node.items?.length)await walk(node.items);
  }
 }
 try{await walk(await pdf.getOutline())}catch{}
 return byPage;
}
async function readPdfSheets(pdf,file){
 const owner=context.cloudUser?.id,epoch=context.authEpoch,api=window.LQDDPlanSurfaces,marks=await pdfBookmarks(pdf);let labels=null;try{labels=await pdf.getPageLabels?.()}catch{}
 const rows=Array.from({length:pdf.numPages},(_,i)=>({page:i+1,title:''}));
 for(const row of rows){
  if(deletedSources.has(fileKey(file))||!sameAccount(owner,epoch)||!isProjectActive(file.projectId))return rows;
  if(api?.sheetTitle)try{
   const page=await pdf.getPage(row.page),viewport=page.getViewport({scale:1}),items=(await page.getTextContent()).items;
   row.title=api.sheetTitle(api.pdfTokens(items,viewport),viewport.width,viewport.height,marks.get(row.page),labels?.[row.page-1]);
  }catch{}
  if(!row.title&&marks.get(row.page))row.title=String(marks.get(row.page)).trim().slice(0,100);
  if(!row.title&&labels?.[row.page-1]&&!/^\d+$/.test(labels[row.page-1]))row.title=String(labels[row.page-1]).slice(0,100);
 }
 if(sameAccount(owner,epoch)&&isProjectActive(file.projectId))storeSheets(file,rows);return rows;
}
async function indexLocalFile(file){
 if(!isPdf(file)||indexedSheets(file)||!file.blob)return;
 const key=sheetCacheKey(file);if(sheetTasks.has(key))return sheetTasks.get(key);
 const task=(async()=>{let pdf;try{const api=await loadPdfJs();pdf=await api.getDocument({data:await file.blob.arrayBuffer()}).promise;await readPdfSheets(pdf,file)}catch(e){console.warn('No se pudieron leer los títulos de las hojas',e)}finally{await pdf?.destroy?.()}})();
 sheetTasks.set(key,task);try{await task}finally{sheetTasks.delete(key)}
}
async function indexProjectSheets(files,id){
 sheetFiles=files;sheetProject=id;const ticket=++sheetListTicket;paintSheetPicker();
 for(const f of files){if(ticket!==sheetListTicket||id!==context.selectedProjectId||!$('#workPlanSheet'))return;await indexLocalFile(f);if(ticket===sheetListTicket&&id===context.selectedProjectId)paintSheetPicker()}
}
function clearVisibleAnalysisForSheet(file,page){
 if(analysisFile&&(analysisFile!==fileKey(file)||(isPdf(file)&&analysisPage!==page))){analysisRequest++;analysisFile=null;analysisSource='';analysisPage=null;const out=$('#planAnalysis');if(out)out.innerHTML=''}
}
function closePlanViewer(){
 viewerRequest++;
 window.LQDDPlanEditor?.resetViewer();if(context.activePlanViewer?.url)URL.revokeObjectURL(context.activePlanViewer.url);
 context.activePlanViewer=null;const panel=$('#planViewer');if(panel)panel.hidden=true;
 const editor=$('#lqddPlanEditor');if(editor)editor.hidden=true;
 const stage=$('#planViewerStage');if(stage){stage.replaceChildren();delete stage.dataset.fileKey;delete stage.dataset.sheetTitle}
 const select=$('#workPlanSheet');if(select)select.value='';
}
function clearRemovedSource(file,removeOriginal){
 const key=fileKey(file);
 if(removeOriginal)deletedSources.add(key);
 if(context.activePlanViewer&&fileKey(context.activePlanViewer.file)===key)closePlanViewer();
 if(analysisFile===key){analysisRequest++;analysisFile=null;analysisSource='';analysisPage=null;const out=$('#planAnalysis');if(out)out.innerHTML=''}
 const summary=$('#planGeometrySummary');if(summary&&!context.activePlanViewer)summary.innerHTML='';
}
async function removeOriginal(file){
 if(!await deleteFile(file.id,file.projectId))return false;
 clearRemovedSource(file,true);sheetIndexes.delete(sheetCacheKey(file));try{localStorage.removeItem(sheetCacheKey(file))}catch{}
 const prefix='lqdd-plan-editor-v4:'+fileKey(file)+'|';
 for(const key of Object.keys(localStorage))if(key.startsWith(prefix))localStorage.removeItem(key);
 return true;
}
function sourcePage(source){
 const m=/^lqdd-plan-editor-v4:(\[.*?\])\|Página (\d+) de (\d+)(?:\||$)/.exec(String(source||''));
 if(!m)return null;
 try{const [projectId,id,name,size]=JSON.parse(m[1]);return {projectId,id,name,size,page:Number(m[2]),pageKey:'lqdd-plan-editor-v4:'+m[1]+'|Página '+m[2]+' de '+m[3]}}catch{return null}
}
async function sourceFile(info){
 if(!info||info.projectId!==context.selectedProjectId||!isProjectActive(info.projectId))return null;
 const matches=(await getFiles(info.projectId)).filter(f=>f.name===info.name&&f.size===info.size&&!deletedSources.has(fileKey(f)));
 return matches.find(f=>String(f.id)===String(info.id))||(matches.length===1?matches[0]:null);
}
// Closing an editable copy must never invoke deleteFile or discard the uploaded original.
window.LQDDCloseEditableSource=async(source,clearDraft)=>{
 const info=sourcePage(source);if(!info)return false;
 const file=await sourceFile(info);
 if(file)clearRemovedSource(file,false);
 if(clearDraft)localStorage.removeItem(info.pageKey);
 return true;
};
// The private file remains the source of truth; recover a missing local raster
// from that exact page, preserving the original crop and the editable geometry.
window.LQDDRestorePlanBackground=async ref=>{
 const info=sourcePage(ref?.source),file=await sourceFile(info);if(!file)return null;
 const ready=await ensureFileBlob(file);let original=null,pdf=null;
 try{
  if(ready.blob.type==='application/pdf'||/\.pdf$/i.test(ready.name)){
   const api=await loadPdfJs();pdf=await api.getDocument({data:await ready.blob.arrayBuffer()}).promise;
   if(info.page<1||info.page>pdf.numPages)return null;
   const page=await pdf.getPage(info.page),base=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(3.2,3600/Math.max(base.width,base.height))});
   original=document.createElement('canvas');original.width=Math.ceil(viewport.width);original.height=Math.ceil(viewport.height);
   await page.render({canvasContext:original.getContext('2d',{alpha:false}),viewport}).promise;
  }else original=await createImageBitmap(ready.blob);
  if(!original||info.projectId!==context.selectedProjectId||deletedSources.has(fileKey(file)))return null;
  let x=0,y=0,w=original.width,h=original.height;
  if(ref.crop){if(!(ref.originalWidth>0&&ref.originalHeight>0))return null;const sx=w/ref.originalWidth,sy=h/ref.originalHeight;x=ref.crop.x*sx;y=ref.crop.y*sy;w=ref.crop.width*sx;h=ref.crop.height*sy}
  if(!(w>0&&h>0&&x>=0&&y>=0&&x+w<=original.width+1&&y+h<=original.height+1)||Math.abs((w/h)/(ref.width/ref.height)-1)>.02)return null;
  const canvas=document.createElement('canvas'),k=Math.min(1,3200/Math.max(w,h),Math.sqrt(6000000/(w*h)));canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));
  const c=canvas.getContext('2d',{alpha:false});c.imageSmoothingQuality='high';c.drawImage(original,x,y,w,h,0,0,canvas.width,canvas.height);
  return await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 }finally{original?.close?.();await pdf?.destroy?.()}
};
async function openPlanViewer(file,requestedPage=chosenSheet(file),options={}){
 const ticket=++viewerRequest,owner=context.cloudUser?.id,epoch=context.authEpoch,panel=$('#planViewer'),stage=$('#planViewerStage'),title=$('#planViewerName');
 if(!panel||!stage||!file)return false;
 const key=fileKey(file),active=()=>ticket===viewerRequest&&sameAccount(owner,epoch)&&!deletedSources.has(key)&&isProjectActive(file.projectId)&&context.selectedProjectId===file.projectId&&$('#planViewer')===panel&&stage.isConnected!==false;
 if(!active())return false;
 clearVisibleAnalysisForSheet(file,requestedPage||1);
 try{file=await(options.ready||ensureFileBlob(file))}catch{if(active()&&!options.quiet)alert('No se pudo abrir el documento. Comprueba tu conexión.');return false}
 if(!active()||fileKey(file)!==key)return false;
 const existing=context.activePlanViewer;
 if(existing?.pdf&&fileKey(existing.file)===fileKey(file)&&!panel.hidden&&stage.dataset.fileKey===fileKey(file)){
  existing.page=Math.max(1,Math.min(existing.pages,requestedPage||1));existing.scale=1;await renderPlanViewerPage();if(!active()||existing!==context.activePlanViewer)return false;window.LQDDPlanEditor?.open();panel.scrollIntoView({behavior:'smooth',block:'start'});return true;
 }
 window.LQDDPlanEditor?.resetViewer();
 if(context.activePlanViewer?.url)URL.revokeObjectURL(context.activePlanViewer.url);
 const url=URL.createObjectURL(file.blob);context.activePlanViewer={file,url,page:1,scale:1,pdf:null,pages:1};
 const viewer=context.activePlanViewer;
 stage.dataset.fileKey=fileKey(file);stage.dataset.sheetTitle='';
 panel.hidden=false;title.textContent=file.name;const sheetTitleLabel=$('#planViewerSheetTitle');if(sheetTitleLabel){sheetTitleLabel.hidden=true;sheetTitleLabel.textContent=''}
 const pageLabel=$('#planViewerPage');if(pageLabel)pageLabel.textContent='Página 1 de 1';
 const summary=$('#planGeometrySummary');if(summary)summary.innerHTML='';
 for(const control of panel.querySelectorAll('[data-viewer="prev"],[data-viewer="next"]'))control.disabled=true;stage.innerHTML='<p class="field-help">Preparando vista previa…</p>';
 panel.scrollIntoView({behavior:'smooth',block:'start'});
 try{
  if(file.blob.type==='application/pdf'||/\.pdf$/i.test(file.name)){
   const api=await loadPdfJs();const pdf=await api.getDocument({data:await file.blob.arrayBuffer()}).promise;
   if(!active()||viewer!==context.activePlanViewer){await pdf.destroy?.();return false}context.activePlanViewer.pdf=pdf;context.activePlanViewer.ops=api.OPS;context.activePlanViewer.pages=pdf.numPages;viewer.page=Math.max(1,Math.min(pdf.numPages,requestedPage||1));
   if(!indexedSheets(file)){if(sheetTasks.has(sheetCacheKey(file)))await sheetTasks.get(sheetCacheKey(file));if(!indexedSheets(file))await readPdfSheets(pdf,file);if(!active()||viewer!==context.activePlanViewer)return false;paintSheetPicker()}
   await renderPlanViewerPage();
  }else{
   stage.innerHTML='<div class="plan-image-wrap"><img class="plan-viewer-image" src="'+url+'" alt="Vista previa del plano '+esc(file.name)+'"></div>';
  }
  if(!viewer.pdf)await stage.querySelector('img').decode();
  if(!active()||viewer!==context.activePlanViewer)return false;
  window.LQDDPlanEditor?.open();paintSheetPicker();
  return true;
 }catch(error){if(!active()||viewer!==context.activePlanViewer)return false;stage.innerHTML='<p class="empty-projects">No se pudo mostrar este archivo. Puedes descargarlo o volver a intentarlo. '+esc(error.message||String(error))+'</p>'}
}
async function renderPlanViewerPage(){
 const state=context.activePlanViewer,stage=$('#planViewerStage');if(!state?.pdf||!stage)return;
 clearVisibleAnalysisForSheet(state.file,state.page);
 const ticket=state.ticket=(state.ticket||0)+1;
 const page=await state.pdf.getPage(state.page),base=page.getViewport({scale:1}),css=getComputedStyle(stage),
 fitWidth=Math.max(1,stage.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-1),
 fitHeight=Math.max(1,(stage.closest(".lqdd-cad-layout")?stage.clientHeight:Math.min(innerHeight*.32,parseFloat(css.maxHeight)||stage.clientHeight))-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)-2),
 fitScale=Math.min(fitWidth/base.width,fitHeight/base.height),displayScale=fitScale*state.scale;
 // Keep the PDF drawing coordinates stable across zoom levels.
 let scale=Math.min(3.2,3600/Math.max(base.width,base.height));
 try{
  const prior=JSON.parse(localStorage.getItem('lqdd-plan-editor-v4:'+stage.dataset.fileKey+'|Página '+state.page+' de '+state.pages)||'null');
  if(prior)scale=prior.pdfScale||Math.max(.2,Math.min(5,(Math.max(220,stage.clientWidth-22)/base.width)));
 }catch{}
 const viewport=page.getViewport({scale});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.className='plan-pdf-canvas';canvas.dataset.pdfScale=String(scale);canvas.style.width=Math.max(1,Math.floor(base.width*displayScale))+'px';canvas.setAttribute('aria-label','Página completa del plano');
 await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport}).promise;
 // Read vector paths on demand from the original PDF, not from the rendered pixels.
 if(state.ops&&window.LQDDPlanPdfVector){let vectorTask;canvas.lqddReadVectors=()=>vectorTask??=(async()=>window.LQDDPlanPdfVector.extract(await page.getOperatorList({annotationMode:0}),viewport,state.ops))();}
 // Read text-layer room labels in the exact canvas coordinate system; images/scans may have none.
 try{const items=(await page.getTextContent()).items;let vectors=null;try{vectors=await canvas.lqddReadVectors?.()}catch{}preparePdfPlan(canvas,items,viewport,vectors)}catch{canvas.lqddRoomLabels=[]}
 if(context.activePlanViewer!==state||state.ticket!==ticket||!stage.isConnected||!isProjectActive(state.file.projectId))return;const title=sheetName(state.file,state.page);stage.dataset.sheetTitle=title;const heading=$('#planViewerName');if(heading)heading.textContent=state.file.name;
 const label=$('#planViewerPage');if(label)label.textContent='Página '+state.page+' de '+state.pages;
 const sheetTitleLabel=$('#planViewerSheetTitle');if(sheetTitleLabel){sheetTitleLabel.textContent=title;sheetTitleLabel.hidden=!title}
 stage.replaceChildren(canvas);stage.scrollLeft=0;stage.scrollTop=0;paintSheetPicker();
 const prev=$('[data-viewer="prev"]'),next=$('[data-viewer="next"]');if(prev)prev.disabled=state.page<=1;if(next)next.disabled=state.page>=state.pages;
}
async function renderFiles(){
 window.LQDDRenderSavedPlans?.();
 const list=$('#projectFileList'),id=context.selectedProjectId;if(!list||!isProjectActive(id))return;
 try{
  const files=await getFiles(id);if(!isProjectActive(id)||id!==context.selectedProjectId||!list.isConnected)return;list.innerHTML='';for(const key of originalNames.keys())if(JSON.parse(key)[0]===id)originalNames.delete(key);for(const file of files){const key=JSON.stringify([id,file.name]);originalNames.set(key,(originalNames.get(key)||0)+1)}void indexProjectSheets(files,id);
  if(!files.length){list.innerHTML='<p class="empty-projects">Todavía no has subido ningún plano o documento.</p>';return}
  files.forEach(file=>{
   const row=document.createElement('div');row.className='file-row';
   const info=document.createElement('div');info.className='file-info';
   const icon=document.createElement('span');icon.className='file-type-icon';icon.textContent=file.type==='application/pdf'?'PDF':'IMG';
   const name=document.createElement('strong');name.textContent=file.name;
   const meta=document.createElement('small');meta.textContent=fmt(file.size/1024/1024)+' MB · '+new Date(file.addedAt).toLocaleDateString('es-ES')+' · '+(file.cloudState==='synced'?'En nube privada':'Pendiente de enviar');
   info.append(icon,name,meta);
   const actions=document.createElement('div');actions.className='file-actions';
    const analyze=document.createElement('button');analyze.type='button';analyze.className='file-open';analyze.textContent=isPdf(file)?'Analizar hoja':(context.projectData[id]?.planTextAnalyses?.[file.cloudId]||file.analysis)?.visualVersion===10?'Ver análisis':'Analizar';analyze.addEventListener('click',()=>analyzePlanFile(file,false));

   const download=document.createElement('button');download.type='button';download.className='file-open';download.textContent='Descargar';download.addEventListener('click',async()=>{try{const ready=await ensureFileBlob(file);if(!isProjectActive(ready.projectId)||ready.ownerId&&ready.ownerId!==context.cloudUser.id)return;const url=URL.createObjectURL(ready.blob),a=document.createElement('a');a.href=url;a.download=ready.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch{alert('No se pudo descargar el documento. Comprueba la conexión.')}});
   const remove=document.createElement('button');remove.type='button';remove.className='file-delete';remove.textContent='Eliminar original';remove.addEventListener('click',async()=>{if(confirm('¿Eliminar el documento original «'+file.name+'» de este proyecto? Las copias editables ya guardadas se conservan.')){try{if(await removeOriginal(file))renderFiles();else throw Error('No eliminado')}catch{alert('No se pudo confirmar la eliminación. Inténtalo otra vez.')}}});
   const copy=document.createElement('button');copy.type='button';copy.className='file-open pc-open-copy';copy.textContent='Editar plano';
   copy.onclick=async()=>{if(await openPlanViewer(file))window.LQDDPlanEditor?.startCopy()};
   actions.append(analyze,copy,download,remove);row.append(info,actions);list.append(row);
  });
 }catch(error){list.innerHTML='<p class="empty-projects">No se pudo acceder al almacenamiento de archivos de este navegador. Comprueba el espacio disponible.</p>'}
}

function bindViewer(workspace){
workspace.addEventListener('click',async event=>{
 const control=event.target.closest('[data-viewer]');if(!control)return;const action=control.dataset.viewer,state=context.activePlanViewer;
 if(action==='close'){closePlanViewer();return}
 if(action==='copy'){window.LQDDPlanEditor?.startCopy();return}
 if(action==='download'){if(!state)return;const a=document.createElement('a');a.href=state.url;a.download=state.file.name;a.click();return}
 if(action==='fullscreen'){const target=$('#planViewer');try{if(document.fullscreenElement){await document.exitFullscreen()}else if(target?.requestFullscreen){await target.requestFullscreen()}}catch(error){console.warn('No se pudo cambiar la pantalla completa:',error)}return}
 if(action==='fit'){state.scale=1;if(state.pdf)await renderPlanViewerPage();else{const image=$('.plan-viewer-image');if(image){image.dataset.zoom='1';image.style.width='100%';image.style.maxWidth='100%'}}return}
 if(!state)return;
 if(action==='prev')state.page=Math.max(1,state.page-1);
 if(action==='next')state.page=Math.min(state.pages,state.page+1);
 if(action==='zoom-in')state.scale=Math.min(5,state.scale+.25);
 if(action==='zoom-out')state.scale=Math.max(.2,state.scale-.25);
 if(state.pdf)await renderPlanViewerPage();
 else{const image=$('.plan-viewer-image');if(image){const current=Number(image.dataset.zoom||1),next=action==='zoom-in'?Math.min(5,current+.25):action==='zoom-out'?Math.max(.5,current-.25):1;image.dataset.zoom=String(next);image.style.width=(next*100)+'%';image.style.maxWidth='none'}}
});
document.addEventListener('fullscreenchange',()=>{const button=$('[data-viewer="fullscreen"]');if(button)button.textContent=document.fullscreenElement?'Salir':'Pantalla completa';if(context.activePlanViewer?.pdf&&context.activePlanViewer.scale===1)requestAnimationFrame(renderPlanViewerPage)});

}
function handleAction(action,button,d){
 if(action==='calculate-plan-room'){
  const area=num(button.dataset.area),length=num(button.dataset.length),width=num(button.dataset.width),name=button.dataset.name||'Estancia';if(!(area>0)){alert('Esta estancia no tiene una superficie válida. Revisa el plano y confirma sus medidas primero.');return}const id='plan-'+uid();context.pendingPlanMeasurement={id,name,zone:inferZone(d,name)||activeZone(d)||'Varios',unit:'m²',length:length||0,width:width||0,height:0,quantity:1,result:area,sourcePlan:'Plano analizado',verifiedDimension:'Superficie detectada en plano; revisar sobre el dibujo antes de ejecutar',reviewed:false,updatedAt:new Date().toISOString()};if(activeZone(d)!==context.pendingPlanMeasurement.zone)setProjectZone(d,context.pendingPlanMeasurement.zone);openSection('materiales',context.selectedProjectId,{keepPending:true});openMaterialMeasurement(id);return;
 }
 if(action==='use-plan-room'){
  const form=$('#planReviewForm');if(!form)return;const area=num(button.dataset.area),length=num(button.dataset.length),width=num(button.dataset.width),name=button.dataset.name||'Estancia';
  form.elements.namedItem('name').value=name;form.elements.namedItem('unit').value='m²';form.elements.namedItem('length').value=length||area;form.elements.namedItem('width').value=width||1;form.elements.namedItem('height').value='';form.elements.namedItem('quantity').value=1;form.elements.namedItem('verifiedDimension').value=(length&&width?'Dimensiones extraídas del texto: '+fmt(length)+' × '+fmt(width)+' m; superficie indicada: ':'Superficie detectada por OCR: ')+area+' m² · comprobar en plano';
  const total=$('#planReviewTotal');if(total)total.textContent='Superficie preliminar: '+fmt(length&&width?length*width:area)+' m² · pendiente de revisión';
  form.scrollIntoView({behavior:'smooth',block:'center'});return;
 }
 if(action==='use-plan-dimension'){
  const form=$('#planReviewForm');if(!form)return;const value=button.dataset.value||'',match=value.match(/(\d+(?:[.,]\d+)?)/);
  if(match){const n=Number(match[1].replace(',','.'));const target=form.elements.namedItem('length');if(target&&!target.value)target.value=n;else{const width=form.elements.namedItem('width');if(width&&!width.value)width.value=n;else{const height=form.elements.namedItem('height');if(height&&!height.value)height.value=n}}}
  form.elements.namedItem('verifiedDimension').value=value;form.scrollIntoView({behavior:'smooth',block:'center'});return;
 }


}
async function onFileChange(event){
 if(event.target.id==='projectFiles'){
  const projectId=context.selectedProjectId;if(!isProjectActive(projectId))return;const files=[...event.target.files];for(const file of files){if(!isProjectActive(projectId))break;
   if(file.size>20*1024*1024){alert(file.name+' supera el límite de 20 MB.');continue}
   if(!['application/pdf','image/png','image/jpeg'].includes(file.type)){alert('Formato no admitido: '+file.name);continue}
   try{await saveFile(projectId,file)}catch{alert('No se pudo guardar '+file.name+'. Comprueba el almacenamiento del dispositivo.')}
  }event.target.value='';if(context.selectedProjectId===projectId&&isProjectActive(projectId))renderFiles();
 }
}
function submitPlanReview(form,d,fd,send=false){
 const meta=reviewForms.get(form);
 if(form.id!=='planReviewForm'||!meta)return;
 const {file,scope,sourcePlan,owner,epoch}=meta;
 if(!sameAccount(owner,epoch)||!isProjectActive(file.projectId)||file.projectId!==context.selectedProjectId||deletedSources.has(fileKey(file))||analysisFile!==fileKey(file)||analysisPage!==scope)return;
 const key=reviewKey(file,scope),legacyKey=JSON.stringify(['local:'+file.id,scope||0]),now=new Date().toISOString(),rooms={},openings={},pendingMeasurements=[],pendingOpenings=[];
 for(const checkbox of form.querySelectorAll('input[name="roomSelected"]')){
  const i=checkbox.value,area=num(fd.get('roomArea_'+i)),length=num(fd.get('roomLength_'+i)),width=num(fd.get('roomWidth_'+i)),finalArea=area>0?area:(length>0&&width>0?length*width:0),roomName=checkbox.closest('.plan-review-row').querySelector('strong').textContent;
  if(checkbox.checked&&finalArea<=0){alert('Completa la superficie de '+roomName+'.');return}
  rooms[reviewName(roomName)]={area:finalArea,selected:checkbox.checked};
  if(checkbox.checked)pendingMeasurements.push({id:uid(),name:roomName,category:'estancia',unit:'m²',length:length>0?length:0,width:width>0?width:0,height:0,quantity:1,result:finalArea,area:finalArea,sourcePlan,reviewSourceKey:key,verifiedDimension:(length>0&&width>0?'Dimensiones extraídas: '+fmt(length)+' × '+fmt(width)+' m. ':'')+'Superficie confirmada por el usuario: '+fmt(finalArea)+' m²',reviewed:true,updatedAt:now});
 }
 for(const checkbox of form.querySelectorAll('input[name="openingSelected"]')){
  const i=Number(checkbox.value),kind=openingKinds[i],qty=num(fd.get('openingQty_'+i));
  if(!kind||!Number.isInteger(qty)||qty<0||checkbox.checked&&qty<=0){alert('Revisa la cantidad de '+(kind||'huecos')+'.');return}
  openings[kind]={quantity:qty,selected:checkbox.checked};
  if(checkbox.checked)pendingOpenings.push({id:uid(),name:kind+' · Recuento revisado',kind:i?'Ventana':'Puerta',quantity:qty,sourcePlan,reviewSourceKey:key,reviewed:true,createdAt:now});
 }
 const unambiguous=originalNames.get(JSON.stringify([file.projectId,file.name]))===1;
 const sameSource=row=>row.reviewSourceKey===key||row.reviewSourceKey===legacyKey||(!row.reviewSourceKey&&unambiguous&&row.reviewed&&reviewName(row.sourcePlan)===reviewName(sourcePlan));
 const clearedOpenings=new Set(openingKinds.filter(kind=>openings[kind]?.quantity===0&&(d.openings||[]).some(row=>sameSource(row)&&row.name===kind+' · Recuento revisado')).map(kind=>kind+' · Recuento revisado'));
 if(send&&!pendingMeasurements.length&&!pendingOpenings.length&&!clearedOpenings.size){alert('Marca al menos una estancia o hueco para enviar a Mediciones.');return}
 const previousReviews=d.planReviews,previousMeasurements=d.measurements,previousOpenings=d.openings;
 d.planReviews={...d.planReviews,[key]:{rooms,openings,savedAt:now}};
 if(key!==legacyKey)delete d.planReviews[legacyKey];
 if(send){
  // Upsert reviewed rows by source sheet and kind/name. Do not duplicate counts
  // on a second send, and keep IDs already linked to other modules.
  d.measurements=[...(d.measurements||[])];d.openings=(d.openings||[]).filter(row=>!sameSource(row)||!clearedOpenings.has(row.name));
  for(const item of pendingMeasurements){
   const index=d.measurements.findIndex(row=>sameSource(row)&&row.category==='estancia'&&row.unit==='m²'&&reviewName(row.name)===reviewName(item.name));
   if(index<0)d.measurements.push(item);else d.measurements[index]={...d.measurements[index],...item,id:d.measurements[index].id};
  }
  for(const item of pendingOpenings){
   const indices=d.openings.map((row,i)=>sameSource(row)&&row.name===item.name?i:-1).filter(i=>i>=0);
   if(!indices.length)d.openings.push(item);
   else{const index=indices[indices.length-1],old=d.openings[index];d.openings[index]={...old,...item,id:old.id,createdAt:old.createdAt||now};d.openings=d.openings.filter((_,i)=>!indices.includes(i)||i===index)}
  }
 }
 if(!persistData()){if(previousReviews===undefined)delete d.planReviews;else d.planReviews=previousReviews;d.measurements=previousMeasurements;if(previousOpenings===undefined)delete d.openings;else d.openings=previousOpenings;return}
 const badge=$('#planReviewBadge'),status=$('#planReviewStatus');if(badge)badge.textContent='REVISIÓN GUARDADA';if(status)status.textContent='Revisión guardada. Puedes seguir corrigiendo o enviar a Mediciones.';
 if(send){openSection('mediciones',file.projectId);alert('Revisión guardada y mediciones enviadas. Los recuentos anteriores de esta hoja se actualizan sin duplicarlos.')}
}

return {renderPlans,classifyPlanText,renderPlanAnalysis,saveFileAnalysis,extractDimensionCandidates,loadPdfJs,loadOcr,createSpanishOcrWorker,enrichPlanLabels,preparePdfPlan,recordPlanScan,analyzePlanFile,closePlanViewer,openPlanViewer,renderPlanViewerPage,renderFiles,bindViewer,handleAction,onFileChange,submitPlanReview,handles:action=>["calculate-plan-room","use-plan-room","use-plan-dimension"].includes(action)};
}
globalThis.LQDDPlansController=Object.freeze({createPlansController});
})();
