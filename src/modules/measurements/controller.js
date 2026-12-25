/* LQDD OBRA AI — controlador del departamento; lógica y datos existentes. */
(() => {
'use strict';
function createMeasurementsController(context){
const {$,PLANOS_ENABLED,activeZone,cents,chooseProject,closeRouteDetail,dataFor,draftKey,entryZone,esc,exportCsv,fmt,getDraft,measurementResult,needsPlanReview,num,openMaterialMeasurement,openSection,persistData,planReviewLabel,project,projectZones,renderModule,renderProjects,reviewNotice,saveDraft,setProjectZone,uid,updateLiveTotal,updateMaterialLinkedTotal,updateRoute,zoneFor,zoneRecords}=context;
function storeMeasurement(f){
 if(!context.editingMeasurementId)saveDraft(draftKey('measurement'),Object.fromEntries(new FormData(f)));
}
function restoreMeasurement(){
 const f=$('#measurementForm'),draft=getDraft(draftKey('measurement'));
 if(!draft||!f||context.editingMeasurementId)return;
 if(draft.voiceText){f.dataset.order=JSON.stringify(workOrder(draft.voiceText))}
 for(const [k,v] of Object.entries(draft)){const field=f.elements.namedItem(k);if(field)field.value=v}
 const direct=f.querySelector('[data-measurement-direct]');if(direct)direct.hidden=!num(f.elements.namedItem('directTotal')?.value);
 f.querySelector('details').open=true;updateMeasurementTotal();
}
function parseBatch(raw){
 const lines=raw.split(/(?:[;\n]+|\botra medici[oó]n\b|\bsiguiente medici[oó]n\b)/i).map(x=>x.trim()).filter(Boolean);
 if(lines.length<2)return [];
 return lines.map((line,i)=>{
  const order=workOrder(formatMeasurementTranscript(line)),p=parseMeasurementSpeech(order.measure);
  const gross=p.directTotal||measurementResult(p.unit,p.length,p.width,p.height,p.quantity);
  const hasOpenings=Object.keys(order.holes).length>0,empty={count:0,width:0,height:0};
  const openings={doors:order.holes.door||empty,windows:order.holes.window||empty};
  const openingArea=p.unit==='m²'?Object.values(openings).reduce((sum,o)=>sum+o.count*o.width*o.height,0):0;
  const uncertain=order.unclear||hasOpenings&&(p.unit!=='m²'||Object.values(openings).some(o=>o.count&&(!(o.width>0)||!(o.height>0))));
  const result=uncertain?0:Math.max(0,gross-openingArea),error=uncertain?'Revisa los huecos en una medición individual.':p.calculationError;
  return {id:uid(),name:spokenWorkName(order.measure,p.name+' '+(i+1)),length:p.length,width:p.width,height:p.height,quantity:p.quantity,unit:p.unit,result,...(hasOpenings?{grossResult:gross,openingArea,openings}:{}),...(p.directTotal?{directTotal:p.directTotal}:{}),...(p.calculation?{calculation:p.calculation}:{}),...(error?{calculationError:error}:{}),updatedAt:new Date().toISOString()};
 });
}
function reviewBatch(f,rows){
 const box=$('#measurementReview');
 box.hidden=false;
 const valid=rows.every(m=>m.result>0&&Number.isFinite(m.result));
 box.innerHTML='<div class="measurement-review-card"><h4>Revisar mediciones</h4>'+rows.map(m=>'<p>'+esc(m.name)+' · '+(m.result>0?fmt(m.result,4)+' '+m.unit:esc(m.calculationError||'Revisa las medidas'))+'</p>').join('')+(valid?'<button type="button" class="primary-button" data-action="save-batch">Guardar en proyecto</button>':'Corrige el texto y vuelve a interpretar.')+'</div>';
 f.dataset.batch=f.elements.voiceText.value;
}
function renderMeasurements(){
 const d=dataFor(),editing=d.measurements.find(m=>m.id===context.editingMeasurementId),viewing=d.measurements.find(m=>m.id===context.viewingMeasurementId);
 const rows=zoneRecords(d,d.measurements).map(m=>'<button type="button" class="measurement-record measurement-record-main" data-action="view-measurement" data-id="'+esc(m.id)+'"><span class="measurement-record-name"><strong>'+esc(m.name)+'</strong>'+(!activeZone(d)?'<small>'+esc(zoneFor(d,m))+'</small>':'')+(needsPlanReview(m)?'<small class="lq-review-label">'+(m.planSyncStatus==='missing'?'Pieza no encontrada':'Pendiente de actualizar')+'</small>':'')+'</span><strong class="measurement-record-result">'+fmt(m.result)+' '+esc(m.unit)+'</strong><span class="measurement-record-chevron" aria-hidden="true">›</span></button>').join('');
 const detail=viewing?'<section class="measurement-detail-card"><div class="panel-heading"><div><h3>'+esc(viewing.name)+'</h3></div><button class="small-button" data-action="close-measurement-detail">Volver a la lista</button></div>'+(needsPlanReview(viewing)?reviewNotice(planReviewLabel(viewing)):'')+'<div class="measurement-detail-grid"><div><small>Resultado</small><strong>'+fmt(viewing.result)+' '+esc(viewing.unit)+'</strong></div><div><small>Tipo de elemento</small><strong>'+esc(viewing.category||'Medición manual')+'</strong></div><div><small>Longitud / perímetro</small><strong>'+fmt(viewing.length)+' m</strong></div><div><small>Superficie</small><strong>'+fmt(viewing.area??(viewing.unit==='m²'?viewing.result:0))+' m²</strong></div><div><small>Perímetro</small><strong>'+fmt(viewing.perimeter??0)+' m</strong></div><div><small>Anchura</small><strong>'+fmt(viewing.width)+' m</strong></div><div><small>Altura / espesor</small><strong>'+fmt(viewing.height)+' m</strong></div><div><small>Repeticiones</small><strong>'+fmt(viewing.quantity)+'</strong></div><div><small>Plano de origen</small><strong>'+esc(viewing.sourcePlan||'No indicado')+'</strong></div><div><small>Última actualización</small><strong>'+esc(viewing.updatedAt?new Date(viewing.updatedAt).toLocaleString('es-ES'):'No disponible')+'</strong></div></div>'+(viewing.calculation?'<p class="field-help">Operación: '+esc(viewing.calculation)+'</p>':'')+(viewing.directTotal?'<p class="field-help">Total compuesto: no representa un único rectángulo.</p>':'')+'<p class="field-help">'+esc(viewing.verifiedDimension||'Revisa las dimensiones y confirma las cotas antes de ejecutar la obra.')+'</p><div class="form-actions">'+(viewing.unit==='ud'&&viewing.elementId&&viewing.sourcePlan?'':'<button class="primary-button" data-action="send-saved-measurement-materials" data-id="'+viewing.id+'">Calcular materiales</button>')+'<button class="small-button" data-action="edit-measurement" data-id="'+viewing.id+'" '+(viewing.elementId&&viewing.sourcePlan&&!PLANOS_ENABLED?'disabled':'')+'>'+(viewing.elementId&&viewing.sourcePlan?(PLANOS_ENABLED?'Editar en plano':'Plano · Próximamente'):'Editar medición')+'</button><button class="small-button" data-action="change-measurement-zone" data-id="'+esc(viewing.id)+'">Cambiar zona</button><button class="small-button" data-action="import-measurement" data-id="'+viewing.id+'">Presupuestar</button><button class="small-button danger-button" data-action="delete-measurement" data-id="'+viewing.id+'">Eliminar medición</button></div></section>':'';
 if(detail&&!editing)return detail;
 const entryOpen=!!(editing||context.measurementReviewReady||!zoneRecords(d,d.measurements).length||getDraft(draftKey('measurement')));
 const entry='<details class="module-panel measurement-entry" '+(entryOpen?'open':'')+'><summary><strong>'+(editing?'Editar medición':'Nueva medición')+'</strong></summary><form id="measurementForm" class="data-form"><input type="hidden" name="id" value="'+esc(editing?.id||'')+'"><label>Escribe o dicta las medidas<textarea name="voiceText" rows="2" placeholder="Ej. Rozas: 1,50 m más 50 cm más 2,86 m"></textarea></label><div class="voice-actions measurement-voice-actions"><button type="button" class="small-button" data-action="voice-measurement">🎙 Dictar medición</button></div><small class="field-help">Di «más» para sumar y «por» para multiplicar. Termina con «igual» o «total» para ver el resultado. Para multiplicar toda la suma, di «todo por».</small><details class="measurement-adjustments" '+(editing||context.measurementReviewReady?'open':'')+'><summary>Introducir medidas manualmente</summary><label>Descripción<input name="name" required maxlength="100" value="'+esc(editing?.name||'')+'" placeholder="Ej. Tabique salón"></label><label>Tipo de medición<select name="unit"><option value="m²" '+(editing?.unit==='m²'?'selected':'')+'>m² · Superficie</option><option value="m³" '+(editing?.unit==='m³'?'selected':'')+'>m³ · Volumen</option><option value="ml" '+(editing?.unit==='ml'?'selected':'')+'>ml · Longitud</option><option value="ud" '+(editing?.unit==='ud'?'selected':'')+'>ud · Unidades</option></select></label><label data-measurement-direct '+(editing?.directTotal?'':'hidden')+'>Total de varias superficies o volúmenes<input name="directTotal" type="number" min="0" step="any" value="'+(editing?.directTotal||'')+'"><small>Borra este total si quieres introducir un largo y un ancho únicos.</small></label><div class="form-grid"><label>Longitud (m)<input name="length" type="number" min="0" step="any" value="'+(editing?.length??'')+'" placeholder="0"></label><label>Anchura / segunda dimensión (m)<input name="width" type="number" min="0" step="any" value="'+(editing?.width??'')+'" placeholder="0"></label><label>Altura / espesor (m)<input name="height" type="number" min="0" step="any" value="'+(editing?.height??'')+'" placeholder="0"></label><label>Repeticiones<input name="quantity" type="number" min="0.001" step="0.001" value="'+(editing?.quantity??1)+'" required></label></div><div class="measurement-openings" '+(editing?.elementId?'hidden':'')+'><strong>'+(editing?.elementId?'Huecos vinculados · edítalos en el plano':'Huecos de puertas y ventanas (opcional)')+'</strong><p class="field-help">Añade las medidas y cantidades. Se descontarán de la superficie neta.</p><div class="form-grid"><label>Puertas · cantidad<input name="doorCount" type="number" min="0" step="1" value="'+(editing?.openings?.doors?.count??0)+'"></label><label>Puertas · ancho (m)<input name="doorWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.width??0)+'"></label><label>Puertas · alto (m)<input name="doorHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.doors?.height??0)+'"></label><label>Ventanas · cantidad<input name="windowCount" type="number" min="0" step="1" value="'+(editing?.openings?.windows?.count??0)+'"></label><label>Ventanas · ancho (m)<input name="windowWidth" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.width??0)+'"></label><label>Ventanas · alto (m)<input name="windowHeight" type="number" min="0" step="0.01" value="'+(editing?.openings?.windows?.height??0)+'"></label></div></div></details><div class="live-total" id="measurementLiveTotal">Resultado: pendiente de dimensiones</div><details class="measurement-form-help"><summary>Cómo se calcula</summary><p class="formula-note">Ej. «1,50 más 50 centímetros más 2,86 electricidad casa total» = 4,86 ml. «Suelo 2 por 3 más 4 por 5» = 26 m². «1,50 más 50 cm todo por 2,50» = 5 m². Superficie = largo × ancho × repeticiones. Para paredes, dicta «largo» y «alto». Volumen = largo × ancho × alto. Longitud = largo × repeticiones. Para varias mediciones, usa «otra medición» o un salto de línea.</p></details><div class="form-actions"><button class="primary-button" type="button" data-action="parse-measurement">Interpretar y revisar</button>'+'<button class="small-button" type="button" data-action="clear-measurement-draft">Borrar</button>'+(editing?'<button class="small-button" type="button" data-action="cancel-edit">Cancelar</button>':'')+'</div><div id="measurementReview" class="measurement-review" hidden></div></form></details>';
 return (activeZone(d)||editing?entry:'<p class="zone-entry-hint">Selecciona una zona arriba para crear una medición.</p>'+entry.replace('id="measurementForm"','id="measurementForm" inert'))+'<section class="module-panel measurement-saved"><div class="panel-heading"><div><h3>Mediciones guardadas</h3></div></div>'+(zoneRecords(d,d.measurements).some(needsPlanReview)?reviewNotice(zoneRecords(d,d.measurements).filter(needsPlanReview).length+' medición(es) pendientes de verificar con el plano. Abre la partida para revisarla.'):'')+(rows?'<div class="measurement-record-header"><span>Partida</span><span>Resultado</span></div><div class="measurement-record-list">'+rows+'</div>':'<p class="empty-projects">No hay mediciones '+(activeZone(d)?'en '+esc(activeZone(d)):'en este proyecto')+'.'+(activeZone(d)&&d.measurements.length?' Selecciona «Todas las zonas» para ver las demás.':'')+'</p>')+(rows?'<button type="button" class="measurement-export small-button" data-action="export-measurements">Exportar CSV</button>':'')+'</section>';
}
const measurementParser=globalThis.LQDDMeasurementParser;
function parseSpanishConstructionNumber(phrase){return measurementParser.parseSpanishConstructionNumber(phrase)}
function normalizeConstructionSpeech(value){return measurementParser.normalizeConstructionSpeech(value)}
function formatMeasurementTranscript(value){return measurementParser.formatMeasurementTranscript(value)}
function voiceDimension(text,labels,defaultUnit='m',takeLast=false){return measurementParser.voiceDimension(text,labels,defaultUnit,takeLast)}
function estimateMasonryMaterials(area,brick,jointCm=1,wastePct=5,mixSandParts=4){return measurementParser.estimateMasonryMaterials(area,brick,jointCm,wastePct,mixSandParts)}
function parseMeasurementSpeech(value){return measurementParser.parseMeasurementSpeech(value)}
function renderVoiceMaterialEstimate(p){
 const out=document.getElementById('voiceMaterialEstimate');if(!out)return;
 if(!p.brick){out.innerHTML='Dicta también el tipo de ladrillo y sus dimensiones para calcular materiales.';return}
 if(!p.estimate){out.innerHTML='<strong>'+esc(p.brick.type)+'</strong><p>Faltan las dimensiones completas del muro (largo y alto) o del ladrillo (largo y alto). No se inventarán cantidades.</p>';return}
 const e=p.estimate;
 out.innerHTML='<strong>Previsión automática de materiales · '+fmt(e.area)+' m² de muro</strong><ul><li>'+esc(p.brick.type)+': <b>'+e.brickCount+' unidades</b> (incluye '+e.wastePct+' % de merma)</li>'+(e.sandM3!==undefined?'<li>Mortero húmedo estimado: <b>'+fmt(e.mortarWetM3)+' m³</b></li><li>Cemento: <b>'+e.cementBags25+' sacos de 25 kg</b></li><li>Arena: <b>'+fmt(e.sandM3)+' m³</b></li>':'<li>Falta el ancho/espesor del ladrillo para calcular mortero, cemento y arena.</li>')+'</ul><small>Hipótesis usadas: junta de '+fmt(e.jointCm)+' cm, merma '+fmt(e.wastePct)+' %, mortero '+esc(e.mix)+' y factor seco '+fmt(e.dryFactor||1.33)+'. Revisa las hipótesis y la ficha del fabricante antes de comprar.</small>';
}
function measurementDimensions(m){
 if(m.category==='estancia'&&m.elementId&&m.perimeter)return fmt(m.perimeter)+' m perímetro';
 const axes=m.unit==='m³'||m.unit==='ud'?[m.length,m.width,m.height]:m.unit==='m²'?[m.length,m.width||m.height]:[m.length];
 return axes.filter(n=>Number(n)>0).map(n=>fmt(n)).join(' × ')||'—';
}
function spokenWorkName(value,fallback){
 const text=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/(?<!\d)[.,]|[.,](?!\d)|[;:]/g,' ').replace(/\s+/g,' ').trim();
 const roomPatterns=[
  /\b(cuarto\s+de\s+bano|cuarto\s+bano|bano|cocina|salon|comedor|dormitorio|habitacion|cuarto|pasillo|entrada|recibidor|terraza|patio|garaje|lavadero|trastero|escalera|despacho|oficina|fachada|azotea|casa|vivienda)\s*(?:numero\s*)?(uno|una|dos|tres|cuatro|cinco|[0-9]+)?\b/i
 ];
 const workPatterns=[
  /\b(electricidad|instalacion electrica|cableado|fontaneria|tuberias?|instalacion de agua|desag[uü]es?)\b/i,
  /\b(tabique|muro|pared|cerramiento|trasdosado|falso techo|techo|suelo|solera|ensolad[oa]|insolad[oa]|en solado|solado|soleria|pavimento|alicatado|enfoscado|enlucido|yeso(?:\s+(?:fino|normal|retardado))?|rodapie|rozas?|rosas|canaletas?|zanja|pilar|columna)(?:\s+(?:de\s+)?(?:pladur|carton yeso|yeso laminado|ladrillos?(?:\s+(?:macizo|hueco|perforado))?|bloques?(?:\s+(?:de\s+)?(?:hormigon|cemento))?|hormigon|piedra|rasilla)){0,2}/i,
  /\b(pladur|carton yeso|yeso laminado|ladrillos?(?:\s+(?:macizo|hueco|perforado))?|bloques?(?:\s+(?:de\s+)?(?:hormigon|cemento))?|mortero|hormigon|azulejo|baldosa)\b/i
 ];
 let work='';
 for(const pattern of workPatterns){const match=text.match(pattern);if(match){work=match[0].replace(/^(hacer|voy a|crear|levantar|ejecutar|construir|poner|colocar|montar|realizar)\s+/,'').replace(/^(un|una|el|la|de)\s+/,'').trim();if(work)break}}
 let room='';
 for(const pattern of roomPatterns){const match=text.match(pattern);if(match){const tail=text.slice(match.index+match[0].length);room=match[2]&&/^(?:[.,]\d|\s*(?:por|x|×|metros?\b|m(?:[23]|[²³])?(?:\b|\s|$)|cm\b))/.test(tail)?match[1].trim():match[0].trim();break}}
 const title=value=>{
  const accents={hormigon:'hormigón',bano:'baño',salon:'salón',habitacion:'habitación',soleria:'solería',rodapie:'rodapié',rosas:'rozas',carton:'cartón',fontaneria:'fontanería',tuberia:'tubería',tuberias:'tuberías',instalacion:'instalación',electrica:'eléctrica'};
  const name=value.replace(/\b[a-z]+\b/g,word=>accents[word]||word);
  return name.charAt(0).toUpperCase()+name.slice(1);
 };
 if(work==='zanja'&&/\bhormigon\b/.test(text))work='hormigon de zanja';
 if(/^(?:ensolad[oa]|insolad[oa]|en solado|solado|soleria|pavimento)$/.test(work))return room?title(room)+' - Ensolado':'Ensolado';
 if(work&&room)return title(work)+' - '+title(room);
 if(work)return title(work);
 if(room)return title(room);
 return fallback;
}
function workOrder(raw){
 const t=normalizeConstructionSpeech(raw);
 const measure=raw.split(/(?:descuenta|descontar|resta\b|menos\b|con\s+(?:(?:una?|dos|tres|\d+)\s+)?(?:puerta|ventana)|mano de obra|calcula los materiales)/i)[0];
 const rate=num(t.match(/mano de obra\s*(?:a|de|por)?\s*(\d+(?:\.\d+)?)\s*(?:€|euros?)?(?![\d.])/i)?.[1]);
 const site=raw.match(/(?:en|para) (?:la obra|el proyecto) (?:de )?([^,.;]+?)(?:[,.;]|\s+(?:añade|crea|haz|calcula|un |una )|$)/i)?.[1]?.trim();
 const holes={};
 const meters=(v,u)=>u==='cm'||u?.startsWith('cent')||(!u&&num(v)>=10)?num(v)/100:num(v);
 const pattern=/(?:(\d+)\s+)?(puerta|ventana)s?\s*(?:de\s*)?(\d+(?:\.\d+)?)\s*(cm|centimetros?|metros?|m)?\s*(?:por|x|×)\s*(\d+(?:\.\d+)?)(?:\s+(\d{1,2})\b)?\s*(cm|centimetros?|metros?|m)?/g;
 for(const [,n,kind,w,u,h,dec,v] of t.matchAll(pattern)){
  const key=kind==='puerta'?'door':'window';
  holes[key]={count:num(n)||1,width:meters(w,u),height:meters(dec?h+'.'+dec.padStart(2,'0'):h,v)}
 }
 const unclear=(t.match(/\b(?:puertas?|ventanas?)\b/g)||[]).length!==Object.keys(holes).length;
 const p=parseMeasurementSpeech(measure);
 return {measure,holes,rate,site,unclear,...(p.calculation?{calculation:p.calculation,calculationResult:p.directTotal||measurementResult(p.unit,p.length,p.width,p.height,p.quantity)}:{}),...(p.calculationError?{calculationError:p.calculationError}:{})}
}

function applyMeasurementSpeech(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const field=form.elements.namedItem('voiceText'),raw=formatMeasurementTranscript(field.value);
 field.value=raw;form.dataset.interpreted=raw;
 const batch=parseBatch(raw);
 if(batch.length){context.measurementReviewReady=false;reviewBatch(form,batch);storeMeasurement(form);return}
 const order=workOrder(raw);
 const p=parseMeasurementSpeech(order.measure);
 p.name=spokenWorkName(order.measure,p.name);
 form.dataset.order=JSON.stringify(order);
 for(const key of ['door','window']){
  const hole=order.holes[key];
  if(!hole&&context.editingMeasurementId)continue;
  for(const field of ['Count','Width','Height']){
   const input=form.elements.namedItem(key+field);
   if(input&&(hole||field==='Count'))input.value=hole?.[field.toLowerCase()]??0;
  }
 }
 if(order.unclear)form.querySelector('details').open=true;
 const set=(field,value)=>{const input=form.elements.namedItem(field);if(input)input.value=Number.isFinite(Number(value))&&Number(value)>0?String(value):''};
 const name=form.elements.namedItem('name');if(name&&raw.trim()&&p.name)name.value=p.name;
 const unit=form.elements.namedItem('unit');if(unit&&p.unit)unit.value=p.unit;
 // Una interpretación nueva sustituye las dimensiones anteriores: nunca reutilizar
 // una anchura/altura que haya quedado de un dictado previo.
 set('length',p.length);
 set('width',p.width);
 set('height',p.height);
 set('directTotal',p.directTotal);const direct=form.querySelector('[data-measurement-direct]');if(direct)direct.hidden=!p.directTotal;
 const quantity=form.elements.namedItem('quantity');if(quantity)quantity.value=Number.isFinite(p.quantity)?String(p.quantity):'';
 storeMeasurement(form);updateMeasurementTotal();
 const total=document.getElementById('measurementLiveTotal');
 if(total&&p.calculationError)total.textContent=p.calculationError;
 else if(total&&!(p.directTotal>0||p.length>0&&(p.width>0||p.unit==='ml')))total.textContent='No he podido reconocer todas las dimensiones. Revisa el dictado o completa las casillas.';
}
function updateMeasurementTotal(){
 const form=document.getElementById('measurementForm');if(!form)return;
 const m=readMeasurementDraft(form);
 const out=$('#measurementLiveTotal');
 if(out)out.textContent=m.result>0?'Neto · '+fmt(m.result,4)+' '+m.unit+(m.quantity>1?' · '+fmt(m.quantity)+' repeticiones de '+fmt(m.grossResult/m.quantity,4)+' '+m.unit:'')+(m.openingArea?' · Huecos −'+fmt(m.openingArea,4)+' m²':''):'Revisa las dimensiones y los huecos';
 if(context.measurementReviewReady)renderMeasurementReview();
}
function readMeasurementDraft(form){
 const fd=new FormData(form),unit=String(fd.get('unit')||''),length=num(fd.get('length')),width=num(fd.get('width'))||(unit==='m²'?num(fd.get('height')):0),height=num(fd.get('height')),quantity=num(fd.get('quantity'));
 const directTotal=num(fd.get('directTotal')),direct=directTotal>0;
 const valid=quantity>0&&String(fd.get('name')||'').trim()&&(direct?['m²','m³'].includes(unit)&&quantity===1&&!length&&!width&&!height:(!['m²','m³','ml'].includes(unit)||length>0)&&(!['m²','m³'].includes(unit)||width>0)&&(unit!=='m³'||height>0));
 const openings={doors:{count:Math.max(0,Math.floor(num(fd.get('doorCount')))),width:num(fd.get('doorWidth')),height:num(fd.get('doorHeight'))},windows:{count:Math.max(0,Math.floor(num(fd.get('windowCount')))),width:num(fd.get('windowWidth')),height:num(fd.get('windowHeight'))}};const prior=dataFor()?.measurements.find(x=>x.id===fd.get("id"));const grossResult=direct?directTotal:measurementResult(unit,length,width,height,quantity),openingArea=unit==='m²'?(prior?.elementId?prior.openingArea:openings.doors.count*openings.doors.width*openings.doors.height+openings.windows.count*openings.windows.width*openings.windows.height):0,result=unit==='m²'?Math.max(0,grossResult-openingArea):grossResult;return {id:String(fd.get('id')||uid()),name:String(fd.get('name')||'').trim(),unit,length,width,height,quantity,result,grossResult,openingArea,openings,directTotal,calculation:measurementCalculation(form,grossResult)||(!form.dataset?.order&&prior?.calculation&&prior.unit===unit&&Math.abs((prior.grossResult??prior.result)-grossResult)<1e-8&&num(prior.length)===length&&num(prior.width)===width&&num(prior.height)===height&&num(prior.quantity)===quantity?prior.calculation:''),valid:valid&&(!direct||!prior?.elementId)&&directTotal>=0&&Number.isFinite(result)&&result>0&&[...form.querySelectorAll('input[type=number]')].every(x=>x.validity.valid)&&(unit!=='m²'||Object.values(openings).every(o=>!o.count||o.width>0&&o.height>0))};
}
function measurementCalculation(form,grossResult){
 try{const order=JSON.parse(form.dataset?.order||'{}');return order.calculation&&Math.abs(order.calculationResult-grossResult)<1e-8?order.calculation:''}catch{return ''}
}
function renderMeasurementReview(){
 const form=document.getElementById('measurementForm'),out=document.getElementById('measurementReview');if(!form||!out)return;
 const m=readMeasurementDraft(form);
 if(!m.valid){out.hidden=false;const order=JSON.parse(form.dataset.order||'{}');out.innerHTML='<div class="assistant-explainer"><strong>Revisión pendiente.</strong> '+esc(order.calculationError||(m.directTotal?'Borra las dimensiones individuales o el total de varias superficies.':'Completa la descripción y las dimensiones necesarias.'))+' No se guardará nada hasta que confirmes.</div>';return}
 out.hidden=false;
 const order=JSON.parse(form.dataset.order||'{}');
 const site=order.site&&context.projects.find(p=>p.name.toLowerCase()===order.site.toLowerCase());
 const extra=(order.unclear?'<p role="alert">Revisa los huecos manualmente. No se reconocieron todas las medidas.</p>':'')+
 (order.site?'<p>Obra indicada · '+esc(order.site)+' · destino actual · '+esc(project().name)+'</p>':'')+
 (m.openingArea?'<p>'+Object.values(m.openings).map((o,i)=>o.count?o.count+(i?' ventana(s) ':' puerta(s) ')+fmt(o.width)+' × '+fmt(o.height)+' m':'').filter(Boolean).join(' · ')+'</p>':'')+
 (order.rate&&m.unit==='m²'?'<p>Mano de obra propuesta · '+fmt(order.rate)+' €/m² · '+fmt(cents(order.rate*m.result))+' €</p>':'');
 out.innerHTML='<div class="measurement-review-card"><div><small>REVISA ANTES DE GUARDAR</small>'+extra+'<h4>'+esc(m.name)+'</h4><strong class="measurement-review-result">'+fmt(m.result,4)+' '+esc(m.unit)+'</strong>'+(m.calculation?'<p>Operación: '+esc(m.calculation)+'</p>':'')+(m.directTotal?'<p>Suma de varias dimensiones · sin un largo y un ancho únicos.</p>':'<p>Dimensiones: '+measurementDimensions(m)+' m · Repeticiones: '+fmt(m.quantity)+'</p>')+'<p class="field-help">Para ajustar las medidas, abre «Introducir medidas manualmente».</p></div><div class="form-actions"><button type="button" class="primary-button" data-action="save-measurement">'+(context.editingMeasurementId?'Guardar cambios':'Guardar en proyecto')+'</button><button type="button" class="secondary-button" data-action="save-and-send-materials">Guardar y calcular materiales</button>'+(site&&site.id!==context.selectedProjectId?'<button type="button" class="primary-button" data-action="order-site" data-id="'+esc(site.id)+'">Calcular en '+esc(site.name)+'</button>':'')+'</div></div>';
}
function updateMeasurementLinks(d,old,m){
  for(const x of d.materials.filter(x=>x.measurementId===m.id)){
   if(x.calculationMode==='advanced-system'){x.stale=true;continue}
   if(Number.isFinite(x.consumption)&&old.unit===m.unit){
    const prior=x.calculated??x.quantity;
    x.quantity=m.result*x.consumption;x.calculated=context.materialsUI.purchaseQuantity(x.quantity,num(x.waste),x.materialUnit);
    if(prior!==x.calculated)for(const line of d.budget)if(line.materialId===x.id||line.calculationGroupId==='single-'+x.id||line.sourceId==='single-'+x.id)line.needsMaterialReview=true;
   }else if(old.unit!==m.unit||old.result!==m.result)x.stale=true;
  }
  for(const x of d.budget.filter(x=>x.measurementId===m.id)){
   if(x.type==='labor'){
    if(x.quantity===old.result&&x.unit===m.unit){
     x.quantity=m.result;x.measurementName=m.name;
     const line=d.budget.find(l=>l.sourceId===x.id);
     if(line&&line.quantity===old.result)line.quantity=m.result;
    }
   }else if(!x.materialId&&!x.calculationGroupId&&!x.sourceId){x.quantity=m.result;x.name=m.name;if(x.unit!==m.unit)x.unitPrice=0;x.unit=m.unit}
  }
  d.budgetQuoteReady=false;
}
function saveMeasurementToProject(d,m,clear=true){
 const before=structuredClone(d);
 const index=d.measurements.findIndex(x=>x.id===m.id),old=d.measurements[index];
 m={...m,zone:m.zone||entryZone(d,m,old)};
 if(old){
  d.measurements[index]={...old,...m};
  updateMeasurementLinks(d,old,m);
 }else d.measurements.push(m);
 if(!persistData()){Object.assign(d,before);return false}
 if(!clear)return true;
 if(!context.editingMeasurementId)saveDraft(draftKey('measurement'),null);
 context.editingMeasurementId=null;context.viewingMeasurementId=m.id;context.measurementReviewReady=false;
 if(context.currentView==='obra'&&context.activeWorkTab==='mediciones'&&context.activeRoute?.projectId===context.selectedProjectId)updateRoute({measurementId:m.id});
 renderModule();return true;
}
function parseQuickEntry(value){
 const text=String(value||'').toLowerCase().replace(/(\d+)\s*euros?\s+con\s+(\d{1,2})/g,(_,a,b)=>a+'.'+b);
 const q=text.match(/(\d+(?:[.,]\d+)?)\s*(sacos?|uds?|unidades?|kg|kilos?|g|gramos?|toneladas?|m²|m2|metros? cuadrados?|m³|m3|metros? cúbicos?|ml|metros? lineales?|litros?|l|cajas?|palets?|rollos?|botes?|latas?|horas?|jornadas?)/i);
 let p=text.match(/(?:a|por|precio(?: unitario)?(?: de)?|cada uno a|cada una a)\s*(\d+(?:[.,]\d+)?)/i);
 if(!p)p=text.match(/(\d+(?:[.,]\d+)?)\s*(?:euros?|€)/i);
 let name=text;if(q)name=name.replace(q[0],' ');if(p)name=name.replace(p[0],' ');
 name=name.replace(/\b(cada|uno|una|el|la|por|a|precio|unitario|euros?)\b/g,' ').replace(/\s+/g,' ').replace(/^[\s,.-]+|[\s,.-]+$/g,'');
 return {name,quantity:q?q[1].replace(',','.'): '',unit:q?q[2]:'',unitPrice:p?p[1].replace(',','.'):''};
}
const measurementVoiceClosed=text=>/(?:\b(?:total|igual(?:\s+a)?)\b|=)[\s.,!?;:]*$/i.test(String(text||''));
function startVoiceEntry(formId){
 if(formId==='labourForm')return;
 const form=document.getElementById(formId),field=form?.elements.namedItem('voiceText');if(!field)return;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech){field.focus();alert('El dictado integrado no está disponible. Pulsa el micrófono del teclado Android para dictar en este campo.');return}
 if(context.activeVoiceRecognition){if(context.activeVoiceFormId===formId){context.activeVoiceRecognition.stop();return}context.activeVoiceRecognition.stop()}
 try{
  const recognition=new Speech();context.activeVoiceRecognition=recognition;context.activeVoiceFormId=formId;context.voiceFinalText=field.value.trim();
  recognition.lang='es-ES';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;
  const button=form.querySelector('[data-action^="voice-"]');
  if(button){button.textContent='■ Parar y rellenar';button.disabled=false;button.classList.add('recording')}
  field.placeholder='Escuchando… habla con calma. Pulsa «Parar y rellenar» cuando termines.';
  field.dataset.voiceInterim='';
  recognition.onresult=event=>{
   if(context.activeVoiceRecognition!==recognition)return;
   let interim='';
   for(let i=event.resultIndex;i<event.results.length;i++){
    const transcript=event.results[i][0].transcript;
    if(event.results[i].isFinal)context.voiceFinalText+=(context.voiceFinalText?' ':'')+transcript;
    else interim+=transcript;
   }
   const transcript=(context.voiceFinalText+(interim?' '+interim:'')).trim();
   field.value=formId==='measurementForm'?formatMeasurementTranscript(transcript):transcript;
   field.dataset.voiceInterim=interim;
   if(formId==='measurementForm'&&!interim&&measurementVoiceClosed(context.voiceFinalText)){
    try{recognition.stop()}catch{}
   }
  };
  recognition.onerror=event=>{
   if(context.activeVoiceRecognition!==recognition)return;
   if(event.error==='not-allowed'||event.error==='service-not-allowed')alert('No hay permiso para usar el micrófono. Revisa los permisos del navegador.');
   else if(event.error!=='no-speech'&&event.error!=='aborted')alert('Problema con el reconocimiento de voz: '+event.error);
  };
  recognition.onend=()=>{
   if(context.activeVoiceRecognition!==recognition)return;
   const finalText=field.value.trim();context.activeVoiceRecognition=null;context.activeVoiceFormId=null;
   if(button){button.textContent=formId==='measurementForm'?'🎙 Dictar medición':'🎙 Dictar con voz';button.classList.remove('recording')}
   field.placeholder='Puedes dictar una descripción completa y después revisar los campos.';
   if(finalText){field.value=finalText;if(formId==='measurementForm'){context.measurementReviewReady=true;applyMeasurementSpeech();if(measurementVoiceClosed(finalText)&&!parseBatch(finalText).length)renderMeasurementReview();}else {applyQuickEntry(formId);if(formId==='materialForm'){const calc=form.querySelector('.material-calculator');if(calc){calc.open=true;calc.scrollIntoView({behavior:'smooth',block:'nearest'})}}}}
  };
  recognition.start();field.focus();
 }catch(error){context.activeVoiceRecognition=null;context.activeVoiceFormId=null;const button=form.querySelector('[data-action^="voice-"]');if(button){button.classList.remove('recording');button.textContent=formId==='measurementForm'?'🎙 Dictar medición':'🎙 Dictar con voz'}field.focus();alert('No se pudo iniciar el micrófono. Comprueba los permisos del navegador.')}
}

