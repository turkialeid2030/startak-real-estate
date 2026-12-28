'use strict';
const {strictCalendarDateMs}=require('../validation/strict-calendar-instant');
const routes=Object.freeze({
 land:['lease','pallet','sale'],warehouse:['lease','pallet'],hotel:['room'],
 station:['litre'],complex:['unit'],commercial:['lease']
});
const key=v=>typeof v==='string'?v.normalize('NFKC').replace(/[\u200b-\u200f\u061c\ufeff]/gu,'').trim().replace(/\s+/g,' ').toLowerCase()
 .replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)):'';
const dated=v=>typeof v==='string'&&v.length===10&&Number.isFinite(strictCalendarDateMs(v));
const ref=v=>key(v).length>=2&&!/^(?:unknown|null|none|غير محدد|0+)$/.test(key(v));
function scope(x){
 const issues=[];
 if(!ref(x.propertyRef))issues.push('propertyRef');
 if(!Object.hasOwn(routes,x.kind))issues.push('kind');
 if(!ref(x.use))issues.push('use');
 if(!ref(x.source))issues.push('source');
 if(!dated(x.asOf)||!dated(x.sourceDate)||x.sourceDate>x.asOf)issues.push('sourceDate');
 return issues;
}
module.exports={routes,key,ref,scope,dated};
