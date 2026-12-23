const test=require('node:test'),assert=require('node:assert/strict');
const {createPdf,jpegInfo}=require('../src/modules/reports/expense-pdf.js');
const photo='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD06iiigD//2Q==';
const report={scope:'Obra de prueba',period:'01/10/2026 – 31/12/2026',generated:'2026-12-23',holder:'Juan Pérez',taxId:'TEST',includePhotos:true,categories:[{label:'Materiales',amount:120},{label:'Personal',amount:50},{label:'Transporte',amount:150},{label:'Otros gastos',amount:0}],total:320,vatKnown:25.2,vatUnknown:1,undated:0,projects:[{name:'Obra de prueba',categories:[{label:'Materiales',planned:816.02,journal:120,forecast:816.02}],costTotal:1016.02,complete:false}],rows:[{date:'2026-12-23',category:'Materiales',project:'Obra de prueba',name:'Cemento y arena',amount:120,vat:25.2,hours:null,issuer:'Comercio',document:'F-001',photo},{date:'2026-12-23',category:'Personal',project:'Obra de prueba',name:'Manuel',amount:50,vat:0,hours:8,daily:true,description:'Tabique'},{date:'2026-12-23',category:'Transporte',project:'Obra de prueba',name:'Ibiza',memo:'Gasolina',amount:150,vat:null,hours:null}]};
function readPdf(u){
 const raw=Buffer.from(u).toString('latin1');
 const txt=Array.from(raw.matchAll(/<([0-9a-f]+)> Tj ET/g),m=>new TextDecoder('windows-1252').decode(Buffer.from(m[1],'hex'))).join('\n');
 return {raw,txt};
}
test('PDF exportable: texto seleccionable, euros, IVA informado, fotos y referencias correctas',()=>{
 const info=jpegInfo(photo);assert.equal(info.width,8);assert.equal(info.height,6);
 const {raw,txt}=readPdf(createPdf(report));assert.ok(raw.startsWith('%PDF-1.4'));
 assert.match(txt,/Juan Pérez/);assert.match(txt,/320,00 €/);assert.match(txt,/25,20 €/);assert.match(txt,/1016,02 €/);assert.match(txt,/F-001/);
 assert.match(txt,/IVA no informado/);assert.match(txt,/IVA informado\n0,00 €/);assert.match(txt,/Justificante fotográfico: anexo 001/);assert.match(txt,/Anexo 001/);assert.match(raw,/\/Subtype \/Image/);
 const offset=Number(raw.match(/startxref\n(\d+)/)[1]);assert.equal(raw.slice(offset,offset+4),'xref');
 const match=raw.slice(offset).match(/xref\n0 (\d+)\n0000000000 65535 f \n([\s\S]+?)trailer/),count=Number(match[1]);
 const offsets=match[2].trimEnd().split('\n');assert.equal(offsets.length,count-1);
 offsets.forEach((v,i)=>assert.ok(raw.slice(Number(v.slice(0,10))).startsWith((i+1)+' 0 obj\n')));
});
test('PDF exportable: sin fotos no se adjuntan imágenes, y las ilegibles se indican',()=>{
 let p=readPdf(createPdf({...report,includePhotos:false}));assert.doesNotMatch(p.raw,/\/Subtype \/Image/);assert.match(p.txt,/no incluida en esta exportación/);
 p=readPdf(createPdf({...report,rows:[{...report.rows[0],photo:'data:image/png;base64,abc'}]}));assert.doesNotMatch(p.raw,/\/Subtype \/Image/);assert.match(p.txt,/Foto no incorporada/);
});
test('PDF exportable: múltiples páginas y texto largo sin perder registros',()=>{
 const rows=Array.from({length:50},(_,i)=>({...report.rows[1],name:'Trabajador '+(i+1),description:'Trabajo prolongado. '.repeat(60),memo:'Última nota '+(i+1)}));
 const {raw,txt}=readPdf(createPdf({...report,rows,includePhotos:false}));
 assert.ok(Number(raw.match(/\/Type \/Pages \/Count (\d+)/)[1])>5);
 assert.match(txt,/Trabajador 50/);assert.match(txt,/Última nota 50/);assert.doesNotMatch(txt,/undefined/);
});