// El reinicio solo descarta el borrador visible. Invalida primero la sesión
// de voz, porque Android puede entregar resultados finales incluso tras abortar.
function resetMeasurementDraft(form){
 if(!form)return;
 if(context.activeVoiceFormId==='measurementForm'){
  const recognition=context.activeVoiceRecognition;context.activeVoiceRecognition=null;context.activeVoiceFormId=null;context.voiceFinalText='';
  if(recognition){try{if(typeof recognition.abort==='function')recognition.abort();else recognition.stop()}catch{}}
 }else if(!context.activeVoiceRecognition)context.voiceFinalText='';
 if(!context.editingMeasurementId)saveDraft(draftKey('measurement'),null);
 form.reset();
 delete form.dataset.order;delete form.dataset.interpreted;delete form.dataset.batch;
 const set=(name,value)=>{const input=form.elements.namedItem(name);if(input)input.value=value};
 // Al editar una guardada se vacía el formulario, pero se conserva su ID
 // y la medición original hasta que se confirmen los cambios.
 for(const name of ['voiceText','name','length','width','height','directTotal','doorWidth','doorHeight','windowWidth','windowHeight'])set(name,'');
 for(const name of ['doorCount','windowCount'])set(name,'0');
 set('id',context.editingMeasurementId||'');set('quantity','1');set('unit','m²');
 const field=form.elements.namedItem('voiceText');if(field){field.placeholder='Ej. Rozas: 1,50 m más 50 cm más 2,86 m';if(field.dataset)delete field.dataset.voiceInterim;field.blur?.()}
 const button=form.querySelector('[data-action="voice-measurement"]');if(button){button.textContent='🎙 Dictar medición';button.disabled=false;button.classList.remove('recording')}
 const direct=form.querySelector('[data-measurement-direct]');if(direct)direct.hidden=true;
 const adjustments=form.querySelector('.measurement-adjustments');if(adjustments)adjustments.open=false;
 context.measurementReviewReady=false;
 const review=$('#measurementReview');if(review){review.hidden=true;review.innerHTML=''}
 const total=$('#measurementLiveTotal');if(total)total.textContent='Resultado: pendiente de dimensiones';
 form.scrollIntoView?.({behavior:'smooth',block:'start'});button?.focus({preventScroll:true});
}

