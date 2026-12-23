/* LQDD OBRA AI · Parser independiente de mediciones por voz y texto */
(()=>{'use strict';
function parseSpanishConstructionNumber(phrase){
 const units={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20};
 const tens={treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
 const hundreds={cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
 const tokens=String(phrase).toLowerCase().split(/\s+/).filter(x=>x&&x!=='y');
 if(tokens.length===1&&/^\d+(?:[.,]\d+)?$/.test(tokens[0]))return Number(tokens[0].replace(',','.'));
 let total=0,current=0;
 for(const token of tokens){
  if(/^\d+$/.test(token)){current+=Number(token);continue}
  if(units[token]!==undefined){current+=units[token];continue}
  if(tens[token]!==undefined){current+=tens[token];continue}
  if(hundreds[token]!==undefined){current+=hundreds[token];continue}
  if(token.startsWith('veinti')){const tail=token.slice(6);current+=20+(units[tail]||0);continue}
  if(token==='mil'){total+=(current||1)*1000;current=0;continue}
  return null;
 }
 return total+current;
}
function normalizeConstructionSpeech(value){
 let t=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 // En obra, «tres, cincuenta» o «tres cincuenta» significa 3,50 m.
 t=t.replace(/\b(cero|uno|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\s*[, ]\s*(\d{1,2})\b/g,(whole,left,right)=>{
  const values={cero:0,uno:1,un:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9};
  return String(values[left])+'.'+right.padStart(2,'0');
 });
 t=t.replace(/,/g,'.').trim();
 const atom=String.raw`(?:cero|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|veinti[a-z]+|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil|\d+(?:\.\d+)?)`;
 const sequence=atom+String.raw`(?:\s+y\s+`+atom+')*';
 // En obra también se dictan decimales sin decir «con»: «por dos cincuenta y ocho»
 // significa la segunda dimensión 2,58. Solo se aplica tras «por/x» para no
 // confundir operaciones como «cinco por cuarenta y dos» (5 × 42).
 const compactPair=new RegExp(String.raw`\b(por|x|×)\s+(uno|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|[1-9])\s+(veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?:\s+y\s+(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?\b`,'g');
 t=t.replace(compactPair,(whole,operator,left,tens,units)=>{
  const a=parseSpanishConstructionNumber(left),b=parseSpanishConstructionNumber(tens+(units?' y '+units:''));
  return a===null||b===null?whole:operator+' '+a+'.'+String(Math.round(b)).padStart(2,'0');
 });
 // Decimales hablados: «dos con veintiuno», «dos con uno»,
 // «seis coma setenta y ocho» o «dos con cero cinco».
 const decimal=new RegExp(String.raw`\b(${sequence})\s+(?:coma|punto|con)\s+(${sequence})\b`,'g');
 t=t.replace(decimal,(whole,left,right,offset,source)=>{
  if(/(?:por|x|×|\*)\s*$/i.test(source.slice(0,offset))&&/\bcon\b/.test(whole)&&/^\s*(?:cm|mm|centimetros?|milimetros?)\s*(?:de\s+)?(?:espesor|grueso|grosor)\b/.test(source.slice(offset+whole.length)))return whole;
  const a=parseSpanishConstructionNumber(left),b=parseSpanishConstructionNumber(right);
  if(a===null||b===null)return whole;
  const fraction=/^cero(?:\s|$)/.test(right)?String(Math.round(b)).padStart(2,'0'):String(Math.round(b));
  return String(a)+'.'+fraction;
 });
 // Medidas con unidad explícita: «tres metros con veinte» y «tres metros y medio».
 const withUnit=new RegExp(String.raw`\b(${sequence})\s+metros?\s+(?:con|y)\s+(${sequence}|medio|media)\b`,'g');
 t=t.replace(withUnit,(whole,left,right)=>{
  const a=parseSpanishConstructionNumber(left);
  if(a===null)return whole;
  if(right==='medio'||right==='media')return String(a)+'.5 m';
  const b=parseSpanishConstructionNumber(right);
  return b===null?whole:String(a)+'.'+String(Math.round(b))+' m';
 });
 // Convertir el resto de números escritos con palabras sin alterar cifras.
 const words=new RegExp(String.raw`\b(${sequence})\b`,'g');
 t=t.replace(words,whole=>{
  const n=parseSpanishConstructionNumber(whole);
  return n===null?whole:String(n);
 });
 return t.replace(/\s+/g,' ');
}
function voiceDimension(text,labels,defaultUnit='m',takeLast=false){
 const pattern='(?:'+labels+')',matches=[];
 const number=String.raw`(\d+(?:\.\d+)?)`;
 const unit=String.raw`\s*(milimetros?|mm|centimetros?|cm|metros?|m)?`;
 const after=new RegExp(pattern+String.raw`\s*(?:de|:)?\s*`+number+unit,'gi');
 const before=new RegExp(number+unit+String.raw`\s*(?:de\s*)?`+pattern+String.raw`\b`,'gi');
 for(const m of text.matchAll(after))matches.push({match:m,index:m.index,value:m[1],unit:m[2]});
 for(const m of text.matchAll(before))matches.push({match:m,index:m.index,value:m[1],unit:m[2]});
 if(!matches.length)return 0;
 matches.sort((x,y)=>x.index-y.index);
 const found=takeLast?matches[matches.length-1]:matches[0],n=Number(found.value),u=(found.unit||defaultUnit).toLowerCase();
 return u==='mm'||u.startsWith('milimetro')?n/1000:u==='cm'||u.startsWith('centimetro')?n/100:n;
}
function estimateMasonryMaterials(area,brick,jointCm=1,wastePct=5,mixSandParts=4){
 if(!(area>0&&brick.lengthCm>0&&brick.heightCm>0))return null;
 const joint=jointCm/100,bl=brick.lengthCm/100,bh=brick.heightCm/100,bw=brick.widthCm/100;
 const theoretical=area/((bl+joint)*(bh+joint)),brickCount=Math.ceil(theoretical*(1+wastePct/100));
 if(!(bw>0))return {area,brickCount,theoreticalBricks:theoretical,needsThickness:true,jointCm,wastePct};
 const wallThickness=bw,wallVolume=area*wallThickness,brickSolidVolume=theoretical*bl*bh*bw,mortarWet=Math.max(0,wallVolume-brickSolidVolume),mortarDry=mortarWet*1.33;
 const cementM3=mortarDry/(mixSandParts+1),sandM3=mortarDry*mixSandParts/(mixSandParts+1),cementKg=cementM3*1440;
 return {area,brickCount,theoreticalBricks:theoretical,mortarWetM3:mortarWet,cementBags25:Math.ceil(cementKg/25),sandM3,jointCm,wastePct,mix:'1:'+mixSandParts,dryFactor:1.33};
}
function parseMeasurementSpeech(value){
 const original=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 const text=normalizeConstructionSpeech(value);
 const workType=/tabique|pared|muro|fabrica|pladur/.test(original)?'tabique':/suelo|solera|pavimento/.test(original)?'suelo':/alicatado|alicatar|enfoscado|yeso|revestimiento/.test(original)?'alicatado':/zanja|excavacion/.test(original)?'zanja':/pilar|columna/.test(original)?'pilar':/rodapie|lineal/.test(original)?'rodapie':'generica';
 const brickStart=text.indexOf('ladrillo'),brickText=brickStart>=0?text.slice(brickStart):'';
 let length=voiceDimension(text,'largo|longitud','m',true);
 let width=voiceDimension(text,'ancho|anchura','m',true);
 let height=voiceDimension(text,'alto|altura','m',true);
 let thickness=voiceDimension(text,'espesor|grueso|grosor','cm',true);
 // Una cadena X × Y × N expresa superficie de N paños iguales.
 // En zanja/pilar (m³), el tercer factor es profundidad/altura y los siguientes repiten el volumen.
 const number=String.raw`(\d+(?:\.\d+)?)`;
 const metric=String.raw`(?:\s*(milimetros?|mm|centimetros?|cm|metros?|m))?`;
 const axis=String.raw`(?:\s*(?:de\s+)?(?:largo|longitud|ancho|anchura|alto|altura))?`;
 const op=String.raw`\s*(?:por|x|×|\*)\s*`;
 const boundary=String.raw`(?=$|\s|[x×*;,.)]|por)`;
 const pair=text.match(new RegExp(String.raw`(?:^|\b)`+number+metric+axis+op+number+metric+axis+boundary,'i'));
 const meters=(value,unit)=>Number(value)/(unit==='mm'||unit?.startsWith('milimetro')?1000:unit==='cm'||unit?.startsWith('centimetro')?100:1);
 const factors=[];
 if(pair){
  if(!(length>0))length=meters(pair[1],pair[2]);
  const second=meters(pair[3],pair[4]);
  if(workType==='tabique'||workType==='alicatado'){if(!(height>0))height=second}
  else if(!(width>0))width=second;
  let tail=text.slice(pair.index+pair[0].length),next;
  while((next=tail.match(new RegExp('^'+op+number+metric+boundary,'i')))){
   factors.push({value:Number(next[1]),unit:next[2]});tail=tail.slice(next[0].length);
  }
  if((['zanja','pilar'].includes(workType)||workType==='suelo'&&thickness>0&&factors[0]?.unit)&&factors.length){
   const third=factors.shift();
   if(!(thickness>0))thickness=meters(third.value,third.unit);
  }
 }
 // Si la primera medida ya viene etiquetada («3,45 de largo por 2,58»),
 // «por» introduce la segunda dimensión aunque no se diga «alto».
 const afterOperator=text.match(/(?:\b(?:por|x)|×|\*)\s*(\d+(?:\.\d+)?)/i);
 if(afterOperator){
  const second=Number(afterOperator[1]);
  if(workType==='tabique'||workType==='alicatado'){if(!(height>0))height=second}
  else if(!(width>0))width=second;
 }
 if(!height&&['tabique','alicatado'].includes(workType))height=voiceDimension(text,'alto|altura','m',true);
 if(!length&&workType==='pilar')length=height;
 const unit=workType==='zanja'||workType==='pilar'||workType==='suelo'&&thickness>0?'m³':workType==='rodapie'?'ml':'m²';
 const name=({tabique:'Muro / tabique',suelo:'Suelo',alicatado:'Alicatado',zanja:'Zanja',pilar:'Pilar',rodapie:'Rodapié'}[workType]||'Medición dictada');
 const quantityMatch=text.match(/(?:cantidad|repeticiones?|veces|unidades?)\s*(?:de)?\s*(\d+(?:\.\d+)?)/i);
 const wallCountMatch=text.match(/(\d+(?:\.\d+)?)\s*(?:paredes|muros|panos|veces|repeticiones|unidades)\b/i);
 const declared=quantityMatch?Number(quantityMatch[1]):wallCountMatch?Number(wallCountMatch[1]):null;
 const repeated=factors.length?factors.reduce((total,f)=>total*f.value,1):null;
 // Una dimensión explícita en metros/centímetros no es una cantidad de paredes.
 // Ante cifras contradictorias o un factor dimensional sin interpretar, exigir revisión.
 const quantity=factors.some(f=>f.unit)||declared!==null&&repeated!==null&&declared!==repeated?0:declared??repeated??1;
 let brick=null,estimate=null;
 if(brickText){
  brick={type:/macizo/.test(brickText)?'Ladrillo macizo':/perforado/.test(brickText)?'Ladrillo perforado':/hueco/.test(brickText)?'Ladrillo hueco':'Ladrillo',lengthCm:voiceDimension(brickText,'largo|longitud','cm')*100,heightCm:voiceDimension(brickText,'alto|altura','cm')*100,widthCm:voiceDimension(brickText,'ancho|anchura|espesor|grueso|grosor','cm')*100};
  const triplet=brickText.match(/(\d+(?:\.\d+)?)\s*(?:cm)?\s*(?:x|por)\s*(\d+(?:\.\d+)?)\s*(?:cm)?\s*(?:x|por)\s*(\d+(?:\.\d+)?)/i);if(triplet&&(!pair||brickStart+triplet.index!==pair.index)){brick.lengthCm=Number(triplet[1]);brick.widthCm=Number(triplet[2]);brick.heightCm=Number(triplet[3])}
  if(!thickness&&brick.widthCm)thickness=brick.widthCm/100;
  const area=length>0&&height>0&&quantity>0?length*height*quantity:0,jointCm=voiceDimension(text,'junta','cm',true)*100||1,wasteMatch=text.match(/(\d+(?:\.\d+)?)\s*(?:%|por ciento)\s*(?:de\s*)?merma|merma\s*(?:de)?\s*(\d+(?:\.\d+)?)\s*(?:%|por ciento)/i),wastePct=wasteMatch?Number(wasteMatch[1]||wasteMatch[2]):5,mixMatch=text.match(/mortero[^.]{0,30}?(\d+)\s*(?::|\/|a)\s*(\d+)/i),mixSandParts=mixMatch?Number(mixMatch[2]):4;
  if(area>0)estimate=estimateMasonryMaterials(area,brick,jointCm,wastePct,mixSandParts);
 }
 return {name,workType,length,width:workType==='tabique'||workType==='alicatado'?height:width,height:workType==='tabique'||workType==='alicatado'?0:thickness,quantity,unit,brick,estimate};
}

globalThis.LQDDMeasurementParser=Object.freeze({parseSpanishConstructionNumber,normalizeConstructionSpeech,voiceDimension,estimateMasonryMaterials,parseMeasurementSpeech});
})();

