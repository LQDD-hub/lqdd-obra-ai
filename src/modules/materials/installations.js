/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';

const INSTALL_FAMILIES={
 electricity:{wire:'Conductores y cables',conduit:'Tubos y canaletas',box:'Cajas y conexiones',mechanism:'Enchufes y mecanismos',light:'Iluminación',panel:'Cuadros y protección'},
 plumbing:{multilayer:'Multicapa',pex:'PEX / polietileno',ppr:'PPR',copper:'Cobre',drain:'Evacuación PVC',pressure:'PVC presión',fitting:'Racores y accesorios',valve:'Llaves y conexiones'},
 bathroom:{sanitary:'Sanitarios',shower:'Platos de ducha y mamparas',taps:'Grifería',bathFurniture:'Muebles, espejos y complementos',bathDrain:'Desagües sanitarios'},
 miscellaneous:{custom:'Varios / otros materiales'}
};
const INSTALL_PRODUCTS={};
function installVariants(job,family,base,label,unit,values,photo,packs=[1]){
 for(const [suffix,format,price] of values){const id=base+'-'+suffix;INSTALL_PRODUCTS[id]={id,job,family,name:label+(format?' · '+format:''),unit,price:Math.round(price*100)/100,photo,packs};}
}
const electrical=(family,base,label,unit,values,photo,packs)=>installVariants('electricity',family,base,label,unit,values,photo,packs);
const plumbing=(family,base,label,unit,values,photo,packs)=>installVariants('plumbing',family,base,label,unit,values,photo,packs);
electrical('wire','wire','Conductor flexible unipolar','m',[[15,'1,5 mm²',.25],[25,'2,5 mm²',.39],[4,'4 mm²',.65],[6,'6 mm²',.98],[10,'10 mm²',1.65],[16,'16 mm²',2.55]],0,[1,25,50,100]);
electrical('wire','cable','Cable multipolar','m',[[315,'3 × 1,5 mm²',.95],[325,'3 × 2,5 mm²',1.45],[34,'3 × 4 mm²',2.35],[36,'3 × 6 mm²',3.35],[56,'5 × 6 mm²',5.90]],1,[1,25,50,100]);
electrical('wire','data','Cable de datos','m',[[6,'Cat 6',.55],['coax','Coaxial TV',.65]],2,[1,25,50,100]);
electrical('conduit','corr','Tubo corrugado','m',[[16,'Ø 16 mm',.21],[20,'Ø 20 mm',.28],[25,'Ø 25 mm',.36],[32,'Ø 32 mm',.58],[40,'Ø 40 mm',.85]],3,[1,25,50,100]);
electrical('conduit','rigid','Tubo rígido','m',[[16,'Ø 16 mm',.75],[20,'Ø 20 mm',1],[25,'Ø 25 mm',1.35],[32,'Ø 32 mm',1.85]],4,[1,2,3]);
electrical('conduit','trunk','Canaleta blanca','m',[[16,'16 × 16 mm',1.30],[25,'25 × 16 mm',1.90],[40,'40 × 25 mm',3.30],[60,'60 × 40 mm',5.50]],5,[1,2,3]);
electrical('box','flush','Caja de mecanismo empotrada','ud',[[1,'simple',.40],[2,'doble',1.20],[3,'triple',2]],6);
electrical('box','junction','Caja de registro','ud',[[100,'100 × 100 mm',2.30],[150,'150 × 150 mm',4.80],[200,'200 × 200 mm',7.50]],7);
electrical('box','connector','Conector eléctrico','ud',[[2,'2 polos',.45],[3,'3 polos',.65],[5,'5 polos',1.15]],7);
electrical('mechanism','socket','Base de enchufe','ud',[[1,'con toma de tierra',5.50],[2,'doble',10.50],['ip','estanca',9.50],['usb','con USB',19]],8);
electrical('mechanism','switch','Mecanismo','ud',[['simple','interruptor',5],['two','conmutador',6.5],['cross','cruzamiento',9.5],['push','pulsador',6.50]],9);
electrical('mechanism','frame','Marco / embellecedor','ud',[[1,'1 elemento',1.70],[2,'2 elementos',3.20],[3,'3 elementos',5]],10);
electrical('light','led','Luminaria LED','ud',[[6,'downlight 6 W',7.50],[12,'downlight 12 W',10],[18,'downlight 18 W',13.50],[24,'plafón 24 W',19],['strip','tira 5 m',17]],11);
electrical('panel','cabinet','Cuadro eléctrico vacío','ud',[[8,'8 módulos',15],[12,'12 módulos',22],[24,'24 módulos',37],[36,'36 módulos',52]],12);
electrical('panel','mcb','Magnetotérmico bipolar','ud',[[10,'10 A',8],[16,'16 A',8.5],[20,'20 A',9],[25,'25 A',10],[32,'32 A',12],[40,'40 A',14]],13);
electrical('panel','rcd','Interruptor diferencial','ud',[[25,'25 A · 30 mA',28],[40,'40 A · 30 mA',34],[63,'63 A · 30 mA',48]],14);
electrical('panel','surge','Protector de sobretensiones','ud',[[1,'monofásico',55]],14);
plumbing('multilayer','multi','Tubo multicapa','m',[[16,'Ø 16 mm',.55],[20,'Ø 20 mm',.70],[25,'Ø 25 mm',1.20],[32,'Ø 32 mm',2.10]],15,[1,25,50,100]);
plumbing('pex','pex','Tubo PEX','m',[[16,'Ø 16 mm',.65],[20,'Ø 20 mm',.95],[25,'Ø 25 mm',1.55]],16,[1,25,50,100]);
plumbing('pex','pe','Tubo polietileno','m',[[20,'Ø 20 mm',.70],[25,'Ø 25 mm',1],[32,'Ø 32 mm',1.55]],16,[1,25,50,100]);
plumbing('ppr','ppr','Tubo PPR','m',[[20,'Ø 20 mm',.95],[25,'Ø 25 mm',1.40],[32,'Ø 32 mm',2.10],[40,'Ø 40 mm',3.10]],17,[1,3,4]);
plumbing('copper','copper','Tubo de cobre','m',[[12,'Ø 12 mm',4.50],[15,'Ø 15 mm',5.80],[18,'Ø 18 mm',7.20],[22,'Ø 22 mm',9.50],[28,'Ø 28 mm',12.50]],18,[1,3,5]);
plumbing('drain','drain','Tubo PVC de evacuación','m',[[32,'Ø 32 mm',.80],[40,'Ø 40 mm',1],[50,'Ø 50 mm',1.25],[75,'Ø 75 mm',1.70],[90,'Ø 90 mm',2],[110,'Ø 110 mm',2.30],[125,'Ø 125 mm',3.30],[160,'Ø 160 mm',5.50]],19,[1,3,4,5]);
plumbing('pressure','pvc','Tubo PVC presión','m',[[20,'Ø 20 mm',1.20],[25,'Ø 25 mm',1.65],[32,'Ø 32 mm',2.35],[40,'Ø 40 mm',3.10],[50,'Ø 50 mm',4.20],[63,'Ø 63 mm',5.80]],20,[1,3,4,5]);
for(const [size,price] of [[16,2.50],[20,3.30],[25,4.90],[32,7.50]]){
 plumbing('fitting','press'+size,'Racor multicapa','ud',[['elbow','codo Ø '+size+' mm',price],['coupler','manguito Ø '+size+' mm',price*.85],['tee','te Ø '+size+' mm',price*1.55],['thread','terminal roscado Ø '+size+' mm',price*1.2]],21);
}
for(const [size,price] of [[20,.65],[25,.85],[32,1.30],[40,2.20]]){
 plumbing('ppr','pprfit'+size,'Accesorio PPR','ud',[['elbow','codo Ø '+size+' mm',price],['coupler','manguito Ø '+size+' mm',price*.8],['tee','te Ø '+size+' mm',price*1.5]],22);
}
for(const [size,price] of [[32,1],[40,1.25],[50,1.65],[75,2.70],[90,3.50],[110,4.50],[125,6],[160,9]]){
 plumbing('drain','drainfit'+size,'Accesorio PVC evacuación','ud',[['elbow45','codo 45° Ø '+size+' mm',price],['elbow87','codo 87° Ø '+size+' mm',price*1.15],['coupler','manguito Ø '+size+' mm',price*.85],['tee','derivación Ø '+size+' mm',price*1.7]],23);
}
plumbing('fitting','copperfit','Accesorio de cobre','ud',[['elbow15','codo 15 mm',1.10],['coupler15','manguito 15 mm',.95],['tee15','te 15 mm',1.95],['elbow22','codo 22 mm',2.20],['tee22','te 22 mm',3.70]],21);
plumbing('fitting','misc','Accesorio de conexión','ud',[['clamp','abrazadera de tubo',.55],['glue','adhesivo PVC 250 ml',6],['seal','cinta PTFE',1.20],['reducer','reducción PVC',2.5]],23);
plumbing('valve','valve','Llave de paso','ud',[['angle','escuadra 1/2 × 3/8',4.5],['ball12','esfera 1/2',6.5],['ball34','esfera 3/4',9],['ball1','esfera 1 pulgada',14],['washer','toma lavadora',7.5]],24);
plumbing('valve','hose','Latiguillo flexible','ud',[[30,'30 cm',3.50],[40,'40 cm',4],[50,'50 cm',4.80]],25);
plumbing('fixture','trap','Desagüe sanitario','ud',[['basin','sifón lavabo',5.5],['sink','sifón fregadero',9],['shower','válvula plato ducha',15],['waste','válvula lavabo',8]],26);
plumbing('fixture','tap','Grifería monomando','ud',[['basin','lavabo',32],['sink','fregadero',45],['shower','ducha',55],['bath','bañera',65]],27);
plumbing('fixture','wc','Inodoro','ud',[['complete','completo con cisterna',115],['wall','suspendido',145],['mechanism','mecanismo de cisterna',18]],28);
plumbing('fixture','basin','Lavabo / bidé','ud',[['basin','lavabo cerámico',45],['bidet','bidé cerámico',80],['sink','fregadero de acero',65]],29);
plumbing('fixture','basin','Plato de ducha','ud',[['tray','',155]],null);
plumbing('fixture','basin','Mampara','ud',[['screen','',180]],null);
Object.assign(INSTALL_PRODUCTS['basin-tray'],{dimensions:[120,80],showerPhoto:0});
Object.assign(INSTALL_PRODUCTS['basin-screen'],{dimensions:[120,195],showerPhoto:1});
// Los sanitarios son un catálogo independiente. Los IDs no cambian: las listas mixtas
// de fontanería guardadas en v209 siguen siendo legibles, editables y presupuestables.
for(const p of Object.values(INSTALL_PRODUCTS).filter(p=>p.family==='fixture')){
 p.job='bathroom';p.legacyPlumbing=true;
 p.family=p.showerPhoto!=null?'shower':p.id.startsWith('tap-')?'taps':p.id.startsWith('trap-')?'bathDrain':'sanitary';
}
const bath=(family,base,label,values,photo=null)=>installVariants('bathroom',family,base,label,'ud',values,photo);
bath('bathFurniture','mirror','Espejo',[['simple','',40],['light','con iluminación',85]]);
bath('bathFurniture','vanity','Mueble de lavabo',[['base','',130],['column','columna / auxiliar',95],['cabinet','armario',70]]);
bath('bathFurniture','bathacc','Accesorio de baño',[['towel','toallero',18],['paper','portarrollos',12],['hooks','percha',8],['shelf','estante',20],['soap','jabonera',10],['seat','asiento de inodoro',22]]);
bath('sanitary','bath','Bañera',[['standard','',180]]);
for(const [id,unit,label] of [['ud','ud','Por unidad'],['m','m','Por metro lineal'],['area','m²','Por metro cuadrado'],['volume','m³','Por metro cúbico'],['kg','kg','Por kilo'],['l','l','Por litro'],['pack','paquete','Por paquete']]){
 installVariants('miscellaneous','custom','misc-custom','Otro material',unit,[[id,label,0]],null);
 INSTALL_PRODUCTS['misc-custom-'+id].freeEntry=true;
}
for(const id of ['data-coax','connector-2','connector-3','connector-5','frame-1','frame-2','frame-3','led-strip','surge-1','misc-clamp','misc-glue','misc-seal','wc-mechanism','basin-sink'])INSTALL_PRODUCTS[id].photo=null;
// Precios de venta de mano de obra, sin materiales, desplazamiento ni IVA. Estimados
// a partir de 35 €/h fontanería y 45 €/h electricidad y tiempos orientativos; no son presupuestos cerrados.
const INSTALL_LABOUR=[
 ['el-tube','Electricidad · Colocación de tubo/canaleta','ml',5],
 ['el-wire','Electricidad · Tendido de conductor','ml',1.8],
 ['el-light-point','Electricidad · Punto de luz','ud',40],
 ['el-socket','Electricidad · Punto de enchufe','ud',40],
 ['el-switch','Electricidad · Punto de interruptor/conmutador','ud',35],
 ['el-mechanism','Electricidad · Sustituir mecanismo existente','ud',22],
 ['el-lamp','Electricidad · Montar luminaria','ud',30],
 ['el-box','Electricidad · Montar caja de mecanismo o registro','ud',20],
 ['el-board','Electricidad · Montar cuadro eléctrico','ud',160],
 ['el-protection','Electricidad · Sustituir protección','ud',45],
 ['el-data','Electricidad · Punto TV/datos','ud',40],
 ['el-test','Electricidad · Comprobaciones de instalación','ud',65],
 ['pl-pipe','Fontanería · Colocación de tubería de agua','ml',10],
 ['pl-drain','Fontanería · Colocación de tubería de desagüe','ml',12],
 ['pl-water-point','Fontanería · Punto de agua','ud',70],
 ['pl-drain-point','Fontanería · Punto de desagüe','ud',55],
 ['pl-tap','Fontanería · Montar grifo en toma existente','ud',60],
 ['pl-basin','Mobiliario de baño · Montar lavabo','ud',70],
 ['pl-wc','Mobiliario de baño · Montar inodoro','ud',85],
 ['pl-bidet','Mobiliario de baño · Montar bidé','ud',60],
 ['pl-tray','Mobiliario de baño · Montar plato de ducha (sin albañilería)','ud',140],
 ['pl-screen','Mobiliario de baño · Montar mampara','ud',90],
 ['pl-valve','Fontanería · Montar llave de paso','ud',35],
 ['pl-cistern','Mobiliario de baño · Cambiar mecanismo de cisterna','ud',45],
 ['pl-trap','Mobiliario de baño · Montar sifón','ud',30],
 ['pl-appliance','Fontanería · Toma de lavadora/lavavajillas','ud',50],
 ['pl-sink','Mobiliario de baño · Montar fregadero','ud',75],
 ['pl-stack','Fontanería · Colocación de bajante','ml',18],
 ['pl-test','Fontanería · Prueba de estanqueidad','ud',55],
 ['pl-mirror','Mobiliario de baño · Colocar espejo','ud',35],
 ['pl-furniture','Mobiliario de baño · Montar mueble de baño','ud',75],
 ['pl-accessory','Mobiliario de baño · Colocar accesorio','ud',20],
 ['pl-seat','Mobiliario de baño · Colocar asiento de inodoro','ud',20],
 ['pl-bath','Mobiliario de baño · Montar bañera (sin albañilería)','ud',140]
];
const installationJob=job=>Object.hasOwn(INSTALL_FAMILIES,job);
function installationProducts(job,family){return Object.values(INSTALL_PRODUCTS).filter(p=>p.job===job&&(!family||p.family===family))}
function installationLegacyBathroom(s){return s.job==='plumbing'&&Array.isArray(s.installRows)&&s.installRows.some(r=>INSTALL_PRODUCTS[r.product]?.legacyPlumbing)}
function installationFamilies(s){if(s.job==='bathroom')return s.installFamily==='bathFurniture'?{bathFurniture:INSTALL_FAMILIES.bathroom.bathFurniture}:Object.fromEntries(Object.entries(INSTALL_FAMILIES.bathroom).filter(([k])=>k!=='bathFurniture'));return installationLegacyBathroom(s)?{...INSTALL_FAMILIES.plumbing,...INSTALL_FAMILIES.bathroom}:INSTALL_FAMILIES[s.job]}
function installationStateProducts(s,family){return Object.values(INSTALL_PRODUCTS).filter(p=>(p.job===s.job||installationLegacyBathroom(s)&&p.legacyPlumbing)&&(!family||p.family===family))}
function installationAllowed(s,p){return p&& (p.job===s.job||s.job==='plumbing'&&p.legacyPlumbing)}

function installationMeasurementUnit(m){return ['m','ml'].includes(m?.unit)?'m':m?.unit==='ud'?'ud':null}
function installationJobFor(name){
 const n=String(name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 return /electric|enchufe|interruptor|punto de luz|cable|corrugado|luminaria|cuadro de luz/.test(n)?'electricity':/plato de ducha|mampara|mueble de bano|espejo|inodoro|lavabo|bide|sanitario|griferia|grifo|banera/.test(n)?'bathroom':/fontaner|tuberia|desag[uü]e|toma de agua|punto de agua|bajante|multicapa|sifon|fregadero/.test(n)?'plumbing':null;
}

function installationProductForRecord(x){
 return INSTALL_PRODUCTS[x.installProductId]||(String(x.ref||'').startsWith('install-')?Object.values(INSTALL_PRODUCTS).find(p=>String(x.ref).startsWith('install-'+p.id+'-')):null);
}

globalThis.LQDDInstallationCatalog=Object.freeze({INSTALL_FAMILIES,INSTALL_PRODUCTS,INSTALL_LABOUR,installationJob,installationProducts,installationLegacyBathroom,installationFamilies,installationStateProducts,installationAllowed,installationMeasurementUnit,installationJobFor,installationProductForRecord});
})();
