/* LQDD OBRA AI — controlador del departamento. Dependencias explícitas, sin alterar su lógica. */
(() => {
'use strict';
function createControlController(context){
const {$,currentQuoteScope,COST_CATEGORIES,COST_LABELS,approve,budgetAmount,budgetNeedsReview,cents,classifyBudgetCost,closedCostAmounts,costs,currentProfile,dailyJournalEntry,dailyLabourCost,dailyPlanFields,dataFor,esc,existingWorkerDay,expenseAmount,fmt,historyDialog,isProjectActive,journalCategory,journalHours,journalLabel,labourCostAmount,materialNeedsReview,parseLabourCost,persistData,project,quoteAmounts,renderModule,sameAccount,signQuote,uid,validStatus,workerKey,workspace}=context;
const todayLocal=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const opsExpandedCategories=new Map();
function opsExpanded(){const id=context.selectedProjectId;if(!opsExpandedCategories.has(id))opsExpandedCategories.set(id,new Set());return opsExpandedCategories.get(id)}

// Preseleccionar exclusivamente costes existentes; preservar los importes revisados al reabrir.
function closeCostSelection(d,current){
 let prior=d.costClosure?.amounts||{};
 const sameBasis=d.costClosure?.basis===current.basis;
 if(prior.transport===undefined&&prior.other!==undefined){
  const combined=parseLabourCost(prior.other)??0;
  const transport=cents(Math.min(Math.max(current.planned.transport,current.journal.transport),Math.max(0,combined-current.journal.other)));
  prior={...prior,transport,other:cents(combined-transport)};
 }
 const defaults={},visible=[];
 for(const k of COST_CATEGORIES){
  const previous=parseLabourCost(prior[k]);
  defaults[k]=cents(Math.max(current.journal[k],sameBasis&&previous!==null?previous:Math.max(current.forecast[k],previous??0)));
  if(defaults[k]>0||current.forecast[k]>0)visible.push(k);
 }
 return {defaults,visible};
}
function readClosingAmounts(visible,getValue,journal){
 const active=new Set(visible);
 return closedCostAmounts(Object.fromEntries(COST_CATEGORIES.map(k=>[k,active.has(k)?getValue(k):0])),journal);
}
function closeCostField(k,current,amount){
 return `<label class="ops-final-cost"><strong>${COST_LABELS[k]}</strong><small>Previsto: ${fmt(current.planned[k])} € · Anotado: ${fmt(current.journal[k])} €</small><span>Coste definitivo (€)</span><input name="${k}" type="number" step=".01" min="${current.journal[k]}" max="10000000000" value="${amount.toFixed(2)}" required inputmode="decimal"></label>`;
}
function closeCostsDialog(d){
 const current=costs(d),dialog=document.createElement('dialog'),selection=closeCostSelection(d,current),visible=new Set(selection.visible);
 const missing=COST_CATEGORIES.filter(k=>!visible.has(k));
 dialog.className='dialog save-target ops ops-close-dialog';
 dialog.innerHTML=`<form><h3 tabindex="-1" autofocus>Confirmar cierre de costes</h3><p class="ops-close-intro">${visible.size?'Importes rellenados automáticamente. Revisa solo los gastos que correspondan a esta obra.':'No se han registrado costes de materiales, personal, transporte ni otros gastos.'}</p>
 <div class="ops-close-fields">${selection.visible.map(k=>closeCostField(k,current,selection.defaults[k])).join('')}</div>
 ${missing.length?`<details class="ops-add-cost"><summary>¿Falta algún coste?</summary><p>Añade una categoría solo si tienes un gasto sin registrar.</p><div class="ops-add-cost-buttons">${missing.map(k=>`<button type="button" data-add-close-cost="${k}">+ ${COST_LABELS[k]}</button>`).join('')}</div></details>`:''}
 <div class="ops-close-preview" aria-live="polite"></div><p class="ops-close-confirm-note">Al confirmar, declaras que se han incluido todos los costes reales de la obra, sin duplicados. Este cierre es interno.</p>
 <div class="ops-actions"><button type="button" data-cancel-close>Cancelar</button><button type="submit" class="ops-confirm-close">Confirmar cierre</button></div></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 dialog.querySelector('h3')?.focus({preventScroll:true});dialog.scrollTop=0;
 const form=dialog.querySelector('form'),preview=dialog.querySelector('.ops-close-preview'),fields=form.querySelector('.ops-close-fields');
 const read=()=>readClosingAmounts(visible,k=>form.elements.namedItem(k)?.value,current.journal);
 function refresh(){
  const m=read();if(!m){preview.textContent='Introduce importes válidos, no inferiores al diario. Si el diario contiene un error, corrígelo antes.';return}
  const total=cents(COST_CATEGORIES.reduce((n,k)=>n+m[k],0));preview.innerHTML='<strong>Coste definitivo: '+fmt(total)+' €</strong>'+(current.hasQuote?'<strong>Resultado antes de impuestos: '+fmt(cents(current.q.base-total))+' €</strong>':'');
 }
 form.addEventListener('input',refresh);refresh();
 form.addEventListener('click',e=>{
  const button=e.target.closest('[data-add-close-cost]');if(!button)return;
  const k=button.dataset.addCloseCost;if(!COST_CATEGORIES.includes(k)||visible.has(k))return;
  visible.add(k);fields.insertAdjacentHTML('beforeend',closeCostField(k,current,selection.defaults[k]));button.remove();
  const extra=form.querySelector('.ops-add-cost');if(extra&&!extra.querySelector('[data-add-close-cost]'))extra.remove();
  form.querySelector('.ops-close-intro').textContent='Revisa los costes de esta obra antes de cerrar.';
  refresh();form.elements.namedItem(k)?.focus();
 });
 dialog.querySelector('[data-cancel-close]').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();const latest=costs(d),amounts=read();
  if(d!==dataFor()||latest.basis!==current.basis||latest.hasQuote!==current.hasQuote||latest.q.base!==current.q.base){alert('Los importes han cambiado. Abre de nuevo el cierre para revisar los datos actualizados.');dialog.close();return}
  if(!amounts)return;
  const old=d.costsComplete,oldClosure=d.costClosure;d.costsComplete=true;d.costClosure={amounts,basis:latest.basis,confirmedAt:new Date().toISOString()};
  if(!persistData()){if(old===undefined)delete d.costsComplete;else d.costsComplete=old;if(oldClosure===undefined)delete d.costClosure;else d.costClosure=oldClosure;return}
  dialog.close();renderModule();
 };
}
function receiptFields(v={}){
 return `<div class="ops-fields"><label>Emisor / acreedor (opcional)<input name="receiptIssuer" maxlength="160" value="${esc(v.issuer||'')}"></label><label>NIF del emisor (opcional)<input name="receiptTaxId" maxlength="30" value="${esc(v.issuerTaxId||'')}"></label><label>N.º de factura o justificante<input name="receiptDocument" maxlength="100" value="${esc(v.document||'')}"></label><label>Fecha del justificante (opcional)<input type="date" name="receiptDate" value="${esc(v.date||'')}"></label><label>IVA según justificante (€)<input name="receiptVat" type="number" step=".01" min="0" max="10000000000" value="${v.vat===undefined||v.vat===null?'':esc(v.vat)}" placeholder="Sin informar"></label></div><small>No calculamos el IVA ni su deducción. Introduce 0 solo si sabes que no hay IVA.</small>`;
}
function readReceipt(v){
 const text=(key,max)=>String(v.get(key)||'').trim().slice(0,max);
 const raw=String(v.get('receiptVat')??'').trim(),vat=raw?parseLabourCost(raw):null;
 if(raw&&vat===null)return null;
 return {issuer:text('receiptIssuer',160),issuerTaxId:text('receiptTaxId',30),document:text('receiptDocument',100),date:text('receiptDate',10),vat:vat===null?null:cents(vat)};
}
function receiptHasData(r){return !!r&&(!!r.issuer||!!r.issuerTaxId||!!r.document||!!r.date||r.vat!==null&&r.vat!==undefined)}
function receiptDetails(r){
 const x=r.receipt;if(!receiptHasData(x))return '';
 return `<div class="ops-receipt-data">${x.issuer?'<small>Emisor: '+esc(x.issuer)+'</small>':''}${x.issuerTaxId?'<small>NIF: '+esc(x.issuerTaxId)+'</small>':''}${x.document?'<small>Justificante: '+esc(x.document)+'</small>':''}${x.date?'<small>Fecha del justificante: '+esc(x.date)+'</small>':''}${x.vat!==null&&x.vat!==undefined?'<small>IVA informado: '+fmt(x.vat)+' €</small>':''}</div>`;
}
function expenseReceiptDialog(d,row=null){
 if(row&&(!journalCategory(row)||row.removed))return;
 const dialog=document.createElement('dialog'),owner=context.cloudUser?.id,epoch=context.authEpoch;
 dialog.className='dialog save-target ops ops-receipt-dialog';
 dialog.innerHTML=`<form><h3>${row?'Datos del justificante':'Registrar compra real de materiales'}</h3>
 ${row?`<p><strong>${esc(row.name||journalLabel(row))}</strong> · ${fmt(expenseAmount(row))} € sin IVA</p>`:'<p>Registra cada compra efectiva una sola vez. No vuelvas a anotar el cálculo automático: la previsión y las compras reales se comparan sin duplicarlas.</p><div class="ops-fields"><label>Fecha de compra<input name="date" type="date" value="'+todayLocal()+'" required></label><label>Concepto<input name="concept" maxlength="100" required placeholder="Ej. Cemento y arena"></label><label>Importe sin IVA (€)<input name="rate" type="number" min="0" max="10000000000" step=".01" required></label><label>Notas<input name="memo" maxlength="400"></label></div>'}
 ${receiptFields(row?.receipt||{})}<label>${row?.photo?'Sustituir foto (opcional)':'Foto del justificante (opcional)'}<input name="photo" type="file" accept="image/*"></label><small>Conserva el documento original, aunque adjuntes una foto.</small>
 <div class="ops-actions"><button type="button" data-cancel-receipt>Cancelar</button><button type="submit" class="ops-submit">Guardar</button></div><p data-receipt-status role="status"></p></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const form=dialog.querySelector('form'),status=dialog.querySelector('[data-receipt-status]'),button=form.querySelector('button[type="submit"]');
 dialog.querySelector('[data-cancel-receipt]').onclick=()=>dialog.close();
 form.onsubmit=async e=>{
  e.preventDefault();if(button.disabled)return;
  const v=new FormData(form),receipt=readReceipt(v),name=String(v.get('concept')||'').trim(),rate=parseLabourCost(v.get('rate')),date=v.get('date');
  if(!receipt||(!row&&(!name||rate===null||!date))){status.textContent='Revisa el concepto, la fecha y los importes.';return}
  button.disabled=true;status.textContent='Guardando…';
  try{
   const photo=await smallPhoto(v.get('photo'));
   if(!dialog.open||!sameAccount(owner,epoch)||d!==dataFor()||(row&&(!d.journal?.includes(row)||row.removed)))return;
   const previous=d.journal;
   if(row)d.journal=previous.map(r=>r===row?{...row,receipt,photo:photo||row.photo||''}:r);
   else d.journal=[{id:uid(),kind:'Materiales',date,name,units:1,rate,memo:String(v.get('memo')||''),photo,receipt},...(previous||[])];
   if(!persistData()){d.journal=previous;status.textContent='No se pudo guardar. Comprueba el espacio disponible.';return}
   opsExpanded().add(row?journalCategory(row):'materials');dialog.close();renderModule();
  }catch{status.textContent='No se pudo guardar. Prueba con una foto más pequeña.'}finally{button.disabled=false}
 };
}
function expenseReportRange(preset,from='',to='',now=todayLocal()){
 const [year,month]=now.split('-').map(Number),pad=n=>String(n).padStart(2,'0'),end=(y,m)=>y+'-'+pad(m)+'-'+pad(new Date(y,m,0).getDate());
 if(preset==='all')return {from:'',to:'',label:'Todo el historial'};
 if(preset==='month'){from=year+'-'+pad(month)+'-01';to=end(year,month)}
 if(preset==='quarter'){const start=Math.floor((month-1)/3)*3+1;from=year+'-'+pad(start)+'-01';to=end(year,start+2)}
 if(preset==='year'){from=year+'-01-01';to=year+'-12-31'}
 const dateOk=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!['month','quarter','year','custom'].includes(preset)||!dateOk(from)||!dateOk(to)||from>to)return null;
 const human=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
 return {from,to,label:human(from)+' – '+human(to)};
}
function buildExpenseReport(all,range,options={}){
 const chosen=context.projects.filter(p=>isProjectActive(p.id)&&(all||p.id===context.selectedProjectId));
 const categories=COST_CATEGORIES.map(k=>({key:k,label:COST_LABELS[k],amount:0})),rows=[],summaries=[];
 let undated=0,vatKnown=0,vatUnknown=0;
 for(const p of chosen){
  const d=context.projectData[p.id]||{measurements:[],materials:[],budget:[]},cost=costs(d);
  summaries.push({name:p.name,costTotal:cost.costTotal,complete:cost.complete,categories:COST_CATEGORIES.map(k=>({label:COST_LABELS[k],planned:cost.planned[k],journal:cost.journal[k],forecast:cost.forecast[k]}))});
  for(const r of cost.rows){
   const category=journalCategory(r);if(!category)continue;
   const date=String(r.date||''),validDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
   if((range.from||range.to)&&!validDate){undated++;continue}
   if(range.from&&date<range.from||range.to&&date>range.to)continue;
   const amount=expenseAmount(r),v=r.receipt||{},tax=parseLabourCost(v.vat),vat=tax===null?null:cents(tax);
   const item=categories.find(x=>x.key===category);item.amount=cents(item.amount+amount);
   if(vat===null)vatUnknown++;else vatKnown=cents(vatKnown+vat);
   rows.push({date:validDate?date:'',category:COST_LABELS[category],project:p.name,name:r.name,amount,vat,description:r.description,memo:r.memo,hours:r.kind==='Jornada'?fmt(journalHours(r)):null,daily:r.paymentBasis==='day',issuer:v.issuer,issuerTaxId:v.issuerTaxId,document:v.document,receiptDate:v.date,photo:r.photo});
  }
 }
 rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.project).localeCompare(String(b.project))||String(a.name).localeCompare(String(b.name)));
 return {scope:all?'Todas las obras ('+chosen.length+')':chosen[0]?.name||'Obra',period:range.label,generated:todayLocal(),holder:options.holder||'',taxId:options.taxId||'',includePhotos:options.includePhotos!==false,categories,rows,projects:summaries,total:cents(categories.reduce((s,x)=>s+x.amount,0)),vatKnown,vatUnknown,undated};
}
function expenseReportDialog(d){
 const owner=context.cloudUser?.id,epoch=context.authEpoch,dialog=document.createElement('dialog'),profile=currentProfile(),quote=d.budgetQuote||{};
 dialog.className='dialog save-target ops ops-report-dialog';
 dialog.innerHTML=`<form><h3>Exportar gastos a PDF</h3><p>Descarga los gastos anotados y sus justificantes. El periodo utiliza la fecha del gasto registrada. Las previsiones se muestran aparte.</p>
 <div class="ops-fields"><label>Obras<select name="scope"><option value="project">Esta obra</option><option value="all">Todas mis obras</option></select></label>
 <label>Periodo<select name="period"><option value="all">Todo el historial</option><option value="month">Este mes</option><option value="quarter">Este trimestre</option><option value="year">Este año</option><option value="custom">Elegir fechas</option></select></label>
 <label data-report-date hidden>Desde<input name="from" type="date" disabled></label><label data-report-date hidden>Hasta<input name="to" type="date" disabled></label>
 <label>Nombre o empresa<input name="holder" maxlength="160" value="${esc(profile.company||profile.fullName||quote.businessName||'')}"></label><label>NIF (opcional)<input name="taxId" maxlength="30" value="${esc(quote.businessTaxId||'')}"></label></div>
 <label class="ops-report-check"><input name="photos" type="checkbox" checked> Incluir fotos de los justificantes</label>
 <p data-report-preview aria-live="polite"></p><small>Informe de control interno, no sustituye a facturas, libros registro ni declaraciones de IVA o IRPF. Guarda los justificantes originales.</small>
 <div class="ops-actions"><button type="button" data-cancel-report>Cancelar</button><button type="submit" class="ops-submit">Descargar PDF</button></div></form>`;
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const form=dialog.querySelector('form'),preview=dialog.querySelector('[data-report-preview]'),button=form.querySelector('button[type="submit"]');
 const get=()=>{const v=new FormData(form),range=expenseReportRange(v.get('period'),v.get('from'),v.get('to'));return range?buildExpenseReport(v.get('scope')==='all',range,{holder:v.get('holder'),taxId:v.get('taxId'),includePhotos:v.get('photos')==='on'}):null};
 function refresh(){
  const custom=form.elements.namedItem('period').value==='custom';
  for(const label of form.querySelectorAll('[data-report-date]')){label.hidden=!custom;label.querySelector('input').disabled=!custom;label.querySelector('input').required=custom}
  const report=get();button.disabled=!report;
  preview.textContent=report?report.rows.length+' gasto(s) · '+fmt(report.total)+' € sin IVA'+(report.vatUnknown?' · '+report.vatUnknown+' sin IVA informado':''):'Selecciona un intervalo de fechas válido.';
 }
 form.addEventListener('change',refresh);refresh();
 dialog.querySelector('[data-cancel-report]').onclick=()=>dialog.close();
 form.onsubmit=e=>{
  e.preventDefault();if(!sameAccount(owner,epoch)||dataFor()!==d)return;
  const report=get();if(!report)return;
  try{
   const pdf=window.LQDDExpensePdf?.createPdf(report);if(!pdf)throw Error('PDF no disponible');
   const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'})),a=document.createElement('a');
   const scope=String(report.scope).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,65)||'obra';
   a.href=url;a.download='Gastos-'+scope+'-'+todayLocal()+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);dialog.close();
  }catch{preview.textContent='No se pudo generar el PDF. Prueba sin fotos o con un periodo más corto.'}
 };
}
function renderExpense(r,workerEntry=false){
 const isWork=r.kind==='Jornada',isPhoto=['Antes','Durante','Después'].includes(r.kind);
 const amount=isPhoto?'':fmt(expenseAmount(r))+' €';
 const concept=workerEntry?(r.description||r.date||r.name):(r.name||journalLabel(r));
 return `<details class="ops-expense"><summary><span>${esc(concept||'Sin concepto')}</span><strong>${amount}</strong></summary><div class="ops-expense-detail"><small>${esc(r.date||'Sin fecha')} · ${esc(journalLabel(r))}${isWork?' · '+fmt(journalHours(r))+' h · '+(r.paymentBasis==='day'?'Pago por día':'Registro anterior'):''}</small>${isWork&&r.description?'<p>'+esc(r.description)+'</p>':''}${r.memo?'<p>'+esc(r.memo)+'</p>':''}${receiptDetails(r)}${r.photo?'<img loading="lazy" src="'+esc(r.photo)+'" alt="Foto del concepto">':''}${r.id&&journalCategory(r)?'<button type="button" data-ops="receipt" data-key="'+esc(r.id)+'">Datos del justificante</button>':''}${r.id?'<button type="button" data-ops="trash" data-key="'+esc(r.id)+'">Papelera</button>':''}</div></details>`;
}
function renderCategoryEntries(rows,k){
 const entries=rows.filter(r=>journalCategory(r)===k).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 const materialReceipt=k==='materials'?'<button type="button" class="ops-material-receipt" data-ops="material-receipt">Registrar compra real de materiales</button>':'';
 if(!entries.length)return '<p class="ops-empty">Aún no hay gastos anotados'+(k==='materials'?'. El coste previsto se obtiene de Materiales.':'.')+'</p>'+materialReceipt;
 if(k!=='labour')return entries.map(r=>renderExpense(r)).join('')+materialReceipt;
 const workers=new Map();
 for(const r of entries){const key=workerKey(r.name),w=workers.get(key)||{name:r.name,entries:[],hours:0,value:0,dates:new Set()};w.entries.push(r);w.hours+=journalHours(r);w.value=cents(w.value+expenseAmount(r));w.dates.add(r.date);workers.set(key,w)}
 return [...workers.values()].map(w=>w.entries.length===1?renderExpense(w.entries[0]):`<details class="ops-expense ops-worker-days"><summary><span>${esc(w.name)}<small>${w.dates.size} día(s) · ${fmt(w.hours)} h</small></span><strong>${fmt(w.value)} €</strong></summary><div class="ops-expense-detail">${w.entries.map(r=>renderExpense(r,true)).join('')}</div></details>`).join('');
}
function renderControl(d){
 const {rows,q,spent,paid,margin,planned,journal,forecast,costTotal,expected,complete,needsCloseReview,manual,unsentMaterials,unsentJobs,labourJobs,unconfirmedLabour,orphanLabour,hasQuote,value}=costs(d),state=validStatus(d);
 const metric=(label,v,variant='')=>`<div${variant?' class="'+variant+'"':''}><small>${label}</small><strong>${v===null?'—':fmt(v)+' €'}</strong></div>`;
 const expanded=opsExpanded();
 const detailRows=COST_CATEGORIES.map(k=>`<tr><th scope="row"><button type="button" class="ops-category-toggle" data-ops="toggle-category" data-key="${k}" aria-controls="ops-category-${k}" aria-expanded="${expanded.has(k)}">${COST_LABELS[k]}</button></th><td data-label="Previsto">${fmt(planned[k])} €</td><td data-label="Anotado">${fmt(journal[k])} €</td><td data-label="${complete?'Definitivo':'Computado'}"><strong>${fmt(forecast[k])} €</strong></td></tr><tr class="ops-category-content" id="ops-category-${k}"${expanded.has(k)?'':' hidden'}><td colspan="4">${renderCategoryEntries(rows,k)}</td></tr>`).join('');
 const classifications=manual.filter(x=>x.id).map(x=>`<label class="ops-cost-class"><span>${esc(x.name||'Partida')} · ${fmt(budgetAmount(x))} €</span><select data-ops-cost-category="${esc(x.id)}">${[...COST_CATEGORIES,'sale'].map(k=>`<option value="${k}" ${classifyBudgetCost(x)===k?'selected':''}>${k==='sale'?'Solo venta · sin coste imputado':COST_LABELS[k]}</option>`).join('')}</select></label>`).join('');
 const labourCosts=labourJobs.filter(job=>job.id).map(job=>{
  const daily=dailyPlanFields(job);
  return `<div class="ops-cost-class" data-ops-labour-plan="${esc(job.id)}"><strong>${esc(job.name||'Trabajo de mano de obra')}</strong><small>Coste previsto: ${fmt(labourCostAmount(job))} €${daily.legacy?' · '+esc(daily.legacy):''}</small><label>Jornadas previstas<input type="number" min="0" max="10000000000" step="1" data-ops-days value="${esc(daily.days)}" inputmode="numeric"></label><label>Coste diario del equipo (€)<input type="number" min="0" max="10000000000" step=".01" data-ops-day-rate value="${esc(daily.rate)}" inputmode="decimal"></label><button type="button" data-ops="save-labour-plan" data-ops-labour-cost="${esc(job.id)}">Guardar previsión</button></div>`;
 }).join('');
 const payments=rows.filter(r=>r.kind==='Cobro').sort((a,b)=>String(b.date).localeCompare(String(a.date))),oldNotes=rows.filter(r=>['Antes','Durante','Después'].includes(r.kind));
 return `<section class="ops"><p class="eyebrow">${esc(project().name)} · ${state}</p><h3>Resultado de obra</h3><p class="field-help">Control interno · solo los cobros aparecen en el presupuesto del cliente.</p>
 <div class="ops-grid ops-result">
 ${metric('Venta presupuestada sin IVA',hasQuote?q.base:null)}${metric(complete?'Coste total definitivo':'Coste total previsto',costTotal)}
 ${metric(complete?'Resultado con costes cerrados':'Beneficio previsto antes de impuestos',hasQuote?margin:null,margin<0&&hasQuote?'ops-loss':'ops-profit')}${metric('Gastos anotados',spent)}
 </div>
 ${!hasQuote?'<p>Incorpora tus partidas al presupuesto para calcular el beneficio.</p>':''}
 <div class="ops-cost-breakdown">
 <h4>Conceptos y gastos · sin IVA</h4>
 <button type="button" class="ops-export-pdf" data-ops="export-expenses">Exportar gastos a PDF</button>
 <div class="ops-cost-scroll"><table class="ops-cost-table"><thead><tr><th scope="col">Concepto</th><th scope="col">Previsto</th><th scope="col">Anotado</th><th scope="col">${complete?'Definitivo':'Computado'}</th></tr></thead><tbody>${detailRows}</tbody><tfoot><tr><th scope="row">Total</th><td data-label="Previsto">${fmt(expected)} €</td><td data-label="Anotado">${fmt(spent)} €</td><td data-label="${complete?'Definitivo':'Computado'}"><strong>${fmt(costTotal)} €</strong></td></tr></tfoot></table></div>
 <details class="ops-entry-panel"><summary>Añadir gasto</summary><form id="opsEntry"><div class="ops-fields">
 <label>Tipo<select name="kind"><option value="Jornada">Personal</option><option value="Transporte">Transporte</option><option value="Otros gastos">Otros gastos</option></select></label>
 <label>Fecha<input type="date" name="date" value="${todayLocal()}" required></label>
 <label><span id="opsName">Trabajador</span><input name="concept" required maxlength="100" placeholder="Nombre del trabajador"></label>
 <label>Horas trabajadas<input name="hours" type="number" step=".01" min=".01" max="24" required></label>
 <label>Descripción del trabajo realizado<textarea name="description" rows="3" maxlength="1000" required placeholder="Ej. Colocación de solería, preparación del soporte y remates"></textarea></label>
 <label><span id="opsRate">Coste por jornada (€)</span><input name="rate" type="number" step=".01" min="0" max="10000000000" required></label>
 <label>Notas<input name="memo" maxlength="400"></label><label>Foto opcional<input name="photo" type="file" accept="image/*"></label></div>
 <details class="ops-receipt-fields"><summary>Datos del justificante (opcional)</summary>${receiptFields()}</details>
 <button class="ops-submit">Guardar gasto</button></form></details>
 <p>${complete?'Se utilizan los costes definitivos confirmados.':'Se computa el mayor importe entre lo previsto y lo anotado en cada categoría, sin duplicar gastos.'} El beneficio se calcula sobre la venta sin IVA. El trabajo propio no se descuenta como personal contratado. Aún pueden faltar cuotas e impuestos.</p>
 ${needsCloseReview?'<p class="ops-cost-alert">El cierre anterior no tiene importes definitivos revisados o los costes han cambiado. Se muestra la previsión hasta que confirmes el nuevo cierre.</p>':''}
 ${value.required>0?`<p>Materiales guardados: ${fmt(value.required)} € de material necesario, incluidos ${fmt(value.covered)} € de stock utilizado. Pendiente de comprar: ${fmt(value.purchase)} €. Se usa el valor necesario, no solo el pendiente de compra.</p>`:''}
 ${!complete&&(unsentMaterials||unsentJobs)?`<p class="ops-cost-alert">${unsentMaterials} referencia(s) de material y ${unsentJobs} trabajo(s) guardado(s) aún no facturados en el presupuesto. Solo se computa el coste explícito de cada trabajo.</p>`:''}
 ${unconfirmedLabour?`<p class="ops-cost-alert">${unconfirmedLabour} trabajo(s) antiguo(s) sin coste de personal confirmado: se computan a 0 €. Revísalos si pagaste a trabajadores.</p>`:''}
 ${orphanLabour?`<p class="ops-cost-alert">${orphanLabour} partida(s) de mano de obra sin cálculo vinculado: son venta; registra cualquier coste de personal en el diario.</p>`:''}
 ${labourCosts?`<details class="ops-cost-categories"><summary>Coste de personal contratado por trabajo</summary><p>Introduce las jornadas previstas y el coste del equipo por día, no el precio de venta. Deja 0 si haces tú el trabajo. Solo se utiliza para este control interno.</p>${labourCosts}</details>`:''}
 ${budgetNeedsReview(d)||(d.materials||[]).some(x=>materialNeedsReview(d,x))?'<p class="ops-cost-alert">Hay mediciones o cálculos pendientes de revisión. Comprueba los importes antes de dar por definitivo el resultado.</p>':''}
 ${classifications?`<details class="ops-cost-categories"><summary>Clasificar partidas sin vincular</summary><p>Asigna los costes manuales a su categoría. Si una partida es exclusivamente un ingreso o su coste ya está incluido en otro cálculo o diario, selecciona «Solo venta».</p>${classifications}</details>`:''}
 <button data-ops="toggle-costs">${complete?'Volver a la previsión de costes':'Cerrar costes de la obra'}</button>
 <small>${complete?'Reabre la previsión si queda trabajo por hacer.':'Revisa los importes definitivos de materiales, personal, transporte y otros gastos antes de cerrar. La previsión no se borra.'}</small>
 </div>
 <h4>Cobros</h4><div class="ops-grid ops-payments">${metric('Cobros con IVA',paid)}${metric('Pendiente de cobrar',hasQuote?cents(q.total-paid):null)}</div>
 <details class="ops-payment-panel"><summary>Registrar o consultar cobros</summary>${payments.map(r=>renderExpense(r)).join('')}<form id="opsPayment"><div class="ops-fields"><label>Fecha<input type="date" name="date" value="${todayLocal()}" required></label><label>Concepto<input name="concept" required maxlength="100" placeholder="Ej. Primer pago"></label><label>Cobro con IVA (€)<input name="rate" type="number" step=".01" min="0" max="10000000000" required></label><label>Notas<input name="memo" maxlength="400"></label><label>Foto opcional<input name="photo" type="file" accept="image/*"></label></div><button class="ops-submit">Guardar cobro</button></form></details>
 <div class="ops-actions"><button data-action="workspace-tab" data-tab="presupuestos">Presupuesto</button><button data-ops="history">Historial y recuperación</button></div>
 ${oldNotes.length?`<details class="ops-legacy-notes"><summary>Anotaciones anteriores · ${oldNotes.length}</summary>${oldNotes.map(r=>renderExpense(r)).join('')}</details>`:''}
 <details><summary>Papelera del diario</summary>${(d.journal||[]).filter(r=>r.removed).map(r=>`<button data-ops="restore" data-key="${esc(r.id)}">Recuperar ${esc(r.name)} · ${esc(r.date)}</button>`).join('')}</details>
 <small>El diario, las firmas y las versiones se guardan en este navegador. Exporta el informe para conservarlo fuera del dispositivo.</small></section>`
}
workspace.addEventListener('change',e=>{
 const f=e.target.form;
 if(e.target.id==='opsState')return approve(dataFor(),e.target.value);
 if(e.target.dataset.opsCostCategory){
  const d=dataFor(),line=d.budget.find(x=>x.id===e.target.dataset.opsCostCategory&&x.type!=='labor');
  const next=e.target.value;if(!line||line.materialId||line.calculationGroupId||line.source==='materials-calculation'||line.source==='labour'||![...COST_CATEGORIES,'sale'].includes(next))return;
  const old=line.costCategory;line.costCategory=next;
  if(!persistData()){if(old===undefined)delete line.costCategory;else line.costCategory=old}
  renderModule();return;
 }
 if(f?.id!=='opsEntry'||e.target.name!=='kind')return;
 const k=e.target.value,work=k==='Jornada';
 for(const key of ['hours','description','rate']){
  const input=f.elements.namedItem(key);
  input.disabled=input.parentElement.hidden=key==='rate'?false:!work;
  input.value=''
 }
 $('#opsRate').textContent=work?'Coste por jornada (€)':'Coste total sin IVA (€)';
 $('#opsName').textContent=work?'Trabajador':'Concepto';
 f.elements.concept.placeholder=work?'Nombre del trabajador':'Concepto'
});
async function smallPhoto(file){
 if(!file?.size)return '';
 const img=await createImageBitmap(file),ratio=Math.min(1,900/Math.max(img.width,img.height)),canvas=document.createElement('canvas');
 canvas.width=img.width*ratio;canvas.height=img.height*ratio;
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
 return canvas.toDataURL('image/jpeg',.65)
}
workspace.addEventListener('submit',async e=>{
 const f=e.target;if(f.id!=='opsEntry'&&f.id!=='opsPayment')return;
 e.preventDefault();
 const d=dataFor(),v=new FormData(f),name=String(v.get('concept')||'').trim();
 if(!name)return alert('Indica el concepto o trabajador.');
 const kind=f.id==='opsPayment'?'Cobro':v.get('kind'),date=v.get('date'),rate=parseLabourCost(v.get('rate'));
 if(!['Jornada','Transporte','Otros gastos','Cobro'].includes(kind)||!date||rate===null)return alert('Indica el concepto, la fecha y un importe válido.');
 const work=kind==='Jornada',daily=work?dailyJournalEntry({hours:v.get('hours'),rate:v.get('rate'),description:v.get('description')}):null;
 if(work&&!daily)return alert('Indica las horas trabajadas, una descripción y el coste de la jornada.');
 const existing=work?existingWorkerDay(d,name,date):[];
 if(existing.length&&(existing.length!==1||existing[0].paymentBasis!=='day'))return alert('Ya hay registros anteriores de este trabajador en esa fecha. Revísalos en el diario antes de guardar una jornada nueva.');
 const prior=existing[0],receipt=kind!=='Cobro'?readReceipt(v):null;
 if(kind!=='Cobro'&&!receipt)return alert('Indica un IVA válido o deja ese campo en blanco.');
 if(prior&&!confirm('Ya existe una jornada de este trabajador en esta fecha. ¿Actualizar sus horas, descripción y coste sin contar otra jornada?'))return;
 const button=f.querySelector('button');if(button.disabled)return;button.disabled=true;
 try{
  const photo=await smallPhoto(v.get('photo'));
  if(d!==dataFor()||!f.isConnected)return;
  if(work){const latest=existingWorkerDay(d,name,date);if(latest.length!==existing.length||latest[0]!==prior)return alert('El diario ha cambiado. Revisa la jornada antes de guardar.');}
  const row={id:prior?.id||uid(),kind,date,name,units:1,rate,memo:v.get('memo'),photo:photo||prior?.photo||'',...daily};
  if(kind!=='Cobro'){if(receiptHasData(receipt)){row.receipt={...(prior?.receipt||{}),...Object.fromEntries(Object.entries(receipt).filter(([,v])=>v!==null&&v!==''))};if(row.receipt.vat===undefined)row.receipt.vat=null}else if(prior?.receipt)row.receipt=prior.receipt}
  const previous=d.journal;d.journal=[row,...(previous||[]).filter(r=>r!==prior)];
  if(!persistData()){d.journal=previous;return}
  const category=journalCategory(row);if(category)opsExpanded().add(category);
  renderModule();if(category)document.getElementById('ops-category-'+category)?.previousElementSibling?.scrollIntoView?.({block:'nearest'});else{const panel=$('.ops-payment-panel');if(panel)panel.open=true}
 }catch{alert('No se pudo guardar la anotación. Prueba con una foto más pequeña.')}finally{button.disabled=false}
});
workspace.addEventListener('click',async e=>{
 const b=e.target.closest('[data-ops]');if(!b)return;
 const d=dataFor(),op=b.dataset.ops;
 if(!d)return;
 if(op==='toggle-category'){
  const k=b.dataset.key;if(!COST_CATEGORIES.includes(k))return;
  const expanded=opsExpanded(),open=!expanded.has(k);if(open)expanded.add(k);else expanded.delete(k);
  b.setAttribute('aria-expanded',String(open));const panel=document.getElementById('ops-category-'+k);if(panel)panel.hidden=!open;return;
 }
 if(op==='export-expenses')return expenseReportDialog(d);
 if(op==='material-receipt')return expenseReceiptDialog(d);
 if(op==='history')return historyDialog(d);
 if(op==='save-labour-plan'){
  const job=d.budget.find(x=>x.type==='labor'&&x.id===b.dataset.opsLabourCost),panel=b.closest('[data-ops-labour-plan]');
  if(!job||!panel)return;
  const days=panel.querySelector('[data-ops-days]'),rate=panel.querySelector('[data-ops-day-rate]');
  if(!days.reportValidity()||!rate.reportValidity())return;
  const plan=dailyLabourCost(days.value,rate.value);if(!plan)return alert('Indica las jornadas previstas y el coste por día del equipo, o 0 en ambos campos.');
  const old=d.budget;d.budget=old.map(x=>x===job?{...job,costBasis:'day',...plan,costUnitPrice:null}:x);
  if(!persistData()){d.budget=old;return}
  renderModule();const costsPanel=$('[data-ops-labour-cost]')?.closest('details');if(costsPanel)costsPanel.open=true;return;
 }
 if(op==='toggle-costs'){
  if(!costs(d).complete)return closeCostsDialog(d);
  const old=d.costsComplete;d.costsComplete=false;if(!persistData())d.costsComplete=old;
  renderModule();return;
 }
 if(op==='sign-professional')return signQuote(d,'professional');
 if(op==='sign')return signQuote(d);
 if(op==='share'){
  const scoped=currentQuoteScope(d),q=scoped.budgetQuote;if(!q)return;const amount=quoteAmounts(q,scoped.budget),text='Presupuesto '+q.number+' · '+q.businessName+' · '+project().name+(scoped.scopeZone?' · '+scoped.scopeZone:'')+' · '+fmt(amount.base)+' € sin IVA · Total '+fmt(amount.total)+' € con IVA';
  if(navigator.share){try{await navigator.share({text});return}catch(err){if(err.name==='AbortError')return}}
  window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener');return
 }
 if(op==='report')return expenseReportDialog(d);
 const row=d.journal?.find(r=>r.id===b.dataset.key);
 if(row){
  if(op==='receipt')return expenseReceiptDialog(d,row);
  if(op==='restore'&&row.kind==='Jornada'&&existingWorkerDay(d,row.name,row.date).some(r=>r.paymentBasis==='day'||row.paymentBasis==='day'))return alert('Ya existe una jornada activa de este trabajador en esta fecha. Evita duplicar el coste.');
  if(!['trash','restore'].includes(op))return;
  const old=row.removed;row.removed=op==='trash';if(!persistData())row.removed=old;const category=journalCategory(row);if(category)opsExpanded().add(category);renderModule();
 }
});


return {todayLocal,opsExpandedCategories,opsExpanded,closeCostSelection,readClosingAmounts,closeCostField,closeCostsDialog,receiptFields,readReceipt,receiptHasData,receiptDetails,expenseReceiptDialog,expenseReportRange,buildExpenseReport,expenseReportDialog,renderExpense,renderCategoryEntries,renderControl,smallPhoto};
}
globalThis.LQDDControlController=Object.freeze({createControlController});
})();