function applyQuickEntry(formId){
 const form=document.getElementById(formId);if(!form)return;const speech=String(form.elements.namedItem('voiceText').value||'').toLowerCase().replace(/,/g,'.'),parsed=parseQuickEntry(speech);
 const mapping=formId==='materialForm'?{name:parsed.name,quantity:parsed.quantity,materialUnit:parsed.unit,unitPrice:parsed.unitPrice}:{name:parsed.name,quantity:parsed.quantity,unit:parsed.unit,unitPrice:parsed.unitPrice};
 if(formId==='materialForm'){
  const spokenName=speech.match(/(?:necesito|usar|utilizar|poner|colocar|comprar|emplear)\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+)$/i);
  if(spokenName){let label=spokenName[1].replace(/\b(para|la obra|de obra)\b/gi,' ').replace(/\s+/g,' ').trim();if(label)mapping.name=label.charAt(0).toUpperCase()+label.slice(1)}
  if(['m²','m³','ml','m2','m3'].includes(String(parsed.unit).toLowerCase())){delete mapping.quantity;delete mapping.materialUnit}
 }
 Object.entries(mapping).forEach(([key,value])=>{const input=form.elements.namedItem(key);if(input&&value)input.value=value});
 if(formId==='materialForm'){
  const rate=speech.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|g|gramos?|sacos?|litros?|l|uds?|unidades?)\s*(?:por|\/|cada)\s*(?:cada\s*)?(?:m²|m2|metro cuadrado|metro cuadrada|m³|m3|metro cubico|metro cúbico|ml|metro lineal)/i);
  if(rate){const c=form.elements.namedItem('consumption');if(c)c.value=rate[1];const unit=form.elements.namedItem('materialUnit');if(unit)unit.value=rate[2]}
  const select=form.elements.namedItem('measurementId'),measurements=dataFor()?.measurements||[];
  const match=measurements.find(m=>speech.includes(String(m.name).toLowerCase()))||(measurements.length===1?measurements[0]:null);
  if(select&&match)select.value=match.id;
  updateMaterialLinkedTotal();
 }else updateLiveTotal(formId);
}

