/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';

function createMaterialCalculator(pending,context){
const {$,$$,INSTALL_PRODUCTS,accountKey,activeZone,aggregateShopping,cents,ceramicDimensions,chooseProject,copyWork,dataFor,deleteLinkedRecords,draftKey,entryZone,esc,fmt,getDraft,installationAllowed,installationFamilies,installationJob,installationJobFor,installationMeasurementUnit,installationProductForRecord,installationStateProducts,invalidSavedCeramic,labourCategory,materialGroupKey,materialGroups,materialNeedsReview,materialPurchaseUnit,wholePurchaseUnit,materialQuantityUnit,needsPlanReview,normalizeConstructionSpeech,num,openBudgetReview,openLabourFromMaterials,openSection,parseMeasurementSpeech,persistData,project,renderProjects,reviewNotice,saveDraft,shoppingTotals,supply,uid,validCeramicDimensions,zoneFor,zoneRecords}=context;
// OBRAMAT España, consulta 20-12-2026. Familia, largo, alto, espesor (cm), €/ud sin IVA, referencia.
// Las claves de texto conservan las estimaciones del catálogo anterior.
// Catálogo consultado 23/12/2026. Cobertura por caja y precio neto publicados por Obramat.
// Las piezas son estimaciones derivadas del formato nominal y la cobertura; la compra usa la cobertura de caja.
// [referencia, familia, modelo, ancho cm, largo cm, piezas estimadas, m²/caja, €/caja sin IVA, ficha, acabados etiquetados]
const tileCatalogRows=[
 ["25073723","blanca","Esencia blanco",30,60,8,1.44,13.03,"",[]],
 ["25106481","blanca","Natural mate blanco",30,60,9,1.62,15.4,"",["liso","mate"]],
 ["25082974","blanca","Altea decor gris",30,90,4,1.08,15.13,"",["decorativo"]],
 ["25105996","blanca","Aveiro decor beige",30,90,4,1.08,12.45,"",["piedra","decorativo"]],
 ["25073503","blanca","Calpe nazca sand mate",30,90,4,1.08,12.45,"",["cemento","mate"]],
 ["25106482","blanca","Floral frio b",30,90,5,1.35,15.56,"",["decorativo"]],
 ["25106539","blanca","Furio ceniza",30,90,5,1.35,14.45,"",[]],
 ["25073469","blanca","Place concept perla",30,90,4,1.08,14.24,"",[]],
 ["25073588","blanca","Provence brillo",30,90,5,1.35,13.33,"",["mármol","brillo"]],
 ["25105380","blanca","Santuario white",30,90,4,1.08,13.79,"",["piedra"]],
 ["25105540","blanca","Teide arena",30,90,5,1.35,14.45,"",["piedra"]],
 ["25073700","blanca","Thunder gris",30,90,4,1.08,15.13,"",["piedra"]],
 ["25073573","blanca","Valva decor nacar",30,90,4,1.08,7.85,"",["liso","decorativo"]],
 ["25073569","blanca","Valva nacar",30,90,4,1.08,12.45,"",["liso"]],
 ["25073622","blanca","Vinci marfil",30,90,5,1.35,15.56,"",["mármol"]],
 ["25073501","gres","Sandalo taupe",19,57,10,1.08,6.65,"",["madera"]],
 ["25073605","gres","Nazari teja",33.3,33.3,13,1.45,7.13,"",[]],
 ["25073646","gres","Direct grafito",45,45,7,1.42,9.33,"",["cemento"]],
 ["25109128","gres","Domus mix",45,45,7,1.42,14.02,"",["piedra"]],
 ["25073613","gres","Mistral crema",45,45,7,1.42,6.81,"",["mármol"]],
 ["25073630","gresExt","Cotto antideslizante",33.3,33.3,9,1,6.57,"",["antideslizante"]],
 ["25074928","gresExt","Rayasthan ocre",33.3,33.3,9,1,6.57,"",["piedra"]],
 ["25073659","porcel","Foresta crema",20,120,5,1.2,15.82,"",["madera"]],
 ["25139423","porcel","Fremont cedro",20,120,6,1.44,10.65,"",["madera"]],
 ["25073479","porcel","Evenwood miel",23,120,4,1.09,12.57,"",["madera"]],
 ["25122851","porcel","Lenzie haya",23,120,4,1.085,8.93,"",["madera"]],
 ["25073460","porcel","Limewood roble",23,120,4,1.12,10.13,"",["madera"]],
 ["25106952","porcel","Rello roble",23,120,4,1.118,9.72,"",["madera"]],
 ["25073458","porcel","Texu deck gris",23,120,4,1.12,10.33,"",["madera"]],
 ["25109127","porcel","Arena mate",45,45,7,1.42,9.33,"",["piedra","mate"]],
 ["25073534","porcel","Benasal perla",45,45,7,1.42,8.16,"",["cemento"]],
 ["25130591","porcel","Brighton",45,45,8,1.62,13.32,"",["hidráulico"]],
 ["25106956","porcel","Fussion beige",45,45,7,1.42,9.26,"",["cemento"]],
 ["1555344","porcel","Garvet gris",45,45,7,1.42,12.85,"",[]],
 ["25073448","porcel","Indira grey",59.5,59.5,3,1.06,9.6,"",["cemento"]],
 ["25073604","porcel","Jasper oxido",59.5,120,2,1.43,20.02,"",["cemento"]],
 ["25085299","porcel","Atria marfil brillo",60,60,4,1.46,11.6,"",["mármol","brillo"]],
 ["25106948","porcel","Evian beige",60,60,3,1.08,8.88,"",["cemento"]],
 ["25073697","porcel","Evian gris",60,60,4,1.44,11.25,"",["cemento"]],
 ["25073625","porcel","Musical",60,60,3,1.08,11.56,"",["hidráulico"]],
 ["25073682","porcel","Vinci marfil",60,60,3,1.08,7.32,"",["mármol"]],
 ["25073596","porcel","Bristol gold brillo",60,120,2,1.44,17.8,"",["mármol","brillo"]],
 ["25105541","porcel","Corbera sand",60,120,2,1.44,20.17,"",["piedra"]],
 ["25137518","porcel","Corbera white",60,120,2,1.44,11.84,"",["piedra"]],
 ["25106951","porcel","Dayson soft pearl",60,120,2,1.428,14.83,"",["piedra"]],
 ["25105998","porcel","Galaxy grey",60,120,2,1.44,22.55,"",["piedra"]],
 ["25106543","porcel","Horizon marfil",60,120,2,1.44,17.67,"",["mármol"]],
 ["25073541","porcel","Lake gold brillo",60,120,2,1.44,17.79,"",["brillo"]],
 ["25085879","porcel","Paiva bone mate",60,120,2,1.43,15.31,"",["mármol","mate"]],
 ["25073662","porcel","Salamanca",60,120,2,1.44,13.22,"",["mármol"]],
 ["25125058","porcel","Urban natural",60,120,2,1.44,14.88,"",["cemento"]],
 ["25074936","porcel","Valdivia blue brillo",60,120,2,1.44,22.72,"",["mármol","brillo"]],
 ["25106542","porcel","Dakar arena",90,90,2,1.62,16.07,"",[]],
 ["25070783","porcel","Domus beige",90,90,2,1.62,13.32,"",[]],
 ["25143327","porcel","Halo ivory mate",100,100,2,1.98,19.55,"",["mate"]],
 ["25143329","porcel","Halo white mate",120,120,1,1.44,27.31,"",["piedra","mate"]],
 ["25073442","porcelExt","Terracina gris",32.5,32.5,13,1.37,10.13,"",[]],
 ["25073654","porcelExt","Burguillos miel antideslizante",33.3,33.3,14,1.55,8.9,"",["antideslizante"]],
 ["25085749","porcelExt","Gredos gris antideslizante",33.3,33.3,14,1.55,10.18,"",["antideslizante"]],
 ["25131540","porcelExt","Alhambra",45,45,8,1.62,15.99,"",["piedra"]],
 ["25073693","porcelExt","Salor natural",45,45,7,1.42,14.02,"",["piedra"]],
 ["25110784","porcelExt","Vilanova",45,45,7,1.42,12.36,"",[]],
 ["25073474","porcelExt","Vilanova cotto",45,45,7,1.42,11.68,"",["piedra"]],
 ["25073591","porcelExt","Amstel antracita",59.5,120,2,1.43,17.36,"",["piedra"]],
 ["25073583","porcelExt","Amstel cemento",59.5,120,2,1.43,18.85,"",["piedra"]],
 ["25106957","porcelExt","Austin ivory",60,60,2,0.708,9.92,"",["piedra"]],
 ["25107773","porcelExt","Croma greige",60,60,3,1.08,11.56,"",["piedra"]],
 ["25105519","porcelExt","Stone taupe",60.5,60.5,4,1.46,15.63,"",["piedra"]],
 ["25074935","roja","Metrotile negro",10,20,50,1,8.22,"",[]],
 ["25073587","roja","Blanco brillo",20,20,35,1.4,6.6,"",["liso","brillo"]],
 ["25082294","roja","Blanco mate",20,20,35,1.4,6.77,"",["liso","mate"]],
 ["25073419","roja","Blanco brillo",25,40,16,1.6,8.13,"",["liso","brillo"]],
 ["25073623","roja","Alange beige",25,50,12,1.5,9.86,"",["cemento"]],
 ["25073579","roja","Cional ivory",25,50,12,1.5,9.86,"",["mármol"]],
 ["25073423","roja","Cala grey decor",30,60,7,1.26,11.4,"",["piedra","decorativo"]],
 ["25073585","roja","Margot decor pearl",30,60,9,1.62,8.26,"",["decorativo"]],
 ["25073597","roja","Mita arena",30,60,7,1.26,10.36,"",["cemento"]],
 ["25073615","roja","Mita blanco",30,60,7,1.26,10.36,"",["cemento"]],
 ["25106541","roja","Milton siena",31.6,60,8,1.52,16.26,"",[]],
 ["25073658","roja","Saly bone",31.6,60,8,1.52,13.22,"",[]],
 ["25073664","roja","Saly ocean",31.6,60,8,1.52,12.5,"",[]],
 ["25074929","roja","Saly silver",31.6,60,8,1.52,16.26,"",[]],
 ["25073584","roja","Vanity green",31.6,60,8,1.52,15.01,"",[]]
];
const checkedPrices={
 ...Object.fromEntries(tileCatalogRows.map(([id,,,,,,,price,slug])=>[id,[price,'','23/12/2026']])),
 "10482612": [1.74,"","23/12/2026"],
 "10482626": [2.02,"","23/12/2026"],
 "10482654": [1.90,"","23/12/2026"],
 "10922814": [22.27,"","23/12/2026"],
 "10922821": [23.14,"","23/12/2026"],
 "25100809": [17.36,"","23/12/2026"],
 "25098271": [20.08,"","23/12/2026"],
 "25046668": [38.56,"","23/12/2026"],
 "25046669": [44.63,"","23/12/2026"],
 "10043054": [
  6.36,
  ""
 ],
 "10188234": [
  1.32,
  ""
 ],
 "10288320": [
  0.29,
  ""
 ],
 "10288334": [
  0.33,
  ""
 ],
 "10288355": [
  0.48,
  ""
 ],
 "10300570": [
  10.41,
  ""
 ],
 "10327191": [
  0.27,
  ""
 ],
 "10360252": [
  0.52,
  ""
 ],
 "10360266": [
  0.41,
  ""
 ],
 "10399991": [
  0.86,
  ""
 ],
 "10421040": [
  0.25,
  ""
 ],
 "10421124": [
  0.14,
  ""
 ],
 "10421131": [
  0.16,
  ""
 ],
 "10421145": [
  0.16,
  ""
 ],
 "10421152": [
  0.21,
  ""
 ],
 "10421180": [
  0.18,
  ""
 ],
 "10455564": [
  0.16,
  ""
 ],
 "10455585": [
  0.16,
  ""
 ],
 "10497172": [
  0.28,
  ""
 ],
 "10497186": [
  0.26,
  ""
 ],
 "10521560": [
  1.06,
  ""
 ],
 "10556826": [
  1.4,
  ""
 ],
 "10568033": [
  0.14,
  ""
 ],
 "10568285": [
  0.67,
  ""
 ],
 "10568292": [
  0.64,
  ""
 ],
 "10658732": [
  6.97,
  ""
 ],
 "10678003": [
  3.14,
  ""
 ],
 "10732225": [
  0.21,
  ""
 ],
 "10734451": [
  1.6,
  ""
 ],
 "10741423": [
  0.15,
  ""
 ],
 "10741451": [
  0.22,
  ""
 ],
 "10743334": [
  0.72,
  ""
 ],
 "10756312": [
  0.87,
  ""
 ],
 "10756333": [
  0.74,
  ""
 ],
 "10756865": [
  0.99,
  ""
 ],
 "10756872": [
  0.99,
  ""
 ],
 "10756893": [
  1.63,
  ""
 ],
 "10757110": [
  0.63,
  ""
 ],
 "10757124": [
  0.87,
  ""
 ],
 "10797171": [
  0.36,
  ""
 ],
 "10797185": [
  0.47,
  ""
 ],
 "10806012": [
  0.37,
  ""
 ],
 "10808700": [
  0.57,
  ""
 ],
 "10808952": [
  0.59,
  ""
 ],
 "10821986": [
  0.21,
  ""
 ],
 "10845940": [
  0.68,
  ""
 ],
 "10845954": [
  0.7,
  ""
 ],
 "10850525": [
  0.18,
  ""
 ],
 "10906875": [
  2.22,
  ""
 ],
 "10921302": [
  0.5,
  ""
 ],
 "10938466": [
  0.64,
  ""
 ],
 "10946971": [
  0.62,
  ""
 ],
 "10946985": [
  0.8,
  ""
 ],
 "10946992": [
  1.01,
  ""
 ],
 "10975314": [
  1.41,
  ""
 ],
 "10977050": [
  25.58,
  ""
 ],
 "25021363": [
  0.17,
  ""
 ],
 "25022572": [
  0.21,
  ""
 ],
 "25026881": [
  1.07,
  ""
 ],
 "25029331": [
  1.4,
  ""
 ],
 "25030325": [
  0.4,
  ""
 ],
 "25030326": [
  0.31,
  ""
 ],
 "25030327": [
  0.55,
  ""
 ],
 "25030329": [
  0.61,
  ""
 ],
 "25030334": [
  0.23,
  ""
 ],
 "25030346": [
  0.45,
  ""
 ],
 "25031587": [
  0.57,
  ""
 ],
 "25034071": [
  1.48,
  ""
 ],
 "25035130": [
  1.16,
  ""
 ],
 "25041177": [
  0.63,
  ""
 ],
 "25041348": [
  0.12,
  ""
 ],
 "25045892": [
  17.07,
  ""
 ],
 "25045893": [
  1.96,
  ""
 ],
 "25053167": [
  0.53,
  ""
 ],
 "25053429": [
  0.58,
  ""
 ],
 "25059532": [
  1.28,
  ""
 ],
 "25059541": [
  1.45,
  ""
 ],
 "25066690": [
  0.42,
  ""
 ],
 "25077468": [
  0.57,
  ""
 ],
 "25077481": [
  0.52,
  ""
 ],
 "25082456": [
  0.47,
  ""
 ],
 "25083346": [
  0.45,
  ""
 ],
 "25084152": [
  1.45,
  ""
 ],
 "25086941": [
  0.45,
  ""
 ],
 "25095353": [
  0.57,
  ""
 ],
 "25115496": [
  1.6,
  ""
 ],
 "25115497": [
  0.17,
  ""
 ],
 "25133577": [
  0.24,
  ""
 ]
}
;
const masonryFormats = [
 ["Hueco sencillo",24,11.5,4,0.16,10455564],
 ["Hueco sencillo",24,11.5,5,0.17,"hueco5"],
 ["Hueco sencillo",24,11.5,7,0.21,"hueco7"],
 ["Hueco sencillo",24,11.5,6,0.16,10455585],
 ["Hueco sencillo",23,10,3.5,0.14,10421124],
 ["Hueco sencillo",23,10,5,0.16,10421131],
 ["Hueco sencillo",33,20,4,0.31,25030326],
 ["Hueco sencillo",40,20,4,0.37,10806012],
 ["Hueco sencillo",24,12,2,0.23,25030334],
 ["Hueco sencillo",24,12,3,0.27,10327191],
 ["Hueco sencillo",33,16.5,4,0.26,10497186],
 ["Hueco sencillo",33,16,4,0.29,10288320],
 ["Hueco doble",24,11.5,7,0.14,10568033],
 ["Hueco doble",24,11.5,8,0.15,10741423],
 ["Hueco doble",24,11,9,0.24,25133577],
 ["Hueco doble",23,10,7,0.16,10421145],
 ["Hueco doble",23,10,9,0.21,10421152],
 ["Hueco doble",40,20,7,0.53,25053167],
 ["Hueco doble",33,16,7,0.33,10288334],
 ["Hueco doble",33,20,7,0.4,25030325],
 ["Hueco doble",33,20,9,0.45,25030346],
 ["Hueco doble",24,11,8,0.21,25022572],
 ["Hueco triple",33,16,11,0.48,10288355],
 ["Hueco triple",33,20,11,0.55,25030327],
 ["Supermahón",50,20,4,0.41,10360266],
 ["Supermahón",50,20,7,0.52,10360252],
 ["Perforado",24,11,7,0.17,25021363],
 ["Perforado",23,10,10,0.25,10421040],
 ["Perforado",24,11.5,10,0.22,10741451],
 ["Perforado",24,10,11,0.21,10732225],
 ["Perforado",24,11.5,7,0.17,25115497],
 ["Perforado",30,19,11,0.47,25082456],
 ["Macizo perforado",24,10,12,0.28,10497172],
 ["Macizo perforado",23,9,10,0.18,10421180],
 ["Tosco",24,10,11,0.18,10850525],
 ["Tosco",24,7,11,0.12,25041348],
 ["Gero",27.5,9,12.5,0.21,10821986],
 ["Macizo",22.5,4,11,0.5,10921302],
 ["Rústico",22.5,4,10,0.45,25086941],
 ["Cara vista",24,5,11.5,0.45,25083346],
 ["Cara vista",28,5,13.5,0.57,25031587],
 ["Cara vista",24,5,12,0.72,10743334],
 ["Cara vista",24,4.8,11.4,0.36,10797171],
 ["Klinker",24,5,11.5,0.42,25066690],
 ["Klinker",23.6,5,11.4,0.47,10797185],
 ["Termoarcilla",30,19,14,0.62,10946971],
 ["Termoarcilla",30,19,19,0.8,10946985],
 ["Termoarcilla",30,19,24,1.01,10946992],
 ["Bloque gris",39,19,9,0.57,25095353],
 ["Bloque gris",39,19,14,0.64,10568292],
 ["Bloque gris",39,19,19,0.67,10568285],
 ["Bloque gris",39,19,29,1.60,"block30"],
 ["Bloque gris",40,20,10,0.64,10938466],
 ["Bloque gris",40,20,15,0.68,10845940],
 ["Bloque gris",40,20,20,0.7,10845954],
 ["Bloque gris",50,20,10,0.47,25022263],
 ["Bloque gris",50,20,12,0.63,25041177],
 ["Bloque gris",50,20,15,0.58,25053429],
 ["Bloque gris",50,20,20,1.4,10556826],
 ["Bloque gris",50,25,9,0.53,10625790],
 ["Bloque liso blanco",39,19,15,0.74,10756333],
 ["Bloque liso blanco",39,19,19,0.87,10756312],
 ["Bloque split blanco",39,19,19,1.28,25059532],
 ["Bloque split crema",39,19,19,1.45,25059541],
 ["Bloque split albero",39,19,19,1.45,25084152],
 ["Bloque hidrófugo",39,19,19,1.06,10521560],
 ["Bloque hidrófugo",40,20,15,1.07,25026881],
 ["Bloque ligero",39,19,19,0.52,25077481],
 ["Bloque tapado",39,19,19,0.57,25077468],
 ["Bloque ciego",40,20,20,0.59,10808952],
 ["Bloque semitapado",40,20,20,0.57,10808700],
 ["Hormigón celular",62.5,25,7,1.96,25045893],
 ["Refractario",22,3,11,0.63,10757110],
 ["Refractario",22,4,11,0.61,25030329],
 ["Refractario",22,5,11,0.87,10757124],
 ["Gran formato",70.5,51.5,7,2.22,10906875],
 ["Acústico",40,20,11.5,1.16,25035130],
 ["Rasillón",100,25,3.5,1.32,10188234],
 ["Rasillón",100,25,4,1.48,25034071],
 ["Rasillón",100,30,4,1.63,10756893],
 ["Rasillón",80,25,3,0.99,10756865],
 ["Rasillón",80,25,4,0.99,10756872],
 ["Rasillón",70,30,4,1.6,25115496],
 ["Hueco doble",24,11.5,9,0.29,"hueco9"],
 ["Perforado",24,9,11,0.38,"perforado9"],
];
const masonryProducts = {
 cement:['Cemento gris 32,5 N · 25 kg',3.14,10678003],
 small:['Arena de fábrica 0–2 mm · 25 kg',.86,10399991],
 big:['Arena fina 0–2 mm · 1.000 kg',25.58,10977050],
 bulk:['Arena a granel (estimación propia)',34,null],
 m5:['Mortero seco M5 · 25 kg',1.60,10734451,1.75,25],
 m75:['Mortero seco M7,5 · 25 kg',1.40,25029331,1.8,25],
 thin:['Mortero cola para hormigón celular · 25 kg',17.07,25045892,1.4,25],
 fire:['Mortero refractario · 25 kg',10.41,10300570,1.75,25],
 glue:['Pegamento de escayola · 18 kg',6.97,10658732,1,18]
};
const masonrySize=dims=>dims.map(x=>String(x).replace('.',',')).join('×')+' cm';
const masonryLabel=([family,l,h,t])=>family+' '+masonrySize([l,h,t]);
function purchaseQuantity(q,waste,unit){
 const factor=wholePurchaseUnit(unit)?1:100;
 return q>0?Math.max(1,Math.ceil(q*(1+waste/100)*factor-1e-9))/factor:0;
}
function nearestMaterialPrice(s,l,h,t){
 const distance=r=>Math.abs(Math.log(r[1]/l))+Math.abs(Math.log(r[2]/h))+Math.abs(Math.log(r[3]/t));
 return masonryFormats.filter(r=>block(r)===(s.job==='block')&&r[4]>0).sort((a,b)=>distance(a)-distance(b))[0]?.[4]??null;
}
function masonryBill(s,area,waste){
 const val=k=>s[k];
 const code=val('Format'),custom=code==='custom',row=masonryFormats.find(r=>String(r[5])===code);
 if(!row&&!custom)return null;
 const n=k=>val(k)===''?NaN:number(val(k));
 let [l,h,t]=custom?['PieceL','PieceH','PieceT'].map(n):row.slice(1,4);
 if(!(l>=1&&l<=500&&h>=1&&h<=300&&t>=1&&t<=150))return null;
 const product=custom?(val('PieceName')?.trim()||'Pieza a medida')+' '+masonrySize([l,h,t]):masonryLabel(row);
 if(val('Bond')==='rotate')[h,t]=[t,h];
 if(val('Bond')==='header')[l,t]=[t,l];
 const jh=n('JointH')/10,jv=n('JointV')/10,nominal=val('Module')==='nominal';
 if(!(jh>=0&&jv>=0&&jh<=5&&jv<=5))return null;
 const width=l+(nominal?0:jv),height=h+(nominal?0:jh);
 if(width<=jv||height<=jh)return null;
 const rate=10000/(width*height),specified=val('Binder')==='mix'&&val('Litres')!=='';
 const litres=specified?area*n('Litres'):area*rate*(width*jh+(height-jh)*jv)*t/1000;
 if(!Number.isFinite(litres)||litres<0)return null;
 const items=[];
 function add([name,referencePrice,ref],qty,materialUnit){
  if(qty>0)items.push({name,referencePrice,ref,quantity:qty,materialUnit,waste,calculated:purchaseQuantity(qty,waste,materialUnit)});
 }
 add([product,row?.[4]??nearestMaterialPrice(s,l,h,t),typeof row?.[5]==='number'?row[5]:null],area*rate,'ud');
 const type=val('Binder');
 items[0].basis=masonrySize([l,h,t])+' · '+fmt(rate)+' ud/m² antes de merma'+(custom?' · Precio inicial estimado por formato comparable.':'');
 if(type==='none')return items;
 const override=val('Override')!=='';
 if(type==='mix'){
  const parts=Number(val('Mix').split(':')[1]),sand=val('Sand'),density=n('SandDensity');
  if(![3,4,5,6].includes(parts)||!['small','big','bulk'].includes(sand)||sand!=='bulk'&&!(density>=500&&density<=2500))return null;
  const cementVolume=litres/1000*1.33/(1+parts),sandVolume=cementVolume*parts;
  add(masonryProducts.cement,cementVolume*1440/25,'saco');
  add(masonryProducts[sand],sand==='bulk'?sandVolume:sandVolume*density/(sand==='big'?1000:25),sand==='bulk'?'m³':sand==='big'?'saca':'saco');
  items[0].basis+=' · Mezcla 1:'+parts+' (factor seco 1,33 y cemento 1.440 kg/m³)';
 }else{
  const pack=masonryProducts[type],kg=override?n('Override')*area:litres*n('BinderRate');
  if(!pack||!(kg>=0&&Number.isFinite(kg))||!override&&!(n('BinderRate')>=.1&&n('BinderRate')<=5))return null;
  add(pack,kg/pack[4],'saco');
  if(override){items[0].basis+=' · '+fmt(n('Override'))+' kg/m² de preparado';return items}
 }
 items[0].basis+=' · '+fmt(litres)+(specified?' l según ficha':' l de juntas completas')+' antes de merma';
 return items;
}
// Opciones genéricas de compra de mezclas, áridos y yesos. Los consumos son previsiones editables.
const wetJobs=['render','gypsum','concrete'];
const wetJob=s=>wetJobs.includes(s.job);
const aggregateFormats=[['small','Sacos de 25 kg'],['big','Sacas de 1.000 kg'],['bulk','A granel (m³)']];
const sandGrades={fine:'Arena fina 0–2 mm',coarse:'Arena 0–4 mm',legacy:'Arena (sin granulometría indicada)'};
const gravelGrades={small:'Grava 6–12 mm',medium:'Grava 12–20 mm',legacy:'Grava (sin granulometría indicada)'};
const mixedGrades={small:'Mezcla de arena y grava 0/4 + 6/12 mm',medium:'Mezcla de áridos 0–20 mm'};
const aggregatePrices={fine:[1.2,25.58,34],coarse:[1.1,29,34],small:[.95,29,25],medium:[1.1,31,28],mixedSmall:[.95,30,30],mixedMedium:[1.05,32,32]};
// Envases comerciales y densidad aparente: transformar m³ sueltos en kg solo si se compra por peso.
function aggregateBill(push,volume,kind,grade,format,density){
 const grades=kind==='sand'?sandGrades:kind==='gravel'?gravelGrades:mixedGrades;
 if(!Object.hasOwn(grades,grade)||!aggregateFormats.some(([k])=>k===format))throw new RangeError('aggregateFormat');
 const prices=aggregatePrices[kind==='mixed'?(grade==='small'?'mixedSmall':'mixedMedium'):grade==='legacy'?(kind==='sand'?'coarse':'small'):grade];
 const name=grades[grade];
 if(format==='bulk'){
  const legacy=grade==='legacy'&&(kind==='sand'?'Arena a granel (estimación propia)':'Grava a granel');
  push(legacy||name+' · granel',volume,'m³',prices[2]);
 }else{
  const size=format==='big'?1000:25;
  push(name+' · '+(format==='big'?'1.000':size)+' kg',volume*density/size,format==='big'?'saca':'saco',prices[format==='big'?1:0]);
 }
}
const renderProducts={standard:{name:'Mortero de enfoscado',price:4.8,depth:1.5,rate:18},hydro:{name:'Mortero de revoco hidrófugo',price:3.3,depth:1.5,rate:17},fine:{name:'Mortero de revoco fino',price:3.5,depth:.5,rate:17},lime:{name:'Mortero de cal preparado',price:8.5,depth:1.5,rate:16}};
const gypsumProducts={normal:{name:'Yeso normal / rápido',price:1.41,size:17,depth:1,rate:8.5},retarded:{name:'Yeso retardado / controlado',price:1.8,size:17,depth:1,rate:8.5},fine:{name:'Yeso fino de enlucido',price:2.26,size:17,depth:.2,rate:10},light:{name:'Yeso manual aligerado',price:3.5,size:17,depth:1,rate:8.5},projected:{name:'Yeso de proyección',price:4.5,size:25,depth:1,rate:9}};
const cementTypes={grey: ['Cemento gris 32,5 N',3.14],grey42:['Cemento gris 42,5',4.2],white:['Cemento blanco 42,5',6.9]};
function packedProduct(push,product,kg,size,ref=null){
 const normalSize=product.size||25;
 push(product.name+' · '+fmt(size)+' kg',kg/size,'saco',Number((product.price*size/normalSize).toFixed(2)),ref);
}
function cementBill(push,kg,type,size){
 if(!Object.hasOwn(cementTypes,type))throw new RangeError('cementType');
 const [name,price]=cementTypes[type];
 if(type==='grey'&&size===25)push(masonryProducts.cement[0],kg/25,'saco',masonryProducts.cement[1],masonryProducts.cement[2]);
 else packedProduct(push,{name,price},kg,size);
}
const jobs={brick:'Ladrillos',block:'Bloques',drywall:'Yeso laminado · tabique',ceiling:'Yeso laminado · techo',tileWall:'Alicatado',tileFloor:'Solería',render:'Enfoscado',gypsum:'Yeso',concrete:'Hormigón',electricity:'Electricidad',plumbing:'Fontanería',bathroom:'Mobiliario de baño',miscellaneous:'Muebles, espejos y complementos'};
const boards={
 normal:['Estándar 250×120×1,3',2.5,6.36],long:['Estándar 300×120×1,3',3,9.24],
 thick:['Estándar 250×120×1,5',2.5,17.17],wet:['Hidrófuga 250×120×1,3',2.5,13.63],
 short:['Hidrófuga 200×120×1,3',2,10.77],fire:['Resistente al fuego 250×120×1,3',2.5,18]
};
// Precio por paquete sin IVA. El rendimiento procede del contenido indicado por el proveedor.
const insulationPacks={
 ceiling:{name:'Lana mineral de vidrio · 50 mm · paquete 16,20 m²',area:16.2,ref:25098271},
 wall48:{name:'Lana mineral de roca · 40 mm · paquete 12,96 m²',area:12.96,ref:25046668},
 wall70:{name:'Lana mineral de roca · 60 mm · paquete 9,72 m²',area:9.72,ref:25046669}
};
function addInsulation(items,push,area,pack){
 push(pack.name,area/pack.area,'ud',checkedPrices[pack.ref][0],pack.ref);
 const row=items.at(-1);
 row.insulationPackArea=pack.area;
 row.insulationArea=area;
}
const glues={C1:2.19,C2:11,C2TE:11,C2TES1:6.98,C2TES2:18};
const block=r=>r[0].startsWith('Bloque')||r[0]==='Hormigón celular';
const family=r=>r[0]==='Bloque gris'?'Gris '+r[1]+' cm':r[0];
function pieceTitle(r){
 const [kind,l,h,t]=r;
 if(kind==='Bloque gris')return 'Bloque del '+(l===39?t+1:t)+' · '+masonrySize([l,h,t]);
 return masonryLabel(r);
}
const isMason=s=>['brick','block'].includes(s.job);
const floor=s=>['tileFloor','concrete','ceiling'].includes(s.job);
const tiles=s=>s.job==='tileFloor'||s.job==='tileWall';
// Las referencias cerámicas se venden por caja; el coste se calcula con su precio por caja, no con el precio por m².
const tileFamilies={blanca:'Azulejo · pasta blanca',roja:'Azulejo · pasta roja',gres:'Gres cerámico interior',gresExt:'Gres exterior espesorado',porcel:'Porcelánico interior',porcelExt:'Porcelánico exterior'};
const tileColors={grey:'gris',gray:'gris',white:'blanco',black:'negro',ivory:'marfil',bone:'hueso',pearl:'perla',silver:'plata',green:'verde',ocean:'azul',taupe:'topo',greige:'gris beige',beige:'beige',gris:'gris',blanco:'blanco',negro:'negro',arena:'arena',crema:'crema',grafito:'grafito',teja:'teja',ocre:'ocre',marfil:'marfil',perla:'perla',roble:'roble',cedro:'cedro',haya:'haya',miel:'miel',nacar:'nácar',siena:'siena',antracita:'antracita',marron:'marrón',natural:'natural',mix:'multicolor',cemento:'cemento'};
function genericTileName(family,model,w,h,tags){
 const color=model.toLowerCase().split(/\s+/).map(v=>tileColors[v]).filter(Boolean);
 const attributes=[...new Set([...color,...tags])];
 return tileFamilies[family]+(attributes.length?' · '+attributes.join(' · '):'')+' · '+String(w).replace('.',',')+'×'+String(h).replace('.',',')+' cm';
}
const tileCatalog=Object.fromEntries(tileCatalogRows.map(([id,family,model,w,h,pack,coverage,price,,tags])=>[id,{
 job:['blanca','roja'].includes(family)?'tileWall':'tileFloor',family,alias:model,tags,
 name:genericTileName(family,model,w,h,tags),w,h,pack,coverage,price
}]));
function genericMaterialName(value){
 let name=String(value||'');
 for(const p of Object.values(tileCatalog)){
  const old=p.alias+' · '+String(p.w).replace('.',',')+'×'+String(p.h).replace('.',',')+' cm';
  if(name.includes(old))name=name.replace(old,p.name);
 }
 return name.replace('Evian gris porcelánico · 60×60 cm',tileCatalog['25073697'].name)
 .replace(/Ultracoustic NEO P|Sonorock Eco/g,'').replace(/Placa Pladur N/g,'Placa de yeso laminado estándar').replace(/  +/g,' ');
}
const tileAvailableFor=(s,p)=>!!p&&(s.job==='tileWall'||p.job===s.job);
const tileProduct=s=>tileAvailableFor(s,tileCatalog[s.tileProduct])?tileCatalog[s.tileProduct]:null;
const tileFormats=[...new Set(['10x10','10x20','10x30','15x15','15x60','20x20','20x30','20x40','20x60','20x120','25x40','25x50','25x75','30x30','30x60','30x90','31.6x60','33.3x33.3','40x40','45x45','50x50','60x60','60x120','75x75','80x80','90x90','100x100','120x120',...tileCatalogRows.map(r=>r[3]+'x'+r[4])])].sort((a,b)=>{const [w,h]=a.split('x').map(Number),[u,v]=b.split('x').map(Number);return w-u||h-v}).concat('custom');
const tileFormat=p=>p.w+'x'+p.h;
const formatLabel=v=>v.replace('x',' × ').replace(/\./g,',');
const tileSearchText=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/,/g,'.').replace(/[×*]/g,'x').replace(/(\d)\s*x\s*(?=\d)/g,'$1x').trim();
const availableTiles=s=>Object.entries(tileCatalog).filter(([,p])=>tileAvailableFor(s,p));
function matchingTiles(s){
 const terms=tileSearchText(s.tileQuery).split(/\s+/).filter(Boolean);
 return availableTiles(s).filter(([id,p])=>(!s.tileFamilyFilter||s.tileFamilyFilter===p.family)&&(!s.tileFormatFilter||s.tileFormatFilter===tileFormat(p))&&(!s.tileFinishFilter||p.tags.includes(s.tileFinishFilter))&&terms.every(t=>tileSearchText([p.name,tileFamilies[p.family],tileFormat(p),p.tags.join(' ')].join(' ')).includes(t)))
  .sort((a,b)=>tileFamilies[a[1].family].localeCompare(tileFamilies[b[1].family],'es')||a[1].w-b[1].w||a[1].h-b[1].h||a[1].name.localeCompare(b[1].name,'es'));
}
function tileChoiceOptions(s){
 const found=matchingTiles(s);
 const selected=tileProduct(s);
 // Keep the current material selectable even when browsing another family.
 const list=selected&&!found.some(([id])=>id===s.tileProduct)?[[s.tileProduct,selected],...found]:found;
 return [['manual','Estimación por m² · envase opcional'],...list.map(([id,p])=>[id,p.name+' · caja '+fmt(p.coverage,4)+' m² · '+euros(p.price/p.coverage)+'/m²'])];
}
// Los selectores principales son los datos del cálculo; el catálogo solo ofrece envases compatibles.
const tileFormState=s=>({...s,tileFamilyFilter:s.tileManualFamily||'',tileFormatFilter:s.texture||''});
const newCeramicCalculation=job=>({...initial(),job,texture:'',tw:'',th:'',tileDimensionUnit:'cm'});
function syncTileSelection(s){
 if(!tiles(s))return;
 const selected=tileProduct(s);
 if(selected){s.tileManualFamily=selected.family;s.texture=tileFormat(selected);}
 if(s.tileManualFamily&&!availableTiles(s).some(([,p])=>p.family===s.tileManualFamily))s.tileManualFamily='';
}
const tileMetreSuggestion=s=>s.tileDimensionUnit!=='m'&&!validCeramicDimensions(s)&&validCeramicDimensions({...s,tileDimensionUnit:'m'});
function customTileHint(s){
 if(!validCeramicDimensions(s))return 'Revisa la unidad: cada lado debe medir entre 2 y 500 cm. Para mosaico, indica el formato de la malla.';
 const [w,h]=ceramicDimensions(s);
 return 'Formato real: '+fmt(w,4)+' × '+fmt(h,4)+' cm · '+fmt(w*h/10000,6)+' m² por pieza.';
}
function changeTileDimensionUnit(s,unit){
 if(!['m','cm'].includes(unit)||unit===s.tileDimensionUnit)return;
 const [w,h]=ceramicDimensions(s),factor=unit==='m'?100:1;
 for(const [k,v] of [['tw',w],['th',h]])if(Number.isFinite(v))s[k]=String(Number((v/factor).toFixed(8))).replace('.',',');
 s.tileDimensionUnit=unit;
}
const tileCountText=s=>matchingTiles(s).length+' de '+availableTiles(s).length+' opciones'+(tileProduct(s)&&!matchingTiles(s).some(([id])=>id===s.tileProduct)?' · se conserva tu selección':'');
const tilePlacement=[['none','Ya tengo separadores / sin compra'],['cross2','Crucetas 2 mm'],['cross3','Crucetas 3 mm'],['cross5','Crucetas 5 mm'],['level2','Calzos de nivelación 2 mm'],['level3','Calzos de nivelación 3 mm']];
const jointWidth=s=>s.tileSpacing==='none'?null:Number(s.tileSpacing.slice(-1));
const groutRate=(w,h,width,depth,density)=>(w*10+h*10)/(w*h*100)*width*depth*density;
// Previsión por aristas compartidas, 75 mm al borde y 250 mm entre calzos.
// No sustituye el replanteo: la colocación y los recortes pueden variar.
const clipsPerEdge=cm=>cm<=15?1:Math.max(2,1+ceil((cm-15)/25));
function restoreMaterialConfig(config){
 const state={...initial(),...(tiles(config||{})&&!Object.hasOwn(config,'tileSpacing')?{tileSpacing:'none',tileGroutMode:'manual'}:{}),...config};
 // Los históricos de yeso y hormigón mantienen la misma referencia, precio y fórmula de compra.
 if(config?.job==='gypsum'&&!Object.hasOwn(config,'gypsumType')){state.gypsumType='normal';state.gypsumLegacyName=true;}
 if(config?.job==='concrete'&&config.concreteType==='site'&&!Object.hasOwn(config,'concreteSandGrade')){state.concreteSandGrade=state.concreteGravelGrade='legacy';}
 // Antes, la cuña estaba activada por defecto aunque no se presupuestara fuera del sistema de calzos.
 // Al independizarla, no añadirla a un cálculo anterior que nunca la incluyó.
 if(config&&!config.tileWedgeChoiceVersion&&!String(config.tileSpacing||'').startsWith('level'))state.tileWedges=false;
 delete state.provider;delete state.supply;state.prices=neutralPrices(state.prices);syncTileSelection(state);if(installationJob(state.job))normalizeInstallation(state);
 return state;
}
const keyFor=x=>String(x.ref||genericMaterialName(x.name))+'|'+x.materialUnit;
function neutralPriceKey(k){
 try{const parsed=JSON.parse(k);if(Array.isArray(parsed)&&parsed.length===2)return genericMaterialName(parsed[1]);}catch{}
 return genericMaterialName(k);
}
function neutralPrices(prices){return Object.fromEntries(Object.entries(prices||{}).map(([k,v])=>[neutralPriceKey(k),v]));}
const qty=x=>num(x.calculated??x.quantity);
const quantityKey=(s,x)=>JSON.stringify([s.job,x.ref||'',x.name,materialPurchaseUnit(x)]);
function validPurchaseQuantity(x,value){
 const n=number(value);
 return Number.isFinite(n)&&n>=0&&n<=1e10&&(!wholePurchaseUnit(materialPurchaseUnit(x))||Number.isInteger(n));
}
function applyPurchaseQuantity(s,x){
 const suggested=x.recommendedQuantity??qty(x),key=quantityKey(s,x),override=s.quantityOverrides?.[key];
 x.recommendedQuantity=suggested;
 x.calculated=override!==undefined&&validPurchaseQuantity(x,override)?number(override):suggested;
 return x;
}
const cost=x=>cents(qty(x)*num(x.unitPrice));
const sum=list=>cents(list.reduce((v,x)=>v+cost(x),0));
const euros=v=>Number(v).toLocaleString('es-ES',{style:'currency',currency:'EUR'});
const ceil=n=>Math.ceil(n-1e-9);
const number=value=>/^\d+(?:[.,]\d+)?$/.test(String(value??'').trim())?num(value):NaN;
function initial(){
 return {job:'brick',mode:'direct',area:'',length:'',height:'',open:0,measurement:'',waste:5,title:'',installFamily:'',installProduct:'',installAmount:'',installRepeat:1,installPack:1,installWaste:5,installRows:[],installEditing:'',installFromMeasure:false,installName:null,installUnitPrice:null,installDimA:null,installDimB:null,
  lintelRef:'',lintelCount:1,lintelRequired:'',lintelCustomName:'',lintelCustomLength:'',lintelCustomGross:'',
  JointH:10,JointV:10,Bond:'normal',Module:'real',Binder:'mix',Mix:'1:4',Sand:'small',SandDensity:1600,Override:'',Litres:'',BinderRate:1.75,
  Format:'10455564',family:'Hueco sencillo',PieceName:'',PieceL:24,PieceH:11.5,PieceT:4,query:'',
  sides:1,profile:48,profileLength:3,spacing:60,board:'normal',insulate:false,ceilingDrop:20,ceilingDirection:'length',ceilingInsulate:true,texture:'30x60',tw:30,th:60,tileDimensionUnit:'cm',pack:'',glue:'C2',glueRate:4,grout:.5,
  tileProduct:'manual',tileQuery:'',tileFamilyFilter:'',tileFormatFilter:'',tileFinishFilter:'',tileManualName:'',tileManualFamily:'',tileManualCoverage:'',tileSpacing:'cross2',tileCrossPerPiece:2,tileWedges:false,tileWedgeChoiceVersion:1,tileWorkArea:'',tilePliers:false,
  tileGroutMode:'auto',tileJointWidth:2,tileJointDepth:8,tileGroutFactor:1.6,tileDouble:false,tileBackRate:2,
  tileSkirtingLength:'',tileSkirtingPiece:60,tileSkirtingHeight:8,tileSkirtingPack:4,tileTrimLength:'',tileTrimBar:2.5,tileSealLength:'',tileSealYield:10,
  renderType:'standard',renderDepth:1.5,renderRate:18,renderPack:25,renderMix:'1:4',renderDryFactor:1.33,renderSandGrade:'fine',renderSandFormat:'small',renderSandDensity:1600,renderCementType:'grey',renderCementPack:25,renderCementDensity:1440,
  gypsumType:'retarded',gypsumDepth:1,gypsumRate:8.5,gypsumPack:17,gypsumLegacyName:false,gypsumFinish:false,gypsumFinishDepth:.2,gypsumFinishRate:10,gypsumFinishPack:17,
  concreteType:'plant',depth:10,cement:300,sand:.5,gravel:.8,concreteCementType:'grey',concreteCementPack:25,concreteSandGrade:'coarse',concreteSandFormat:'bulk',concreteSandDensity:1600,concreteGravelGrade:'small',concreteGravelFormat:'bulk',concreteGravelDensity:1500,concreteMixedGrade:'small',concreteMixedFormat:'bulk',concreteMixedDensity:1600,concreteMixedVolume:1.3,concreteDryPack:25,concreteDryRate:2200,prices:{},quantityOverrides:{}};
}
function normalizeInstallation(s){
 s.mode='install';
 const families=installationFamilies(s);
 if(!Object.hasOwn(families,s.installFamily))s.installFamily=Object.keys(families)[0];
 const products=installationStateProducts(s,s.installFamily);
 if(!products.some(p=>p.id===s.installProduct))s.installProduct=products[0].id;
 if(!INSTALL_PRODUCTS[s.installProduct].packs.includes(Number(s.installPack)))s.installPack=1;
 if(!Array.isArray(s.installRows))s.installRows=[];
 return s;
}
function installationPhoto(p){return p?.showerPhoto!=null?['shower',p.showerPhoto]:['installations',p?.photo]}
function installBaseRef(p,pack){return 'install-'+p.id+'-'+pack}
function installRowRef(p,r){return installBaseRef(p,r.pack)+(r.variant?'-'+r.id:'')}
function installRowName(p,r){
 const name=r.customName??p.name,dim=r.dimensions||p.dimensions;
 if(p.id==='basin-screen'&&!r.dimensions)return name+' · 120 cm de ancho'; // v209 no guardaba la altura.
 return dim?name+' · '+fmt(dim[0],3)+' × '+fmt(dim[1],3)+' cm':name;
}
function installRefPrice(s,d,p,r=null){
 const pack=Number(r?.pack??s.installPack)||1,ref=r?installRowRef(p,r):installBaseRef(p,pack),unit=pack>1?'ud':p.unit,key=ref+'|'+unit;
 return s.prices[key]??d?.materialPriceDefaults?.[key]??r?.customPrice??cents(p.price*pack);
}
function clearInstallEntry(s){s.installName=s.installUnitPrice=s.installDimA=s.installDimB=null}
function installationRow(s,d){
 const p=INSTALL_PRODUCTS[s.installProduct],amount=number(s.installAmount),repeat=number(s.installRepeat),pack=Number(s.installPack),waste=p?.unit==='m'?number(s.installWaste):0;
 if(!installationAllowed(s,p)||!(amount>0)||amount>1e6||!Number.isInteger(repeat)||repeat<1||repeat>10000||amount*repeat>1e6||['ud','paquete'].includes(p.unit)&&!Number.isInteger(amount)||!p.packs.includes(pack)||!(waste>=0&&waste<=30))throw new RangeError('installQuantity');
 const customName=String(s.installName??(p.freeEntry?'':p.name)).trim();
 const customPrice=number(s.installUnitPrice??(p.freeEntry?'':installRefPrice(s,d,p)));
 if(!customName||customName.length>120||!Number.isFinite(customPrice)||customPrice<0||customPrice>1e8)throw new RangeError('installCustom');
 const dimensions=p.dimensions?[number(s.installDimA??p.dimensions[0]),number(s.installDimB??p.dimensions[1])]:null;
 if(dimensions&&dimensions.some(n=>!Number.isFinite(n)||n<=0||n>1000))throw new RangeError('installCustom');
 const prior=s.installRows.find(r=>r.id===s.installEditing),variant=!!(p.freeEntry||p.dimensions||customName!==p.name||s.installUnitPrice!=null||prior?.variant);
 return {id:s.installEditing||uid(),product:p.id,amount,repeat,pack,waste,measured:!!s.installFromMeasure,...(variant?{variant,customName,customPrice:cents(customPrice)}:{}),...(dimensions?{dimensions}: {})};
}
function computeInstallation(s){
 if(!s.installRows.length)throw new RangeError('installEmpty');
 const grouped=new Map();
 for(const r of s.installRows){
  const p=INSTALL_PRODUCTS[r.product];
  if(!installationAllowed(s,p)||!p.packs.includes(Number(r.pack))||!(r.amount>0)||!Number.isInteger(r.repeat)||r.repeat<1||r.amount*r.repeat>1e6||!(r.waste>=0&&r.waste<=30)||(['ud','paquete'].includes(p.unit)&&!Number.isInteger(r.amount)||p.unit!=='m'&&r.waste!==0))throw new RangeError('installQuantity');
  if(r.variant&&(!String(r.customName||'').trim()||String(r.customName).length>120||!Number.isFinite(Number(r.customPrice))||Number(r.customPrice)<0)||r.dimensions&&(!Array.isArray(r.dimensions)||r.dimensions.length!==2||r.dimensions.some(n=>!Number.isFinite(Number(n))||Number(n)<=0||Number(n)>1000)))throw new RangeError('installCustom');
  const pack=Number(r.pack),ref=installRowRef(p,r),net=r.amount*r.repeat;
  const x=grouped.get(ref)||{p,r,pack,ref,net:0,gross:0};x.net+=net;x.gross+=net*(1+r.waste/100);grouped.set(ref,x);
 }
 const items=[...grouped.values()].map(({p,r,pack,ref,net,gross})=>{
  const packed=pack>1,unit=packed?'ud':p.unit,quantity=net/pack,calculated=['ud','paquete'].includes(unit)?ceil(gross/pack):ceil(gross*100)/100;
  const format=packed?' · formato '+fmt(pack)+' m':'';
  return {name:installRowName(p,r)+format,ref,installProductId:p.id,installPack:pack,installNet:net,...(r.dimensions?{installDimensions:r.dimensions}:{}),quantity,calculated,materialUnit:unit,referencePrice:r.customPrice??cents(p.price*pack),waste:0,packInfo:p.unit==='m'?fmt(net,3)+' m netos · '+fmt(gross,3)+' m con merma · '+fmt(calculated*pack,3)+' m de compra'+(packed?' ('+fmt(pack)+' m por unidad)':''):fmt(net,3)+' '+p.unit};
 });
 return {area:0,waste:0,items,installation:true,note:'Compra calculada por longitud o unidades. Los formatos completos se redondean una sola vez por referencia dentro de esta lista. Los precios son estimaciones editables sin IVA; verifica los formatos, cantidades y especificaciones con el instalador.'};
}
function setPiece(s,code){
 const r=masonryFormats.find(x=>String(x[5])===String(code));
 const rec=({Refractario:'fire','Hormigón celular':'thin','Gran formato':'glue',Rasillón:'none'})[r?.[0]];
 s.Format=String(code);s.family=r?family(r):'A medida';
 s.Module=r&&block(r)&&[40,50].includes(r[1])?'nominal':'real';
 s.Bond='normal';s.JointH=({thin:2,fire:3,glue:3,none:0})[rec]??10;
 s.JointV=r?.[0]==='Termoarcilla'?0:s.JointH;
 s.Binder=rec||(['m5','m75','mix'].includes(s.Binder)?s.Binder:'mix');
 s.BinderRate=masonryProducts[s.Binder]?.[3]||1.75;s.Override='';s.Litres='';
}
// Despiece recto con aprovechamiento de tiras iguales, sin girar retales.
function layoutCuts(length,height,width,panel){
 const nx=Math.floor(length/width+1e-8),ny=Math.floor(height/panel+1e-8);
 const rx=length-nx*width,ry=height-ny*panel;
 const right=rx>1e-7,top=ry>1e-7;
 const a=right?Math.max(1,Math.floor(width/rx+1e-8)):1;
 const b=top?Math.max(1,Math.floor(panel/ry+1e-8)):1;
 const corner=right&&top&&ny%a===0&&nx%b===0?1:0;
 const reused=nx*ny+(right?Math.ceil(ny/a):0)+(top?Math.ceil(nx/b):0)+corner;
 return {reused,grid:(nx+Number(right))*(ny+Number(top))}
}
function cutAdvice(s,w,h,faces=1){
 const l=num(s.length),a=num(s.height);
 if(!(l>0&&a>0)||s.mode!=='size'||num(s.open))return '';
 const first=layoutCuts(l,a,w,h),second=layoutCuts(l,a,h,w);
 const rotate=second.reused<first.reused,r=rotate?second:first;
 return ' Despiece orientativo por franjas · '+fmt(100*(rotate?h:w))+' cm en horizontal · '+r.reused*faces+' piezas reutilizando tiras frente a '+r.grid*faces+' sin aprovechar cortes. Sin juntas, merma ni espesor de corte. Revisa la orientación. No cambia la compra.';
}

