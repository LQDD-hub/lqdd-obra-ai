/* LQDD OBRA AI · Motor independiente de cálculo de materiales
 * Función pura: recibe dimensiones y opciones confirmadas; devuelve el descompuesto.
 */
(()=>{
 'use strict';
 function calculateMaterialBill(input={}){
  const n=key=>Number(input[key])||0;
  const area=n('area'),waste=n('waste'),system=String(input.system||''),format=String(input.format||'');
  if(!(area>0)||waste<0||waste>30)return null;
  if(['masonry','drywall','gypsum','render'].includes(system)&&input.mode==='floor')return null;
  const items=[];
  const add=(name,qty,unit)=>{
   if(qty>0)items.push({name,quantity:qty,materialUnit:unit,waste,calculated:unit==='ud'||unit==='saco'?Math.ceil(qty*(1+waste/100)):Math.ceil(qty*(1+waste/100)*100)/100});
  };
  if(system==='masonry'){
   const sizes={hueco4:[.24,.04,.115],hueco5:[.24,.05,.115],hueco7:[.24,.07,.115],hueco9:[.24,.09,.115],brick33:[.33,.07,.20],brick24:[.24,.07,.11],perforado9:[.24,.09,.11],block:[.39,.19,.19]};
   const z=sizes[format]||sizes.hueco7,j=.01,count=area/((z[0]+j)*(z[2]+j)),wet=Math.max(0,area*z[1]-count*z[0]*z[1]*z[2]),dry=wet*1.33,mix=String(input.mix||'1:4').split(':'),sandParts=Number(mix[1])||4,cementKg=dry*1440/(1+sandParts);
   add(format==='block'?'Bloque de hormigón':('Ladrillo '+({hueco4:'hueco sencillo 24x11,5x4',hueco5:'hueco sencillo 24x11,5x5',hueco7:'hueco sencillo 24x11,5x7',hueco9:'hueco doble 24x11,5x9',brick33:'hueco doble 33x20x7',brick24:'perforado 24x11x7',perforado9:'perforado 24x11x9'}[format]||'hueco sencillo')),count,'ud');
   add('Cemento (sacos de 25 kg)',cementKg/25,'saco');add('Arena de obra',dry*sandParts/(1+sandParts),'m³');
  }else if(system==='drywall'){
   const boardFormat=String(input.boardFormat||'board250'),boardArea=boardFormat==='board300'?3.6:3,spacing=Math.max(.3,Math.min(.8,n('stud')/100)),height=Math.max(1,n('wallHeight')),wallLength=n('wallLength')||area/height,sides=Math.max(1,Math.min(2,n('boardSides')||2)),faceArea=area*sides,profile=String(input.profile||'48');
   const boardName=boardFormat==='boardH'?'Placa yeso laminado hidrófuga 250x120 13mm':boardFormat==='boardF'?'Placa yeso laminado resistente al fuego 250x120 13mm':boardFormat==='board15'?'Placa yeso laminado 250x120 15mm':'Placa de yeso laminado';
   add(boardName,faceArea/boardArea,'ud');add('Montantes metálicos '+profile+' mm',((wallLength/spacing)+1)*height,'ml');add('Canales superior e inferior '+profile+' mm',wallLength*2,'ml');add('Tornillos para placas',faceArea*20,'ud');add('Cinta de juntas',faceArea*.8,'ml');add('Pasta de juntas',faceArea*.35,'kg');add('Aislamiento (si procede)',area,'m²');
  }else if(system==='gypsum'){
   const kg=area*(n('thicknessGypsum')||1)/100*100*n('gypsumRate');add('Yeso de enlucido',kg,'kg');add('Sacos de yeso 17 kg',kg/17,'saco');
  }else if(system==='render'){
   const kg=area*(n('thicknessRender')||1.5)/100*100*n('mortarRate');add('Mortero de enfoscado / revoco',kg,'kg');add('Sacos de mortero 25 kg',kg/25,'saco');
  }else if(system==='tile'){
   add('Baldosas / azulejos',area,'m²');add('Adhesivo cementoso',area*n('adhesiveRate'),'kg');add('Sacos de adhesivo 25 kg',area*n('adhesiveRate')/25,'saco');add('Mortero de rejuntado',area*.5,'kg');
  }else if(system==='concrete'){
   const m3=area*(n('thicknessConcrete')||10)/100;add('Hormigón preparado',m3,'m³');add('Cemento (estimación)',m3*300,'kg');add('Arena (estimación)',m3*.5,'m³');add('Grava (estimación)',m3*.8,'m³');
  }
  return items;
 }
 globalThis.LQDDMaterialsEngine=Object.freeze({calculateMaterialBill});
})();
