/* LQDD OBRA AI — controlador del departamento. Dependencias explícitas, sin alterar su lógica. */
(() => {
'use strict';
function createBudgetController(context){
const {$,quoteScope,activeZone,budgetAmount,budgetMeasurementId,budgetNeedsReview,budgetPartGroups,budgetPayments,budgetZoneGroups,cents,closeRouteDetail,currentProfile,dataFor,entryZone,esc,expenseAmount,fmt,isMeasurementBudgetLine,issueQuote,materialGroupKey,materialsUI,needsPlanReview,nextQuoteNumber,num,openBudgetReview,openSection,persistData,planReviewLabel,project,quoteActions,quoteAmounts,removeRepeatedHeading,renderModule,reviewNotice,sameLabourDescription,signature,uid,validStatus,zoneFor,zoneKey}=context;
function defaultBudgetQuote(){
 const today=new Date(),date=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const meta=context.cloudUser?.user_metadata||{};
 return {number:nextQuoteNumber(today.getFullYear()),date,validity:'15',businessName:currentProfile().company||currentProfile().fullName||currentProfile().username||'',businessTaxId:'',businessAddress:'',businessPhone:meta.phone||'',businessEmail:context.cloudUser?.email||'',clientName:'',clientTaxId:'',clientAddress:'',clientPhone:'',clientEmail:'',workAddress:project()?.location||'',vatRate:'21',discountRate:'0',paymentTerms:'A convenir',notes:'',};
}
function budgetWorkTitle(d,g,zone){
 const text=removeRepeatedHeading(g.title,zone);
 if(text&&!/^\d+(?:[.,]\d+)?$/.test(text))return text;
 const x=g.items.find(b=>b.calculationGroupId||b.source==='materials-calculation')||g.items[0],linked=(d.materials||[]).find(m=>materialGroupKey(m)===(x.calculationGroupId||x.sourceId)||m.id===x.materialId);
 const job=(d.budget||[]).find(j=>j.type==='labor'&&g.items.some(b=>b.source==='labour'&&b.sourceId===j.id));
 const work=removeRepeatedHeading(linked?.workSurface||job?.categoryLabel||linked?.calculationName||'',zone)||'Trabajos y materiales';return work+(text?' · '+text:'');
}
function zoneBudgetComponent(d,b,g,zone){
 if(isMeasurementBudgetLine(b)&&!num(b.unitPrice))return 'Medición';
 let name=budgetComponentName(b);
 const key=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
 if(key){
  // La parte posterior al título identifica el producto: conserva modelo, medida y marca.
  const source=(d.materials||[]).find(m=>materialGroupKey(m)===key),title=source?.calculationName||String(b.name||'').split(' · ')[0];
  const prefix=title+' · ';
  if(String(b.name||'').startsWith(prefix))name=b.installProductId?String(b.name).slice(prefix.length):materialsUI.genericMaterialName(String(b.name).slice(prefix.length));
  else if(!b.installProductId)name=removeRepeatedHeading(name,g.title)||name;
  return name||'Material';
 }
 if(b.source==='labour'){
  let work=name.replace(/^Mano de obra(?:\s*·\s*|\s+)/i,'');
  work=removeRepeatedHeading(work,zone);if(g.measurement&&zoneKey(work)===zoneKey(budgetWorkTitle(d,g,zone)))work='';
  return work?'Mano de obra · '+work:'Mano de obra';
 }
 // Los suministros independientes pueden llevar «baño» en su nombre comercial.
 if(b.materialId||b.installProductId)return name;
 return removeRepeatedHeading(name,zone)||budgetWorkTitle(d,g,zone);
}
function quoteZoneComponents(d,g,zone){
 const items=g.items.filter(b=>!(g.measurement&&g.items.length>1&&isMeasurementBudgetLine(b)&&!num(b.unitPrice)));
 return (items.length?items:g.items).map(b=>({...b,name:zoneBudgetComponent(d,b,g,zone)}));
}
function budgetComponentName(b){
 const name=!b.installProductId&&(b.materialId||b.calculationGroupId||b.source==='materials-calculation')?materialsUI.genericMaterialName(b.name||'Partida'):String(b.name||'Partida');
 if(b.source==='labour')return /^Mano de obra(?:\s|$)/i.test(name)?name:'Mano de obra · '+name;
 if(b.materialId)return /^Suministro de /i.test(name)?name:'Suministro de '+name;
 return name;
}
function quotePartComponents(group){
 const components=[],calculations=new Map();
 for(const b of group.items){
  const key=b.calculationGroupId||(b.source==='materials-calculation'?b.sourceId:null);
  // The zero-price measurement is a reference, not an additional supply or job.
  if(group.measurement&&group.items.length>1&&isMeasurementBudgetLine(b)&&!num(b.unitPrice))continue;
  if(!key){components.push({...b,name:budgetComponentName(b)});continue}
  const segments=(b.installProductId?String(b.name||'Partida'):materialsUI.genericMaterialName(b.name||'Partida')).split(' · '),title=segments.shift();
  if(!calculations.has(key)){
   const item={name:group.measurement?'Materiales · '+title:title,materialTitle:group.measurement?(sameLabourDescription(title,group.title)?'Materiales':'Materiales · '+title):title,unit:'partida',quantity:1,unitPrice:0,materials:[]};calculations.set(key,item);components.push(item);
  }
  const item=calculations.get(key),description=segments.filter(x=>x!==title).join(' · ');
  if(description&&!item.materials.includes(description))item.materials.push(description);
  item.unitPrice=cents(item.unitPrice+budgetAmount(b));
 }
 for(const item of calculations.values())if(item.materials.length)item.name+=' — Suministro de materiales: '+item.materials.join('; ')+'.';
 return components.length?components:group.items;
}
function budgetPaymentsHtml(d,total){
 const {payments,paid,pending,excess}=budgetPayments(d,total);
 if(!payments.length)return '';
 const money=v=>num(v).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2});
 return '<section class="quote-conditions"><h4>COBROS A CUENTA DEL PRESUPUESTO</h4><div class="table-scroll"><table class="quote-table"><thead><tr><th>Fecha</th><th>Concepto</th><th class="num">Importe con IVA</th></tr></thead><tbody>'+payments.map(r=>'<tr><td>'+esc(String(r.date||'').split('-').reverse().join('/'))+'</td><td>'+esc(r.name||'Cobro')+'</td><td class="num">'+money(expenseAmount(r))+' €</td></tr>').join('')+'</tbody></table></div><div class="quote-totals"><div><span>Total cobrado</span><strong>− '+money(paid)+' €</strong></div><div class="quote-grand-total-line"><span>PENDIENTE DE PAGO</span><strong>'+money(pending)+' €</strong></div>'+(excess?'<div><span>Exceso cobrado</span><strong>'+money(excess)+' €</strong></div>':'')+'</div></section>';
}
function renderProfessionalBudgetQuote(d,entries){
 const q=d.budgetQuote||(d.budgetQuote=defaultBudgetQuote());
 if(/^LQDD-\d{4}-\d+$/.test(q.number||''))q.number=q.number.slice(5);
 if(q.businessName==='LQDD OBRA AI')q.businessName=currentProfile().company||currentProfile().fullName||currentProfile().username||'';
 const amounts=quoteAmounts(q,entries),{subtotal,discountRate,discount,base,vatRate,vat,total}=amounts;
 entries=amounts.entries;
 const field=(key,label,type='text',placeholder='')=>'<label class="quote-field"><span>'+label+'</span><input type="'+type+'" data-quote-field="'+key+'" value="'+esc(q[key]||'')+'" placeholder="'+esc(placeholder)+'"></label>';
 const price=(v,digits=2)=>num(v).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:digits});
 const zones=budgetZoneGroups(d,entries),showZones=zones.some(z=>z.zone!=='Varios')||entries.some(b=>b.zone)||!!d.activeZone;
 let no=0;
 const parts=zones.map(z=>({...z,parts:z.groups.map(g=>({no:++no,name:esc(showZones?budgetWorkTitle(d,g,z.zone):g.title),linked:!!g.measurement,review:g.issue,reviewJobId:g.reviewJobId,measurement:g.measurement?fmt(g.measurement.result,6)+' '+esc(g.measurement.unit||''):'',amount:price(g.total)+' €',components:(showZones?quoteZoneComponents(d,g,z.zone):quotePartComponents(g)).map(b=>({
  materials:b.materials?.map(esc)||[],materialTitle:b.materialTitle?esc(b.materialTitle):'',name:esc(String(b.name||'Partida').replace(/^([^·]+) · \1(?: · | - )/i,'$1 · ')),unit:esc(b.unit||'ud'),quantity:fmt(b.quantity,6),rate:price(b.unitPrice,6)+' €',amount:price(budgetAmount(b))+' €'
 }))}))}));
 const detailRow=(b,no='')=>`<tr><td class="quote-line-number">${no}</td><td><strong>${b.name}</strong></td><td>${b.unit}</td><td class="num">${b.quantity}</td><td class="num">${b.rate}</td><td class="num"><strong>${b.amount}</strong></td></tr>`;
 const partRows=g=>!g.linked&&g.components.length===1?detailRow(g.components[0],g.no):
  `<tr class="quote-group-heading"><td>${g.no}</td><td colspan="5"><strong>${g.name}</strong>${g.measurement?' · '+g.measurement:''}</td></tr>${g.components.map(b=>detailRow(b)).join('')}<tr class="quote-group-total"><td></td><td colspan="4"><strong>Total partida</strong></td><td class="num"><strong>${g.amount}</strong></td></tr>`;
 const items=parts.map(z=>(showZones?`<tr class="quote-zone-heading"><td colspan="6"><strong>${esc(z.zone)}</strong></td></tr>`:'')+z.parts.map(partRows).join('')+(showZones?`<tr class="quote-zone-total"><td colspan="5">Subtotal de zona</td><td class="num"><strong>${price(z.total)} €</strong></td></tr>`:'' )).join('');
 const componentDetails=b=>`<dl><div><dt>Cantidad</dt><dd>${b.quantity} ${b.unit==='saco'&&b.quantity!=='1'?'sacos':b.unit}</dd></div><div><dt>Precio unitario</dt><dd>${b.rate}</dd></div><div><dt>Importe</dt><dd>${b.amount}</dd></div></dl>`;
 const reviewButton=g=>g.review?`<div class="quote-link-review no-print"><p>⚠ ${esc(g.review.message)}</p>${g.reviewJobId?`<button class="small-button" data-action="link-budget-labour" data-id="${esc(g.reviewJobId)}">Revisar vinculación</button>`:''}</div>`:'';
 const mobileComponent=b=>b.materials.length?`<div class="quote-component"><div class="quote-component-title"><strong>${b.materialTitle}</strong><strong class="quote-component-amount">${b.amount}</strong></div><details class="quote-material-detail"><summary>Ver materiales</summary><ul>${b.materials.map(m=>`<li>${m}</li>`).join('')}</ul></details></div>`:`<div class="quote-component"><div class="quote-component-title"><strong>${b.name}</strong><strong class="quote-component-amount">${b.amount}</strong></div><p class="quote-component-rate">${b.quantity} ${b.unit} × ${b.rate}</p></div>`;
 const partCard=g=>!g.linked&&g.components.length===1?`<section class="quote-item"><small>Partida ${g.no}</small><h4>${g.components[0].name}</h4>${componentDetails(g.components[0])}${reviewButton(g)}</section>`:`<section class="quote-item quote-item-grouped"><small>Partida ${g.no}</small><h4>${g.name}</h4>${g.measurement?`<p class="quote-measure-reference">Medición: ${g.measurement}</p>`:''}${g.components.map(mobileComponent).join('')}${reviewButton(g)}<dl><div><dt>Total partida</dt><dd>${g.amount}</dd></div></dl></section>`;
 const cards=parts.length?`<label class="quote-view-toggle no-print"><input type="checkbox"> Vista móvil</label><div class="quote-cards">${parts.map(z=>(showZones?`<h3 class="quote-zone-title">${esc(z.zone)}</h3>`:'')+z.parts.map(partCard).join('')+(showZones?`<div class="quote-zone-subtotal"><span>Subtotal de zona</span><strong>${price(z.total)} €</strong></div>`:'' )).join('')}</div>`:'';
 
 const notes=String(q.notes||'').trim();
 return '<section class="quote-builder no-print" id="quoteEditor"><div class="quote-builder-heading"><div><h3>Datos del presupuesto</h3><p>'+esc(d.scopeZone||'Todas las estancias')+' · Guardado automático</p></div><button type="button" class="small-button" data-action="close-budget-quote">← Partidas</button></div><div class="quote-editor-grid"><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Profesional o empresa</summary><section>'+field('businessName','Nombre / empresa','text','Nombre comercial')+'<label class="quote-field">Logotipo (PNG o JPG, hasta 200 KB)<input type="file" id="businessLogo" accept="image/png,image/jpeg"></label>'+(q.logo?'<button class="small-button" type="button" data-action="remove-logo">Quitar logotipo</button>':'')+''+field('businessTaxId','NIF / CIF','text','NIF o CIF')+field('businessAddress','Dirección','text','Dirección fiscal')+field('businessPhone','Teléfono','tel','Teléfono de contacto')+field('businessEmail','Correo electrónico','email','correo@ejemplo.com')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Cliente</summary><section>'+field('clientName','Cliente / empresa','text','Nombre del cliente')+field('clientTaxId','NIF / CIF','text','NIF o CIF del cliente')+field('clientAddress','Dirección del cliente','text','Dirección')+field('clientPhone','Teléfono','tel','Teléfono')+field('clientEmail','Correo electrónico','email','correo@ejemplo.com')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Obra y documento</summary><section>'+field('number','Número de presupuesto')+field('date','Fecha','date')+field('validity','Validez (días)','number')+field('workAddress','Dirección de la obra','text','Dirección de ejecución')+'</section></details><details style="border:1px solid #536478;border-radius:12px;padding:12px;min-width:0"><summary style="cursor:pointer;font-weight:700;color:inherit;padding:6px 0">Precios y condiciones</summary><section>'+field('uplift','Recargo sobre partidas (%) · interno','number','0')+''+field('discountRate','Descuento (%)','number')+field('vatRate','IVA (%)','number')+field('paymentTerms','Forma y condiciones de pago','text','A convenir')+'<label class="quote-field"><span>Observaciones</span><textarea data-quote-field="notes" rows="3" placeholder="Plazos, alcance, exclusiones u otras condiciones">'+esc(q.notes||'')+'</textarea></label></section></details></div></section><article class="quote-sheet" id="budgetQuoteSheet"><header class="quote-paper-header"><div>'+(/^data:image\/(png|jpeg);base64,/.test(q.logo||'')?'<img style="max-width:145px;max-height:70px" alt="Logotipo" src="'+esc(q.logo)+'">':'<p class="quote-paper-brand">'+esc(q.businessName||'')+'</p>')+'<p class="quote-paper-subtitle">PRESUPUESTO DE EJECUCIÓN DE OBRA</p></div><div class="quote-paper-number"><span>PRESUPUESTO</span><strong>'+esc(q.number||'—')+'</strong><small>Fecha: '+esc(/^\d{4}-\d{2}-\d{2}$/.test(q.date||'')?q.date.split('-').reverse().join('/'):q.date||'—')+'</small><small>Validez: '+esc(q.validity||'0')+' días</small></div></header><div class="quote-parties"><section><h4>PROFESIONAL / EMPRESA</h4><strong>'+esc(q.businessName||'—')+'</strong><p>'+esc(q.businessTaxId||'')+'</p><p>'+esc(q.businessAddress||'')+'</p><p>'+esc(q.businessPhone||'')+'</p><p>'+esc(q.businessEmail||'')+'</p></section><section><h4>CLIENTE</h4><strong>'+esc(q.clientName||'Cliente no indicado')+'</strong><p>'+esc(q.clientTaxId||'')+'</p><p>'+esc(q.clientAddress||'')+'</p><p>'+esc(q.clientPhone||'')+'</p><p>'+esc(q.clientEmail||'')+'</p></section></div><section class="quote-work-info"><span>OBRA / PROYECTO</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong><p>'+esc(q.workAddress||project()?.location||'Dirección no indicada')+'</p>'+(d.scopeZone?'<p><strong>Estancia: '+esc(d.scopeZone)+'</strong></p>':'')+'</section><h3 class="quote-table-title">DESGLOSE DE TRABAJOS Y SUMINISTROS</h3>'+cards+'<div class="quote-table-wrap"><table class="quote-table"><thead><tr><th>N.º</th><th>Descripción de la partida</th><th>Ud.</th><th class="num">Cantidad</th><th class="num">Precio unitario</th><th class="num">Importe</th></tr></thead><tbody>'+(items||'<tr><td colspan="6" class="quote-empty">No hay partidas incorporadas a este presupuesto.</td></tr>')+'</tbody></table></div><div class="quote-totals"><div><span>Subtotal</span><strong>'+price(subtotal)+' €</strong></div>'+(discount>0?'<div><span>Descuento ('+fmt(discountRate)+' %)</span><strong>− '+price(discount)+' €</strong></div>':'')+'<div><span>Base imponible</span><strong>'+price(base)+' €</strong></div><div><span>IVA ('+fmt(vatRate)+' %)</span><strong>'+price(vat)+' €</strong></div><div class="quote-grand-total-line"><span>TOTAL DEL PRESUPUESTO</span><strong>'+price(total)+' €</strong></div></div>'+budgetPaymentsHtml(d,total)+'<section class="quote-conditions"><h4>CONDICIONES Y OBSERVACIONES</h4><p><strong>Forma de pago:</strong> '+esc(q.paymentTerms||'A convenir')+'</p>'+(notes?'<p>'+esc(notes).replace(/\n/g,'<br>')+'</p>':'<p>Los trabajos descritos se ejecutarán conforme a las partidas y cantidades indicadas en este documento. Cualquier trabajo no incluido requerirá valoración y aceptación previa.</p>')+'</section><footer class="quote-signatures"><div><span>Firma del profesional / empresa</span><small>Fecha y firma</small>'+signature(d,'professional')+'</div><div><span>Aceptación del cliente</span><small>Fecha y firma</small>'+signature(d)+'</div></footer><p class="quote-paper-footer">'+esc(q.businessName||'')+' · '+esc(q.businessPhone||'')+' · '+esc(q.businessEmail||'')+'</p></article>'+quoteActions(d);
}
function renderBudget(){
 const d=dataFor(),scope=quoteScope(d),zone=activeZone(d),allEntries=(d.budget||[]).filter(b=>b.type!=='labor');
 const zones=budgetZoneGroups(d,allEntries).filter(z=>!zone||z.zone===zone);
 const groups=zones.flatMap(z=>z.groups),entries=groups.flatMap(g=>g.items);
 const cards=zones.map(z=>'<section class="budget-zone"><h4 class="budget-zone-title"><span>'+esc(z.zone)+'</span><strong>'+fmt(z.total)+' €</strong></h4>'+z.groups.map(g=>{const {key,items,total,measurement,issue}=g,title=budgetWorkTitle(d,g,z.zone);
  const detail=items.map(b=>{const job=b.source==='labour'&&d.budget.find(j=>j.type==='labor'&&j.id===b.sourceId);
   const edit=job?'<button type="button" class="small-button" data-action="link-budget-labour" data-id="'+esc(job.id)+'">'+(issue?'Revisar vínculo':'Editar trabajo')+'</button>':'<button type="button" class="small-button" data-action="edit-budget" data-id="'+esc(b.id)+'">Modificar</button>';
   return '<div class="budget-line-card"><div class="budget-line-info"><strong>'+esc(zoneBudgetComponent(d,b,g,z.zone))+'</strong><b>'+fmt(budgetAmount(b))+' €</b></div><small>'+fmt(b.quantity,6)+' '+esc(b.unit||'ud')+' × '+fmt(b.unitPrice,6)+' €</small><div class="budget-line-actions">'+edit+'<button type="button" class="small-button danger-text" data-action="delete-budget" data-id="'+esc(b.id)+'" data-source-id="'+esc(b.sourceId||'')+'">Borrar</button></div></div>';
  }).join('');
  return '<details class="budget-document-card"><summary><span><strong>'+esc(title)+'</strong><small>'+(measurement?fmt(measurement.result,6)+' '+esc(measurement.unit||'')+' · ':'')+items.length+' '+(items.length===1?'concepto':'conceptos')+(issue?' · ⚠ Revisar vinculación':!measurement&&items.some(b=>b.source==='labour')?' · Sin medición vinculada':'')+'</small></span><strong class="budget-document-total">'+fmt(total)+' €</strong></summary>'+(issue?reviewNotice(issue.message):'')+'<div class="budget-lines">'+detail+'</div><div class="budget-group-actions"><button type="button" class="small-button danger-text" data-action="delete-budget-group" data-id="'+esc(key)+'">Eliminar partida completa</button></div></details>';
 }).join('')+'</section>').join('');
 const total=cents(entries.reduce((sum,b)=>sum+cents(num(b.quantity)*num(b.unitPrice)),0));
 const quote=d.budgetQuoteReady&&scope.budgetQuote?renderProfessionalBudgetQuote(scope,scope.budget.filter(x=>x.type!=='labor')):'';
 if(quote)return '<div class="budget-flow">'+(budgetNeedsReview(scope)?reviewNotice('Hay partidas pendientes de revisión. Comprueba los importes antes de entregar el presupuesto.'):'')+(scope.scopeZone&&(d.journal||[]).some(x=>x.kind==='Cobro'&&!x.removed&&!x.zone)?'<p class="field-help no-print">Los cobros generales solo se descuentan en el presupuesto completo.</p>':'')+quote+'</div>';
 return '<section class="module-panel budget-workflow"><div class="panel-heading"><div><h3>Partidas del presupuesto</h3><p>'+esc(zone||'Todas las estancias')+'</p></div></div><div class="budget-project-heading"><span>Proyecto / obra</span><strong>'+esc(project()?.name||'Obra sin nombre')+'</strong></div>'+(budgetNeedsReview(d,entries)?reviewNotice('Hay partidas pendientes de revisión. Los importes mostrados son los últimos presupuestados; actualiza las mediciones y los cálculos afectados antes de entregar el presupuesto.'):'')+(groups.some(g=>g.issue)?reviewNotice('Hay trabajos cuyo tipo no coincide con su medición. Revisa la vinculación; por ahora aparecen separados y sus importes se conservan.'):'')+(cards||'<p class="empty-projects">Todavía no hay trabajos en el presupuesto. Guarda un cálculo y pásalo aquí cuando quieras.</p>')+'<div class="budget-total-actions"><button type="button" class="small-button" data-action="extra-cost">＋ Partida o transporte</button><div class="budget-grand-total"><span>Subtotal sin IVA</span><strong>'+fmt(total)+' €</strong><p>Incluye '+groups.length+' apartado(s) y '+entries.length+' concepto(s) incorporado(s).</p></div><button type="button" class="primary-button" data-action="sum-budget-total" '+(entries.length?'':'disabled')+'>Preparar presupuesto →</button></div></section>';
}

