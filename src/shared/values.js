/* LQDD OBRA AI — módulo independiente, sin cambios de lógica. */
(() => {
'use strict';

function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function num(value){const n=Number(String(value??'').replace(',','.'));return Number.isFinite(n)?n:0}
function fmt(value,digits=2){return num(value).toLocaleString('es-ES',{minimumFractionDigits:0,maximumFractionDigits:digits})}
function uid(){return 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
const cents=v=>Math.round((v+Number.EPSILON)*100)/100;
function cents6(n){return Math.round(n*1e6)/1e6}

globalThis.LQDDValues=Object.freeze({esc,num,fmt,uid,cents,cents6});
})();
