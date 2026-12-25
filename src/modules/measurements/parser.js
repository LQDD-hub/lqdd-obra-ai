/* LQDD OBRA AI · Parser independiente de mediciones por voz y texto */
(()=>{'use strict';
const foldSpeech=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const UNITS={cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20};
const TENS={treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
const HUNDREDS={cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
function parseSpanishConstructionNumber(phrase){
 const text=foldSpeech(phrase).trim();
 if(!text)return null;
 if(/^\d+(?:[.,]\d+)?$/.test(text))return Number(text.replace(',','.'));
 const tokens=text.split(/\s+/).filter(x=>x&&x!=='y');
 let total=0,current=0;
 for(const token of tokens){
  if(/^\d+$/.test(token)){current+=Number(token);continue}
  if(Object.hasOwn(UNITS,token)){current+=UNITS[token];continue}
  if(Object.hasOwn(TENS,token)){current+=TENS[token];continue}
  if(Object.hasOwn(HUNDREDS,token)){current+=HUNDREDS[token];continue}
  if(token.startsWith('veinti')){const tail=token.slice(6);if(!Object.hasOwn(UNITS,tail)||UNITS[tail]<1||UNITS[tail]>9)return null;current+=20+UNITS[tail];continue}
  if(token==='mil'){total+=(current||1)*1000;current=0;continue}
  return null;
 }
 return total+current;
}
// Una sola normalización para voz, teclado y cálculos; conserva las cifras fraccionarias.
const digitWord='(?:cero|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)';
const digit='(?:'+digitWord+'|[0-9])';
const teens='(?:diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinti(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))';
const tens='(?:veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|[2-9]0)';
const hundreds='(?:cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos)';
const small='(?:'+tens+'(?:\\s+y\\s+'+digit+')?|'+teens+'|'+digitWord+'|\\d+)';
const subThousand='(?:'+hundreds+'(?:\\s+'+small+')?|'+small+')';
const sequence='(?:(?:'+subThousand+'\\s+)?mil(?:\\s+'+subThousand+')?|'+subThousand+')';
const fraction='(?:(?:'+digit+'\\s+)+'+digit+'|(?:(?:cero|0)\\s+)+'+sequence+'|'+sequence+')';
function fractionDigits(raw){
 const value=foldSpeech(raw).trim();
 if(/^\d+$/.test(value))return value; // «05» no es «5».
 const tokens=value.split(/\s+/);
 if(tokens.length>1&&tokens.every(x=>/^[0-9]$/.test(x)||Object.hasOwn(UNITS,x)&&UNITS[x]<10))return tokens.map(x=>/^\d$/.test(x)?x:String(UNITS[x])).join('');
 const leading=value.match(/^(?:(?:cero|0)\s+)+/)?.[0]||'';
 const n=parseSpanishConstructionNumber(value.slice(leading.length));
 return n===null||!Number.isInteger(n)||n<0?null:'0'.repeat(leading.trim()?leading.trim().split(/\s+/).length:0)+String(n);
}
function rewriteConstructionNumbers(value,display=false){
 let t=String(value??'').normalize('NFC');
 if(!display)t=foldSpeech(t);
 // Match on folded Spanish, replace only number spans in the original (keeps names/accents).
 function change(regex,fn){
  const folded=foldSpeech(t);
  if(folded.length!==t.length){if(display)return;t=folded}
  let out='',at=0;
  for(const m of folded.matchAll(regex)){const replacement=fn(m,folded);out+=t.slice(at,m.index)+(replacement==null?t.slice(m.index,m.index+m[0].length):replacement);at=m.index+m[0].length}
  t=out+t.slice(at);
 }
 // Reconocedores de voz pueden separar la coma o el punto del decimal.
 change(/(\d)\s*[,.]\s*(\d)/g,m=>m[1]+'.'+m[2]);
 // Medidas con unidad expresa: «2 metros con cinco» = 2,05 m, no 2,5.
 change(new RegExp('(?<![\\d.])\\b('+sequence+')\\s+(?:metros?|m)\\s+(?:con|y)\\s+('+fraction+'|medio|media)(?:\\s*(centimetros?|cm|milimetros?|mm))?\\b','g'),(m,source)=>{
  if(/^\s*(?:puertas?|ventanas?)\b/.test(source.slice(m.index+m[0].length)))return null;
  const a=parseSpanishConstructionNumber(m[1]);if(a===null)return null;
  if(m[2]==='medio'||m[2]==='media')return String(a+.5)+' m';
  const b=parseSpanishConstructionNumber(m[2]);if(b===null||b<0)return null;
  return String(Number((a+b/(m[3]==='mm'||m[3]?.startsWith('milimetro')?1000:100)).toFixed(9)))+' m';
 });
 change(/\b(?:un\s+)?metro\s+y\s+medio\b/g,()=> '1.5 m');
 change(/\bmedio\s+metro\b/g,()=> '0.5 m');
 // Decimales con palabras, dígitos o ambos: «dos con 25», «2 coma cero cinco».
 const decimal=new RegExp('(?<![\\d.])\\b('+sequence+')(?:(?:\\s+(?:coma|punto|con)\\s+)|(?:\\s*,\\s*))('+fraction+')\\b(?![.][0-9])','g');
 change(decimal,(m,source)=>{
  if(/\bcon\b/.test(m[0])){
   const after=source.slice(m.index+m[0].length);
   if(/^\s*(?:puertas?|ventanas?)\b/.test(after))return null;
   if(/(?:por|x|×|\*)\s*$/i.test(source.slice(0,m.index))&&/^\s*(?:cm|mm|centimetros?|milimetros?)\s*(?:de\s+)?(?:espesor|grueso|grosor)\b/.test(after))return null;
  }
  const a=parseSpanishConstructionNumber(m[1]),b=fractionDigits(m[2]);return a===null||b===null?null:a+'.'+b;
 });
 // Atajo oral de obra: «por dos cincuenta y ocho», «más 2 25».
 const compact=new RegExp('(^|(?:\\b(?:por|mas|x)\\b|[+×*])\\s+)('+digit+')\\s+((?:'+tens+'(?:\\s+y\\s+'+digit+')?|'+teens+'|\\d{1,2}))\\b(?![.]\\d)','g');
 change(compact,m=>{const a=parseSpanishConstructionNumber(m[2]),b=fractionDigits(m[3]);return a===null||b===null?null:t.slice(m.index,m.index+m[1].length)+a+'.'+b.padStart(2,'0')});
 // Variante habitual del reconocimiento: «dos 50», sin operador hablado.
 change(new RegExp('\\b('+digitWord+')\\s+(\\d{1,2})\\b(?![.]\\d)','g'),m=>String(parseSpanishConstructionNumber(m[1]))+'.'+m[2].padStart(2,'0'));
 // Los números enteros compuestos se convierten sin romper números ya decimales.
 change(new RegExp('(?<![\\d.])\\b('+sequence+')\\b(?![.]\\d)','g'),m=>{
  if(/^\d+$/.test(m[0]))return null;
  const n=parseSpanishConstructionNumber(m[0]);return n===null?null:String(n);
 });
 // «1 m 50 cm», «un metro cincuenta centímetros», «2 m 5 mm».
 change(/\b(\d+(?:\.\d+)?)\s*(?:metros?|m)\s+(\d+(?:\.\d+)?)\s*(centimetros?|cm|milimetros?|mm)\b/g,m=>String(Number((Number(m[1])+Number(m[2])/(m[3]==='mm'||m[3].startsWith('milimetro')?1000:100)).toFixed(9)))+' m');
 if(display){
  // La persona revisa siempre con coma y dos decimales como mínimo, sin perder mm.
  return t.replace(/\b(\d+)\.(\d+)\b/g,(_,a,b)=>a+','+b.replace(/0+$/,'').padEnd(2,'0')).trim();
 }
 return t.replace(/,/g,'.').replace(/\s+/g,' ').trim();
}
function normalizeConstructionSpeech(value){return rewriteConstructionNumbers(value)}
function formatMeasurementTranscript(value){return String(value??'').split(/\r?\n/).map(line=>rewriteConstructionNumbers(line,true)).join('\n').trim()}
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
// Calculadora de mediciones: parser acotado, sin eval. Mantiene la unidad física
// de cada término y la prioridad de las multiplicaciones sobre las sumas.
function parseMeasurementArithmetic(text,workType){
 const linear=['rodapie','rozas'].includes(workType);
 const arithmetic=/\+|\bmas\b|\(|\)|\b(?:abre|cierra) parentesis\b|\btodo por\b|\b(?:total|igual)\b|=/.test(text);
 if(!linear&&!arithmetic)return null;
 const invalid=message=>({length:0,width:0,height:0,quantity:0,unit:linear?'ml':'m²',calculationError:message});
 const explanation='No he podido interpretar toda la operación. Revisa las cifras y los operadores. Para multiplicar una suma completa, di «todo por» o usa paréntesis.';
 let source=text.replace(/\babre parentesis\b/g,'(').replace(/\bcierra parentesis\b/g,')').replace(/\b(?:de\s+)?(?:largo|longitud|ancho|anchura|alto|altura)\b/g,' ').trim();
 // El nombre puede llevar números («baño 2»). No se permite descartar una operación incompleta.
 const starts=[...source.matchAll(/\d+(?:\.\d+)?|\(/g)].map(m=>m.index);
 if(!starts.length)return invalid(explanation);
 const metric={mm:[.001,1],milimetro:[.001,1],milimetros:[.001,1],cm:[.01,1],centimetro:[.01,1],centimetros:[.01,1],m:[1,1],metro:[1,1],metros:[1,1],ml:[1,1],'metro lineal':[1,1],'metros lineales':[1,1],'m²':[1,2],m2:[1,2],'metro cuadrado':[1,2],'metros cuadrados':[1,2],'m³':[1,3],m3:[1,3],'metro cubico':[1,3],'metros cubicos':[1,3],vez:[1,0],veces:[1,0]};
 const measurement=/(\d+(?:\.\d+)?)(?:\s*(metros?\s+(?:cuadrados?|cubicos?|lineal(?:es)?)|milimetros?|centimetros?|metros?|m²|m³|m2|m3|ml|mm|cm|m|veces|vez)(?![a-z0-9]))?/y;
 const symbol=/(\+|\*|×|\(|\)|\bmas\b|\bpor\b|x)/y;
 const rounded=n=>Number(n.toFixed(9));
 // Solo se admite texto después de una expresión completa. «Total» e «igual»
 // cierran la cuenta; un nombre al final no pasa a ser otro factor.
 function validTail(raw){
  const hasClose=/\b(?:total|igual)\b|=/.test(raw);
  let name=raw.replace(/\b(?:total|igual(?:\s+a)?)\b|=/g,' ').replace(/[.,;:!?]+/g,' ').trim();
  if(!name)return hasClose||/^[\s.,;:!?]+$/.test(raw);
  // No ocultar operaciones incompletas, unidades desconocidas ni un resultado dictado aparte.
  if(/[+*×/()\-]/.test(name)||/\b(?:mas|menos|por|todo|x|dividid[a-z]*|multiplic[a-z]*|sumar|restar|parentesis|veces|metros?|milimetros?|centimetros?|ml|mm|cm|m2|m3|m²|m³|unidades?)\b/.test(name))return false;
  const known=/\b(?:electricidad|electrica|electrico|fontaneria|cableado|cables?|tuberias?|roz[a-z]*|rodapie|canaletas?|tabique|pared|muro|techo|suelo|ensolado|insolado|solado|soleria|pavimento|alicatado|zanja|pilar|bano|cocina|salon|habitacion|dormitorio|cuarto|comedor|pasillo|casa|vivienda|patio|terraza|garaje|trastero|entrada|fachada)\b/;
  if(!hasClose&&!known.test(name))return false;
  name=name.replace(/\b(bano|cocina|salon|habitacion|dormitorio|cuarto|tramo)\s+(?:numero\s+)?\d+\b/g,'$1');
  return /^[a-z\s]+$/.test(name)&&/[a-z]/.test(name);
 }
 function tokenise(input){
  let at=0;const tokens=[];
  while(at<input.length){
   if(/\s/.test(input[at])){at++;continue}
   measurement.lastIndex=at;let m=measurement.exec(input);
   if(m){const raw=Number(m[1]),unit=m[2]?.replace(/\s+/g,' '),spec=unit?metric[unit]:null;
    if(!(raw>0)||!Number.isFinite(raw)||unit&&!spec)throw Error(explanation);
    tokens.push({kind:'number',value:raw*(spec?.[0]??1),power:spec?spec[1]:null,plain:!spec});at=measurement.lastIndex;
   }else{symbol.lastIndex=at;m=symbol.exec(input);if(!m){
     if(['number',')'].includes(tokens.at(-1)?.kind)&&validTail(input.slice(at)))return {tokens,expression:input.slice(0,at).trim()};
     throw Error(explanation);
    }
    tokens.push({kind:['+','mas'].includes(m[1])?'+':['*','×','x','por'].includes(m[1])?'*':m[1]});at=symbol.lastIndex;}
   if(tokens.length>120)throw Error('La operación es demasiado larga. Divide la medición en tramos.');
  }
  return {tokens,expression:input.trim()};
 }
 function syntax(tokens){
  let i=0;
  function atom(){const t=tokens[i++];if(!t)throw Error(explanation);if(t.kind==='number')return t;
   if(t.kind==='('){const item=sum();if(tokens[i++]?.kind!==')')throw Error(explanation);return item}
   throw Error(explanation);}
  function product(){const list=[atom()];while(tokens[i]?.kind==='*'){i++;list.push(atom())}return list.length===1?list[0]:{kind:'product',list}}
  function sum(){const list=[product()];while(tokens[i]?.kind==='+'){i++;list.push(product())}return list.length===1?list[0]:{kind:'sum',list}}
  const result=sum();if(i!==tokens.length)throw Error(explanation);return result;
 }
 const expected=linear?1:['zanja','pilar'].includes(workType)?3:2;
 function evaluate(n){
  if(n.kind==='number')return {value:n.value,power:n.power??1,axes:(n.power===null||n.power===1)?[n.value]:n.power===0?[]:null,quantity:1};
  const items=n.list.map(evaluate);
  if(n.kind==='sum'){
   if(!items.every(x=>x.power===items[0].power))throw Error('No se pueden sumar metros lineales y metros cuadrados o cúbicos. Si quieres multiplicar la suma, di «todo por».');
   const power=items[0].power,value=rounded(items.reduce((x,y)=>x+y.value,0));
   return {value,power,axes:power===1?[value]:power===0?[]:null,quantity:1};
  }
  let power=items.reduce((x,y)=>x+y.power,0);
  // Los factores sin unidad adicionales son repeticiones. En rozas/rodapiés,
  // solo hay una dimensión de longitud; las demás cifras representan veces.
  for(let i=items.length-1;i>=0&&power>expected;i--){
   if(n.list[i].kind==='number'&&n.list[i].plain){items[i]={...items[i],power:0,axes:[]};power--;}
  }
  if(power>3||linear&&power!==1)throw Error('Revisa las unidades: una longitud se multiplica por un número de repeticiones, no por otra longitud.');
  const value=rounded(items.reduce((x,y)=>x*y.value,1));
  const axes=items.every(x=>x.axes!==null)?items.flatMap(x=>x.axes):null;
  const quantity=items.reduce((x,y)=>x*(y.power===0?y.value:y.quantity),1);
  return {value,power,axes,quantity};
 }
 let error=explanation;
 for(const start of starts){
  const prefix=source.slice(0,start);
  if(/[+*×()]|\b(?:mas|por|todo por)\b/.test(prefix))break;
  const priorNumbers=prefix.match(/\d+(?:\.\d+)?/g)||[];
  if(priorNumbers.length&&(priorNumbers.length!==1||!/(?:\b(?:bano|cocina|salon|habitacion|dormitorio|cuarto)\s*(?:numero\s*)?\d+\s*[.:]?\s*$|\b1\s+(?:tabique|muro|pared|suelo|rodapie|roza|zanja)\b)/.test(prefix)))break;
  let input=source.slice(start).replace(/[.!,;]+\s*$/,'').trim();
  if(input.length>2500)return invalid('La operación es demasiado larga. Divide la medición en tramos.');
  const whole=input.match(/^(.*?)\s+todo\s+por\s+(.+)$/);
  if(whole)input='('+whole[1]+') por '+whole[2];
  try{
   const parsed=tokenise(input),ast=syntax(parsed.tokens),r=evaluate(ast);
   if(!(r.value>0&&Number.isFinite(r.value))||r.power===0||linear&&r.power!==1)throw Error('Revisa las unidades y el resultado de la operación.');
   const unit=({1:'ml',2:'m²',3:'m³'})[r.power];
   if(!unit)throw Error(explanation);
   const calculation=parsed.expression.replace(/\bmas\b/g,'+').replace(/\bpor\b|[×*]|x/g,' × ').replace(/\s+/g,' ').replace(/\b(\d+)\.(\d+)\b/g,(_,a,b)=>a+','+b.replace(/0+$/,'').padEnd(2,'0'));
   const shape=r.axes&&r.axes.length===r.power?r.axes.map(rounded):null;
   if(r.power===1)return {length:r.value,width:0,height:0,quantity:1,unit,calculation};
   if(!shape)return {length:0,width:0,height:0,quantity:1,unit,directTotal:r.value,calculation};
   return {length:shape[0],width:shape[1],height:shape[2]||0,quantity:rounded(r.quantity),unit,calculation};
  }catch(e){error=e.message||explanation}
 }
 return invalid(error);
}

function parseMeasurementSpeech(value){
 const original=String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
 const text=normalizeConstructionSpeech(value).replace(/\b(bano|cocina|salon|habitacion|dormitorio|cuarto|terraza|patio|garaje|pasillo|trastero|comedor)\s+(?:numero\s+)?\d+(?![\d.])(?=\s+(?:ensolad[oa]|insolad[oa]|en solado|solado|soleria|pavimento|alicatado|enfoscado|electricidad|fontaneria|tabique|muro|pared|suelo|techo|yeso|pladur|rozas?|rodapie)\b)/g,'$1').replace(/\b(bano|cocina|salon|habitacion|dormitorio|cuarto|terraza|patio|garaje|pasillo|trastero|comedor)\s+numero\s+\d+\b/g,'$1');
 const workType=/\b(?:rozas?|rosas|canaletas?)\b/.test(original)?'rozas':/tabique|pared|muro|fabrica|pladur/.test(original)?'tabique':/suelo|solera|pavimento|(?:en|in)?solad[oa]|en solado|soleria/.test(original)?'suelo':/alicatado|alicatar|enfoscado|yeso|revestimiento/.test(original)?'alicatado':/zanja|excavacion/.test(original)?'zanja':/pilar|columna/.test(original)?'pilar':/rodapie|lineal/.test(original)?'rodapie':'generica';
 // Una cantidad explícita y única con unidad de superficie/volumen es válida sin inventar lados.
 const direct=text.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(m²|m2|metros? cuadrados?|m³|m3|metros? cubicos?)(?=\s|$)/i);
 if(direct&&(text.replace(/\bm[23]\b/g,'m').match(/\d+(?:\.\d+)?/g)||[]).length===1&&!/\b(?:por|mas|menos|x|largo|ancho|espesor)\b|[+×*]/.test(text)&&Number(direct[1])>0)return {name:'Medición dictada',workType,length:0,width:0,height:0,quantity:1,unit:/³|3|cubico/.test(direct[2])?'m³':'m²',directTotal:Number(direct[1]),brick:null,estimate:null};
 const installLength=/electric|cable|fontaner|tuberia|desague/.test(original)&&text.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:m|metros?)(?=\s|$)/i);
 if(installLength&&(text.match(/\d+(?:\.\d+)?/g)||[]).length===1&&!/\b(?:por|mas|menos|x|largo|ancho|espesor|cuadrados?|cubicos?)\b|[+×*]/.test(text)&&Number(installLength[1])>0)return {name:'Medición dictada',workType,length:Number(installLength[1]),width:0,height:0,quantity:1,unit:'ml',brick:null,estimate:null};
 const arithmetic=parseMeasurementArithmetic(text,workType);
 if(arithmetic)return {name:({rozas:'Rozas',rodapie:'Rodapié',tabique:'Muro / tabique',suelo:'Suelo',alicatado:'Alicatado',zanja:'Zanja',pilar:'Pilar'}[workType]||'Medición dictada'),workType,brick:null,estimate:null,...arithmetic};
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

globalThis.LQDDMeasurementParser=Object.freeze({parseSpanishConstructionNumber,normalizeConstructionSpeech,formatMeasurementTranscript,voiceDimension,estimateMasonryMaterials,parseMeasurementSpeech});
})();