function handleAction(action,button,d,event){
 if(action==='edit-budget'){
  const item=d.budget.find(x=>x.id===button.dataset.id);if(!item)return;
  const name=prompt('Concepto / partida',String(item.name||''));if(name===null)return;
  const quantity=prompt('Cantidad',String(item.quantity??0));if(quantity===null)return;
  const price=prompt('Precio unitario (€)',String(item.unitPrice??0));if(price===null)return;
  const q=num(quantity),p=num(price);if(!quantity.trim()||!Number.isFinite(Number(quantity.replace(',','.')))||!price.trim()||!Number.isFinite(Number(price.replace(',','.')))||!name.trim()||q<0||p<0){alert('Revisa el concepto, la cantidad y el precio.');return}
  Object.assign(item,{name:name.trim(),quantity:q,unitPrice:p,updatedAt:new Date().toISOString()});
  if(item.source==='labour'){const job=d.budget.find(x=>x.type==='labor'&&x.id===item.sourceId);if(job)Object.assign(job,{name:item.name,quantity:q,unitPrice:p,updatedAt:item.updatedAt});}
  if(item.materialId){const material=d.materials.find(x=>x.id===item.materialId);if(material){material.unitPrice=p;material.quantity=q;material.calculated=q*(1+Number(material.waste||0)/100)}}
  if(persistData())renderModule();return;
 }
 if(action==='remove-logo'){const scoped=quoteScope(d);if(!scoped.budgetQuote)return;const old=scoped.budgetQuote.logo;delete scoped.budgetQuote.logo;if(!persistData())scoped.budgetQuote.logo=old;else renderModule();return}
 if(action==='extra-cost'){
  const name=prompt('Concepto','Transporte')?.trim();if(!name)return;
  const price=prompt('Importe sin IVA (€)');if(!price)return;
  if(!/^\d+([.,]\d{1,2})?$/.test(price))return alert('Importe incorrecto');
  d.budget.push({id:uid(),zone:entryZone(d,{name}),name,unit:'ud',quantity:1,unitPrice:num(price)});if(persistData())renderModule();return;
 }
 if(action==='sum-budget-total'){const scoped=quoteScope(d);if(!scoped.budget.some(x=>x.type!=='labor'))return alert('Añade partidas a esta estancia antes de preparar el presupuesto.');issueQuote(scoped);d.budgetQuoteReady=true;if(!persistData())return;openSection('presupuestos',context.selectedProjectId,{quoteOpen:true,force:true});$('#quoteEditor')?.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(action==='close-budget-quote'){d.budgetQuoteReady=false;persistData();closeRouteDetail({quoteOpen:false});return}
 if(action==='print-budget-quote'){
  d=quoteScope(d);if(!d.budget.some(x=>x.type!=='labor'))return alert('Añade partidas antes de imprimir.');
  if(budgetPartGroups(d,d.budget).some(g=>g.issue)&&!confirm('Hay trabajos con una vinculación pendiente de revisar. Se imprimirán separados de su medición. ¿Continuar?'))return;
  if(budgetPartGroups(d,d.budget).some(g=>quotePartComponents(g).some(x=>!num(x.unitPrice)))&&!confirm('Hay partidas a 0 €. ¿Imprimir igualmente?'))return;
  if(budgetNeedsReview(d)&&!confirm('Hay partidas pendientes de revisión. ¿Imprimir los importes anteriores?'))return;
 document.body.classList.add('printing-quote');window.onafterprint=()=>document.body.classList.remove('printing-quote');window.print();return}
 if(action==='delete-budget-group'){
  event.preventDefault();
  const group=budgetPartGroups(d,(d.budget||[]).filter(b=>b.type!=='labor')).find(g=>g.key===button.dataset.id);
  if(!group||!confirm('¿Borrar '+group.title+' y sus '+group.items.length+' conceptos del presupuesto? Se conservarán las mediciones y los trabajos originales.'))return;
  const removed=new Set(group.items),previous=d.budget;
  d.budget=previous.filter(b=>!removed.has(b)).map(b=>b.type==='labor'&&group.items.some(x=>x.source==='labour'&&x.sourceId===b.id)&&!previous.some(x=>!removed.has(x)&&x.type!=='labor'&&x.source==='labour'&&x.sourceId===b.id)?{...b,sentToBudget:false}:b);
  if(!persistData())d.budget=previous;
  renderModule();return;
 }
 if(action==='delete-budget'){if(!confirm('¿Borrar esta partida del presupuesto?'))return;const sourceId=button.dataset.sourceId;d.budget=d.budget.filter(x=>x.id!==button.dataset.id);const labour=d.budget.find(x=>x.type==='labor'&&x.id===sourceId);if(labour)labour.sentToBudget=false;persistData();renderModule();return}
 if(action==='import-measurement'){
  const m=d.measurements.find(x=>x.id===button.dataset.id);if(!m)return;if(needsPlanReview(m))return alert(planReviewLabel(m));
  if(d.budget.some(x=>x.type!=='labor'&&budgetMeasurementId(d,x)===m.id)){openBudgetReview();return}
  const line={id:uid(),zone:zoneFor(d,m),measurementId:m.id,name:m.name,unit:m.unit,quantity:m.result,unitPrice:0};d.budget.push(line);if(persistData())openBudgetReview();else d.budget=d.budget.filter(x=>x.id!==line.id);return;
 }

}
function bind(workspace){
workspace.addEventListener('change',event=>{
 if(event.target.id==='businessLogo'){
  const f=event.target.files?.[0],source=dataFor(),d=quoteScope(source);
  if(!f)return;
  if(!['image/png','image/jpeg'].includes(f.type)||f.size>200000)return alert('Usa un PNG o JPG de hasta 200 KB.');
  const reader=new FileReader();
  reader.onload=()=>{const old=d.budgetQuote.logo;d.budgetQuote.logo=reader.result;if(!persistData())d.budgetQuote.logo=old;else if(source===dataFor()&&d.scopeZone===quoteScope(source).scopeZone)renderModule()};
  reader.readAsDataURL(f);return
 }
 const field=event.target.closest('[data-quote-field]');if(!field)return;
 const d=quoteScope(dataFor());if(!d)return;
 issueQuote(d);const key=field.dataset.quoteField,old=d.budgetQuote[key];d.budgetQuote[key]=field.value;
 if(persistData()){
  const sheet=$('#budgetQuoteSheet');
  if(sheet){const temp=document.createElement('div');temp.innerHTML=renderProfessionalBudgetQuote(d,d.budget.filter(x=>x.type!=='labor'));sheet.replaceWith(temp.querySelector('#budgetQuoteSheet'));const actions=$('#quoteFinalActions');if(actions)actions.replaceWith(temp.querySelector('#quoteFinalActions'))}
 }else{d.budgetQuote[key]=old;field.value=old??''}
});

}

return {defaultBudgetQuote,budgetWorkTitle,zoneBudgetComponent,quoteZoneComponents,budgetComponentName,quotePartComponents,budgetPaymentsHtml,renderProfessionalBudgetQuote,renderBudget,handleAction,bind,handles:action=>["edit-budget","remove-logo","extra-cost","sum-budget-total","close-budget-quote","print-budget-quote","delete-budget-group","delete-budget","import-measurement"].includes(action)};
}
globalThis.LQDDBudgetController=Object.freeze({createBudgetController});
})();