function handleAction(action,button,d,event){
 if(action==='change-measurement-zone'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;
  const zones=projectZones(d),name=prompt('Selecciona una estancia existente (escribe el nombre o el número):\n'+zones.map((z,i)=>(i+1)+'. '+z).join('\n'),zoneFor(d,m));if(!name)return;
  const key=name.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');const z=zones.find(x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')===key)||(/^[0-9]+$/.test(key)?zones[Number(key)-1]:null);if(!z){alert('Añade las estancias nuevas desde el resumen del proyecto.');return}const old=m.zone;m.zone=z;
  if(!persistData()){m.zone=old;return}setProjectZone(d,z);renderModule();return;
 }
 if(action==='voice-measurement'){startVoiceEntry('measurementForm');return}

 if(action==='save-batch'||action==='project-batch'){
  const f=$('#measurementForm'),raw=f.elements.voiceText.value;
  if(f.dataset.batch!==raw)return alert('Vuelve a interpretar el texto modificado.');
  const rows=parseBatch(raw);
  if(!rows.length||rows.some(m=>!(m.result>0&&Number.isFinite(m.result))))return;
  const key=draftKey('measurement');
  const commit=p=>{
   const target=dataFor(p.id);
   target.measurements.push(...rows.map(m=>({...m,zone:entryZone(d,m)})));
   if(!persistData()){target.measurements.splice(-rows.length);return false}
   saveDraft(key,null);openSection('mediciones',p.id);renderProjects();
  };
  commit(project());
  return
 }
 if(action==='parse-measurement'){const f=$('#measurementForm');
 if(parseBatch(f.elements.voiceText.value).length){applyMeasurementSpeech();return}
 if(f.elements.voiceText.value.trim()&&f.dataset.interpreted!==f.elements.voiceText.value)applyMeasurementSpeech();context.measurementReviewReady=true;renderMeasurementReview();return}
 if(action==='order-site'||action==='save-local'||action==='save-measurement'||action==='send-measurement-to-materials'||action==='save-and-send-materials'){
  const form=$('#measurementForm');if(!form)return;
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={zone:entryZone(d,draft,d.measurements.find(x=>x.id===draft.id)),id:draft.id,name:draft.name,unit:draft.unit,length:draft.length,width:draft.width,height:draft.height,quantity:draft.quantity,result:draft.result,grossResult:draft.grossResult,openingArea:draft.openingArea,openings:draft.openings,directTotal:draft.directTotal,calculation:draft.calculation,updatedAt:new Date().toISOString()};
  const order=JSON.parse(form.dataset.order||'{}');
  if(order.unclear&&!confirm('Hay huecos que no se han interpretado. ¿Has revisado las medidas manualmente?'))return;
  if(order.rate&&m.unit==='m²')m.proposedRate=order.rate;
  if(action==='order-site'){
   const site=context.projects.find(p=>p.id===button.dataset.id);
   if(!site)return;
   const prev=context.selectedProjectId,key=draftKey('measurement');context.selectedProjectId=site.id;m.id=uid();
   if(!saveMeasurementToProject(dataFor(),m,false)){context.selectedProjectId=prev;return}
   saveDraft(key,null);openSection('materiales',site.id);openMaterialMeasurement(m.id);return
  }
  const send=action==='send-measurement-to-materials'||action==='save-and-send-materials';
  if(!saveMeasurementToProject(d,m))return;
  if(send){
   if(activeZone(d)&&activeZone(d)!==m.zone)setProjectZone(d,m.zone);
   openSection('materiales',context.selectedProjectId);
   openMaterialMeasurement(m.id);
  }else alert('Guardado en '+project().name);
  return;
 }
 if(action==='clear-measurement-draft'){resetMeasurementDraft($('#measurementForm'));return}
 if(action==='cancel-edit'){context.editingMeasurementId=null;renderModule();return}
 if(action==='send-saved-measurement-materials'){const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert(planReviewLabel(m));if(m.unit==='ud'&&m.elementId&&m.sourcePlan){alert('Esta pieza se mide por unidades. Usa «Pasar a presupuesto» para indicar su precio por unidad.');return;}if(activeZone(d)!==zoneFor(d,m))setProjectZone(d,zoneFor(d,m));openSection('materiales',context.selectedProjectId,{force:true});openMaterialMeasurement(m.id);return;}
 if(action==='view-measurement'){openSection('mediciones',context.selectedProjectId,{measurementId:button.dataset.id});return}
 if(action==='close-measurement-detail'){closeRouteDetail({measurementId:null});return}
 if(action==='edit-measurement'){const m=d.measurements.find(x=>x.id===button.dataset.id);if(m?.elementId&&m.sourcePlan){if(!PLANOS_ENABLED){alert('Planos estará disponible próximamente. Se conserva la medición guardada.');return}if(m.planId&&window.LQDDOpenPlanMeasurement){openSection('planos',context.selectedProjectId);if(!window.LQDDOpenPlanMeasurement(m.planId,m.elementId))alert('No se encuentra el plano de origen en este dispositivo. Abre o recupera el plano guardado.');}else alert('Esta medición está vinculada al plano. Modifica allí sus medidas y vuelve a enviarla a Mediciones para actualizarla sin duplicados.');return}event.preventDefault();event.stopPropagation();context.editingMeasurementId=button.dataset.id;context.viewingMeasurementId=null;updateRoute({measurementId:null});renderModule();requestAnimationFrame(()=>{$('#measurementForm')?.scrollIntoView({behavior:'smooth',block:'start'});$('#measurementForm [name="name"]')?.focus({preventScroll:true})});return}
 if(action==='delete-measurement'){
  event.preventDefault();event.stopPropagation();
  if(!confirm('¿Eliminar definitivamente esta medición? Los materiales vinculados conservarán sus datos, pero dejarán de estar asociados a ella.'))return;
  const before=structuredClone(d),id=button.dataset.id;d.measurements=d.measurements.filter(x=>x.id!==id);for(const x of [...d.materials,...d.budget])if(x.measurementId===id){x.zone=zoneFor(d,{...x,measurementId:null,zone:zoneFor(d,before.measurements.find(m=>m.id===id))});x.measurementId=null;if(x.mcConfig?.measurement===id)x.mcConfig={...x.mcConfig,measurement:'',mode:'direct',area:x.workArea};}if(!persistData()){Object.assign(d,before);return}if(context.editingMeasurementId===id)context.editingMeasurementId=null;if(context.viewingMeasurementId===id){context.viewingMeasurementId=null;updateRoute({measurementId:null})}context.measurementReviewReady=false;renderModule();return;
 }
 if(action==='export-measurements'){exportCsv('LQDD-mediciones.csv',[['Partida','Unidad','Longitud m','Anchura m','Altura m','Repeticiones','Resultado'],...d.measurements.map(m=>[m.name,m.unit,m.length,m.width,m.height,m.quantity,m.result])]);return}

}
function bindKeyboard(workspace){
// El micrófono del teclado Android también puede cerrar una medición con «igual» o «total».
workspace.addEventListener('input',event=>{
 const field=event.target;
 if(field.name!=='voiceText'||event.isComposing||!field.closest('#measurementForm')||context.activeVoiceFormId==='measurementForm')return;
 const form=field.closest('#measurementForm');
 if(measurementVoiceClosed(field.value)){
  context.measurementReviewReady=true;applyMeasurementSpeech();
  if(!parseBatch(field.value).length)renderMeasurementReview();
 }else if(form.dataset.interpreted!==field.value){
  context.measurementReviewReady=false;const review=$('#measurementReview');if(review){review.hidden=true;review.innerHTML=''}
 }
});

}
function submitMeasurement(form,d){
 if(form.id==='measurementForm'){
  const draft=readMeasurementDraft(form);
  if(!draft.valid){alert('Revisa la descripción y completa las dimensiones necesarias antes de guardar.');return}
  const m={...draft,valid:undefined,updatedAt:new Date().toISOString()};
  delete m.valid;
  saveMeasurementToProject(d,m);
 }

}

return {storeMeasurement,restoreMeasurement,parseBatch,reviewBatch,renderMeasurements,measurementParser,parseSpanishConstructionNumber,normalizeConstructionSpeech,formatMeasurementTranscript,voiceDimension,estimateMasonryMaterials,parseMeasurementSpeech,renderVoiceMaterialEstimate,measurementDimensions,spokenWorkName,workOrder,applyMeasurementSpeech,updateMeasurementTotal,readMeasurementDraft,measurementCalculation,renderMeasurementReview,updateMeasurementLinks,saveMeasurementToProject,parseQuickEntry,measurementVoiceClosed,startVoiceEntry,resetMeasurementDraft,applyQuickEntry,handleAction,bindKeyboard,submitMeasurement,handles:action=>["change-measurement-zone","voice-measurement","save-batch","project-batch","parse-measurement","order-site","save-local","save-measurement","send-measurement-to-materials","save-and-send-materials","clear-measurement-draft","cancel-edit","send-saved-measurement-materials","view-measurement","close-measurement-detail","edit-measurement","delete-measurement","export-measurements"].includes(action)};
}
globalThis.LQDDMeasurementsController=Object.freeze({createMeasurementsController});
})();
