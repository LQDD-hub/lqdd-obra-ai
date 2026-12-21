/* LQDD OBRA AI · Interpretación controlada de órdenes de dibujo en español */
(()=>{'use strict';
const words={cero:'0',un:'1',uno:'1',una:'1',dos:'2',tres:'3',cuatro:'4',cinco:'5',seis:'6',siete:'7',ocho:'8',nueve:'9',diez:'10',once:'11',doce:'12',trece:'13',catorce:'14',quince:'15',dieciseis:'16',diecisiete:'17',dieciocho:'18',diecinueve:'19',veinte:'20',treinta:'30',cuarenta:'40',cincuenta:'50',sesenta:'60',setenta:'70',ochenta:'80',noventa:'90',cien:'100',ciento:'100',doscientos:'200',trescientos:'300'};
function normalize(input){
 let s=String(input||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,' ');
 s=s.replace(/\b(coma|con)\s+(cero|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g,(m,a,b)=>'.'+words[b]);
 s=s.replace(/\b(cero|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos)\b/g,m=>words[m]);
 return s.replace(/(\d+)\s+(?:coma|con)\s+(\d+)/g,'$1.$2').replace(/(\d),\s*(\d)/g,'$1.$2').replace(/\s+\./g,'.').replace(/\.\s+/g,'.').replace(/\bmetros?\b/g,'m').replace(/\bcentimetros?\b/g,'cm').replace(/\s+/g,' ').trim();
}
function value(n,u){const v=Number(n);return u==='cm'?v/100:v}
function parse(input){
 const text=normalize(input),commands=[];
 if(!text)return{commands:[],errors:['No se ha recibido ningún dictado.']};
 const rectangle=text.match(/\brectangulo\s+(?:de\s+)?(\d+(?:\.\d+)?)(?:\s*(m|cm)\b)?\s*(?:por|x)\s*(\d+(?:\.\d+)?)(?:\s*(m|cm)\b)?(?=\s|$|[.,;])/);
 if(rectangle){
  const w=value(rectangle[1],rectangle[2]||rectangle[4]),h=value(rectangle[3],rectangle[4]||rectangle[2]);
  if(w<=0||h<=0)return{commands:[],errors:['Las medidas del rectángulo deben ser mayores que cero.']};
  commands.push({type:'rectangle',width:w,height:h});
 }
 const parts=text.split(/[,;]|\.(?!\d)|\by luego\b|\bdespues\b/).map(x=>x.trim()).filter(Boolean);
 let turn=0,segments=0;
 for(const part of parts){
  if(/\b(gira|giramos|dobla)\s+(?:a la\s+)?derecha\b/.test(part)){turn-=90;continue}
  if(/\b(gira|giramos|dobla)\s+(?:a la\s+)?izquierda\b/.test(part)){turn+=90;continue}
  const opening=part.match(/\b(puerta|ventana)\s+(?:de\s+)?(\d+(?:\.\d+)?)(?:\s*(m|cm)\b)?(?=\s|$|[.,;])/);
  if(opening){
   const offset=part.match(/\b(?:a|desde)\s+(\d+(?:\.\d+)?)(?:\s*(m|cm)\b)?\s+(?:del|desde el)\s+inicio\b/);
   commands.push({type:'opening',kind:opening[1],width:value(opening[2],opening[3]),offset:offset?value(offset[1],offset[2]):null});
   continue;
  }
  const segment=part.match(/\b(tabique(?:\s+interior)?|muro(?:\s+exterior)?|pared)\s+(?:de\s+)?(\d+(?:\.\d+)?)(?:\s*(m|cm)\b)?(?=\s|$|[.,;])(?:.*?\b(?:a|con angulo)\s*(-?\d+(?:\.\d+)?)\s*(?:grados|°))?/);
  if(segment){
   const kind=segment[1].startsWith('tabique')?'partition':'wall';
   commands.push({type:'segment',kind,length:value(segment[2],segment[3]),angle:segment[4]===undefined?(turn===0?null:turn):Number(segment[4])+turn});
   segments++;turn=0;
  }
 }
 if(!commands.length)return{commands:[],errors:['No he reconocido las medidas. Prueba: “rectángulo de cinco por cuatro metros” o “muro exterior de cinco metros a cero grados”.']};
 return{commands,errors:[]};
}
window.LQDDPlanVoice={parse,normalize};
})();