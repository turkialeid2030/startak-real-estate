'use strict';
const {project,stress,holdLiquidity}=require('./replacement-cash');
const {key,dated}=require('../lifecycle/study-scope');
const {validProjectRef}=require('../lifecycle/price-value-cost');
const {specialists,candidatesFor}=require('../ai/specialists');
const codes=Object.freeze(['operate','contracts','rehab','use','phase','rebuild','partner','wait','reinvest']);
const ref=x=>typeof x==='string'&&x.length<=160&&validProjectRef(x);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const scalar=(x,min=0,max=1e10)=>Number.isFinite(x)&&x>=min&&x<=max;
const amount=(x,min=0)=>scalar(x,min)&&Math.round(x*100)/100===x;
const percent=(x,min=0,max=100)=>scalar(x,min,max);
const whole=(x,a,b)=>Number.isInteger(x)&&scalar(x,a,b);
const distinct=xs=>xs.every(ref)&&new Set(xs.map(key)).size===xs.length;
const guards=Object.freeze({transactionAuthorized:false,productionAuthorized:false,independentlyVerified:false,
 externalProviderCallAuthorized:false,finalValue:null});
function emptyStudy(){
 const plan=()=>({excludedRef:null,legal:null,waqf:null,physical:null,legalRef:null,waqfRef:null,physicalRef:null,
  sourceRef:null,sourceDate:null,demandRef:null,costRef:null,termsRef:null,
  wait:null,works:null,retained:null,cost:null,upfront:null,share:null,netSale:null,
  gross:null,occupancy:null,first:null,expenses:null,cap:null,displaced:null});
 return {caseId:null,propertyRef:null,asOf:null,basisRef:null,reviewRef:null,landRef:null,
  landNOI:null,landValue:null,holdCap:null,discount:null,repairs:null,repairYear:null,
  siteArea:null,built:null,permitted:null,lettable:null,marketRent:null,life:null,continuityRef:null,
  cashRef:null,capital:null,reserve:null,monthlyNet:Array(120).fill(null),
  stress:{ref:null,cost:null,rent:null,vacancy:null,delay:null},
  options:Object.fromEntries(codes.map(c=>[c,plan()]))};
}
function gaps(b,row,asset){
 if(!record(b))return ['study'];
 const issues=[];
 if(!ref(b.caseId)||b.caseId!==row.caseId||b.asOf!==row.asOf||!ref(b.propertyRef)||
   key(b.propertyRef)!==key(row.propertyRef)||!distinct([b.basisRef,b.reviewRef,b.cashRef,b.stress?.ref]))issues.push('binding');
 if(asset){
  const days=(Date.parse(row.asOf)-Date.parse(asset.start))/86400000+1;
  if(![365,366].includes(days)||!amount(asset.actual/100,-1e10)||!amount(asset.value/100,.01))issues.push('period');
 }else if(row.kind!=='land'||!ref(b.landRef)||!amount(b.landNOI,-1e10)||!amount(b.landValue,.01))issues.push('land');
 if(!percent(b.discount,.1)||!percent(b.holdCap,.1)||!amount(b.repairs)||!whole(b.repairYear,1,10))issues.push('basis');
 if((row.kind==='land'&&b.siteArea!==row.area)||!scalar(b.siteArea,.01)||!scalar(b.built)||!scalar(b.lettable,0,b.built)||!scalar(b.permitted,.01)||
    !amount(b.marketRent)||!whole(b.life,0,200))issues.push('area');
 if(b.built>0&&b.life<=10&&!ref(b.continuityRef))issues.push('life');
 if(!amount(b.capital)||!amount(b.reserve)||!Array.isArray(b.monthlyNet)||b.monthlyNet.length!==120||
   !b.monthlyNet.every(v=>amount(v,-1e10)))issues.push('funding');
 const r=b.stress;
 if(!record(r)||!percent(r.cost)||!percent(r.rent)||!percent(r.vacancy)||!whole(r.delay,0,3)||
    !(r.cost+r.rent+r.vacancy+r.delay>0))issues.push('risk');
 if(!record(b.options)||Object.keys(b.options).some(k=>!codes.includes(k)))issues.push('codes');
 return issues;
}
function checkPlan(p,code,b){
 if(!record(p))return 'missing';
 if(p.excludedRef!=null)return ref(p.excludedRef)?'excluded':'evidence';
 const rejected=['legal','physical','waqf'].filter(k=>p[k]===false);
 if(rejected.length)return rejected.every(k=>ref(p[k+'Ref']))?'barred':'evidence';
 if(['legal','physical','waqf'].some(k=>p[k]!==true)||
   !distinct([p.legalRef,p.waqfRef,p.physicalRef,p.sourceRef,b.reviewRef])||
   !ref(p.demandRef)||!ref(p.costRef)||!dated(p.sourceDate)||p.sourceDate>b.asOf)return 'evidence';
 if(!whole(p.wait,0,8)||!whole(p.works,0,8)||p.wait+p.works+b.stress.delay>9||
    (code==='wait')!==(p.wait>0)||!percent(p.retained)||(!p.works&&p.retained!==0)||
    (code==='rebuild'&&(!p.works||p.retained!==0))||
    (code==='phase'&&(!p.works||!p.retained||p.retained===100)))return 'time';
 if(!amount(p.cost,['rebuild','phase','rehab','wait','reinvest'].includes(code)?.01:0)||!amount(p.gross,.01)||!amount(p.displaced)||!percent(p.occupancy,.01)||
    !percent(p.first,0,p.occupancy)||!percent(p.expenses,0,99.99)||!percent(p.cap,.1)||
    !percent(p.upfront)||(p.works<2&&p.upfront!==100))return 'numbers';
 if(!percent(p.share,.01)||(code==='partner'?p.share===100:p.share!==100)||
    !amount(p.netSale)||(code==='reinvest'?(!p.netSale||!p.cost||p.works>1||p.retained):p.netSale!==0)||
    (['partner','reinvest','contracts'].includes(code)&&!ref(p.termsRef)))return 'terms';
 return null;
}
function reviewPlan(code,b){
 const p=b.options[code],reason=checkPlan(p,code,b);
 if(reason)return {code,reason};
 try{
  const result=project(b,p);
  const risk=stress(b,p);
  return {code,...result,risk,inputs:{cost:p.cost,gross:p.gross,occupancy:p.occupancy,first:p.first},
   reason:result.shortMonth?'reserve':result.capitalGap?'capital':
   risk.worstReserve>b.reserve||risk.worstCapitalGap?'stressFunding':null};
 }catch{return {code,reason:'audit'};}
}
function replacementReview(row,card,asset){
 const blocked=issues=>({...guards,issues,leaders:[],options:[]});
 if(!card.reconciled||!card.identityClear||(card.income&&!asset))return blocked(['controls']);
 const study=row.replacement,issues=gaps(study,row,asset);
 if(issues.length)return blocked(issues);
 const noi=asset?asset.actual/100:study.landNOI;
 const value=asset?asset.value/100:study.landValue;
 const b={...study,noi};
 const rent=asset?asset.leases.reduce((s,l)=>s+l.rent,0)/100:null;
 const potential=b.marketRent*b.lettable;
 if(!Number.isSafeInteger(Math.round(potential*100)))return blocked(['area']);
 const productivity={noi,value,yield:noi/value,site:noi/b.siteArea,built:b.built?noi/b.built:null,
  intensity:b.built/b.permitted,life:b.life,rent,market:potential,
  rentGap:rent==null?null:Math.round((potential-rent)*100)/100};
 const reserveNeeded=holdLiquidity(b);
 const options=[{code:'hold',npv:0,reserveNeeded,reason:reserveNeeded>b.reserve?'reserve':null},
  ...codes.map(code=>reviewPlan(code,b))];
 if(options.some(p=>p.reason&&!['excluded','barred','reserve','capital','stressFunding'].includes(p.reason)))issues.push('incomplete');
 const valid=options.filter(p=>!p.reason);
 if(!valid.length)issues.push('infeasible');
 // HBU review only. A missing file never counts as an eliminated competitor.
 if(!valid.some(p=>p.code==='hold')&&valid.every(p=>p.npv<=0))issues.push('baseline');
 const best=issues.length?null:Math.max(...valid.map(p=>p.npv));
 const leaders=valid.filter(p=>p.npv===best).map(p=>p.code);
 const reviews=specialists.map(s=>({id:s.id,task:s.task,engine:s.engine,
  candidates:candidatesFor(s.id).map(m=>m.id),state:'LOCAL_REVIEW_REQUIRED'}));
 return {...guards,issues,productivity,options,leaders,best,reviews,
  baseline:asset?'snapshot':'declaredLand',capital:b.capital,reserve:b.reserve};
}
// Rank screening opportunities only. Never sum competing uses of the same cash pool.
function radar(cards){
 const rows=[];
 for(const {slot,replacement:r} of cards){
  if(!r?.leaders.length||!(r.best>0))continue;
  const leaders=r.options.filter(p=>r.leaders.includes(p.code));
  rows.push({slot,leaders:r.leaders,npv:r.best,downside:Math.min(...leaders.map(p=>p.risk.p10))});
 }
 return rows.sort((x,y)=>y.downside-x.downside||y.npv-x.npv||x.slot-y.slot);
}
module.exports={replacementReview,emptyStudy,codes,radar};
