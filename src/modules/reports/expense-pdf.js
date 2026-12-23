/* PDF de gastos sin dependencias, generado en el dispositivo. Texto seleccionable y anexo de fotos JPEG. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.LQDDExpensePdf=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const encoder=new TextEncoder(),bytes=s=>encoder.encode(s),W=595.28,H=841.89,M=44;
 const cp1252={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
 const clean=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').normalize('NFC');
 function hex(s){return Array.from(clean(s),c=>{const n=c.charCodeAt(0);return (cp1252[c]??(n>=32&&n<=255?n:63)).toString(16).padStart(2,'0')}).join('')}
 // Conservative Helvetica widths; wrap at words and split arbitrarily long tokens.
 function width(s,size){return Array.from(s).reduce((a,c)=>a+(' ilI.,:;!|\'\x60'.includes(c)?.30:'MW@%'.includes(c)?.92:/[A-Z0-9]/.test(c)?.69:.61),0)*size}
 function wrap(s,max,size){
  const out=[];for(const paragraph of clean(s).split(/\r?\n/)){
   let line='';
   for(const word of paragraph.split(/\s+/).filter(Boolean)){
    if(line&&width(line+' '+word,size)>max){out.push(line);line=''}
    if(width(word,size)>max){
     for(const c of word){if(line&&width(line+c,size)>max){out.push(line);line=''}line+=c}
    }else line+=(line?' ':'')+word;
   }
   out.push(line);
  }return out;
 }
 const eur=n=>Number(n||0).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
 const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'Sin fecha';
 function jpegInfo(data){
  if(typeof data!=='string'||!/^data:image\/jpe?g;base64,/i.test(data))return null;
  try{
   const body=data.slice(data.indexOf(',')+1),raw=atob(body),b=Uint8Array.from(raw,c=>c.charCodeAt(0));
   if(b[0]!==255||b[1]!==216)return null;
   let p=2;
   while(p+8<b.length){
    if(b[p++]!==255)return null;while(b[p]===255)p++;
    const marker=b[p++];if(marker===0xda||marker===0xd9)return null;
    const len=(b[p]<<8)|b[p+1];if(len<2||p+len>b.length)return null;
    if([0xc0,0xc1,0xc2,0xc3].includes(marker)){
     const h=(b[p+3]<<8)|b[p+4],w=(b[p+5]<<8)|b[p+6],c=b[p+7];
     return w>0&&h>0&&b[p+2]===8&&[1,3].includes(c)?{data:b,width:w,height:h,components:c}:null;
    }p+=len;
   }
  }catch{}return null;
 }
 function createPdf(report){
  let pages=[],page=null,y=0;
  const objects=[null,null,null,bytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),bytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')];
  const add=obj=>(objects.push(obj),objects.length-1);
  const join=chunks=>{const out=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let p=0;for(const c of chunks){out.set(c,p);p+=c.length}return out};
  const stream=(dict,data)=>join([bytes('<< '+dict+' /Length '+data.length+' >>\nstream\n'),data,bytes('\nendstream')]);
  const ink='0.10 0.20 0.27',green='0.03 0.34 0.27',muted='0.30 0.38 0.43',line='0.81 0.86 0.88';
  function drawText(s,x,top,size=10,bold=false,color=ink){page.cmd.push(color+' rg BT /F'+(bold?'2':'1')+' '+size+' Tf 1 0 0 1 '+x.toFixed(2)+' '+(H-top).toFixed(2)+' Tm <'+hex(s)+'> Tj ET')}
  function rule(top){page.cmd.push(line+' RG 0.7 w '+M+' '+(H-top).toFixed(2)+' m '+(W-M)+' '+(H-top).toFixed(2)+' l S')}
  function rect(top,h,color){page.cmd.push(color+' rg '+M+' '+(H-top-h).toFixed(2)+' '+(W-2*M)+' '+h+' re f')}
  function newPage(){
   page={cmd:[],images:[]};pages.push(page);
   drawText('LQDD OBRA AI',M,35,10,true,green);
   drawText('INFORME DE GASTOS',W-M-126,35,9,true,muted);rule(45);y=69;
  }
  function ensure(h){if(y+h>H-55)newPage()}
  function paragraph(s,{size=10,bold=false,color=ink,indent=0,gap=5}={}){
   const lines=wrap(s,W-2*M-indent,size);
   for(const l of lines){ensure(size+6);drawText(l,M+indent,y+size,size,bold,color);y+=size+4}
   y+=gap;
  }
  function title(s){ensure(43);paragraph(s,{size:15,bold:true,color:green,gap:8})}
  function pair(label,value,bold=false){
   const v=clean(value),sz=10,max=W-2*M-144;
   const ls=wrap(label,max,sz);ensure(ls.length*14+7);
   for(let i=0;i<ls.length;i++)drawText(ls[i],M+5,y+sz+i*14,sz,bold);
   drawText(v,W-M-5-width(v,sz),y+sz,sz,bold,green);y+=ls.length*14+4;
  }
  newPage();
  paragraph('Informe de gastos de obra',{size:23,bold:true,gap:6});
  paragraph(report.scope,{size:13,bold:true});
  paragraph('Periodo por fecha del gasto: '+report.period+'  |  Generado: '+date(report.generated),{color:muted});
  if(report.holder)paragraph('Profesional: '+report.holder);
  if(report.taxId)paragraph('NIF: '+report.taxId);
  paragraph('Documento interno para revisión y entrega a gestoría. No sustituye a facturas, nóminas, libros registro ni declaraciones tributarias.',{size:10,color:muted,gap:13});
  title('Gastos anotados · sin IVA');
  for(const category of report.categories)pair(category.label,eur(category.amount));
  rect(y,22,'0.91 0.96 0.94');pair('Total anotado',eur(report.total),true);y+=7;
  pair('IVA informado en justificantes',eur(report.vatKnown),true);
  paragraph(report.vatUnknown+' registro(s) sin IVA informado. El IVA anotado no equivale a IVA deducible. No se incluyen cobros ni gastos de la papelera.',{size:9,color:muted});
  if(report.undated)paragraph(report.undated+' registro(s) sin fecha se excluyen del periodo; usa Todo el historial para consultarlos.',{size:9,color:muted});
  if(report.projects.length){
   y+=8;title('Control de obra · referencia, no gasto fiscal');
   paragraph('Previsión y coste computado de toda la obra a la fecha de exportación, aunque se filtre por periodo. No se suman al total de gastos anotados.',{size:9,color:muted});
   for(const p of report.projects){
    ensure(76);paragraph(p.name,{bold:true,gap:1});
    for(const c of p.categories||[])paragraph(c.label+' · Previsto: '+eur(c.planned)+' · Anotado: '+eur(c.journal)+' · '+(p.complete?'Definitivo: ':'Computado: ')+eur(c.forecast),{size:9,gap:1});
    pair('Coste '+(p.complete?'definitivo':'computado'),eur(p.costTotal),true);y+=6
   }
  }
  y+=8;title('Detalle de gastos registrados');
  if(!report.rows.length)paragraph('No hay gastos registrados en el periodo elegido.');
  const attachments=[];
  for(let i=0;i<report.rows.length;i++){
   const r=report.rows[i],ref=String(i+1).padStart(3,'0');
   ensure(85);rule(y);y+=7;
   paragraph(ref+' · '+date(r.date)+' · '+r.category,{size:10,bold:true,color:green,gap:2});
   paragraph(r.name||'Sin concepto',{size:12,bold:true,gap:2});
   paragraph('Obra: '+r.project,{size:9,color:muted,gap:2});
   pair('Importe anotado sin IVA',eur(r.amount),true);
   if(r.vat!==null){pair('IVA informado',eur(r.vat));pair('Importe con IVA informado',eur(r.amount+r.vat))}
   else paragraph('IVA no informado',{size:9,color:muted,gap:2});
   if(r.hours!==null&&r.hours!==undefined)paragraph('Horas: '+r.hours+' · '+(r.daily?'Pago por jornada':'Registro anterior'),{gap:2});
   if(r.description)paragraph('Trabajo: '+r.description,{gap:2});
   if(r.memo)paragraph('Notas: '+r.memo,{gap:2});
   if(r.issuer)paragraph('Emisor / acreedor: '+r.issuer,{gap:2});
   if(r.issuerTaxId)paragraph('NIF emisor: '+r.issuerTaxId,{gap:2});
   if(r.document)paragraph('Factura o justificante: '+r.document,{gap:2});
   if(r.receiptDate)paragraph('Fecha del justificante: '+date(r.receiptDate),{gap:2});
   if(r.photo){
    const jpeg=report.includePhotos?jpegInfo(r.photo):null;
    if(jpeg){attachments.push({ref,r,jpeg});paragraph('Justificante fotográfico: anexo '+ref,{size:9,color:muted,gap:2})}
    else paragraph(report.includePhotos?'Foto no incorporada: formato no disponible. Conserva el original.':'Foto guardada en la app; no incluida en esta exportación.',{size:9,color:muted,gap:2});
   }else paragraph('Sin foto adjunta',{size:9,color:muted,gap:2});
   y+=8;
  }
  for(const {ref,r,jpeg} of attachments){
   newPage();title('Anexo '+ref+' · Justificante fotográfico');
   paragraph(r.name||'Sin concepto',{size:13,bold:true});paragraph(r.project+' · '+date(r.date),{color:muted});
   if(y>H-230){newPage();paragraph('Anexo '+ref+' · Justificante fotográfico',{size:12,bold:true})}
   const maxW=W-2*M,maxH=H-62-y,scale=Math.min(maxW/jpeg.width,maxH/jpeg.height);
   const iw=jpeg.width*scale,ih=jpeg.height*scale,name='Im'+(page.images.length+1),id=add(stream('/Type /XObject /Subtype /Image /Width '+jpeg.width+' /Height '+jpeg.height+' /ColorSpace /Device'+(jpeg.components===1?'Gray':'RGB')+' /BitsPerComponent 8 /Filter /DCTDecode',jpeg.data));
   page.images.push({name,id});page.cmd.push('q '+iw.toFixed(2)+' 0 0 '+ih.toFixed(2)+' '+((W-iw)/2).toFixed(2)+' '+(H-y-ih).toFixed(2)+' cm /'+name+' Do Q');
  }
  const pageIds=[];
  for(let i=0;i<pages.length;i++){
   page=pages[i];rule(H-42);drawText('Control interno · Conserva los justificantes originales',M,H-27,8,false,muted);drawText('Página '+(i+1)+' / '+pages.length,W-M-68,H-27,8,false,muted);
   const content=add(stream('',bytes(page.cmd.join('\n'))));
   const xobjects=page.images.map(x=>'/'+x.name+' '+x.id+' 0 R').join(' ');
   pageIds.push(add(bytes('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << '+xobjects+' >> >> /Contents '+content+' 0 R >>')));
  }
  objects[1]=bytes('<< /Type /Catalog /Pages 2 0 R >>');objects[2]=bytes('<< /Type /Pages /Count '+pageIds.length+' /Kids ['+pageIds.map(id=>id+' 0 R').join(' ')+'] >>');
  const chunks=[bytes('%PDF-1.4\n'),new Uint8Array([37,226,227,207,211,10])],offsets=[0];let pos=chunks.reduce((n,c)=>n+c.length,0);
  for(let i=1;i<objects.length;i++){offsets.push(pos);const o=join([bytes(i+' 0 obj\n'),objects[i],bytes('\nendobj\n')]);chunks.push(o);pos+=o.length}
  const xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n';
  chunks.push(bytes(xref));return join(chunks);
 }
 return {createPdf,jpegInfo};
});