// Estimación de compra para una estancia rectangular: Pladur T-45/400 1x12,5 N MW.
// Ficha de sistema 421110400: ejes 400 mm, separación máxima de cuelgues 1,10 m,
// fijación perimetral cada 600 mm. Materiales y precios son un presupuesto, no un replanteo.
// https://selector-de-sistemas.pladur.com/Sistemas/Detalle/421110400
function ceilingBill(s,read,gross,push,items){
 if(!['size','direct','saved'].includes(s.mode))throw new RangeError('ceilingWidth');
 const length=read('length',.2,100),width=s.mode==='size'?read('height',.2,100):gross/length;
 if(!(width>=.2&&width<=100))throw new RangeError('ceilingWidth');
 const drop=read('ceilingDrop',5,90);
 const along=s.ceilingDirection==='width'?width:length,across=s.ceilingDirection==='width'?length:width;
 const perimeter=2*(length+width);
 // Contabiliza una línea próxima a cada borde; nunca aumenta la modulación en los extremos.
 const rows=Math.max(1,ceil((across-.20)/.4)+1);
 const hangersPerRow=Math.max(1,ceil((along-.40)/1)+1);
 const hangers=rows*hangersPerRow,segments=ceil(along/3);
 const profiles=rows*segments,joins=rows*(segments-1);
 const clips=2*(ceil(length/3)+ceil(width/3));
 const wallFix=2*(ceil(length/.6)+ceil(width/.6)+2);
 const rodLength=(drop+5)/100; // reserva de regulación; la longitud real depende del anclaje
 const rods=ceil(hangers/Math.max(1,Math.floor(1/(rodLength+.002)+1e-8)));
 // Placas de 2,50 x 1,20: 2,40 m de largo modular aprovechable en el presupuesto;
 // cantidad por superficie + merma, no representa un plano de corte.
 push('Placa de yeso laminado estándar 250×120×1,25 cm',gross/(2.4*1.2),'ud',6.36,10043054);
 push('Perfil T-45 · 3 m',profiles,'ud',3.24);
 push('Clip perimetral T-45 · 3 m',clips,'ud',2.03);
 push('Horquilla T-45',hangers,'ud',.65);
 push('Empalme T-45',joins,'ud',.55);
 push('Varilla roscada M6 · 1 m',rods,'ud',.23);
 push('Tuerca M6 (previsión)',hangers*2,'ud',.05);
 push('Arandela M6 (previsión)',hangers*2,'ud',.04);
 push('Anclaje de suspensión al forjado (según soporte)',hangers,'ud',.65);
 push('Fijación de perfil perimetral (según soporte)',wallFix,'ud',.18);
 push('Tornillos 3,5×25 · caja 500 ud',Math.max(gross*20,(rows+2)*(ceil(along/.17)+1)+2*(ceil(across/.17)+1))/500,'ud',2.95);
 push('Cinta de juntas 50 mm · rollo 150 m',gross*1.3/150,'ud',3.60);
 push('Pasta de juntas · saco 20 kg',gross*.35/20,'saco',11.96);
 push('Banda estanca perimetral · rollo 30 m',perimeter/30,'ud',4.21);
 push('Sellador perimetral compatible · cartucho (previsión)',perimeter/10,'ud',1.57);
 if(s.ceilingInsulate)addInsulation(items,push,gross,insulationPacks.ceiling);
 return 'Estancia rectangular de '+fmt(length,3)+' × '+fmt(width,3)+' m = '+fmt(gross,4)+' m². Perímetro '+fmt(perimeter,3)+' m. '+rows+' líneas de T-45 ('+fmt(rows*along,2)+' m), '+hangers+' cuelgues y '+fmt(hangers*rodLength,2)+' m de varilla antes de merma. Barras estimadas por tramo sin reutilizar recortes. Placas, juntas, sellador y accesorios: rendimientos orientativos. No incluye huecos especiales, refuerzos, luminarias ni otros sistemas.';
}
function compute(s){
 if(installationJob(s.job))return computeInstallation(s);
 const read=(k,min=0,max=1e6)=>{
  const v=number(s[k]);if(!Number.isFinite(v)||v<min||v>max)throw new RangeError(k);
  return v;
 };
 const measured=s.mode==='saved',dimensions=['size','perimeter'].includes(s.mode);
 const waste=read('waste',0,30),opening=measured||s.job==='ceiling'?0:read('open');
 const gross=dimensions?read('length',.001)*read('height',.001):read('area',.0001);
 const area=Number((gross-opening).toFixed(8));
 if(area<=0)throw new RangeError('open');
 let items=[],note='',extra='',work=area;
 const push=(name,quantity,unit,price,ref=null)=>{
  if(quantity>0)items.push({name,quantity,materialUnit:unit,calculated:purchaseQuantity(quantity,waste,unit),referencePrice:price,ref,waste});
 };
 if(isMason(s)){
  for(const k of ['JointH','JointV'])read(k,0,50);
  if(s.Format==='custom')for(const k of ['PieceL','PieceH','PieceT'])read(k,1,500);
  if(s.Binder==='mix'){
   if(s.Sand!=='bulk')read('SandDensity',500,2500);
   if(s.Litres!=='')read('Litres',.001);
  }else if(s.Binder!=='none'){
   if(s.Override!=='')read('Override',.001);else read('BinderRate',.1,5);
  }
  items=masonryBill(s,area,waste);
  if(!items?.length)throw new RangeError('format');
  note=items[0].basis;
  if(s.Binder!=='none'&&items.length===1)throw new RangeError('joints');
  if(s.lintelRef){
   const L=globalThis.LQDDLintels,p=L?.find(s.lintelRef),required=s.lintelRequired===''?0:L?.decimal(s.lintelRequired);
   const v=L?.normalize({ref:s.lintelRef,name:s.lintelCustomName,length:s.lintelCustomLength,count:s.lintelCount,gross:p?.gross??s.lintelCustomGross},required);
   if(!v)throw new RangeError('lintel');
   items.push({name:v.name,quantity:v.count,materialUnit:'ud',calculated:v.count,referencePrice:v.net,ref:v.ref==='custom'?'lintel-custom:'+v.name:v.ref,waste:0,packInfo:L.warning,lintelSource:v.url});
  }
 }else if(s.job==='ceiling'){
  note=ceilingBill(s,read,gross,push,items);
 }else if(s.job==='drywall'){
  const [board,bh,price]=boards[s.board],sides=read('sides',1,2);
  const stock=Number(s.profileLength||3); if(![2.5,2.6,2.8,3,3.5,4].includes(stock))throw new RangeError('height');
  const height=read('height',.1,stock),length=dimensions?read('length',.01):(gross+(measured?num(s.structuralOpen):0))/height;
  const spacing=read('spacing',30,80)/100,prof=s.profile;
  const count=ceil(length/spacing)+1,bar=ceil(count/Math.max(1,Math.floor(stock/height)));
  const channels=ceil(length*2/3);
  work=area*sides;
  push('Placa '+board+' cm',work/(1.2*bh),'ud',price,s.board==='wet'?10977540:s.board==='normal'?10043054:null);
  push('Montante '+prof+' mm · '+fmt(stock)+' m',bar,'ud',Math.round(({48:2.4,70:2.95,90:6.60})[prof]*stock/3*100)/100);
  push('Canal '+prof+' mm · 3 m',channels,'ud',({48:2.18,70:3.06,90:5.10})[prof]);
  push('Tornillos 3,5×25',work*20,'ud',.0059);
  push('Tornillos metal-metal',count*2,'ud',.0064);
  push('Cinta de juntas 50 mm',work*.8,'m',.024);
  push('Pasta de juntas',work*.35,'kg',.598);
  push('Banda acústica · rollo 10 m',length*2/10,'ud',8.5);
  if(s.insulate)addInsulation(items,push,area,Number(prof)===48?insulationPacks.wall48:insulationPacks.wall70);
  note=fmt(work)+' m² de placa · '+count+' montantes antes de merma. Estructura estimada para un tramo continuo. Revisa esquinas y refuerzos de huecos.'+cutAdvice(s,1.2,bh,sides);
 }else if(tiles(s)){
  const product=tileProduct(s),spacing=s.tileSpacing||'none';
  if(!tileFormats.includes(s.texture)&&!product)throw new RangeError('tileFormat');
  if(!product&&s.texture==='custom'&&!validCeramicDimensions(s))throw new RangeError('tileDimensions');
  const [w,h]=product?[product.w,product.h]:s.texture==='custom'?ceramicDimensions(s):s.texture.split('x').map(Number);
  const pack=product?product.pack:s.pack===''?0:read('pack',1,10000);
  if(!Number.isInteger(pack))throw new RangeError('pack');
  const manualCoverage=!product&&s.tileManualCoverage!==''&&s.tileManualCoverage!==undefined?read('tileManualCoverage',.0001,10000):0;
  if(manualCoverage&&!pack)throw new RangeError('tileManualCoverage');
  const coverage=product?product.coverage:pack?(manualCoverage||pack*w*h/10000):0;
  const perPiece=coverage?coverage/pack:w*h/10000;
  const units=ceil(area*(1+waste/100)/perPiece);
  const boxes=pack?ceil(area*(1+waste/100)/coverage):0,buy=boxes?boxes*pack:units;
  const bought=Number((boxes?boxes*coverage:buy*perPiece).toFixed(6));
  const size=fmt(w,4)+'×'+fmt(h,4)+' cm';
  if(product){
   push(product.name+' · caja '+fmt(coverage,4)+' m²',area/coverage,'ud',product.price,Number(s.tileProduct));
   items[0].calculated=boxes;
   items[0].tileBoxArea=coverage;
  }else{
   const customName=String(s.tileManualName||'').trim(),manualFamily=tileFamilies[s.tileManualFamily];
   const comparable=availableTiles(s).map(([,p])=>p).filter(p=>p.family===s.tileManualFamily);
   const exact=comparable.filter(p=>Math.abs(p.w-w)<.001&&Math.abs(p.h-h)<.001);
   const rates=(exact.length?exact:comparable).map(p=>p.price/p.coverage).sort((a,b)=>a-b);
   const rate=rates.length?Math.round(rates[Math.floor(rates.length/2)]*100)/100:floor(s)?12:10;
   push((customName||manualFamily||(floor(s)?'Baldosa':'Azulejo'))+' '+size,area,'m²',rate);
   items[0].calculated=bought;
  }
  extra=fmt(units,0)+' piezas previstas · '+(pack?fmt(boxes,0)+' cajas de '+(product?'aprox. ':'')+pack+' ('+fmt(buy,0)+(product?' piezas aprox.)':' piezas)'):'sin redondeo por caja')+' · '+fmt(bought,4)+' m² de compra';
  items[0].packInfo=extra+(product?' · Precio por caja. Piezas estimadas por formato; confirma en el embalaje.':' · Precio por m² comprado.');
  const addLength=(k)=>s[k]===''||s[k]===undefined?0:read(k,0,100000);
  const skirting=floor(s)?addLength('tileSkirtingLength'):0;
  let skArea=0,skGrout=0;
  if(skirting){
   const piece=read('tileSkirtingPiece',1,500),height=read('tileSkirtingHeight',1,50),piecesPerPack=read('tileSkirtingPack',1,1000);
   if(!Number.isInteger(piecesPerPack))throw new RangeError('tileSkirtingPack');
   const perPack=piece/100*piecesPerPack;
   push('Rodapié '+fmt(height)+'×'+fmt(piece)+' cm · pack '+piecesPerPack,skirting/perPack,'ud',12/2.4*perPack);
   items.at(-1).packInfo=fmt(skirting)+' m lineales netos · '+fmt(items.at(-1).calculated*perPack)+' m lineales de compra. Precio orientativo por pack.';
   skArea=skirting*height/100;
   skGrout=skArea; // el consumo aproximado se aplica solo a la superficie del rodapié.
  }
  const glueRate=read('glueRate',.01),backRate=s.tileDouble?read('tileBackRate',.01):0;
  const kg=(area+skArea)*glueRate+area*backRate;
  push('Adhesivo '+s.glue+' · 25 kg',kg/25,'saco',glues[s.glue],({C1:25118682,C2TES1:25115276})[s.glue]);
  const joint=jointWidth(s)||read('tileJointWidth',.5,20);
  let groutKg;
  if(s.tileGroutMode==='auto'){
   const depth=read('tileJointDepth',1,30),factor=read('tileGroutFactor',.5,3);
   groutKg=area*groutRate(w,h,joint,depth,factor)+(skirting?skGrout*groutRate(read('tileSkirtingPiece',1,500),read('tileSkirtingHeight',1,50),joint,depth,factor):0);
  }else groutKg=(area+skGrout)*read('grout');
  push('Rejuntado · 5 kg',groutKg/5,'saco',7.02,25118307);
  const clipRate=(clipsPerEdge(w)+clipsPerEdge(h))/perPiece;
  if(spacing.startsWith('cross')){
   const refs={cross2:[10482612,1.74],cross3:[10482626,2.02],cross5:[10482654,1.90]},spec=refs[spacing];
   if(!spec)throw new RangeError('format');
   const count=area/perPiece*read('tileCrossPerPiece',.1,10)+(skirting?skirting/(read('tileSkirtingPiece',1,500)/100)*2:0);
   push('Crucetas '+joint+' mm · bolsa 300 ud',count/300,'ud',spec[1],spec[0]);
   items.at(-1).packInfo=fmt(ceil(count*(1+waste/100)),0)+' separadores previstos incluida merma · '+fmt(items.at(-1).calculated,0)+' bolsas de 300 ud.';
  }else if(spacing.startsWith('level')){
   const spec={level2:[10922814,22.27],level3:[10922821,23.14]}[spacing];
   if(!spec)throw new RangeError('format');
   const count=area*clipRate;
   push('Calzos nivelación '+joint+' mm · bolsa 500 ud',count/500,'ud',spec[1],spec[0]);
   items.at(-1).packInfo=fmt(ceil(count*(1+waste/100)),0)+' calzos previstos con merma · '+fmt(clipRate,2)+' ud/m². No incluye el rodapié.';
  }
  // Cuñas reutilizables: compra opcional e independiente del ancho de junta o de la compra de calzos.
  if(s.tileWedges){
   const working=s.tileWorkArea===''?area:read('tileWorkArea',.01,area);
   push('Cuñas reutilizables · bolsa 300 ud',working*clipRate/300,'ud',17.36,25100809);
   items.at(-1).packInfo='Para '+fmt(working)+' m² trabajados simultáneamente. Comprueba compatibilidad con tus calzos; puedes reutilizarlas.';
  }
  if(s.tilePliers&&(spacing.startsWith('level')||s.tileWedges)){push('Alicate de nivelación compatible',1,'ud',20);items.at(-1).calculated=1;}
  const trim=addLength('tileTrimLength');
  if(trim){
   const bar=read('tileTrimBar',.1,10);
   push('Cantonera / perfil cerámico · barra '+fmt(bar)+' m',trim/bar,'ud',2.4*bar);
   items.at(-1).packInfo=fmt(trim)+' m lineales de remate · '+fmt(items.at(-1).calculated*bar)+' m de compra (revisa cortes y espesor de baldosa).';
  }
  const seal=addLength('tileSealLength');
  if(seal){
   const yieldM=read('tileSealYield',.1,100);
   push('Sellador elástico compatible · cartucho 300 ml',seal/yieldM,'ud',3.50);
   items.at(-1).packInfo=fmt(seal)+' m lineales · rendimiento indicado '+fmt(yieldM)+' m/cartucho.';
  }
  note=items[0].packInfo+' Adhesivo: '+fmt(kg,3)+' kg · Rejuntado: '+fmt(groutKg,3)+' kg antes de merma. Los consumos son previsiones; confirma ficha del producto, soporte y juntas.'+cutAdvice(s,w/100,h/100);
 }else if(s.job==='render'){
  const depth=read('renderDepth',.01,100),volume=area*depth/100;
  if(s.renderType==='site'){
   const parts=Number(String(s.renderMix).split(':')[1]);
   if(![3,4,5,6].includes(parts)||!String(s.renderMix).startsWith('1:'))throw new RangeError('renderMix');
   const cementVolume=volume*read('renderDryFactor',1,2)/(1+parts),sandVolume=cementVolume*parts;
   const cementKg=cementVolume*read('renderCementDensity',500,2000);
   cementBill(push,cementKg,s.renderCementType,read('renderCementPack',1,1000));
   const sandDensity=s.renderSandFormat==='bulk'?0:read('renderSandDensity',500,2500);
   aggregateBill(push,sandVolume,'sand',s.renderSandGrade,s.renderSandFormat,sandDensity);
   note=fmt(volume,4)+' m³ de mortero antes de merma · '+fmt(cementKg,2)+' kg de cemento y '+fmt(sandVolume,4)+' m³ de arena suelta. Mezcla '+s.renderMix+' por volumen, con factor seco '+fmt(s.renderDryFactor)+'. Estimación de compra; verifica dosificación y rendimiento adecuados al soporte.';
  }else{
   const product=renderProducts[s.renderType];if(!product)throw new RangeError('renderType');
   const kg=area*depth*read('renderRate',.01,100);packedProduct(push,product,kg,read('renderPack',1,1000));
   note=fmt(kg)+' kg antes de merma · confirma el consumo y espesor de la ficha técnica.';
  }
 }else if(s.job==='gypsum'){
  const product=gypsumProducts[s.gypsumType];if(!product)throw new RangeError('gypsumType');
  const size=read('gypsumPack',1,1000),depth=read('gypsumDepth',.01,100),rate=read('gypsumRate',.01,100);
  const kg=area*depth*rate;
  if(s.gypsumLegacyName&&s.gypsumType==='normal'&&size===17)push('Yeso · 17 kg',kg/17,'saco',1.41,10975314);
  else packedProduct(push,product,kg,size,s.gypsumType==='normal'&&size===17?10975314:null);
  note=fmt(kg)+' kg de '+product.name.toLowerCase()+' antes de merma.';
  if(s.gypsumFinish&&s.gypsumType!=='fine'){
   const finishKg=area*read('gypsumFinishDepth',.01,2)*read('gypsumFinishRate',.01,100);
   packedProduct(push,gypsumProducts.fine,finishKg,read('gypsumFinishPack',1,1000));
   note+=' Acabado fino: '+fmt(finishKg)+' kg antes de merma.';
  }
  note+=' Revestimientos interiores: comprueba el uso, espesor y rendimiento del producto.';
 }else if(s.job==='concrete'){
  const vol=area*read('depth',.1)/100;
  if(s.concreteType==='plant')push('Hormigón preparado',vol,'m³',115);
  else if(s.concreteType==='dry'){
   const size=read('concreteDryPack',1,1000),kg=vol*read('concreteDryRate',100,3500);
   packedProduct(push,{name:'Hormigón seco predosificado',price:2.3},kg,size);
  }else if(s.concreteType==='site'||s.concreteType==='mixed'){
   cementBill(push,vol*read('cement',.1,2000),s.concreteCementType,read('concreteCementPack',1,1000));
   if(s.concreteType==='site'){
    aggregateBill(push,vol*read('sand',.001,5),'sand',s.concreteSandGrade,s.concreteSandFormat,s.concreteSandFormat==='bulk'?0:read('concreteSandDensity',500,2500));
    aggregateBill(push,vol*read('gravel',.001,5),'gravel',s.concreteGravelGrade,s.concreteGravelFormat,s.concreteGravelFormat==='bulk'?0:read('concreteGravelDensity',500,2500));
   }else aggregateBill(push,vol*read('concreteMixedVolume',.001,5),'mixed',s.concreteMixedGrade,s.concreteMixedFormat,s.concreteMixedFormat==='bulk'?0:read('concreteMixedDensity',500,2500));
  }else throw new RangeError('concreteType');
  note=fmt(vol,3)+' m³ antes de merma. '+(s.concreteType==='plant'?'Sin transporte ni bombeo.':s.concreteType==='dry'?'Rendimiento de saco editable según ficha técnica.':'Los consumos son datos de compra, no una resistencia garantizada. Usa la dosificación prescrita para tu proyecto.');
 }

 if(!items.length||items.some(x=>!Number.isFinite(x.calculated)||x.calculated<=0))throw new RangeError('format');
 return {area,items,work,note,waste};
}
const iconPaths={
 brick:'M2 5h20v14H2zM2 12h20M12 5v7M7 12v7M17 12v7',
 block:'M2 8l12-5 8 4v9l-12 5-8-4zM2 8l8 4 12-5M10 12v9M7 8l2-1M13 6l2-1',
 drywall:'M4 20V4h12v16zM8 8v.2M12 8v.2M8 16v.2M12 16v.2M20 6v12',
 ceiling:'M2 4h20M6 4v9M12 4v9M18 4v9M2 13h20v4H2zM5 19h14',
 tileWall:'M3 3h18v18H3zM3 12h18M12 3v18',
 tileFloor:'M12 3l10 9-10 9-10-9zM7 7.5l10 9M7 16.5l10-9',
 render:'M3 13l15-8 3 12-18 2zM8 10l-2-5 5-2 2 4',
 gypsum:'M3 15h18v5H3zM7 15V8h10v7M6 4h12',
 concrete:'M4 6h16l-2 15H6zM8 6a4 4 0 0 1 8 0M9 10v6M15 10v6'
};
const svg=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+iconPaths[k]+'"/></svg>';
const btn=(a,t,c='',val='')=>'<button type="button" class="'+c+'" data-mc="'+a+'" data-key="'+esc(val)+'">'+t+'</button>';
const blockName=r=>r[0]==='Bloque gris'?pieceTitle(r):masonryLabel(r);
const options=(pairs,v)=>pairs.map(([id,text])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(text)+'</option>').join('');
const pairs=values=>values.map(v=>[v,v]);
const buttons=(s,k,values)=>'<div class="mc-tabs">'+values.map(([id,label])=>btn(k,esc(label),String(s[k])===id?'on':'',id)).join('')+'</div>';
// Miniaturas orientativas por familia: atlas locales, sin dependencias ni marcas.
const masonryPhotoIndex={'Hueco sencillo':0,'Hueco doble':1,'Hueco triple':2,'Supermahón':3,'Perforado':4,'Macizo perforado':5,'Tosco':6,'Gero':7,'Macizo':8,'Rústico':9,'Cara vista':10,'Klinker':11,'Termoarcilla':12,'Bloque liso blanco':17,'Bloque split blanco':18,'Bloque split crema':19,'Bloque split albero':20,'Bloque hidrófugo':21,'Bloque ligero':22,'Bloque tapado':23,'Bloque ciego':24,'Bloque semitapado':25,'Hormigón celular':26,'Refractario':27,'Gran formato':28,'Rasillón':29,'Acústico':4};
const masonryPhoto=r=>r?['masonry',r[0]==='Bloque gris'?(r[3]<=12?13:r[3]<=16?14:r[3]<=23?15:16):masonryPhotoIndex[r[0]]]:null;
const supplyPhoto=i=>Number.isInteger(i)?['supplies',i]:null;
const drywallPhoto=i=>Number.isInteger(i)?['drywall',i]:null;
const tileFamilyPhoto={blanca:18,roja:19,gres:20,gresExt:22,porcel:21,porcelExt:22};
function ceramicPhoto(p){
 if(!p)return null;
 const tags=p.tags||[];
 // Las imágenes de acabados no representan el modelo exacto del almacén.
 return supplyPhoto(tags.includes('madera')?24:tags.includes('mármol')?23:tags.includes('piedra')?25:tags.includes('cemento')?26:(tags.includes('decorativo')||tags.includes('hidráulico'))?27:tileFamilyPhoto[p.family]);
}
const materialPhotoKeys=new Set(['installFamily','installProduct','family','Format','Binder','Sand','board','profile','tileManualFamily','tileProduct','glue','tileSpacing','renderType','gypsumType','concreteType','renderCementType','concreteCementType','renderSandGrade','concreteSandGrade','concreteGravelGrade','concreteMixedGrade']);
function choicePhoto(s,key,val){
 if(key==='installProduct')return installationPhoto(INSTALL_PRODUCTS[val]);
 if(key==='installFamily')return installationPhoto(installationStateProducts(s,val)[0]);
 if(key==='family'){
  const selected=masonryFormats.find(r=>String(r[5])===String(s.Format)&&family(r)===val);
  return masonryPhoto(selected||masonryFormats.find(r=>family(r)===val));
 }
 if(key==='Format')return masonryPhoto(masonryFormats.find(r=>String(r[5])===String(val)));
 if(key==='tileProduct')return ceramicPhoto(tileCatalog[val]);
 if(key==='tileManualFamily')return supplyPhoto(tileFamilyPhoto[val]);
 if(key==='board')return supplyPhoto(val==='fire'?14:['wet','short'].includes(val)?13:12);
 if(key==='profile')return drywallPhoto(({48:0,70:1,90:2})[val]);
 if(key==='Binder')return val==='none'?null:supplyPhoto(val==='mix'?8:['thin','glue'].includes(val)?28:7);
 if(key==='Sand')return supplyPhoto(2);
 if(key==='glue')return supplyPhoto(28);
 if(key==='tileSpacing')return val==='none'?null:supplyPhoto(29);
 if(key==='renderType')return supplyPhoto(val==='site'?8:7);
 if(key==='gypsumType')return supplyPhoto(9);
 if(key==='concreteType')return supplyPhoto(val==='dry'?11:val==='mixed'?6:val==='site'?5:10);
 if(key.endsWith('CementType'))return supplyPhoto(val==='white'?1:0);
 if(key.endsWith('SandGrade'))return supplyPhoto(val==='fine'?2:3);
 if(key.endsWith('GravelGrade'))return supplyPhoto(val==='medium'?5:4);
 if(key.endsWith('MixedGrade'))return supplyPhoto(6);
 return null;
}
function materialThumb(photo){
 if(photo?.[0]==='furniture')return '<span class="mc-material-thumb" aria-hidden="true"><svg viewBox="0 0 64 64" width="100%" height="100%"><rect width="64" height="64" rx="8" fill="#e9e5df"/><rect x="18" y="4" width="28" height="25" rx="4" fill="#b9d1da" stroke="#82786c" stroke-width="2"/><rect x="9" y="37" width="46" height="22" rx="2" fill="#ae8057"/><path d="M10 48h44M28 43h8M28 53h8" stroke="#725236" stroke-width="2"/><rect x="6" y="32" width="52" height="7" rx="3" fill="#fff"/><path d="M24 33q8 7 16 0" fill="#c4d6db"/><path d="M32 32v-7q0-5 5-5v4" fill="none" stroke="#777" stroke-width="2"/></svg></span>';
 if(photo?.[0]==='shower'&&[0,1].includes(photo[1]))return '<span class="mc-material-thumb mc-shower" style="--mc-photo-x:'+(photo[1]*100)+'%;--mc-photo-y:0%" aria-hidden="true"></span>';
 if(!photo||!['masonry','supplies','drywall','installations'].includes(photo[0])||!Number.isInteger(photo[1])||photo[1]<0||photo[1]>=30)return '';
 const [sheet,i]=photo;
 return '<span class="mc-material-thumb mc-'+sheet+'" style="--mc-photo-x:'+(i%6*20)+'%;--mc-photo-y:'+(Math.floor(i/6)*25)+'%" aria-hidden="true"></span>';
}
function visualOptions(s,key,values){
 return values.map(([val,title])=>'<button type="button" class="mc-photo-option" data-mc="visual-select" data-field="'+esc(key)+'" data-key="'+esc(val)+'" aria-pressed="'+(String(val)===String(s[key]))+'">'+materialThumb(choicePhoto(s,key,val))+'<span>'+esc(title)+'</span></button>').join('');
}
function visualSummary(s,key,values){
 const item=values.find(([v])=>String(v)===String(s[key]))||values[0];
 return item?materialThumb(choicePhoto(s,key,item[0]))+'<span>'+esc(item[1])+'</span>':'<span>Sin opciones</span>';
}
function visualMaterialSelect(s,key,title,values,wide){
 return '<div class="mc-visual-wrap '+(wide?'wide':'')+'"><span class="mc-visual-label" id="mc-photo-label-'+key+'">'+esc(title)+'</span>'+
 '<span hidden class="mc-native-select"><select name="'+key+'">'+options(values,s[key])+'</select></span>'+
 '<details class="mc-visual-select" data-visual-field="'+key+'"><summary aria-describedby="mc-photo-label-'+key+'">'+visualSummary(s,key,values)+'</summary>'+
 '<div class="mc-photo-options">'+visualOptions(s,key,values)+'</div></details></div>';
}
function materialLinePhoto(x){
 const install=installationProductForRecord(x);if(install)return installationPhoto(install);
 const r=masonryFormats.find(r=>String(r[5])===String(x.ref))||masonryFormats.find(r=>String(x.name)===masonryLabel(r));
 if(r)return masonryPhoto(r);
 if(tileCatalog[x.ref])return ceramicPhoto(tileCatalog[x.ref]);
 const n=genericMaterialName(x.name).toLowerCase();
 if(/cemento blanco/.test(n))return supplyPhoto(1);
 if(/^cemento gris|^cemento\b/.test(n))return supplyPhoto(0);
 if(/^mezcla de (arena|áridos)/.test(n))return supplyPhoto(6);
 if(/^arena\b/.test(n))return supplyPhoto(n.includes('0–4')?3:2);
 if(/^grava\b/.test(n))return supplyPhoto(n.includes('12–20')?5:4);
 if(/^hormigón (seco|preparado)/.test(n))return supplyPhoto(n.includes('seco')?11:10);
 if(/^mortero cola|^adhesivo|^pegamento/.test(n))return supplyPhoto(28);
 if(/^mortero|^revoco/.test(n))return supplyPhoto(7);
 if(/^yeso |^pasta de agarre/.test(n))return supplyPhoto(9);
 if(/^placa /.test(n))return supplyPhoto(/fuego/.test(n)?14:/hidrófug|húmed/.test(n)?13:12);
 // Cada componente del tabique y del techo tiene su propia miniatura; no confundir canal con montante.
 if(/^perfil t-45/.test(n))return drywallPhoto(5);
 if(/^clip perimetral t-45/.test(n))return drywallPhoto(6);
 if(/^horquilla t-45/.test(n))return drywallPhoto(7);
 if(/^empalme t-45/.test(n))return drywallPhoto(8);
 if(/^varilla roscada/.test(n))return drywallPhoto(9);
 if(/^tuerca\b/.test(n))return drywallPhoto(10);
 if(/^arandela\b/.test(n))return drywallPhoto(11);
 if(/^anclaje de suspensión/.test(n))return drywallPhoto(12);
 if(/^fijación de perfil/.test(n))return drywallPhoto(13);
 if(/^montante\b/.test(n))return drywallPhoto(3);
 if(/^canal\b/.test(n))return drywallPhoto(4);
 if(/tornillo.*metal-metal/.test(n))return drywallPhoto(15);
 if(/tornillo/.test(n))return drywallPhoto(14);
 if(/cinta de juntas/.test(n))return drywallPhoto(16);
 if(/^pasta de juntas/.test(n))return drywallPhoto(17);
 if(/^banda acústica/.test(n))return drywallPhoto(18);
 if(/^banda estanca/.test(n))return drywallPhoto(19);
 if(/^sellador/.test(n))return drywallPhoto(20);
 if(/lana mineral/.test(n))return drywallPhoto(n.includes('40 mm')?21:n.includes('60 mm')?22:23);
 if(/^rodapié/.test(n))return drywallPhoto(26);
 if(/^cantonera/.test(n))return drywallPhoto(27);
 if(/^alicate de nivelación/.test(n))return drywallPhoto(28);
 if(/^rejuntado/.test(n))return drywallPhoto(29);
 if(/perfil|maestra/.test(n))return supplyPhoto(15);
 if(/cruceta|calzo|cuña/.test(n))return supplyPhoto(29);
 if(/porcelánico|gres|azulejo|baldosa|cerámica/.test(n)){
  const family=n.includes('porcelánico')?(n.includes('exterior')?'porcelExt':'porcel'):n.includes('pasta roja')?'roja':n.includes('pasta blanca')?'blanca':n.includes('exterior')?'gresExt':'gres';
  return ceramicPhoto({family,tags:['madera','mármol','piedra','cemento','decorativo'].filter(t=>n.includes(t))});
 }
 return null;
}
function systemComponents(s){return '';}
function installationFields(s,d){
 normalizeInstallation(s);
 const p=INSTALL_PRODUCTS[s.installProduct],m=measurements(d).find(x=>x.id===s.measurement),compatible=installationMeasurementUnit(m)===p.unit;
 const input=(key,title,placeholder='')=>'<label>'+title+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="12" name="'+key+'" value="'+esc(s[key]??'')+'" placeholder="'+placeholder+'"></label>';
 const select=(key,title,values)=>'<label class="wide">'+title+'<select name="'+key+'">'+options(values,s[key])+'</select></label>';
 const shownName=s.installName??(p.freeEntry?'':p.name),shownPrice=s.installUnitPrice??(p.freeEntry?'':installRefPrice(s,d,p));
 return '<h4>'+jobs[s.job]+' · Materiales</h4><small>Selecciona el material, la medida y cuántos necesitas. Fotos orientativas por familia cuando hay una imagen representativa.</small>'+
 '<div class="mc-grid">'+select('measurement','Medición de esta obra (opcional)',[['','Sin vincular'],...measurements(d).filter(x=>installationMeasurementUnit(x)).map(x=>[x.id,x.name+' · '+fmt(x.result)+' '+x.unit])])+
 visualMaterialSelect(s,'installFamily','Familia de materiales',Object.entries(installationFamilies(s)),true)+
 visualMaterialSelect(s,'installProduct','Material y medida',installationStateProducts(s,s.installFamily).map(x=>[x.id,x.showerPhoto!=null||x.freeEntry?x.name:x.name+' · '+euros(x.price)+' / '+x.unit]),true)+
 '<label class="wide">Nombre del material (marca y modelo opcionales)<input name="installName" type="text" maxlength="120" value="'+esc(shownName)+'" placeholder="'+esc(p.name)+'"></label>'+
 (p.dimensions?'<label>'+(p.showerPhoto===0?'Largo':'Ancho')+' (cm)<input name="installDimA" type="text" inputmode="decimal" maxlength="8" value="'+esc(s.installDimA??p.dimensions[0])+'"></label><label>'+(p.showerPhoto===0?'Ancho':'Alto')+' (cm)<input name="installDimB" type="text" inputmode="decimal" maxlength="8" value="'+esc(s.installDimB??p.dimensions[1])+'"></label>':'')+
 (p.unit==='m'?select('installPack','Formato de compra',p.packs.map(n=>[n,n===1?'Por metro suelto':'Formato completo de '+n+' m · '+euros(cents(p.price*n))])):'')+
 '<label class="wide">Precio de compra sin IVA (€ / '+(Number(s.installPack)>1?'formato':p.unit)+')<input name="installUnitPrice" type="text" inputmode="decimal" maxlength="12" value="'+esc(String(shownPrice).replace('.',','))+'"></label>'+
 input('installAmount',p.unit==='m'?'Longitud por tramo (m)':p.unit==='ud'?'Unidades por grupo':'Cantidad por grupo ('+p.unit+')',p.unit==='m'?'Ej. 12,5':'Ej. 3')+input('installRepeat','Tramos / grupos','1')+
 (p.unit==='m'?input('installWaste','Merma (%)','5'):'')+
 (m?'<div class="wide">'+(compatible?btn('installUseMeasure','Usar '+fmt(m.result)+' '+m.unit+' de la medición','mc-link'):'<small>La unidad de esta medición no coincide con este material. Introduce su cantidad manualmente.</small>')+'</div>':'')+
 '<div class="wide">'+btn('installAdd',s.installEditing?'Actualizar material':'Añadir material a la lista','mc-main')+btn('installCancel','Limpiar entrada','mc-link')+'</div></div>'+
 (s.installRows.length?'<div class="mc-install-list"><h4>Materiales añadidos · '+s.installRows.length+'</h4>'+s.installRows.map(r=>{const x=INSTALL_PRODUCTS[r.product];return '<div class="mc-row"><div class="mc-material-name">'+materialThumb(installationPhoto(x))+'<b>'+esc(x?installRowName(x,r):'Material no disponible')+'</b></div><small>'+fmt(r.amount,3)+' '+(x?.unit||'')+' × '+fmt(r.repeat)+(x?.unit==='m'?' · '+fmt(r.waste)+' % merma'+(r.pack>1?' · formato '+fmt(r.pack)+' m':''):'')+(r.measured?' · Medición vinculada':'')+' · '+euros(installRefPrice(s,d,x,r))+' / '+(r.pack>1?'formato':x.unit)+'</small><div class="mc-actions">'+btn('installEdit','Editar','mc-link',r.id)+btn('installDelete','Quitar','mc-danger',r.id)+'</div></div>'}).join('')+'</div>':'')+
  (s.job==='miscellaneous'?'<small>Escribe el nombre exacto de cualquier material y su precio de compra. Para un trabajo no catalogado, utiliza Otro trabajo en Mano de obra.</small>':s.job==='bathroom'?'<small>Comprueba las medidas y el modelo antes de comprar.</small>':'<small>Las secciones, protecciones, diámetros y compatibilidad los determina el profesional. Esta lista no dimensiona ni comprueba instalaciones.</small>');
}
function fields(s,d){
 if(installationJob(s.job))return installationFields(s,d);
 const label=(title,body,wide=true)=>'<label class="'+(wide?'wide':'')+'">'+title+body+'</label>';
 const input=(key,title,placeholder='',wide=false,type='decimal')=>label(title,'<input autocomplete="off" type="text" inputmode="'+type+'" maxlength="'+(type==='text'?65:12)+'" name="'+key+'" value="'+esc(s[key]??'')+'" placeholder="'+esc(placeholder)+'">',wide);
 const select=(key,title,values,wide=true)=>materialPhotoKeys.has(key)?visualMaterialSelect(s,key,title,values,wide):label(title,'<select name="'+key+'">'+options(values,s[key])+'</select>',wide);
 const settings=(body,summary='Ajustes avanzados')=>'<details class="wide mc-more" '+(s.more?'open':'')+'><summary>'+summary+'</summary><div class="mc-grid">'+body+'</div></details>';
 const saved=measurements(d),isFloor=floor(s);
 const modes=s.job==='ceiling'?[['size','Largo × ancho'],['direct','m² + lado'],['saved','Medición']]:[['direct','m² directos'],['size',isFloor?'Largo × ancho':'Largo × alto'],['saved','Medición']];
 if(!isFloor&&!tiles(s))modes.push(['perimeter','Perímetro']);
 let dims='';
 if(s.mode==='saved'){
  dims=select('measurement','Medición de la obra',[['','Elegir medición'],...saved.map(m=>[m.id,m.name+' · '+fmt(m.result)+' '+m.unit])]);
  dims+='<small class="wide">'+(s.measurement?'Se usan los m² netos guardados, sin volver a restar huecos.':'Para usar dimensiones, selecciona una medición o introduce los m² directamente.')+'</small>';
 }else{
  dims=s.mode==='direct'?input('area','Superficie (m²)','Ej. 11,33',true):
   input('length',s.mode==='perimeter'?'Perímetro (m)':'Largo (m)','4,50')+input('height',isFloor?'Ancho (m)':'Alto (m)','2,50');
  if(s.job!=='ceiling')dims+=input('open',isFloor?'Descontar (m²)':'Huecos (m²)','0');
 }
 if(s.job==='ceiling'){
  if(s.mode!=='size')dims+=input('length','Medida de uno de los lados del techo (m)','Ej. 4,50',true)+'<small class="wide">Mide de pared a pared (no la altura). La aplicación calcula el otro lado a partir de los m². Solo para techos rectangulares. Divide las formas irregulares en tramos y revisa sus perímetros.</small>';
  else dims+='<small class="wide">Mide el largo y ancho de una sola estancia rectangular; la altura de la habitación no interviene en la superficie.</small>';
 }
 if(s.job==='drywall'&&['direct','saved'].includes(s.mode))dims+=input('height','Alto (m)','2,50');
 dims+=input('waste','Merma (%)','0 a 30');
 let body='',more='';
 if(isMason(s)){
  const all=masonryFormats.filter(r=>block(r)===(s.job==='block'));
  const selected=all.filter(r=>family(r)===s.family);
  const fam=[...new Set(all.map(family))];
  body='<div class="wide mc-find"><input type="search" name="query" placeholder="Buscar por nombre o medida" aria-label="Buscar pieza" autocomplete="off" value=""><div id="mcMatches" hidden></div></div>';
  const stars=all.filter(r=>favorites().includes(String(r[5])));
  if(stars.length)body+='<div class="wide mc-stars">'+stars.map(r=>btn('piece',materialThumb(masonryPhoto(r))+'<span>★ '+esc(blockName(r))+'</span>','mc-photo-result',r[5])).join('')+'</div>';
  body+=select('family','Familia',pairs([...fam,'A medida']));
  if(s.Format==='custom'){
   body+=input('PieceName','Nombre de la pieza','Ej. Bloque especial',true,'text')+input('PieceL','Largo (cm)')+input('PieceH','Alto (cm)')+input('PieceT','Espesor (cm)');
  }else{
   body+=select('Format','Largo × alto × espesor',selected.map(r=>[r[5],blockName(r)]));
   const row=selected.find(r=>String(r[5])===s.Format);
   body+='<div class="wide mc-line"><small>'+(s.Module==='real'?'Medida real':'Con junta incluida')+'</small>'+btn('favorite',favorites().includes(s.Format)?'★ Quitar':'☆ Favorito','mc-link')+'</div>';
  }
  body+=select('Binder','Agarre',[['mix','Cemento y arena'],...Object.entries(masonryProducts).filter(([,p])=>p.length>3).map(([k,p])=>[k,p[0]]),['none','Solo piezas']]);
  if(s.Binder==='mix')body+=select('Sand','Arena',[['small','Sacos de 25 kg'],['big','Sacas de 1.000 kg'],['bulk','Granel (m³)']]);
  if(globalThis.LQDDLintels){
   const L=globalThis.LQDDLintels;
   body+='<details class="wide mc-tile-catalog" '+(s.lintelRef?'open':'')+'><summary>Dintel / viga (opcional)</summary><div class="mc-grid">'+
    select('lintelRef','Pieza',[['','Sin dintel'],...L.catalog.map(p=>[p.ref,L.label(p)+' · '+p.gross.toFixed(2).replace('.',',')+' € IVA']),['custom','Otro cargadero / viga']])+
    (s.lintelRef?input('lintelCount','Unidades')+input('lintelRequired','Longitud total necesaria (m)','Incluye apoyos',true)+(s.lintelRef==='custom'?input('lintelCustomName','Nombre','Ej. perfil metálico',true,'text')+input('lintelCustomLength','Longitud de la pieza (m)')+input('lintelCustomGross','Precio por pieza con IVA (€)'):''):'')+
    '<small class="wide">Solo añade aquí los dinteles que no estén ya incluidos desde Planos. '+esc(L.warning)+'</small></div></details>';
  }
  more=select('Bond','Colocación',[['normal','Como se indica'],['rotate','Intercambiar alto y espesor'],['header','A tizón · girar largo y espesor']])+
   select('Module','Medidas',[['real','Reales · sumar juntas'],['nominal','Modulares · junta incluida']])+
   input('JointH','Junta horizontal (mm)')+input('JointV','Junta vertical (mm)');
  if(s.Binder==='mix')more+=select('Mix','Cemento : arena (volumen)',pairs(['1:3','1:4','1:5','1:6']))+(s.Sand!=='bulk'?input('SandDensity','Arena (kg/m³)','',true):'')+input('Litres','Mortero según ficha (l/m²)','Automático por juntas',true);
  else if(s.Binder!=='none')more+=input('BinderRate','Consumo (kg/l)','',true)+input('Override','Consumo según ficha (kg/m²)','Automático por juntas',true);
 }else if(s.job==='ceiling'){
  body='<div class="wide mc-system-heading">'+materialThumb(drywallPhoto(25))+'<div><strong>Techo continuo suspendido · T-45 / 400</strong><small>Una placa N de 12,5 mm · interior seco · horquillas y varilla M6 · acabado de juntas Q2.</small></div></div>'+
   input('ceilingDrop','Descuelgue (cm)','Ej. 20',false)+select('ceilingDirection','Sentido de perfiles',[['length','A lo largo'],['width','A lo ancho']],false)+
   '<label class="wide mc-check"><input type="checkbox" name="ceilingInsulate" '+(s.ceilingInsulate?'checked':'')+'> '+materialThumb(drywallPhoto(23))+'<span>Añadir lana mineral de 50 mm</span></label>'+systemComponents(s)+
   '<small class="wide">Estimación de compra, no dimensionamiento estructural. Verifica soporte, anclajes, distancias, juntas y cargas antes de ejecutar. Sin clasificación de fuego acreditada; no válido para zonas húmedas o exterior. Precios orientativos editables por unidad de compra. Confirma los envases, la compatibilidad y las fijaciones con el almacén.</small>';
 }else if(s.job==='drywall'){
  body='<div class="wide mc-system-heading">'+materialThumb(drywallPhoto(24))+'<strong>Tabique de yeso laminado</strong></div>'+select('board','Placa (cm)',Object.entries(boards).map(([k,b])=>[k,b[0]]))+select('sides','Revestimiento',[[1,'Una cara'],[2,'Dos caras']],false)+select('profile','Perfil (mm)',[[48,'48 mm'],[70,'70 mm'],[90,'90 mm']],false)+select('profileLength','Longitud montante (m)',[[2.5,'2,50 m'],[2.6,'2,60 m'],[2.8,'2,80 m'],[3,'3,00 m'],[3.5,'3,50 m'],[4,'4,00 m']])+select('spacing','Separación de montantes (cm)',pairs([40,60]))+'<label class="wide mc-check"><input type="checkbox" name="insulate" '+(s.insulate?'checked':'')+'> '+materialThumb(drywallPhoto(Number(s.profile)===48?21:22))+'<span>Añadir lana mineral ('+(Number(s.profile)===48?'40':'60')+' mm)</span></label>'+systemComponents(s);
 }else if(tiles(s)){
  const selected=tileProduct(s),spacing=s.tileSpacing||'none',level=spacing.startsWith('level');
  const check=(key,title)=>'<label class="wide mc-check"><input type="checkbox" name="'+key+'" '+(s[key]?'checked':'')+'> '+title+'</label>';
  const catalog=availableTiles(s);
  const familyOptions=[...new Set(catalog.map(([,p])=>p.family))].map(k=>[k,tileFamilies[k]]);
  const finishOptions=[...new Set(catalog.flatMap(([,p])=>p.tags))].sort((a,b)=>a.localeCompare(b,'es')).map(v=>[v,v[0].toUpperCase()+v.slice(1)]);
  const browse=tileFormState(s);
  body='<div class="wide"><strong>Catálogo de cerámica · '+catalog.length+' opciones</strong><small style="display:block">Elige el tipo y el formato una sola vez. Precios orientativos sin IVA, editables en el desglose.</small>'+(s.job==='tileWall'?'<small>Para piezas pesadas o de exterior, verifica que el formato, adhesivo y soporte sean aptos para colocación vertical.</small>':'')+'</div>'+
   select('tileManualFamily','Tipo de cerámica',[['','Genérica'],...familyOptions])+
   select('texture','Formato (cm)',[['','Elige el formato'],...tileFormats.map(v=>[v,v==='custom'?'Otro formato (personalizado)':formatLabel(v)])])+
   (s.texture==='custom'?select('tileDimensionUnit','Unidad del tamaño',[['m','Metros (m) · 0,20 × 1,20'],['cm','Centímetros (cm) · 20 × 120']])+input('tw','Ancho ('+s.tileDimensionUnit+')',s.tileDimensionUnit==='m'?'0,20':'20')+input('th','Largo ('+s.tileDimensionUnit+')',s.tileDimensionUnit==='m'?'1,20':'120')+
    '<small class="wide" id="mcTileDimensions" aria-live="polite">'+esc(customTileHint(s))+'</small><button type="button" class="wide mc-link" id="mcTileUseMetres" data-mc="tileUseMetres" '+(tileMetreSuggestion(s)?'':'hidden')+'>Estas medidas son metros: corregir unidad</button>':'')+
   '<details class="wide mc-tile-catalog" '+(s.tileBrowse?'open':'')+'><summary>Elegir envase del catálogo (opcional)</summary><div class="mc-grid">'+
   input('tileQuery','Buscar cerámica por acabado','Ej. gris, roble, mate',true,'text')+
   select('tileFinishFilter','Acabado / aspecto',[['','Todos'],...finishOptions])+
   '<div class="wide mc-line"><small id="mcTileCount" aria-live="polite">'+esc(tileCountText(browse))+'</small>'+btn('tileClear','Quitar filtros','mc-link')+'</div>'+
   select('tileProduct','Envase y precio',tileChoiceOptions(browse))+
   '</div></details>'+
   (selected?'<small class="wide">Caja de aprox. '+selected.pack+' piezas · '+fmt(selected.coverage,4)+' m² · '+euros(selected.price)+' sin IVA/caja · '+euros(selected.price/selected.coverage)+'/m² orientativo. Precio editable en el desglose.</small>':
   input('tileManualName','Descripción (opcional)','Ej. acabado mate',true,'text')+input('pack','Piezas por caja','Opcional')+input('tileManualCoverage','m² reales por caja','Opcional · según envase')+
   '<small class="wide">Si no hay un envase de catálogo o no lo necesitas, el cálculo usa el tipo y formato indicados arriba. Puedes editar el precio por m² y completar los datos de la caja.</small>')+
   select('glue','Adhesivo · 25 kg',pairs(Object.keys(glues)))+input('glueRate','Adhesivo (kg/m²)','4')+
   check('tileDouble','Doble encolado (consumo adicional)')+(s.tileDouble?input('tileBackRate','Extra reverso (kg/m²)'): '')+
   select('tileSpacing','Crucetas o calzos de nivelación',tilePlacement)+
   '<h4 class="wide">Cuñas (opcional)</h4>'+
   check('tileWedges','Comprar cuñas reutilizables · bolsa 300 ud')+
   (s.tileWedges?input('tileWorkArea','m² colocados a la vez','Toda la superficie',true)+'<small class="wide">Comprueba que son compatibles con tus calzos.</small>':'<small class="wide">Si ya tienes cuñas, no necesitas añadirlas.</small>')+
   (level||s.tileWedges?check('tilePliers','Añadir alicate de nivelación'):'')+
   select('tileGroutMode','Consumo de rejuntado',[['auto','Automático · por dimensiones de junta'],['manual','Indicar kg/m²']])+
   (s.tileGroutMode==='auto'?(spacing==='none'?input('tileJointWidth','Ancho de junta (mm)'):'')+input('tileJointDepth','Profundidad de junta (mm)'):input('grout','Junta (kg/m²)'))+
   '<h4 class="wide">Remates opcionales</h4>'+
   (isFloor?input('tileSkirtingLength','Rodapié (m lineales netos)','0 · descontar puertas',true):'')+
   input('tileTrimLength','Cantoneras / perfiles (m lineales)','0',true)+input('tileSealLength','Sellado elástico (m lineales)','0',true)+
   '<small class="wide">Introduce las longitudes reales de remate. Si no las necesitas, déjalas vacías. Selecciona la junta, el adhesivo y el perfil adecuados para la baldosa y el soporte.</small>';
  more=(spacing.startsWith('cross')?input('tileCrossPerPiece','Crucetas previstas por pieza'):'')+
   (s.tileGroutMode==='auto'?input('tileGroutFactor','Factor de consumo del rejuntado','Consulta ficha'):'')+
   (isFloor?input('tileSkirtingPiece','Largo de rodapié (cm)')+input('tileSkirtingHeight','Alto de rodapié (cm)')+input('tileSkirtingPack','Piezas por pack de rodapié'):'')+
   input('tileTrimBar','Largo de barra de perfil (m)')+input('tileSealYield','Sellador (m/cartucho)')+
   '<small class="wide">El cálculo por superficie no sustituye un despiece real. Nivelación: previsión por bordes compartidos según geometría de colocación; revisa cortes y encuentros. Rejuntado: volumen aproximado y factor del producto. Sellador: ajusta el rendimiento según sección de junta.</small>';
 }else if(wetJob(s)){
  const cementFields=prefix=>select(prefix+'CementType','Tipo de cemento',Object.entries(cementTypes).map(([k,p])=>[k,p[0]]))+select(prefix+'CementPack','Cemento · peso del saco (kg)',pairs([20,25,35,50]));
  const aggregateFields=(prefix,title,grades)=>select(prefix+'Grade','Tipo de '+title,Object.entries(grades).filter(([k])=>k!=='legacy'||s[prefix+'Grade']==='legacy'))+select(prefix+'Format','Compra de '+title,aggregateFormats)+(s[prefix+'Format']!=='bulk'?input(prefix+'Density','Densidad aparente (kg/m³)'):'');
  const check=(key,title)=>'<label class="wide mc-check"><input type="checkbox" name="'+key+'" '+(s[key]?'checked':'')+'> '+title+'</label>';
  if(s.job==='render'){
   body=select('renderType','Tipo de enfoscado',[['standard','Mortero preparado · normal'],['hydro','Mortero preparado · hidrófugo'],['fine','Revoco fino preparado'],['lime','Mortero de cal preparado'],['site','Preparar en obra · cemento y arena']])+input('renderDepth','Espesor medio (cm)','',true);
   if(s.renderType==='site')body+=cementFields('render')+aggregateFields('renderSand','arena',sandGrades)+select('renderMix','Dosificación cemento : arena (volumen)',pairs(['1:3','1:4','1:5','1:6']))+'<small class="wide">Se calcula el volumen de mortero y se convierte en sacos de cemento y arena o m³ a granel. Confirma la dosificación y el rendimiento en obra.</small>';
   else body+=input('renderRate','Consumo (kg/m² por cm)')+select('renderPack','Peso del saco (kg)',pairs([20,25,30]));
   if(s.renderType==='site')more=input('renderDryFactor','Factor de volumen seco','1,33')+input('renderCementDensity','Densidad aparente del cemento (kg/m³)','1440');
  }else if(s.job==='gypsum'){
   body=select('gypsumType','Tipo de yeso',Object.entries(gypsumProducts).map(([k,p])=>[k,p.name]))+select('gypsumPack','Peso del saco (kg)',pairs([15,17,20,25,30]))+input('gypsumDepth','Espesor (cm)')+input('gypsumRate','Consumo (kg/m² por cm)');
   body+=s.gypsumType==='fine'?'<small class="wide">Solo acabado fino sobre un soporte preparado: 0,2 cm equivalen a 2 mm. Comprueba el espesor de la ficha.</small>':check('gypsumFinish','Añadir capa de acabado en yeso fino');
   if(s.gypsumFinish&&s.gypsumType!=='fine')body+=select('gypsumFinishPack','Peso del saco de yeso fino (kg)',pairs([15,17,20,25,30]))+input('gypsumFinishDepth','Espesor de acabado (cm)','0,2')+input('gypsumFinishRate','Consumo fino (kg/m² por cm)','10')+'<small class="wide">La capa fina se suma al guarnecido, con sacos y precio independientes.</small>';
   if(s.gypsumType==='normal')body+='<small class="wide">El yeso rápido es habitual en recibidos y reparaciones; verifica que el producto elegido sea apto para revestir toda la superficie.</small>';
  }else{
   body=select('concreteType','Forma de preparar el hormigón',[['plant','Preparado de planta'],['dry','Hormigón seco · sacos preparados'],['site','Mezcla en obra · cemento, arena y grava'],['mixed','Mezcla en obra · cemento y árido mezclado']])+input('depth','Espesor (cm)','',true);
   if(s.concreteType==='dry')body+=select('concreteDryPack','Peso del saco (kg)',pairs([20,25,30]))+input('concreteDryRate','Consumo de mezcla seca (kg/m³)','2200',true)+'<small class="wide">Ajusta los kg/m³ al rendimiento de la ficha del saco elegido.</small>';
   if(['site','mixed'].includes(s.concreteType)){
    body+=cementFields('concrete')+input('cement','Cemento (kg por m³ de hormigón)','',true);
    if(s.concreteType==='site')body+=aggregateFields('concreteSand','arena',sandGrades)+input('sand','Arena suelta (m³ por m³)','',true)+aggregateFields('concreteGravel','grava',gravelGrades)+input('gravel','Grava suelta (m³ por m³)','',true);
    else body+=aggregateFields('concreteMixed','árido mezclado',mixedGrades)+input('concreteMixedVolume','Árido suelto (m³ por m³)','',true);
    body+='<small class="wide">Previsión de compra con dosificación editable. No acredita resistencia ni es apta para dimensionar hormigón estructural. En elementos estructurales usa la composición prescrita en el proyecto y sus controles. No incluye transporte, bombeo ni agua.</small>';
   }
  }
 }

 return '<h4>Superficie</h4>'+buttons(s,'mode',modes)+'<div class="mc-grid">'+dims+'</div>'+
 '<div class="mc-line">'+btn('voice','Dictar medidas','mc-link')+'<small id="mcVoice">Ej. 4,50 por 2,50</small></div>'+
 '<h4>'+jobs[s.job]+'</h4><small>Fotos orientativas por tipo y acabado; consulta las medidas y referencias indicadas.</small><div class="mc-grid">'+body+(more?settings(more):'')+'</div>';
}
const favorites=()=>{try{return JSON.parse(localStorage.getItem(accountKey('lqdd-mc-favorites'))||'[]')}catch{return []}};
const allMeasurements=d=>pending()&&!d.measurements.some(m=>m.id===pending().id)?[...d.measurements,pending()]:d.measurements;
const measurements=d=>zoneRecords(d,allMeasurements(d));
function render(){
 return '<section id="mc" class="module-panel"><div class="mc-line"><h3>Calculadora de materiales</h3>'+btn('reset','Nuevo cálculo','mc-link')+'</div><div class="mc-tabs mc-nav">'+btn('tab','Calcular','on','calc')+btn('tab','Guardados','','saved')+btn('tab','Lista de compra','','shop')+'</div>'+
 '<div id="mcMsg" role="status"></div><div id="mcCalc"><div id="mcJobs"></div><form novalidate id="mcForm"></form><div id="mcPreview"></div></div><div id="mcRecords" hidden></div></section>';
}
const groupKey=materialGroupKey;
const groups=materialGroups;
const shopping=aggregateShopping;
const moneyKey=(s,x)=>keyFor(x);
function quote(s,d,result){
 for(const x of result.items){
  const k=moneyKey(s,x);
  const old=d.materials.slice().reverse().find(m=>neutralPriceKey(m.priceKey||keyFor(m))===k&&Number.isFinite(number(m.unitPrice)));
  const price=s.prices[k]??d.materialPriceDefaults?.[k]??neutralPrices(d.materialPriceDefaults)[k]??old?.unitPrice??d.materialPriceDefaults?.[x.name]??x.referencePrice;
  const lintel=globalThis.LQDDLintels?.find(x.ref),verified=lintel?[lintel.net,lintel.url,lintel.checked]:checkedPrices[x.ref];
  x.priceLink=lintel?.url||'';
  x.checkedPrice=verified?.[0];x.checkedPriceDate=verified?.[2]||'21/12/2026';
  x.unitPrice=price==null?'':price;x.priceKey=k;applyPurchaseQuantity(s,x);
 }
 return result;
}
const priceOK=x=>qty(x)===0||Number.isFinite(number(x.unitPrice));
const quantityLabel=x=>fmt(qty(x),6)+' '+esc(materialQuantityUnit(x,qty(x)));
function installationDisplayName(x){return installationProductForRecord(x)?String(x.name||''):genericMaterialName(x.name)}
function detail(x,i,edit=false){
 const unit=esc(materialPurchaseUnit(x));
 return '<div class="mc-row"><div class="mc-line mc-material-line"><span class="mc-material-name">'+materialThumb(materialLinePhoto(x))+'<b>'+esc(installationDisplayName(x))+'</b></span><strong data-purchase-label="'+i+'">'+quantityLabel(x)+'</strong></div>'+
 (edit?'<label>Cantidad a utilizar / comprar ('+unit+')<input type="text" inputmode="decimal" autocomplete="off" maxlength="16" data-purchase-quantity="'+i+'" aria-label="Cantidad de '+esc(installationDisplayName(x))+'" placeholder="'+esc(String(x.recommendedQuantity??qty(x)).replace('.',','))+'" value="'+esc(qty(x)===(x.recommendedQuantity??qty(x))?'':String(qty(x)).replace('.',','))+'"></label><small>Recomendado: '+fmt(x.recommendedQuantity??qty(x),6)+' '+unit+' · 0 = no incluir · vacío = automático.</small>':'')+
 (x.packInfo?'<small style="display:block">'+esc(x.packInfo)+'</small>':'')+
 (x.tileBoxArea?'<small data-tile-rate="'+i+'">'+(priceOK(x)?euros(num(x.unitPrice)/x.tileBoxArea)+' / m² de cerámica comprada · sin IVA':'')+'</small>':'')+
 (x.insulationPackArea?'<small>'+fmt(x.insulationArea,3)+' m² netos · '+'<span data-insulation-quantity="'+i+'">'+fmt(qty(x)*x.insulationPackArea,3)+'</span> m² comprados en paquetes completos (incluida merma). Precio por paquete de '+fmt(x.insulationPackArea,3)+' m².</small>':'')+
 (globalThis.LQDDLintels?.find(x.ref)?'<small><a href="'+esc(globalThis.LQDDLintels.find(x.ref).url)+'" target="_blank" rel="noopener noreferrer">Ficha de Obramat</a></small>':'')+
 (x.checkedPrice!=null?'<small>Precio orientativo · '+euros(x.checkedPrice)+' sin IVA · '+esc(x.checkedPriceDate||'21/12/2026')+'</small>':'<small>Estimación editable</small>')+
 '<div class="mc-line">'+(edit?'<label>€ / '+unit+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="12" data-price="'+i+'" aria-label="Precio de '+esc(installationDisplayName(x))+'" placeholder="Indica precio" value="'+esc(String(x.unitPrice).replace('.',','))+'"></label>':'<small>'+fmt(x.unitPrice,5)+' € / '+unit+'</small>')+
 '<b data-cost="'+i+'">'+(priceOK(x)?euros(cost(x)):'Pendiente')+'</b></div></div>';
}
const messages={lintel:'Revisa las unidades, la longitud total, la pieza y el precio del dintel.',installCustom:'Revisa el nombre, las dimensiones y el precio de compra. Indica un precio válido (puede ser 0).',installEmpty:'Añade al menos un material a la lista para calcular su coste.',installQuantity:'Revisa cantidad, tramos, formato y merma. Para piezas, introduce unidades enteras.',aggregateFormat:'Selecciona una granulometría y formato de compra válidos.',renderMix:'Selecciona una proporción de cemento y arena válida.',renderDryFactor:'El factor de volumen seco debe estar entre 1 y 2.',gypsumFinishDepth:'Revisa el espesor de la capa fina en centímetros.',concreteDryRate:'Introduce el consumo de la mezcla seca en kg por m³ según la ficha técnica.',tileFormat:'Elige el formato de la cerámica para calcular los materiales.',ceilingDrop:'Indica un descuelgue entre 5 y 90 cm. Para descuelgues mayores, consulta otro sistema.',ceilingWidth:'Revisa las dimensiones rectangulares (entre 0,20 y 100 m).',ceilingSaved:'Elige una medición de superficie de una sola estancia rectangular, sin huecos descontados, o calcula por largo y ancho.',area:'Indica los m² de trabajo.',open:'Revisa el descuento. Debe ser inferior a la superficie.',waste:'La merma debe estar entre 0 y 30 %.',length:'Introduce la longitud en metros.',height:'Revisa la segunda medida.',pack:'Indica las piezas enteras de cada caja o deja el campo vacío.',tileDimensions:'El tamaño de la baldosa no es válido. Comprueba si lo has introducido en metros o centímetros. Corrige las medidas antes de calcular o presupuestar.',tileManualCoverage:'Para usar los m² reales por caja, indica también las piezas enteras por caja.',tileWorkArea:'Los m² trabajados simultáneamente deben ser inferiores o iguales a la superficie total.',tileSkirtingPack:'Indica el número entero de piezas de rodapié de cada pack.',joints:'Falta consumo. Indica las juntas o elige solo piezas.',JointH:'Junta horizontal entre 0 y 50 mm.',JointV:'Junta vertical entre 0 y 50 mm.',SandDensity:'Densidad de arena entre 500 y 2.500 kg/m³.'};
function previewActions(s,bill,editing,compare){
 const label=compare?'Cambiar referencia':s.job==='tileFloor'?'Comparar otra solería':s.job==='tileWall'?'Comparar otro alicatado':'Comparar';
 return '<div class="mc-actions">'+(bill.installation?'':btn('compare',label))+'<button type="button" class="mc-main" id="mcSave" data-mc="save" style="grid-column:1/-1">Guardar y enviar a presupuesto</button><button type="button" data-mc="saveLabour" style="grid-column:1/-1">Guardar e ir a mano de obra</button></div>';
}
function measurementJob(m){
 const name=String(m?.name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return installationJobFor(name)||(/techo|falso techo/.test(name)&&/pladur|carton yeso|yeso laminado/.test(name)?'ceiling':/bloques?/.test(name)?'block':/ladrillos?/.test(name)?'brick':/pladur|carton yeso|yeso laminado/.test(name)?'drywall':(/(?:en|in)?solad[oa]|en solado|soleria|pavimento/.test(name)&&!/alicat/.test(name))?'tileFloor':/alicat|azulejo/.test(name)?'tileWall':/enfosc/.test(name)?'render':/enlucido|yeso/.test(name)?'gypsum':/hormigon|solera/.test(name)?'concrete':null);
}
function mount(){
 const root=$('#mc');if(!root||root.mc)return;
 let d=dataFor();const active=d,q=selector=>$(selector,root),form=q('#mcForm');
 const storageKey=draftKey('materials');
 let s=restoreMaterialConfig(getDraft(storageKey)),tab='calc',bill=null,editing='',undo=null,compare=null,submitted='',recognizer=null;
 const msg=text=>{q('#mcMsg').textContent=text};
 const goto=el=>el?.scrollIntoView({block:'start',behavior:'smooth'});
 const measure=id=>allMeasurements(d).find(m=>m.id===id);
 function fromMeasurement(id){
  const m=measure(id);if(s.measurement!==id)s.quantityOverrides={};s.measurement=id;if(installationJob(s.job)){s.mode='install';if(s.installFromMeasure)s.installAmount='';s.installFromMeasure=false;for(const r of s.installRows||[]){if(r.measured){if(installationMeasurementUnit(m)===INSTALL_PRODUCTS[r.product]?.unit&&num(m.result)>0)r.amount=num(m.result);else r.measured=false}}return}s.mode='saved';s.area='';s.open=0;
  if(!m)return;
  s.structuralOpen=m.openingArea||0;s.area=m.unit==='m²'?m.result:'';
  if(s.job==='ceiling'){
   // Una superficie procedente de un plano puede tener longitud = perímetro; no inventar lado.
   s.length=!m.sourcePlan&&num(m.quantity||1)===1&&num(m.length)>0&&num(m.width)>0&&Math.abs(num(m.length)*num(m.width)-num(m.result))<.005?m.length:'';
   s.height='';
   return;
  }
  s.length=m.length||'';s.height=m.height||m.width||'';
  if(m.sourcePlan&&m.unit==='m²'&&m.category!=='wall'&&!floor(s)&&s.job!=='tileWall'){s.mode='perimeter';s.length=m.perimeter||(m.length&&m.width?2*(num(m.length)+num(m.width)):'');s.height=m.height||'';s.open=m.openingArea||0}
  else if(m.unit==='ml'||m.unit==='m'){s.mode='size';s.length=m.result;s.height=m.height||'';s.open=m.openingArea||0}
  if(m.unit==='m³'&&s.job==='concrete'&&m.height>0){s.mode='direct';s.area=+(m.result/m.height).toFixed(8);s.depth=+(m.height*100).toFixed(6)}
  if(s.job==='drywall'&&s.mode==='saved')s.height=m.height||m.width||'';
 }
 function refresh(){
  q('#mcCalc').inert=!activeZone(d)&&!editing&&!s.measurement;
  q('#mcJobs').innerHTML='<div class="mc-jobs">'+Object.entries(jobs).map(([k,name])=>btn('job',materialThumb(({brick:['masonry',1],block:['masonry',15],drywall:['drywall',24],ceiling:['drywall',25],tileWall:['supplies',18],tileFloor:['supplies',21],render:['supplies',8],gypsum:['supplies',9],concrete:['supplies',10],electricity:['installations',0],plumbing:['installations',15],bathroom:['shower',0],miscellaneous:['furniture',0]})[k])+'<span>'+esc(name)+'</span>',(k==='miscellaneous'?s.job==='bathroom'&&s.installFamily==='bathFurniture':k===s.job&&!(k==='bathroom'&&s.installFamily==='bathFurniture'))?'on':'',k)).join('')+'</div>';
  if(form.innerHTML)remember();
  syncTileSelection(s);form.innerHTML=fields(s,d);preview();
 }
 function remember(){
  s.more=!!q('.mc-more')?.open;const catalog=q('.mc-tile-catalog');if(catalog)s.tileBrowse=!!catalog.open;const components=q('.mc-system-components');if(components)s.systemComponentsOpen=!!components.open;
 }
 function total(){
  const bad=bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity),amount=sum(bill.items);
  q('#mcAmount').textContent=bad?'Faltan precios':euros(amount);
  q('#mcRate').textContent=bad?'Revisa cantidades y precios pendientes.':bill.installation?'Importe de compra · sin IVA':euros(amount/bill.area)+' / m² · sin IVA';
  for(const b of $$('[data-mc="saveBudget"],[data-mc="saveLabour"]',root))b.disabled=bad||!!submitted||!active;
  q('#mcSave').disabled=bad||!!submitted||!active;if(!active)q('#mcSave').textContent='Crea una obra para guardar';if(!bill.installation)q('[data-mc="compare"]').disabled=bad;
  if(compare&&!bill.installation){
   const diff=amount/bill.area-compare.rate;
   q('#mcDiff').textContent=compare.name+' · '+euros(compare.rate)+'/m²'+(bad?'':' · Actual: '+(diff>0?'+':'')+euros(diff)+'/m² de diferencia');
  }
 }
 function preview(){
  const box=q('#mcPreview');bill=null;
  try{
   if(s.mode==='saved'&&measure(s.measurement)?.unit!=='m²')throw new RangeError('saved');
   if(s.job==='ceiling'&&s.mode==='saved'){
    const m=measure(s.measurement);
    if(m.directTotal||num(m.quantity||1)!==1||num(m.openingArea)>0||m.category==='wall')throw new RangeError('ceilingSaved');
   }
   bill=quote(s,d,compute(s));
  }catch(e){
   if(!(e instanceof RangeError))throw e;
   const hint=e.message==='saved'?'Elige una medición en m² o utiliza m² directos.':e.message==='height'&&s.job==='drywall'?'Indica la altura del tabique. La altura no puede superar la longitud del montante seleccionado.':messages[e.message]||'Revisa el formato, las dimensiones y los consumos de la pieza.';
   box.innerHTML='<p class="mc-help">'+hint+'</p>';return;
  }
  box.innerHTML='<div class="mc-total"><span>'+(bill.installation?bill.items.length+' referencias de compra':fmt(bill.area,4)+' m² netos · '+fmt(bill.waste)+' % merma')+'</span><strong id="mcAmount"></strong><span id="mcRate"></span></div>'+
   '<p class="mc-help">'+esc(bill.note)+'</p>'+
   (compare?'<div class="mc-line"><small id="mcDiff"></small>'+btn('stopCompare','Cerrar comparación')+'</div>':'')+
   '<details '+(bill.installation||['ceiling','drywall'].includes(s.job)||tiles(s)||wetJob(s)||bill.items.some(x=>!priceOK(x))?'open':'')+'><summary>Desglose y precios · '+bill.items.length+' materiales</summary>'+bill.items.map((x,i)=>detail(x,i,true)).join('')+'</details>'+
   '<p class="mc-help">Precios orientativos sin IVA por unidad de compra. Comprueba precio, rendimiento y formato antes de comprar. Se guardan con el cálculo.</p>'+
   
   '<label>Nombre del cálculo<input id="mcTitle" maxlength="65" placeholder="'+esc(defaultTitle())+'" value="'+esc(s.title)+'"></label>'+
   previewActions(s,bill,editing,compare);
  total();
 }
 function defaultTitle(){return jobs[s.job]+' · '+(measure(s.measurement)?.name||(bill.installation?'Lista de compra':fmt(bill.area)+' m²'))}
 function switchTab(next){
  tab=next;
  for(const b of $$('[data-mc="tab"]',root))b.classList.toggle('on',b.dataset.key===tab);
  q('#mcCalc').hidden=tab!=='calc';q('#mcRecords').hidden=tab==='calc';const newButton=q('[data-mc="reset"]');if(newButton)newButton.hidden=tab!=='calc';
  if(tab==='calc')refresh();else records();
 }
 const budgetMatches=(x,k)=>x.source==='materials-calculation'&&x.sourceId===k||x.calculationGroupId===k||k==='single-'+x.materialId;
 const hasBudget=k=>d.budget.some(x=>budgetMatches(x,k));
 const budgetReview=k=>d.budget.some(x=>budgetMatches(x,k)&&x.needsMaterialReview);
 const {shoppingZoneLines,shoppingChecklistTotals}=globalThis.LQDDMaterialQuantities;
 const buy=()=>shoppingZoneLines(d,zoneFor);
 const zoneCaption=z=>z==='Varios'?'Sin zona asignada':z;
 const shopQuantity=(n,u)=>fmt(n,6)+' '+(n===1?u:({ud:'uds.',saco:'sacos',saca:'sacas',caja:'cajas',bolsa:'bolsas',paquete:'paquetes'})[u]||u);
 const shopPrice=(x)=>fmt(x.unitPrice,5)+' € / '+shopUnit(x);
 const shopUnit=materialPurchaseUnit;
 const shopNote=x=>x.purchased?'Comprado · '+shopQuantity(x.purchasedQuantity,shopUnit(x)):x.purchasedQuantity>0?'Ya has marcado '+shopQuantity(x.purchasedQuantity,shopUnit(x))+' como comprados.':x.calculated===0?'Stock suficiente · no necesitas comprar':x.pack?fmt(x.packages)+' '+(x.packages===1?'paquete':'paquetes')+' de '+shopQuantity(x.pack,shopUnit(x)):x.tileBoxArea?'Compra por cajas completas':'Compra suelta';
 const shopAlternative=x=>x.alt!==''?'Otra oferta: '+euros(qty(x)*num(x.alt))+' · '+(cost(x)>=qty(x)*num(x.alt)?'Ahorro ':'Coste adicional ')+euros(Math.abs(cost(x)-qty(x)*num(x.alt))):'';
 function inventoryRow(x,i){
  const u=shopUnit(x),unit=esc(u);
  const field=(key,label,value,placeholder)=>'<label>'+label+'<input autocomplete="off" type="text" inputmode="decimal" maxlength="16" data-stock="'+key+'" data-pos="'+i+'" value="'+esc(String(value??'').replace('.',','))+'" placeholder="'+esc(placeholder)+'"></label>';
  return `<article class="mc-shop-row" data-shop-row="${i}" style="opacity:${x.purchased?'.58':'1'}"><label style="display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer;font-weight:700"><input type="checkbox" data-shop-check="${i}" aria-label="Comprado en ${esc(zoneCaption(x.zone))}: ${esc(installationDisplayName(x))}" style="width:24px;height:24px;flex:none;accent-color:#f1aa54" ${x.purchased?'checked':''} ${qty(x)===0?'disabled':''}>Comprado</label><h4 class="mc-material-name" data-shop="name" style="text-decoration:${x.purchased?'line-through':'none'}">${materialThumb(materialLinePhoto(x))}<span>${esc(installationDisplayName(x))}</span></h4><small>Precio del cálculo: ${fmt(x.originalUnitPrice,5)} € / ${unit}</small>
  <div class="mc-shop-metrics">
   <div><small>Necesitas</small><strong data-shop="required">${shopQuantity(x.required,u)}</strong><small class="mc-shop-value-label">Valor necesario</small><b class="mc-shop-value" data-shop="requiredValue">${euros(x.requiredValue)}</b></div>
   <div><small>En almacén</small><strong data-shop="stock">${shopQuantity(x.stock,u)}</strong><small class="mc-shop-value-label">Valor del stock utilizado</small><b class="mc-shop-value" data-shop="stockValue">${euros(x.stockValue)}</b></div>
   <div class="mc-shop-buy"><small>Pendiente de comprar</small><strong data-shop="buy">${shopQuantity(x.pendingQuantity,u)}</strong></div>
   <div class="mc-shop-buy"><small>Importe pendiente</small><strong data-shop="cost">${euros(x.pendingValue)}</strong></div>
  </div>
  <div class="mc-shop-price"><span>Precio de compra</span><strong data-shop="price">${shopPrice(x)}</strong></div>
  <div class="mc-shop-edit no-print">
  ${field('stock','En almacén ('+unit+')',x.stockInput,'0')}
  ${field('price','Precio de compra (€ / '+unit+')',x.priceInput||String(x.originalUnitPrice),String(x.originalUnitPrice).replace('.',','))}
  </div>
  <small data-shop="note">${shopNote(x)}</small>
  ${x.legacyUnassigned?'<small data-shop="legacy">Antes, en toda la obra: stock '+shopQuantity(x.legacyStock,u)+' · comprado '+shopQuantity(x.legacyPurchased,u)+'. Revisa esta estancia.</small>':''}
  <details class="mc-shop-options no-print"><summary>Redondeo por envases</summary><div class="mc-shop-edit">
   ${field('pack',(x.tileBoxArea?'Cajas por palé':unit+' por caja o palé'),x.packInput,'Sin redondeo')}
  </div></details>
  <small class="mc-shop-error" data-shop="error" role="status"></small></article>`
 }
 function updateInventory(){
  const lines=buy(),totals=shoppingChecklistTotals(lines);
  for(const [id,value] of [['#mcShopTotal',totals.purchase],['#mcShopRequired',totals.required],['#mcShopCovered',totals.covered]]){const el=q(id);if(el)el.textContent=euros(value);}
  for(const [i,x] of lines.entries()){
   const row=q('[data-shop-row="'+i+'"]');if(!row)continue;
   const u=shopUnit(x),values={required:shopQuantity(x.required,u),stock:shopQuantity(x.stock,u),buy:shopQuantity(x.pendingQuantity,u),requiredValue:euros(x.requiredValue),stockValue:euros(x.stockValue),cost:euros(x.pendingValue),price:shopPrice(x),note:shopNote(x),alternative:shopAlternative(x)};
   for(const [key,value] of Object.entries(values)){const node=$('[data-shop="'+key+'"]',row);if(node)node.textContent=value}
   row.style.opacity=x.purchased?'.58':'1';
   const label=$('[data-shop="name"]',row),check=$('[data-shop-check="'+i+'"]',row);
   if(label)label.style.textDecoration=x.purchased?'line-through':'none';
   if(check){check.checked=x.purchased;check.disabled=qty(x)===0}
   const legacy=$('[data-shop="legacy"]',row);if(legacy)legacy.hidden=!x.legacyUnassigned;
  }
 }
 function editInventory(e){
  const input=e.target,field=input.dataset.stock;
  if(tab!=='shop'||!['stock','pack','price','alt'].includes(field))return;
  const x=buy()[+input.dataset.pos];if(!x)return;
  const row=q('[data-shop-row="'+input.dataset.pos+'"]'),error=row&&$('[data-shop="error"]',row);
  const raw=input.value.trim(),parsed=raw===''?0:number(raw);
  if(!Number.isFinite(parsed)||parsed<0||(field==='pack'&&wholePurchaseUnit(shopUnit(x))&&!Number.isInteger(parsed))){
   input.setAttribute('aria-invalid','true');if(error)error.textContent='Introduce un número válido'+(field==='pack'&&wholePurchaseUnit(shopUnit(x))?' de unidades enteras':'')+'. Se mantiene el último valor válido.';return
  }
  input.removeAttribute('aria-invalid');if(error)error.textContent='';
  d.inventory??={};const old=d.inventory[x.key],value=raw===''?'':String(parsed);
  if((x.inventoryConfig?.[field]??'')!==value){
   d.inventory[x.key]={...x.inventoryConfig,[field]:value};
   if(!persistData()){if(old)d.inventory[x.key]=old;else delete d.inventory[x.key];if(error)error.textContent='No se ha podido guardar el cambio.';return}
  }
  // Update only the numbers; rebuilding the row on blur loses the next tap and the mobile keyboard.
  updateInventory();
 }
 root.addEventListener('input',editInventory);
 root.addEventListener('change',editInventory);
 root.addEventListener('change',e=>{
  if(tab!=='shop'||e.target.dataset.shopCheck===undefined)return;
  const x=buy()[Number(e.target.dataset.shopCheck)];if(!x||!qty(x))return;
  d.inventory??={};const old=d.inventory[x.key];
  d.inventory[x.key]={...x.inventoryConfig,purchasedQuantity:e.target.checked?qty(x):0};
  if(!persistData()){if(old)d.inventory[x.key]=old;else delete d.inventory[x.key];msg('No se pudo guardar la marca de compra.');}
  updateInventory();
 });

 function records(){
  const list=q('#mcRecords');
  let body=undo?btn('undo','↶ Deshacer último cambio','mc-link'):'';
  if(!(tab==='shop'?d.materials:zoneRecords(d,d.materials)).length)body+='<p>Todavía no hay materiales guardados en este apartado.</p>';
  else if(tab==='shop'){
   const lines=buy(),totals=shoppingChecklistTotals(lines);
   if(d.materials.some(x=>materialNeedsReview(d,x)))body+=reviewNotice('Hay materiales pendientes de revisión. Las cantidades de compra siguen siendo las del último cálculo guardado.');
   body+='<div class="mc-total mc-shop-summary"><span>'+esc(project()?.name)+' · '+lines.length+' referencias · Sin IVA</span><div class="mc-shop-summary-values"><div><span>Valor total necesario</span><strong id="mcShopRequired">'+euros(totals.required)+'</strong></div><div><span>Valor cubierto por stock</span><strong id="mcShopCovered">'+euros(totals.covered)+'</strong></div></div><div class="mc-shop-summary-buy"><span>Pendiente de comprar</span><strong id="mcShopTotal">'+euros(totals.purchase)+'</strong></div></div>'+
    '<p class="mc-help">Marca los materiales que ya has comprado para tacharlos y actualizar el importe pendiente. Puedes desmarcarlos. Las marcas no modifican el stock ni el presupuesto. El cálculo incluye el redondeo por envases; si vacías el precio, vuelve al precio del cálculo.</p>'+btn('print','Imprimir / Guardar PDF','mc-main')+
    (lines.some(x=>x.legacyUnassigned)?reviewNotice('Esta referencia tenía stock o compras marcadas para toda la obra. Revisa esas cantidades por estancia para no duplicarlas.'):'')+
    lines.map((x,i)=>(i===0||x.zone!==lines[i-1].zone?'<h3 style="margin-top:24px">'+esc(zoneCaption(x.zone))+'</h3>':'')+inventoryRow(x,i)).join('');
  }else{
   for(const [k,items] of [...groups(d)].reverse().filter(([k,items])=>zoneRecords(d,items).length)){
    const x=items[0],linked=hasBudget(k),config=items.find(a=>a.mcConfig)?.mcConfig;
    body+='<details class="mc-group" '+(k===submitted?'open':'')+'><summary>'+esc((activeZone(d)?'':zoneFor(d,x)+' · ')+genericMaterialName(x.calculationName||x.name))+' · '+euros(sum(items))+'</summary>'+
     '<small>'+esc(x.workSurface||'')+(x.workArea?' · '+fmt(x.workArea)+' m²':'')+(linked?' · Ya presupuestado':'')+'</small>'+
     items.map((item,i)=>detail(item,i)+(!config?btn('legacyPrice','Editar cantidad y precio','mc-link',item.id):'')).join('')+
     '<div class="mc-actions">'+(config?btn('edit','Modificar','',k):'')+btn('delete','Borrar','mc-danger',k)+'</div>'+
     (needsPlanReview(d.measurements.find(m=>m.id===x.measurementId))?reviewNotice('Plano modificado. Actualiza primero la medición de origen.'):invalidSavedCeramic(config)?reviewNotice('Tamaño de baldosa incorrecto. Pulsa Modificar, selecciona la unidad correcta y guarda de nuevo antes de presupuestar.'):items.some(a=>a.stale)?reviewNotice(config?'Medición modificada. Pulsa Modificar y revisa el cálculo.':'Medición modificada. Revisa la cantidad y el precio de los materiales.'):'')+(d.budget.some(b=>b.needsMaterialReview&&(b.calculationGroupId===k||b.sourceId===k||k==='single-'+b.materialId))?reviewNotice('El presupuesto conserva los precios o cantidades anteriores. Pulsa Actualizar presupuesto para revisarlo.'):'')+btn('labour','Ir a mano de obra','mc-main',k)+(!linked||budgetReview(k)?btn('budget',linked?'Actualizar presupuesto':'Enviar a presupuesto','',k):'')+'</details>';
   }
  }
  list.innerHTML=body;
 }
 function change(fn){
  const before=JSON.stringify({materials:d.materials,budget:d.budget,measurements:d.measurements,materialPriceDefaults:d.materialPriceDefaults||{},budgetQuoteReady:!!d.budgetQuoteReady});
  fn();
  if(!persistData()){Object.assign(d,JSON.parse(before));return false}
  undo={before,after:JSON.stringify([d.materials,d.budget,d.measurements])};return true;
 }
 function writeBudget(k,items,replaceKey=null){
  d.budget=d.budget.filter(x=>!budgetMatches(x,k)&&!(replaceKey&&budgetMatches(x,replaceKey)));
  for(const x of items.filter(x=>qty(x)>0))d.budget.push({id:uid(),zone:zoneFor(d,x),source:'materials-calculation',sourceId:k,calculationGroupId:k,materialId:x.id,measurementId:x.measurementId||null,name:(x.calculationName?x.calculationName+' · ':'')+installationDisplayName(x),...(x.installProductId?{installProductId:x.installProductId}:{}),unit:materialPurchaseUnit(x),quantity:qty(x),unitPrice:num(x.unitPrice),createdAt:new Date().toISOString()});
  d.budgetQuoteReady=false;
 }
 function save(overrideZone=''){
  if(!active||!bill||submitted||bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity))return;
  if(bill.installation&&(s.installEditing||String(s.installAmount).trim())){msg('Añade o cancela el material que estás editando antes de guardar.');return}
  const key=editing||uid(),name=s.title.trim()||defaultTitle();
  const link=measure(s.measurement);
  if(needsPlanReview(link)){msg('Actualiza primero la medición desde el plano de origen.');goto(root);return}
  if(editing&&!groups(d).has(key)){msg('El cálculo ya no existe.');return}
  const replaceKey=compare?.referenceGroup&&compare.referenceGroup!==key&&hasBudget(compare.referenceGroup)?compare.referenceGroup:null;
  if(replaceKey&&!confirm('¿Usar esta alternativa en el presupuesto en lugar de la referencia anterior? Ambos cálculos seguirán guardados en Materiales.'))return;
  if(hasBudget(key)&&!confirm('¿Actualizar las partidas de este cálculo en el presupuesto? Se sustituirán sus precios y cantidades, incluidos los cambios manuales.'))return;
  remember();
  const config={...structuredClone(s),prices:{},query:'',tileQuery:'',tileFamilyFilter:'',tileFormatFilter:'',tileFinishFilter:'',installEditing:'',installAmount:'',installFromMeasure:false};
  const zone=link?zoneFor(d,link):overrideZone||entryZone(d,{name},groups(d).get(key)?.[0]);
  const items=bill.items.filter(x=>qty(x)>0).map((x,i)=>({...x,id:uid(),zone,calculationGroupId:key,calculationName:name,
   system:isMason(s)?'masonry':s.job,calculationMode:'advanced-system',measurementId:link?.id||null,workArea:bill.area,
   workSurface:jobs[s.job],unitPrice:Number.isFinite(number(x.unitPrice))?number(x.unitPrice):0,priceSource:'user-or-catalog',...(i===0?{mcConfig:config}:{} )}));
  if(!items.length){msg("Indica alguna cantidad mayor que cero o elimina el cálculo guardado.");return false}
  if(!change(()=>{
   if(link&&!d.measurements.some(m=>m.id===link.id))d.measurements.push({...link});
   d.materialPriceDefaults??={};
   for(const x of items)d.materialPriceDefaults[x.priceKey]=x.unitPrice;
   d.materials=d.materials.filter(x=>groupKey(x)!==key).concat(items);
   writeBudget(key,items,replaceKey);
  }))return;
  if(!editing)saveDraft(storageKey,null);submitted=key;editing=key;switchTab('saved');
  msg('✓ Cálculo guardado y enviado a presupuesto.');goto(root);
  return true;
 }
 function transfer(k,items){
  if(items.some(x=>materialNeedsReview(d,x))){msg('Actualiza la medición y el cálculo de materiales antes de presupuestar.');goto(root);return}
  if(items.some(x=>qty(x)>0&&(!priceOK(x)||x.priceSource==='unpriced'&&num(x.unitPrice)===0))){msg('Hay precios pendientes. Modifícalos antes de enviar.');goto(root);return}
  if(hasBudget(k)&&!confirm('¿Sustituir las partidas enviadas de este cálculo? Se reemplazarán sus precios y cantidades, incluidos los cambios manuales del presupuesto.'))return;
  if(!change(()=>writeBudget(k,items)))return;
  records();msg('✓ Partidas guardadas en el presupuesto.');return true;
 }
 function printShop(){
  const pending=d.materials.some(x=>materialNeedsReview(d,x));if(pending&&!confirm('Hay materiales pendientes de revisar. ¿Imprimir las cantidades anteriores?'))return;
  const sheet=document.createElement('section');sheet.id='mcPrint';
  const lines=buy(),totals=shoppingChecklistTotals(lines);
  sheet.innerHTML='<h1>Lista de compra</h1><p>'+esc(project()?.name)+' · '+new Date().toLocaleDateString('es-ES')+' · Importes sin IVA</p>'+
   (pending?'<p>ATENCIÓN: cantidades de cálculos pendientes de revisión.</p>':'')+'<table><thead><tr><th>Material</th><th>Necesitas / Valor</th><th>En almacén / Valor utilizado</th><th>Comprar</th><th>Precio unitario</th><th>Importe de compra</th></tr></thead><tbody>'+
   lines.map((x,i)=>(i===0||x.zone!==lines[i-1].zone?'<tr><th colspan="6" style="text-align:left">'+esc(zoneCaption(x.zone))+'</th></tr>':'')+'<tr><td>'+(x.purchased?'☑ ':x.pendingQuantity>0?'□ ':'')+esc(installationDisplayName(x))+'</td><td>'+shopQuantity(x.required,shopUnit(x))+'<small>'+euros(x.requiredValue)+'</small></td><td>'+shopQuantity(x.stock,shopUnit(x))+'<small>'+euros(x.stockValue)+'</small></td><td>'+shopQuantity(x.pendingQuantity,shopUnit(x))+'</td><td>'+shopPrice(x)+'</td><td>'+euros(x.pendingValue)+'</td></tr>').join('')+
   '</tbody></table><section class="mc-print-totals"><p>Valor total necesario: <strong>'+euros(totals.required)+'</strong></p><p>Valor cubierto por stock: <strong>'+euros(totals.covered)+'</strong></p><h2>Pendiente de comprar: '+euros(totals.purchase)+'</h2></section><p class="mc-print-note">El stock se valora solo hasta cubrir lo necesario, al precio de compra indicado (no al coste histórico). El importe pendiente incluye los envases completos cuando procede. Importes sin IVA.</p>';
  $('#mcPrint')?.remove();document.body.append(sheet);document.body.classList.add('mc-printing');
  window.addEventListener('afterprint',()=>{sheet.remove();document.body.classList.remove('mc-printing')},{once:true});window.print();
 }

 function search(value){
  const area=q('#mcMatches'),clean=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[×x,]/g,' ').trim();
  const terms=clean(value).split(/\s+/);
  area.hidden=!value.trim();
  if(area.hidden)return;
  const list=masonryFormats.filter(r=>block(r)===(s.job==='block')&&terms.every(t=>clean(blockName(r)+' '+r[5]).includes(t)));
  area.innerHTML=list.map(r=>btn('piece',materialThumb(masonryPhoto(r))+'<span>'+esc(blockName(r))+'</span>','mc-photo-result',r[5])).join('')||'<small>Sin coincidencias. Puedes elegir «A medida».</small>';
 }
 function speak(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  const apply=text=>{
   const parsed=parseMeasurementSpeech(text),normalized=normalizeConstructionSpeech(text);
   const one=normalized.match(/^\s*(\d+(?:[.,]\d+)?)\s*(?:m²|m2|metros cuadrados)?[.]?\s*$/i);
   if(parsed.calculationError){q('#mcVoice').textContent=parsed.calculationError;return}
   let message='Revisa las medidas dictadas';
   if(parsed.directTotal>0&&parsed.unit==='m²'){
    if(s.job==='ceiling'){q('#mcVoice').textContent='Calcula cada techo rectangular por separado.';return}
    s.mode='direct';s.area=parsed.directTotal;s.length=s.height='';
   }else if(parsed.calculation&&parsed.unit==='ml'&&parsed.length>0){s.mode='size';s.length=parsed.length;s.height='';s.area='';message='Lado: '+fmt(parsed.length,4)+' m. Completa la otra dimensión.'}
   else if(parsed.length>0&&parsed.width>0&&parsed.quantity>0){
    if(parsed.quantity!==1){
     if(!tiles(s)&&!['render','gypsum'].includes(s.job)){q('#mcVoice').textContent='Guarda primero las repeticiones en Mediciones para conservar su desglose.';return}
     s.mode='direct';s.area=parsed.length*parsed.width*parsed.quantity;s.length=s.height='';
    }else{s.mode='size';s.length=parsed.length;s.height=parsed.width}
   }
   else if(one&&num(one[1])>0){s.mode='direct';s.area=one[1];if(s.job==='ceiling')s.length=s.height=''}
   else{q('#mcVoice').textContent='Prueba «4,50 por 2,50»';return}
   s.measurement='';s.open=0;submitted='';refresh();q('#mcVoice').textContent=message;
  };
  if(!Speech){const text=prompt('Usa el micrófono del teclado o escribe las medidas. Ejemplo: 4,50 por 2,50');if(text)apply(text);return}
  if(recognizer){recognizer.stop();return}
  const recogn=new Speech();recognizer=recogn;recogn.lang='es-ES';
  recogn.onresult=e=>{if(root.isConnected&&tab==='calc')apply(e.results[0][0].transcript)};
  recogn.onend=()=>{recognizer=null;if(q('#mcVoice')?.textContent==='Escuchando…')q('#mcVoice').textContent='Ej. 4,50 por 2,50'};
  recogn.onerror=()=>q('#mcVoice').textContent='Revisa el permiso del micrófono';
  try{recogn.start();q('#mcVoice').textContent='Escuchando…'}catch{recognizer=null;q('#mcVoice').textContent='Micrófono no disponible'}
 }
 function reset(){saveDraft(storageKey,null);s=initial();submitted=editing='';compare=null;switchTab('calc')}
 function updateTileChoices(){
  if(!tiles(s))return;
  const dropdown=q('select[name="tileProduct"]'),count=q('#mcTileCount');
  const browse=tileFormState(s);
  const choices=tileChoiceOptions(browse);
  if(dropdown)dropdown.innerHTML=options(choices,s.tileProduct);
  const visual=q('[data-visual-field="tileProduct"]');
  if(visual){visual.querySelector('summary').innerHTML=visualSummary(browse,'tileProduct',choices);visual.querySelector('.mc-photo-options').innerHTML=visualOptions(browse,'tileProduct',choices);}
  if(count)count.textContent=tileCountText(browse);
 }
 function edited(){submitted='';msg('');if(!editing)queueMicrotask(()=>{if(!submitted&&!editing)saveDraft(storageKey,s)})}
 root.addEventListener('input',e=>{
  const field=e.target,k=field.name;
   if(field.dataset.purchaseQuantity!==undefined&&bill){
    const i=Number(field.dataset.purchaseQuantity),x=bill.items[i];if(!x)return;
    const raw=field.value.trim(),key=quantityKey(s,x);
    edited();x.invalidPurchaseQuantity=raw!==''&&!validPurchaseQuantity(x,raw);
    if(x.invalidPurchaseQuantity){field.setAttribute('aria-invalid','true');msg('Introduce una cantidad válida (unidades enteras para envases y piezas).');total();return}
    field.removeAttribute('aria-invalid');s.quantityOverrides??={};
    if(raw==='')delete s.quantityOverrides[key];else s.quantityOverrides[key]=number(raw);
    applyPurchaseQuantity(s,x);
    q('[data-purchase-label="'+i+'"]').textContent=fmt(qty(x),6)+' '+materialQuantityUnit(x,qty(x));
    q('[data-cost="'+i+'"]').textContent=priceOK(x)?euros(cost(x)):'Pendiente';
    const insulation=q('[data-insulation-quantity="'+i+'"]');if(x.insulationPackArea&&insulation)insulation.textContent=fmt(qty(x)*x.insulationPackArea,3);
    total();return;
   }
   if(field.dataset.price!==undefined&&bill){
   const i=Number(field.dataset.price),x=bill.items[i];
   edited();x.unitPrice=field.value;s.prices[x.priceKey]=field.value;
   q('[data-cost="'+i+'"]').textContent=priceOK(x)?euros(cost(x)):'Pendiente';
   const rate=x.tileBoxArea&&q('[data-tile-rate="'+i+'"]');if(rate)rate.textContent=priceOK(x)?euros(num(x.unitPrice)/x.tileBoxArea)+' / m² de cerámica comprada · sin IVA':'';
   total();return;
  }
  if(field.id==='mcTitle'){edited();s.title=field.value;if(bill)total();return}
  if(k==='query'){search(field.value);return}
  if(k==='tileQuery'){s.tileQuery=field.value;updateTileChoices();return}
  if(!k||field.tagName!=='INPUT'||field.type==='checkbox')return;
  edited();s[k]=field.value;if(k==='installAmount')s.installFromMeasure=false;
  if(tiles(s)&&s.texture==='custom'&&['tw','th'].includes(k)){
   const hint=q('#mcTileDimensions'),button=q('#mcTileUseMetres');if(hint)hint.textContent=customTileHint(s);if(button)button.hidden=!tileMetreSuggestion(s);
  }
  preview();
 });
 form.addEventListener('submit',e=>e.preventDefault());
 function changeField(field){
  const k=field.name;
  if(!k||field.tagName!=='SELECT'&&field.type!=='checkbox')return;
  if(k==='tileFinishFilter'){s[k]=field.value;updateTileChoices();return}
  if(installationJob(s.job)&&['installFamily','installProduct','installPack','measurement'].includes(k)){
   if(k==='measurement'){
    if(field.value!==s.measurement&&s.installRows.length&&!confirm('¿Cambiar la medición de esta lista? Se actualizarán solo las longitudes o unidades tomadas de la medición.')){field.value=s.measurement;return}
    fromMeasurement(field.value);
   }else{
    s[k]=field.value;
    if(k!=='installPack'){s.installPack=1;s.installFromMeasure=false;s.installAmount='';clearInstallEntry(s);}else{s.installUnitPrice=null;}
    normalizeInstallation(s);
   }
   edited();refresh();return;
  }
  if(k==='measurement'&&(tiles(s)||wetJob(s))&&field.value!==s.measurement){
   // Nueva medición, nuevo cálculo. No sobrescribir el anterior ni arrastrar sus medidas o envases.
   s=tiles(s)?newCeramicCalculation(s.job):{...initial(),job:s.job};editing=submitted='';compare=null;
   fromMeasurement(field.value);form.innerHTML='';switchTab('calc');saveDraft(storageKey,s);return;
  }
  edited();
  if(k==='tileDimensionUnit'){if(field.value==='m'&&tileMetreSuggestion(s))s.tileDimensionUnit='m';else changeTileDimensionUnit(s,field.value);refresh();return}
  const previousTexture=s.texture;
  s[k]=field.type==='checkbox'?field.checked:field.value;
  if(tiles(s)&&['texture','tileManualFamily'].includes(k)){
   s.tileProduct='manual';s.tileFamilyFilter=s.tileFormatFilter='';s.tileQuery=s.tileFinishFilter='';
   s.pack='';s.tileManualCoverage='';
  }
  if(k==='tileProduct'&&tiles(s)){syncTileSelection(s);s.pack='';s.tileManualCoverage='';}
  if(k==='texture'){
   s.pack='';s.tileManualCoverage='';
   if(s.texture==='custom'&&previousTexture!=='custom'){
    const [w,h]=previousTexture.split('x').map(Number);
    if(w>0&&h>0){s.tw=String(w/100).replace('.',',');s.th=String(h/100).replace('.',',');s.tileDimensionUnit='m'}
   }
  }
  if(k==='family')setPiece(s,masonryFormats.find(r=>family(r)===s.family)?.[5]||'custom');
  if(k==='Format')setPiece(s,s.Format);
  if(k==='measurement'){fromMeasurement(s.measurement);refresh();return}
  if(k==='renderType'){
   const product=renderProducts[s.renderType];if(product){s.renderDepth=product.depth;s.renderRate=product.rate;s.renderPack=25;}else{s.renderDepth=1.5;}
  }
  if(k==='gypsumType'){
   const product=gypsumProducts[s.gypsumType];if(product){s.gypsumDepth=product.depth;s.gypsumRate=product.rate;s.gypsumPack=product.size;s.gypsumLegacyName=false;if(s.gypsumType==='fine')s.gypsumFinish=false;}
  }
  if(k==='Binder'){s.BinderRate=masonryProducts[s.Binder]?.[3]||1.75;s.Override='';s.Litres=''}
  refresh();
 }
 form.addEventListener('change',e=>changeField(e.target));
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-mc]');if(!b||!root.isConnected)return;
  const {mc:a,key:k}=b.dataset,items=groups(d).get(k);
  if(a==='visual-select'){
   const field=b.dataset.field;if(!materialPhotoKeys.has(field))return;
   const select=q('select[name="'+field+'"]');
   if(!select||!Array.from(select.options||[]).some(o=>o.value===k))return;
   if(select.value===k){const panel=b.closest('details');if(panel)panel.open=false;return}
   select.value=k;changeField(select);q('[data-visual-field="'+field+'"] summary')?.focus({preventScroll:true});return;
  }
  if(installationJob(s.job)&&['installUseMeasure','installAdd','installEdit','installDelete','installCancel'].includes(a)){
   if(a==='installUseMeasure'){
    const m=measure(s.measurement),p=INSTALL_PRODUCTS[s.installProduct];if(installationMeasurementUnit(m)!==p?.unit||!(num(m.result)>0)||needsPlanReview(m))return;
    s.installAmount=m.result;s.installFromMeasure=true;
   }
   if(a==='installAdd'){
    let row;try{row=installationRow(s,d)}catch(e){msg(messages[e.message]||messages.installQuantity);return}
    if(row.variant)s.prices[installRowRef(INSTALL_PRODUCTS[row.product],row)+'|'+(row.pack>1?'ud':INSTALL_PRODUCTS[row.product].unit)]=row.customPrice;
    const i=s.installRows.findIndex(x=>x.id===row.id);
    if(i>=0)s.installRows[i]=row;else s.installRows.push(row);
    s.installEditing='';s.installAmount='';s.installFromMeasure=false;s.installRepeat=1;clearInstallEntry(s);
   }
   if(a==='installEdit'){
    const row=s.installRows.find(x=>x.id===k),p=INSTALL_PRODUCTS[row?.product];if(!row||!p)return;
    Object.assign(s,{installEditing:row.id,installFamily:p.family,installProduct:row.product,installAmount:row.amount,installRepeat:row.repeat,installPack:row.pack,installWaste:row.waste,installFromMeasure:row.measured,installName:row.customName??p.name,installUnitPrice:installRefPrice(s,d,p,row),installDimA:(row.dimensions||p.dimensions)?.[0]??null,installDimB:p.id==='basin-screen'&&!row.dimensions?'':(row.dimensions||p.dimensions)?.[1]??null});
   }
   if(a==='installDelete'){s.installRows=s.installRows.filter(x=>x.id!==k);if(s.installEditing===k){s.installEditing='';s.installAmount='';s.installFromMeasure=false;}}
   if(a==='installCancel'){s.installEditing='';s.installAmount='';s.installFromMeasure=false;clearInstallEntry(s);}
   edited();refresh();return;
  }
  if(a==='tab'){msg('');if(k==='calc'&&submitted&&tab!=='calc'){reset();return}switchTab(k);return}
  if(a==='reset'){reset();msg('Nuevo cálculo');return}
  if(a==='tileUseMetres'&&tiles(s)&&s.texture==='custom'&&tileMetreSuggestion(s)){edited();s.tileDimensionUnit='m';refresh();return}
  if(a==='tileClear'){s.tileQuery=s.tileFinishFilter='';refresh();return}
  if(a==='save'||a==='saveProject'||a==='saveBudget'||a==='saveLabour'){
   if(!bill||submitted||bill.items.some(x=>!priceOK(x)||x.invalidPurchaseQuantity))return;
   if(save()&&a==='saveLabour'){const saved=groups(d).get(submitted);if(saved?.length)openLabourFromMaterials(d,saved)}
   return;
  }
  if(a==='print'){printShop();return}
  if(a==='voice'){speak();return}
  if(a==='undo'&&undo){
   if(undo.after!==JSON.stringify([d.materials,d.budget,d.measurements])){msg('Hay cambios posteriores. No se puede deshacer.');return}
   const previous={...d};Object.assign(d,JSON.parse(undo.before));
   if(!persistData()){Object.assign(d,previous);return}
   undo=null;submitted=editing='';s=initial();records();msg('Cambio deshecho.');return;
  }
  if(a==='delete'&&items){
   if(deleteLinkedRecords(d,{kind:'material-group',id:k})){
    undo=null;if(editing===k||submitted===k){editing=submitted='';s=initial()}
    records();msg('Cálculo y partidas vinculadas eliminados.');goto(root);
   }return;
  }
  if(a==='legacyPrice'){
   const x=d.materials.find(t=>t.id===k);if(!x)return;
   const quantity=prompt('Cantidad de compra final en '+x.materialUnit,String(qty(x)));if(quantity===null)return;
   if(!validPurchaseQuantity(x,quantity)){alert('Cantidad no válida.');return}
   const val=prompt('Precio sin IVA por '+x.materialUnit+' (€)',String(x.unitPrice??''));if(val===null)return;
   if(!Number.isFinite(number(val))){alert('Introduce un precio válido.');return}
   const key=groupKey(x);if(needsPlanReview(d.measurements.find(m=>m.id===x.measurementId))){msg('Actualiza primero la medición desde Planos.');return}
   if(hasBudget(key)&&!confirm('¿Actualizar este material también en el presupuesto?'))return;
   if(change(()=>{if(number(quantity)!==qty(x)){x.quantity=x.calculated=number(quantity);x.waste=0}x.unitPrice=num(val);x.priceSource='manual';x.stale=false;for(const line of d.budget)if(line.materialId===x.id||line.calculationGroupId==='single-'+x.id||line.sourceId==='single-'+x.id)line.needsMaterialReview=true;d.materialPriceDefaults??={};d.materialPriceDefaults[x.priceKey||keyFor(x)]=x.unitPrice;writeBudget(key,groups(d).get(key)||[x])})){records();msg('✓ Material actualizado en el presupuesto.')}return;
  }
  if(a==='copy'&&items){copyWork(d,'materials',k);return}
  if(a==='labour'&&items){openLabourFromMaterials(d,items);return}
  if(a==='budget'&&items){if(items.some(x=>materialNeedsReview(d,x))){msg('Actualiza la medición con Modificar antes de presupuestar.');goto(root);return}transfer(k,items);return}
  if(a==='edit'&&items){
   if(items.some(x=>needsPlanReview(d.measurements.find(m=>m.id===x.measurementId)))){msg('Actualiza la medición de origen desde Planos antes de modificar el cálculo.');goto(root);return}
   const config=items.find(x=>x.mcConfig)?.mcConfig;
   if(!config)return;
   s={...restoreMaterialConfig(config),prices:{}};editing=k;submitted='';compare=null;
   for(const x of items)s.prices[neutralPriceKey(x.priceKey||keyFor(x))]=x.unitPrice;
   if(items[0].stale&&measure(s.measurement))fromMeasurement(s.measurement);
   if(installationJob(s.job)&&s.measurement&&!measure(s.measurement))fromMeasurement('');
   if(s.mode==='saved'&&!measure(s.measurement)){s.mode='direct';s.measurement='';s.area=items[0].workArea}
   
   form.innerHTML='';switchTab('calc');msg('Editando el cálculo guardado.');goto(root);return;
  }
  if(a==='favorite'){
   const fav=favorites(),next=fav.includes(s.Format)?fav.filter(x=>x!==s.Format):[s.Format,...fav];
   try{localStorage.setItem(accountKey('lqdd-mc-favorites'),JSON.stringify(next));refresh()}catch{msg('No se pudo guardar el favorito.')}return;
  }
  if(a==='compare'&&bill){const referenceGroup=editing||submitted||compare?.referenceGroup||null;editing=submitted='';
   compare={name:s.title||bill.items[0].name,rate:sum(bill.items)/bill.area,referenceGroup};preview();goto(root);msg('Elige otro formato para comparar el coste por m².');return;
  }
  if(a==='stopCompare'){compare=null;preview();msg('');return}
  if(a==='piece')setPiece(s,k);
  else if(a==='job'){
   if(k==='miscellaneous'){
    if(s.job==='bathroom'&&s.installFamily==='bathFurniture')return;
    if(s.job==='bathroom'){s.installFamily='bathFurniture';s.installProduct='';clearInstallEntry(s);normalizeInstallation(s);edited();refresh();return;}
    if(installationJob(s.job)&&s.installRows.length&&!submitted&&!confirm('¿Cambiar de familia de trabajos? Si no guardas esta lista, se perderá.'))return;
    const link=measure(s.measurement);s={...initial(),job:'bathroom',installFamily:'bathFurniture'};editing=submitted='';compare=null;normalizeInstallation(s);if(installationMeasurementUnit(link))fromMeasurement(link.id);edited();refresh();return;
   }
   if(k===s.job){if(k==='bathroom'&&s.installFamily==='bathFurniture'){s.installFamily='sanitary';s.installProduct='';clearInstallEntry(s);normalizeInstallation(s);edited();refresh();}return;}
   if(installationJob(k)||installationJob(s.job)){
    if(installationJob(s.job)&&s.installRows.length&&!submitted&&!confirm('¿Cambiar de familia de trabajos? Si no guardas esta lista, se perderá.'))return;
    const link=measure(s.measurement);s={...initial(),job:k};editing=submitted='';compare=null;
    if(installationJob(k)){normalizeInstallation(s);if(installationMeasurementUnit(link))fromMeasurement(link.id)}
    else if(link?.unit==='m²')fromMeasurement(link.id);
    edited();refresh();return;
   }
   const wasFloor=floor(s),wasCeiling=s.job==='ceiling';s.job=k;s.quantityOverrides={};
   if(tiles(s)||wetJob(s)){
    const {mode,area,length,height,measurement,open,structuralOpen,waste}=s;
    s={...(tiles(s)?newCeramicCalculation(k):{...initial(),job:k}),mode,area,length,height,measurement,open,structuralOpen,waste};
    editing=submitted='';compare=null;
   }
   if(k==='ceiling'&&!s.measurement){s.mode='size';s.length=s.height=s.area='';s.open=0;}
   if(wasCeiling&&k!=='ceiling'&&!s.measurement){s.mode='direct';s.length=s.height=s.area='';s.open=0;}
   if(isMason(s))setPiece(s,k==='block'?10568285:10455564);
   if(s.mode==='perimeter'&&(floor(s)||tiles(s))){s.mode='direct';s.area=s.length=s.height='';s.open=0}
   if(s.measurement&&(wasCeiling||k==='ceiling'||wasFloor!==floor(s)||measure(s.measurement)?.sourcePlan))fromMeasurement(s.measurement);
   if(k==='drywall'&&!s.height&&s.mode!=='size')s.height=2.5;
  }else if(a==='mode'){
   if(s.mode===k)return;
   s.mode=k;s.measurement='';s.quantityOverrides={};s.open=0;s.area='';s.length='';s.height=s.job==='drywall'?2.5:'';
  }else return;
  edited();refresh();
 });
 root.mc={snapshot:()=>{remember();return {s:structuredClone(s),tab,editing,submitted,compare,undo}},restore:value=>{
  s=restoreMaterialConfig(value.s);editing=value.editing||'';submitted=value.submitted||'';compare=value.compare||null;undo=value.undo||null;
  if(editing&&!groups(d).has(editing)){editing=submitted=''}
  form.innerHTML='';switchTab(value.tab==='saved'||value.tab==='shop'?value.tab:'calc');
 },load:id=>{
  if(!editing)s=initial();
  const m=measure(id);
  if(m){
   const job=measurementJob(m);
   if(job){
    s.job=job;
    const config=d.materials.slice().reverse().find(x=>x.mcConfig?.job===job)?.mcConfig;
    if(installationJob(job)){s=normalizeInstallation({...initial(),job});editing=submitted='';compare=null;}else if(tiles(s)||wetJob(s)){
     s=tiles(s)?newCeramicCalculation(job):{...initial(),job};editing=submitted='';compare=null;
    }else if(config){
     const {mode,area,length,height,measurement,open,prices,title}=s;
     s={...s,...restoreMaterialConfig(config),mode,area,length,height,measurement,open,prices,title,quantityOverrides:{},...(tiles(config)?{tileWedges:false,tileWorkArea:'',tilePliers:false}:{})};
    }else if(isMason(s))setPiece(s,job==='block'?10568285:10455564);
   }else msg('Revisa el tipo de trabajo antes de guardar.');
  }
  fromMeasurement(id);form.innerHTML='';switchTab('calc');saveDraft(storageKey,s);goto(bill?q('#mcPreview'):root)
 }};
 refresh();
}
return {render,mount,purchaseQuantity,genericMaterialName,measurementJob,previewActions};
};

globalThis.LQDDMaterialCalculator=Object.freeze({createMaterialCalculator});
})();
