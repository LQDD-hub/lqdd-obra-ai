/* LQDD OBRA AI — controlador del departamento. Dependencias explícitas, sin alterar su lógica. */
(() => {
'use strict';
function createLabourController(context){
const {$,INSTALL_LABOUR,activeZone,dailyLabourCost,dailyPlanFields,dataFor,entryZone,esc,fmt,installationProductForRecord,labourCostAmount,materialNeedsReview,needsPlanReview,num,openBudgetReview,openSection,parseLabourCost,persistData,renderModule,setProjectZone,uid,zoneFor,zoneRecords}=context;
function installationTask(p){
 const id=p.id,f=p.family;
 // [category, countable]: fittings and spare components guide selection but do not count as another installation.
 if(p.job==='electricity'){
  if(f==='wire')return id.startsWith('data-')?['el-data',false]:['el-wire',true];
  if(f==='conduit')return ['el-tube',true];
  if(f==='box')return ['el-box',!id.startsWith('connector-')];
  if(f==='mechanism')return id.startsWith('socket-')?['el-socket',true]:id.startsWith('switch-')?['el-switch',true]:['el-mechanism',false];
  if(f==='light')return ['el-lamp',true];
  if(f==='panel')return id.startsWith('cabinet-')?['el-board',true]:['el-protection',true];
 }else if(p.job==='plumbing'){
  if(['multilayer','pex','ppr','copper','pressure'].includes(f))return ['pl-pipe',p.unit==='m'];
  if(f==='drain')return ['pl-drain',p.unit==='m'];
  if(f==='fitting')return ['pl-pipe',false];
  if(f==='valve')return id.startsWith('hose-')?['pl-tap',false]:id==='valve-washer'?['pl-appliance',true]:['pl-valve',true];
 }else if(p.job==='bathroom'){
   if(id.startsWith('trap-'))return id==='trap-shower'?['pl-drain-point',false]:['pl-trap',id==='trap-basin'||id==='trap-sink'];
   if(id.startsWith('tap-'))return ['pl-tap',true];
   if(id.startsWith('wc-'))return [id==='wc-mechanism'?'pl-cistern':'pl-wc',true];
   if(id.startsWith('mirror-'))return ['pl-mirror',true];
   if(id.startsWith('vanity-'))return ['pl-furniture',true];
   if(id.startsWith('bathacc-'))return [id==='bathacc-seat'?'pl-seat':'pl-accessory',true];
   if(id.startsWith('bath-'))return ['pl-bath',true];
   return [({'basin-basin':'pl-basin','basin-bidet':'pl-bidet','basin-sink':'pl-sink','basin-tray':'pl-tray','basin-screen':'pl-screen'})[id],true];
 }
 return null;
}
function installationLabourSuggestions(d){
 const out=new Map();
 for(const x of zoneRecords(d,d.materials||[])){
  const p=installationProductForRecord(x),task=p&&installationTask(p);if(!task?.[0])continue;
  const [category,countable]=task,service=INSTALL_LABOUR.find(r=>r[0]===category);if(!service)continue;
  const zone=zoneFor(d,x),key=category+'|'+zone;
  const row=out.get(key)||{category,zone,label:service[1],unit:service[2],rate:service[3],quantity:0,materials:[],review:false,accessories:false};
  const needReview=materialNeedsReview(d,x);row.review||=needReview;row.accessories||=!countable;
  // v209 records store the required, unrounded quantity divided by the purchase format.
  // Never count purchased excess, waste or accessory pieces as installation length.
  const legacyPack=Number(String(x.ref||'').slice(('install-'+p.id+'-').length).split('-')[0]);
  const pack=p.packs.includes(Number(x.installPack))?Number(x.installPack):p.packs.includes(legacyPack)?legacyPack:1;
  const net=x.installNet!=null?Number(x.installNet):Number(x.quantity)*pack;
  if(countable&&!needReview&&Number.isFinite(net)&&net>0)row.quantity+=net;
  row.materials.push(x.name||p.name);out.set(key,row);
 }
 return [...out.values()].map(row=>({...row,quantity:row.review?'':row.quantity>0?Number(row.quantity.toFixed(3)):'',existing:(d.budget||[]).filter(x=>x.type==='labor'&&x.category===row.category&&zoneFor(d,x)===row.zone).length}));
}
function installationLabourCards(d){
 const suggestions=installationLabourSuggestions(d);if(!suggestions.length)return '';
 const groups=['Electricidad','Fontanería','Mobiliario de baño'];
 return '<details class="labour-install-suggestions" open><summary>Trabajos de los materiales de esta obra</summary><p class="field-help">Selecciona un trabajo para revisar su cantidad y tarifa. No se guarda ningún trabajo automáticamente. Los accesorios y las tareas incluidas en otra partida no deben cobrarse dos veces.</p>'+groups.map(label=>{
  const rows=suggestions.filter(x=>x.label.startsWith(label+' · '));if(!rows.length)return '';
  return '<h4>'+label+'</h4>'+rows.map(x=>'<div class="labour-install-card"><button type="button" class="small-button labour-install-choice" data-action="select-installation-labour" data-id="'+esc(x.category)+'" data-zone="'+esc(x.zone)+'"><span><strong>'+esc(x.label.split(' · ')[1])+'</strong><small>'+(!activeZone(d)?esc(x.zone)+' · ':'')+(x.review?'Revisar medición':x.quantity?fmt(x.quantity,3)+' '+esc(x.unit)+' estimados':'Indica cantidad')+(x.existing?' · '+x.existing+' guardado(s)':'')+'</small></span><b>'+fmt(x.rate)+' €/'+esc(x.unit)+'</b></button><details><summary>Materiales relacionados</summary><ul>'+[...new Set(x.materials)].map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>'+(x.accessories?'<small>Los accesorios no suman unidades de ejecución.</small>':'')+'</details></div>').join('');
 }).join('')+'</details>';
}
const LABOUR_CATEGORIES=[
 ['alicatado','Colocación de azulejo / alicatado','m²'],
 ['solado','Colocación de solería / pavimento','m²'],
 ['rodapie','Colocación de rodapié','ml'],
 ['tabique','Levantado de tabique de ladrillo','m²'],
 ['bloque','Fábrica de bloque','m²'],
 ['enfoscado','Enfoscado / revoco','m²'],
 ['yeso','Guarnecido y enlucido de yeso','m²'],
 ['pladur','Tabique o trasdosado de Pladur','m²'],
 ['pintura','Pintura de paramentos','m²'],
 ['demolicion','Demolición / picado','m²'],
 ['rozas','Apertura y tapado de rozas','ml'],
 ['hormigon','Vertido y extendido de hormigón','m³'],
 ['impermeabilizacion','Impermeabilización','m²'],
 ['fontanero','Fontanería','h'],['electricista','Electricidad','h'],['otro','Otro trabajo','m²'],...INSTALL_LABOUR.map(([key,label,unit])=>[key,label,unit])
];
const LABOUR_RATES={...Object.fromEntries(INSTALL_LABOUR.map(([key,,,rate])=>[key,rate])),fontanero:25,electricista:30,alicatado:25,solado:25,rodapie:7,tabique:22,bloque:20,enfoscado:12,yeso:10,pladur:20,pintura:5,demolicion:12,rozas:8,hormigon:18,impermeabilizacion:10,otro:20};
function labourOptions(value){
 const option=([key,label])=>'<option value="'+key+'" '+(value===key?'selected':'')+'>'+esc(label)+'</option>';
 return LABOUR_CATEGORIES.filter(c=>!c[0].startsWith('el-')&&!c[0].startsWith('pl-')).map(option).join('')+
  '<optgroup label="Electricidad">'+INSTALL_LABOUR.filter(c=>c[0].startsWith('el-')).map(option).join('')+'</optgroup>'+
  '<optgroup label="Fontanería">'+INSTALL_LABOUR.filter(c=>c[1].startsWith('Fontanería ·')).map(option).join('')+'</optgroup>'+
  '<optgroup label="Mobiliario de baño">'+INSTALL_LABOUR.filter(c=>c[1].startsWith('Mobiliario de baño ·')).map(option).join('')+'</optgroup>';
}
function readLabourForm(form,d,editingId=null){
 if(!form||!d||!form.reportValidity())return null;
 const field=name=>String(form.elements.namedItem(name)?.value??'').trim();
 const quantity=Number(field('quantity').replace(',','.')),unitPrice=Number(field('unitPrice').replace(',','.')),unit=field('unit');
 const prior=editingId?d.budget.find(x=>x.type==='labor'&&x.id===editingId):null;
 let personnel;
 if(form.elements.namedItem('costDays')?.value!==undefined){
  const days=field('costDays'),rate=field('costDailyRate');
  const plan=dailyLabourCost(days,rate);
  if(!days&&!rate&&prior&&prior.costBasis!=='day')personnel={costUnitPrice:prior.costUnitPrice??null};
  else if(plan)personnel={costBasis:'day',...plan,costUnitPrice:null};
  else{alert('Indica las jornadas previstas (días completos) y el coste diario del equipo, o 0 y 0 si no hay personal contratado.');return null}
 }else{
  // Compatibilidad con formularios antiguos; los nuevos siempre usan jornadas.
  const raw=field('costUnitPrice'),costUnitPrice=raw?parseLabourCost(raw):0;
  if(costUnitPrice===null){alert('Indica un coste de personal válido.');return null}
  personnel={costUnitPrice};
 }
 if(!field('quantity')||!field('unitPrice')||!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(unitPrice)||unitPrice<0||!['m²','ml','m³','ud','h','jornada'].includes(unit)){alert('Indica una cantidad válida y el precio por unidad.');return null}
 const category=LABOUR_CATEGORIES.find(x=>x[0]===field('category')),measurement=d.measurements?.find(m=>m.id===field('measurementId'));
 if(measurement&&needsPlanReview(measurement)){alert('Actualiza primero la medición desde el plano de origen.');return null}
 if(measurement&&(measurement.unit!==unit||Math.abs(measurement.result-quantity)>.001)&&!confirm('La cantidad o unidad no coincide con la medición seleccionada. ¿Quieres continuar con los valores que has introducido?'))return null;
 return {zone:entryZone(d,{name:field('name'),measurementId:measurement?.id},prior),linkConfirmation:prior?.measurementId===measurement?.id&&prior?.category===category?.[0]?prior?.linkConfirmation||null:null,name:field('name')||category?.[1]||'Trabajo de mano de obra',category:category?.[0]||'otro',categoryLabel:category?.[1]||'Otro trabajo',unit,quantity,unitPrice,...personnel,measurementId:measurement?.id||null,measurementName:measurement?.name||'',editingId};
}
function labourSaleLine(d,job){
 return d.budget.find(x=>x.type!=='labor'&&x.source==='labour'&&x.sourceId===job.id);
}
function labourMeasurementState(d,id){
 const jobs=id?d.budget.filter(x=>x.type==='labor'&&x.measurementId===id):[];
 const m=d.measurements.find(x=>x.id===id),review=jobs.filter(job=>labourLinkIssue(job,m)).length;
 const sent=jobs.filter(job=>labourSaleLine(d,job)).length,pending=jobs.length-sent;
 return {sent,pending,review,label:review?'⚠ Revisar vinculación':sent&&pending?'✓ '+sent+' en presupuesto · '+pending+' guardado(s)':sent?'✓ En presupuesto':pending?'✓ Guardado':''};
}
function labourOption(d,m,selected){
 const status=labourMeasurementState(d,m.id);
 return '<option value="'+esc(m.id)+'" '+(selected===m.id?'selected ':'')+(status.review?'class="labour-review-option" ':status.label?'class="labour-done-option" ':'')+'>'+esc(m.name)+' · '+fmt(m.result)+' '+esc(m.unit)+(status.label?' · '+esc(status.label):'')+'</option>';
}
function labourMeasurementOptions(d,measurements,selected){
 const pending=measurements.filter(m=>!labourMeasurementState(d,m.id).label),done=measurements.filter(m=>labourMeasurementState(d,m.id).label);
 return (pending.length?'<optgroup label="Pendientes">'+pending.map(m=>labourOption(d,m,selected)).join('')+'</optgroup>':'')+(done.length?'<optgroup label="Ya añadidas">'+done.map(m=>labourOption(d,m,selected)).join('')+'</optgroup>':'');
}
function selectLabourMeasurement(form,d,m){
 if(!form||!m)return;
 const field=name=>form.elements.namedItem(name);
 field('quantity').value=m.result;field('unit').value=m.unit;
 if(!context.labourEditingId){
  field('name').value=m.name;
  const category=explicitLabourCategory(m.name)||'otro';
  if(category!==field('category').value){field('category').value=category;field('unitPrice').value=LABOUR_RATES[category]||20}
 }
}
function updateLabourMeasurementStatus(form,d){
 const status=$('#labourMeasurementStatus');if(!status||!form||!d)return;
 const id=form.elements.namedItem('measurementId')?.value,state=labourMeasurementState(d,id),m=d.measurements.find(x=>x.id===id);
 const prior=d.budget.find(x=>x.type==='labor'&&x.id===context.labourEditingId);
 const issue=labourLinkIssue({category:form.elements.namedItem('category')?.value,name:form.elements.namedItem('name')?.value,linkConfirmation:prior?.linkConfirmation},m);
 status.classList.toggle('labour-link-warning',!!issue||!!state.review);status.hidden=!state.label&&!issue;status.textContent=[state.label,issue?'⚠ '+issue.message:''].filter(Boolean).join(' · ');
}
function sameLabourDescription(a,b){
 const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
 return key(a)===key(b);
}
function labourBudgetLink(d,job,send){
 // The job holds a sale tariff and an independent optional personnel cost; the quote line only holds its sale entry.
 let line=labourSaleLine(d,job);
 if(!line&&send){line={id:uid(),source:'labour',sourceId:job.id};d.budget.push(line)}
 if(line)Object.assign(line,{zone:zoneFor(d,job),name:job.name,unit:job.unit,quantity:job.quantity,unitPrice:job.unitPrice,measurementId:job.measurementId||null});
 job.sentToBudget=!!line;
 return line;
}
function storeLabourJob(d,draft,send=false){
 const {editingId,...values}=draft;
 let job=editingId?d.budget.find(x=>x.type==='labor'&&x.id===editingId):null;
 if(editingId&&!job)return null;
 if(!job){job={id:uid(),type:'labor',createdAt:new Date().toISOString(),sentToBudget:false};d.budget.push(job)}
 Object.assign(job,values,{zone:values.zone||entryZone(d,values,editingId?job:null),updatedAt:new Date().toISOString()});
 labourBudgetLink(d,job,send);
 return job;
}
function saveLabourForm(d,draft,send){
 if(!d||!draft)return false;
 if(!draft.editingId&&draft.measurementId){
  const matches=d.budget.filter(x=>x.type==='labor'&&x.measurementId===draft.measurementId&&x.category===draft.category);
  const existing=matches.find(x=>sameLabourDescription(x.name,draft.name));
  if(existing){if(!confirm('Este trabajo ya está guardado. ¿Actualizarlo en lugar de duplicarlo?'))return false;draft={...draft,editingId:existing.id};}
  else if(matches.length&&!confirm('Ya hay un trabajo de este tipo para esta medición. ¿Añadir un trabajo distinto?'))return false;
 }
 if(!confirmLabourLink(d,draft))return false;
 const previous=d.budget;d.budget=previous.map(x=>({...x}));
 const job=storeLabourJob(d,draft,send);
 if(!job){d.budget=previous;alert('El trabajo que intentas editar ya no existe.');return false}
 if(!persistData()){d.budget=previous;return false}
 context.labourNextDefaults={category:job.category,unit:job.unit,unitPrice:job.unitPrice};
 context.labourNotice='✓ '+(labourSaleLine(d,job)?'En presupuesto':'Guardado, pendiente de enviar')+' · '+job.name+' · '+fmt(job.quantity*job.unitPrice)+' €';
 context.laborDraft=null;context.labourEditingId=null;
 renderModule();return true;
}
function labourResultHtml(draft){
 return draft?'<section class="labour-result-card"><div class="panel-heading"><div><p class="eyebrow">RESULTADO PROVISIONAL</p><h3>'+esc(draft.name)+'</h3><p>'+fmt(draft.quantity)+' '+esc(draft.unit)+' × '+fmt(draft.unitPrice)+' €/'+esc(draft.unit)+'</p></div><strong class="budget-total">'+fmt(draft.quantity*draft.unitPrice)+' €</strong></div><p class="field-help">Importe a cobrar: '+fmt(draft.quantity*draft.unitPrice)+' € · Coste de personal contratado: '+fmt(labourCostAmount(draft))+' €</p><p class="field-help">'+(draft.measurementName?'Medición vinculada: '+esc(draft.measurementName):'Cantidad introducida manualmente')+'</p><div class="form-actions"><button type="button" class="primary-button" data-action="save-labour-draft">Guardar solo cálculo</button><button type="button" class="small-button" data-action="clear-labour-draft">Borrar cálculo</button></div></section>':'';
}
function renderLabourArea(){
 const d=dataFor(),measurements=zoneRecords(d,d.measurements||[]),saved=zoneRecords(d,(d.budget||[]).filter(x=>x.type==='labor')),editing=saved.find(x=>x.id===context.labourEditingId)||null;
 const entry=context.laborDraft||editing||context.labourNextDefaults||{},categoryValue=entry.category||'alicatado',unitValue=entry.unit||'m²',defaultRate=LABOUR_RATES[categoryValue]||20;
 const pending=saved.filter(job=>!labourSaleLine(d,job));
 const rows=saved.map(x=>{
  const id=esc(x.id),sent=!!labourSaleLine(d,x),issue=labourLinkIssue(x,d.measurements.find(m=>m.id===x.measurementId));
  return '<details class="labour-saved-card"><summary><span class="labour-saved-name"><strong>'+esc(x.name)+'</strong>'+(!activeZone(d)?'<small>'+esc(zoneFor(d,x))+'</small>':'')+'<small>'+fmt(x.quantity)+' '+esc(x.unit)+' × '+fmt(x.unitPrice)+' €/'+esc(x.unit)+'</small><small class="'+(issue?'labour-pending':sent?'labour-sent':'labour-pending')+'">'+(issue?'⚠ Revisar vinculación':sent?'✓ En presupuesto':'✓ Guardado · pendiente de enviar')+'</small></span><strong class="labour-saved-amount">'+fmt(x.quantity*x.unitPrice)+' €</strong></summary><div class="labour-saved-actions">'+(sent?'':'<button type="button" class="table-action" data-action="send-labour-budget" data-id="'+id+'">Enviar a presupuesto</button>')+'<button type="button" class="table-action" data-action="edit-labour" data-id="'+id+'">Editar</button><button type="button" class="table-action" data-action="copy-labour" data-id="'+id+'">Guardar en proyecto</button><button type="button" class="table-action danger-text" data-action="delete-labour" data-id="'+id+'">Borrar</button></div></details>';
 }).join('');
 const selectedStatus=labourMeasurementState(d,entry.measurementId);
 const draft=labourResultHtml(context.laborDraft),daily=dailyPlanFields(entry);
 return '<section class="module-panel"><div class="panel-heading"><div><h3>Calculadora de mano de obra</h3><p>Calcula el precio de ejecución por m², metro lineal, m³ o unidad. No se añade al presupuesto hasta que tú lo decidas.</p></div></div>'+installationLabourCards(d)+'<form id="labourForm" '+(activeZone(d)||editing?'':'inert')+' class="data-form"><div class="form-grid"><label>Tipo de trabajo<select name="category">'+labourOptions(categoryValue)+'</select></label><label>Unidad<select name="unit"><option value="m²" '+(unitValue==='m²'?'selected':'')+'>m² · Metro cuadrado</option><option value="ml" '+(unitValue==='ml'?'selected':'')+'>ml · Metro lineal</option><option value="m³" '+(unitValue==='m³'?'selected':'')+'>m³ · Metro cúbico</option><option value="ud" '+(unitValue==='ud'?'selected':'')+'>ud · Unidad</option><option value="h" '+(unitValue==='h'?'selected':'')+'>h · Hora</option><option value="jornada" '+(unitValue==='jornada'?'selected':'')+'>jornada · Jornada</option></select></label></div><label>Descripción del trabajo<input name="name" maxlength="140" value="'+esc(entry.name||'')+'" placeholder="Ej. Alicatado baño con porcelánico"></label><label>Medición de esta obra (opcional)<select name="measurementId"><option value="">Sin vincular · introducir cantidad</option>'+labourMeasurementOptions(d,measurements,entry.measurementId)+'</select><small id="labourMeasurementStatus" class="labour-measurement-status'+(selectedStatus.review?' labour-link-warning':'')+'" '+(selectedStatus.label?'':'hidden')+'>'+esc(selectedStatus.label)+'</small></label><div class="form-grid"><label>Cantidad<input name="quantity" type="number" min="0.001" step="0.001" value="'+(entry.quantity!=null?esc(entry.quantity):'')+'" placeholder="45" required></label><label>Precio que cobras por unidad (€)<input name="unitPrice" type="number" min="0" step="0.01" value="'+(entry.unitPrice!=null?esc(entry.unitPrice):defaultRate)+'" placeholder="'+defaultRate+'" required></label></div><div class="form-grid"><label>Jornadas previstas<input name="costDays" type="number" min="0" max="10000000000" step="1" value="'+esc(daily.days)+'" inputmode="numeric"></label><label>Coste diario del equipo (€)<input name="costDailyRate" type="number" min="0" max="10000000000" step="0.01" value="'+esc(daily.rate)+'" inputmode="decimal"></label></div><p class="field-help">Coste interno del personal contratado: días × coste total del equipo por día. Si haces tú el trabajo, deja 0 en ambos campos. '+esc(daily.legacy)+'</p><div class="live-total" id="labourLiveTotal">Importe a cobrar: 0,00 € · Coste de personal: 0,00 €</div><div class="labour-primary-actions"><button type="button" class="primary-button" data-action="calculate-labour">Calcular</button><button type="button" class="small-button labour-send-button" data-action="send-labour-direct">Enviar a presupuesto</button><button type="button" class="small-button labour-go-button" data-action="go-labour-budget">Ir a presupuesto</button></div><p id="labourNotice" class="labour-notice" role="status" aria-live="polite" '+(context.labourNotice?'':'hidden')+'>'+esc(context.labourNotice)+'</p><p class="field-help">Tarifas editables de ejecución. Referencia de <a href="https://www.cronoshare.com/cuanto-cuesta/reformar-bano/malaga" target="_blank" rel="noopener">Cronoshare Málaga</a> (21/12/2026) para alicatado y solado 25–40 €/m², fontanería 25–45 €/h y electricidad 30–60 €/h. Las especialidades por trabajo son estimaciones editables basadas en tiempos orientativos y 35 €/h de fontanería o 45 €/h de electricidad (23/12/2026). No incluyen material, IVA, desplazamientos ni obra auxiliar. No sumes tareas parciales ya incluidas en un punto completo. Resto de tarifas estimadas. Confirma la base sin IVA. En Málaga y Andalucía puede variar según obra, formato, preparación y dificultad. Puedes modificarla libremente.</p><p class="formula-note">Importe a cobrar = cantidad × tarifa de venta. Coste de personal = jornadas previstas × coste diario del equipo. Las tarifas son editables y deben revisarse según soporte, formato, preparación, altura, dificultad y condiciones de la obra.</p></form></section><div id="labourResultSlot">'+draft+'</div><section class="module-panel"><div class="panel-heading"><div><h3>Trabajos de mano de obra guardados</h3><p>'+saved.length+' cálculos guardados en esta obra</p></div></div>'+(rows?'<div class="labour-saved-list">'+rows+'</div>'+(pending.length?'<button type="button" class="small-button labour-send-pending" data-action="send-labour-pending">Enviar '+pending.length+' pendiente(s) a presupuesto</button>':''):'<p class="empty-projects">Todavía no has guardado trabajos de mano de obra.</p>')+'</section>';
}
function explicitLabourCategory(raw){
 const text=String(raw||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const installationRules=[
  [/espejo/,'pl-mirror'],[/mueble de bano|mueble de lavabo/,'pl-furniture'],[/asiento de inodoro/,'pl-seat'],[/montar banera/,'pl-bath'],[/colocar accesorio|toallero|portarrollos/,'pl-accessory'],
  [/punto de luz/,'el-light-point'],[/punto de enchufe|instalar enchufe/,'el-socket'],[/punto de interruptor|punto de conmutador/,'el-switch'],[/tendido de (cable|conductor)/,'el-wire'],[/cuadro electrico/,'el-board'],[/punto (de )?(tv|datos)/,'el-data'],
  [/punto de agua|toma de agua/,'pl-water-point'],[/punto de desag[uü]e/,'pl-drain-point'],[/tuberia de desag[uü]e/,'pl-drain'],[/tuberia de agua/,'pl-pipe'],[/montar grifo|cambiar grifo/,'pl-tap'],[/montar lavabo|instalar lavabo/,'pl-basin'],[/montar inodoro|instalar inodoro/,'pl-wc'],[/montar bide/,'pl-bidet'],[/plato de ducha/,'pl-tray'],[/mampara/,'pl-screen'],[/montar llave de paso/,'pl-valve'],[/mecanismo de cisterna/,'pl-cistern'],[/montar sifon/,'pl-trap'],[/toma de (lavadora|lavavajillas)/,'pl-appliance'],[/montar fregadero/,'pl-sink'],[/colocacion de bajante/,'pl-stack']];
 const specific=installationRules.find(([rx])=>rx.test(text))?.[1];if(specific)return specific;
 const rules=[[/demol|picad/,'demolicion'],[/roza|canaleta/,'rozas'],[/impermeab/,'impermeabilizacion'],[/fontaner/,'fontanero'],[/electric/,'electricista'],[/alicat|azulejo|revestimiento ceram/,'alicatado'],[/rodapie/,'rodapie'],[/solado|soleria|paviment/,'solado'],[/pintur/,'pintura'],[/enfosc|revoco/,'enfoscado'],[/pladur|carton yeso|yeso laminado/,'pladur'],[/guarnecido|enlucido|yeso/,'yeso'],[/bloque/,'bloque'],[/ladrillo/,'tabique'],[/hormigon|solera/,'hormigon']];
 return rules.find(([rx])=>rx.test(text))?.[1];
}
function labourCategory(raw){return explicitLabourCategory(raw)||(/tabique|pared|muro/i.test(String(raw||''))?'tabique':undefined)}
function labourCategoryLabel(key){return LABOUR_CATEGORIES.find(c=>c[0]===key)?.[1]||'Otro trabajo'}
function labourLinkIssue(job,m){
 if(!job||!m)return null;
 const expected=explicitLabourCategory(m.name),description=explicitLabourCategory(job.name),selected=job.category&&job.category!=='otro'?job.category:description;
 const actual=selected&&selected!==expected?selected:description&&description!==expected?description:null;
 if(!expected||!actual)return null;
 const key=JSON.stringify([m.id,expected,actual,selected,description]);
 if(job.linkConfirmation===key)return null;
 return {key,expected,actual,message:'«'+m.name+'» parece corresponder a '+labourCategoryLabel(expected)+', pero el trabajo es '+labourCategoryLabel(actual)+'.'};
}
function confirmLabourLink(d,draft){
 const m=d.measurements.find(x=>x.id===draft.measurementId),issue=labourLinkIssue(draft,m);
 if(!issue)return true;
 if(!confirm(issue.message+' ¿Es intencionado utilizar esta medición para este trabajo distinto? Si no, cambia la medición o el tipo de trabajo.'))return false;
 draft.linkConfirmation=issue.key;return true;
}
function speechMeasurementMatch(raw,measurements){
 const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const text=' '+normalize(raw)+' ',matches=measurements.map(m=>({m,name:normalize(m.name)})).filter(x=>x.name&&text.includes(' '+x.name+' ')).sort((a,b)=>b.name.length-a.name.length);
 if(!matches.length||matches[1]?.name.length===matches[0].name.length)return null;
 return matches[0].m;
}
function clearLabourPreview(){context.laborDraft=null;context.labourNotice='';const slot=$('#labourResultSlot'),notice=$('#labourNotice');if(slot)slot.innerHTML='';if(notice){notice.hidden=true;notice.textContent=''}}
function updateLabourTotal(){
 const f=$('#labourForm');if(!f)return;
 const q=num(f.elements.namedItem('quantity').value),p=num(f.elements.namedItem('unitPrice').value),o=$('#labourLiveTotal');
 const days=f.elements.namedItem('costDays')?.value,rate=f.elements.namedItem('costDailyRate')?.value,plan=dailyLabourCost(days,rate),prior=dataFor()?.budget.find(x=>x.id===context.labourEditingId&&x.type==='labor');
 const cost=plan?plan.costDays*plan.costDailyRate:days===undefined?q*(parseLabourCost(f.elements.namedItem('costUnitPrice')?.value)??0):!days&&!rate&&prior?labourCostAmount(prior):null;
 if(o)o.textContent='Importe a cobrar: '+fmt(q*p)+' € · Coste de personal: '+(cost===null?'Completa las jornadas y el coste diario':fmt(cost)+' €');
 updateLabourMeasurementStatus(f,dataFor());
}

// Entrada desde Materiales: conserva la medición, la zona y la cantidad de trabajo, no las cantidades de compra.
function openFromMaterials(d,items){
 if(!d||!items?.length)return false;
 if(items.some(x=>materialNeedsReview(d,x))){alert('Revisa primero el cálculo de materiales.');return false}
 const x=items[0],linked=d.measurements.find(m=>m.id===x.measurementId),job=x.mcConfig?.job||x.system;
 const category=({brick:'tabique',block:'bloque',drywall:'pladur',ceiling:'pladur',tileFloor:'solado',tileWall:'alicatado',render:'enfoscado',gypsum:'yeso',concrete:'hormigon'})[job]||explicitLabourCategory(x.workSurface||x.calculationName||'');
 if(linked){if(needsPlanReview(linked)){alert('Actualiza primero la medición desde Planos.');return false}return openMeasurementLabour(d,linked,category,x.calculationName)}
 const zone=zoneFor(d,x);if(activeZone(d)!==zone&&!setProjectZone(d,zone))return false;
 openSection('mano-obra',context.selectedProjectId,{force:true});
 // Las instalaciones tienen varias cantidades incompatibles: sus sugerencias se muestran por separado.
 if(['electricity','plumbing','bathroom','miscellaneous'].includes(job))return true;
 if(category){const unit=LABOUR_CATEGORIES.find(c=>c[0]===category)?.[2]||'m²';context.labourNextDefaults={category,unit,name:x.calculationName||x.workSurface||labourCategoryLabel(category),unitPrice:LABOUR_RATES[category]||20,quantity:unit==='m²'&&num(x.workArea)>0?x.workArea:'',measurementId:null};renderModule()}
 return true;
}
function openMeasurementLabour(d,m,category,name){
 if(!m||needsPlanReview(m))return false;
 if(activeZone(d)!==zoneFor(d,m)&&!setProjectZone(d,zoneFor(d,m)))return false;
 openSection('mano-obra',context.selectedProjectId,{force:true});
 const f=$('#labourForm');if(!f)return false;context.labourEditingId=null;f.elements.namedItem('measurementId').value=m.id;selectLabourMeasurement(f,d,m);if(category){f.elements.namedItem('category').value=category;f.elements.namedItem('unitPrice').value=LABOUR_RATES[category]||20;if(!explicitLabourCategory(m.name)&&name)f.elements.namedItem('name').value=name}
 updateLabourTotal();return true;
}

function handleAction(action,button,d){
 if(action==='select-installation-labour'){
  const row=installationLabourSuggestions(d).find(x=>x.category===button.dataset.id&&(!button.dataset.zone||x.zone===button.dataset.zone));if(!row)return;
  if(row.review){alert('Revisa primero el cálculo de materiales vinculado a la medición.');return}
  const f=$('#labourForm'),hasDraft=context.labourEditingId||context.laborDraft||f?.elements?.namedItem('name')?.value||f?.elements?.namedItem('quantity')?.value;
  if(hasDraft&&!confirm('¿Cambiar el trabajo que estás introduciendo? Guarda primero si quieres conservarlo.'))return;
  if(row.existing&&!confirm('Ya tienes un trabajo de este tipo guardado. ¿Preparar otro distinto? Para modificar el existente, usa Editar en los trabajos guardados.'))return;
  context.labourEditingId=null;context.laborDraft=null;context.labourNotice='';
  if(activeZone(d)!==row.zone&&!setProjectZone(d,row.zone))return;
  context.labourNextDefaults={category:row.category,unit:row.unit,name:row.label,unitPrice:row.rate,quantity:row.quantity,measurementId:null};
  renderModule();$('#labourForm')?.scrollIntoView?.({block:'start',behavior:'smooth'});return;
 }
 if(action==='calculate-labour'||action==='send-labour-direct'||action==='save-labour-draft'){
  const f=$('#labourForm'),draft=readLabourForm(f,d,context.labourEditingId);if(!draft)return;
  if(action==='calculate-labour'){
   context.laborDraft=draft;context.labourNotice='';const slot=$('#labourResultSlot'),notice=$('#labourNotice');
   if(slot)slot.innerHTML=labourResultHtml(draft);if(notice){notice.hidden=true;notice.textContent=''}
   updateLabourTotal();return;
  }
  saveLabourForm(d,draft,action!=='save-labour-draft');return;
 }
 if(action==='clear-labour-draft'){context.laborDraft=null;context.labourEditingId=null;context.labourNotice='';renderModule();return}
 if(action==='link-budget-labour'){const item=d.budget.find(x=>x.type==='labor'&&x.id===button.dataset.id);if(!item)return;setProjectZone(d,zoneFor(d,item));openSection('mano-obra',context.selectedProjectId,{force:true});context.labourEditingId=item.id;context.laborDraft=null;context.labourNotice='';renderModule();return}
 if(action==='edit-labour'){const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(activeZone(d)!==zoneFor(d,item))setProjectZone(d,zoneFor(d,item));context.labourEditingId=item.id;context.laborDraft=null;context.labourNotice='';renderModule();return}
 if(action==='go-labour-budget'){openBudgetReview();return}
 if(action==='send-labour-budget'||action==='send-labour-pending'){
  const previous=d.budget;const ids=action==='send-labour-budget'?[button.dataset.id]:zoneRecords(d,previous.filter(x=>x.type==='labor'&&!labourSaleLine(d,x))).map(x=>x.id);
  const items=previous.filter(x=>x.type==='labor'&&ids.includes(x.id));
  if(!items.length)return;
  if(items.some(item=>item.measurementId&&needsPlanReview(d.measurements.find(m=>m.id===item.measurementId))))return alert('Actualiza primero las mediciones pendientes de revisar desde el plano de origen.');
  const reviewed=items.map(x=>({...x}));if(!reviewed.every(item=>confirmLabourLink(d,item)))return;
  d.budget=previous.map(x=>({...x}));let amount=0;
  for(const id of ids){const item=d.budget.find(x=>x.id===id&&x.type==='labor');if(item){item.linkConfirmation=reviewed.find(x=>x.id===id)?.linkConfirmation||null;labourBudgetLink(d,item,true);amount+=num(item.quantity)*num(item.unitPrice)}}
  if(persistData()){context.labourNotice='✓ '+items.length+' trabajo(s) en presupuesto · '+fmt(amount)+' €';renderModule()}else d.budget=previous;return;
 }
 if(action==='delete-labour'){
  const item=d.budget.find(x=>x.id===button.dataset.id&&x.type==='labor');if(!item)return;if(!confirm('¿Borrar este cálculo de mano de obra?'))return;d.budget=d.budget.filter(x=>x.id!==item.id&&x.sourceId!==item.id);if(context.labourEditingId===item.id){context.labourEditingId=null;context.laborDraft=null}persistData();renderModule();return;
 }
 if(action==='measurement-labour'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert('Actualiza primero la medición desde el plano de origen.');
  openMeasurementLabour(d,m);return
 }

}
function onFormChange(event){if(event.target.closest('#labourForm'))clearLabourPreview();if(event.target.closest('#labourForm')&&event.target.name==='category'){const rate=LABOUR_RATES[event.target.value]||20;if(!context.labourEditingId)event.target.form.elements.namedItem('unitPrice').value=rate;const unit=LABOUR_CATEGORIES.find(c=>c[0]===event.target.value)?.[2]||'m²';const f=event.target.form,m=dataFor()?.measurements.find(x=>x.id===f.elements.namedItem('measurementId')?.value),name=f.elements.namedItem('name');f.elements.namedItem('unit').value=/^(el|pl)-/.test(event.target.value)?unit:m?.unit||unit;if(name&&(!name.value||m&&name.value===m.name||LABOUR_CATEGORIES.some(c=>sameLabourDescription(c[1],name.value))))name.value=m&&event.target.value===explicitLabourCategory(m.name)?m.name:labourCategoryLabel(event.target.value);updateLabourTotal()}if(event.target.closest('#labourForm')&&event.target.name==='measurementId'){const m=dataFor()?.measurements.find(x=>x.id===event.target.value);if(m)selectLabourMeasurement(event.target.form,dataFor(),m);updateLabourTotal()}
}

return {openFromMaterials,installationTask,installationLabourSuggestions,installationLabourCards,LABOUR_CATEGORIES,LABOUR_RATES,labourOptions,readLabourForm,labourSaleLine,labourMeasurementState,labourOption,labourMeasurementOptions,selectLabourMeasurement,updateLabourMeasurementStatus,sameLabourDescription,labourBudgetLink,storeLabourJob,saveLabourForm,labourResultHtml,renderLabourArea,explicitLabourCategory,labourCategory,labourCategoryLabel,labourLinkIssue,confirmLabourLink,speechMeasurementMatch,clearLabourPreview,updateLabourTotal,handleAction,onFormChange,handles:action=>["select-installation-labour","calculate-labour","send-labour-direct","save-labour-draft","clear-labour-draft","link-budget-labour","edit-labour","go-labour-budget","send-labour-budget","send-labour-pending","delete-labour","measurement-labour"].includes(action)};
}
globalThis.LQDDLabourController=Object.freeze({createLabourController});
})();
