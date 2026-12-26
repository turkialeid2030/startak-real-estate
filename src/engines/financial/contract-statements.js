'use strict';
// Monthly project research ledger. All inputs and outputs are integer halalas.
// Progress, billing and collections are separate flows. Billed retention stays
// receivable but cannot be collected until released. Costs are paid as incurred.
function money(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('INVALID_HALALAS');
  return n;
}
function signed(n) {
  if (!Number.isSafeInteger(n)) throw new RangeError('LEDGER_OVERFLOW');
  return n;
}
function add(a,b) { return signed(a+b); }
function checkBalance({assets,liabilities,equity}) {
  return money(assets) === add(money(liabilities),signed(equity));
}
function monthIndex(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)) throw Error('INVALID_MONTH');
  return Number(value.slice(0,4))*12+Number(value.slice(5));
}
function amount(row,k) { return Object.hasOwn(row,k) ? money(row[k]) : 0; }
function fields(row,allowed) {
  if(!row || typeof row!=='object' || Array.isArray(row) ||
    Object.keys(row).some(k=>!allowed.includes(k))) throw Error('INVALID_LEDGER_FIELDS');
}
function projectStatements(input) {
  fields(input,['openingCash','openingDebt','contracts','months']);
  const {openingCash,openingDebt,contracts,months}=input;
  let cash=money(openingCash), debt=money(openingDebt), equity=cash-debt;
  if(!Array.isArray(contracts)||!contracts.length||!Array.isArray(months)||!months.length)
    throw Error('CONTRACTS_AND_MONTHS_REQUIRED');
  const ledger=new Map();
  for (const item of contracts) {
    fields(item,['id','price']);
    const {id,price}=item;
    if(typeof id!=='string'||!id.trim()||id!==id.trim()||ledger.has(id)||!money(price))
      throw Error('INVALID_CONTRACT');
    ledger.set(id,{id,price,earned:0,billed:0,received:0,retained:0});
  }
  let last;
  const statements=[];
  for (const m of months) {
    fields(m,['month','activity','draw','principal','interest']);
    const index=monthIndex(m.month);
    if(last!==undefined && index!==last+1) throw Error('NON_CONTIGUOUS_MONTH');
    last=index;
    if(!Array.isArray(m.activity)) throw Error('ACTIVITY_REQUIRED');
    let revenue=0,costs=0,collections=0;
    const seen=new Set();
    for(const row of m.activity) {
      fields(row,['id','earned','billed','received','retain','release','cost']);
      const c=ledger.get(row.id);
      if(!c||seen.has(row.id)) throw Error('UNKNOWN_OR_DUPLICATE_CONTRACT');
      seen.add(row.id);
      const earned=amount(row,'earned'), billed=amount(row,'billed'), received=amount(row,'received');
      const retain=amount(row,'retain'), release=amount(row,'release');
      if(retain>billed||release>c.retained) throw Error('INVALID_RETENTION');
      c.retained=add(c.retained-release,retain);
      c.earned=add(c.earned,earned);
      c.billed=add(c.billed,billed);
      c.received=add(c.received,received);
      if(c.earned>c.price||c.billed>c.price) throw Error('CONTRACT_LIMIT_EXCEEDED');
      if(c.received>c.billed-c.retained) throw Error('COLLECTION_EXCEEDS_AVAILABLE');
      revenue=add(revenue,earned);
      costs=add(costs,amount(row,'cost'));
      collections=add(collections,received);
    }
    const interest=amount(m,'interest'), draw=amount(m,'draw'), principal=amount(m,'principal');
    const opening=cash, debtOpening=debt;
    debt=add(debt,draw)-principal;
    if(debt<0) throw Error('PRINCIPAL_EXCEEDS_DEBT');
    const profit=add(revenue-costs,-interest), operating=add(collections-costs,-interest);
    const financing=draw-principal;
    cash=add(opening,add(operating,financing));
    if(cash<0) throw Error('UNFUNDED_CASH_DEFICIT:'+m.month);
    equity=add(equity,profit);
    let receivables=0,contractAssets=0,contractLiabilities=0;
    for (const c of ledger.values()) {
      receivables=add(receivables,c.billed-c.received);
      contractAssets=add(contractAssets,Math.max(c.earned-c.billed,0));
      contractLiabilities=add(contractLiabilities,Math.max(c.billed-c.earned,0));
    }
    const balance={cash,receivables,contractAssets,contractLiabilities,debt,equity,
      assets:add(add(cash,receivables),contractAssets),liabilities:add(debt,contractLiabilities)};
    if(!checkBalance(balance)) throw Error('UNBALANCED_LEDGER');
    statements.push({month:m.month,income:{revenue,costs,interest,profit},
      cashflow:{opening,collections,operating,financing,closing:cash},
      borrowing:{opening:debtOpening,draw,principal,closing:debt},balance,
      contracts:Array.from(ledger.values(),c=>({...c}))});
  }
  return {unit:'SAR_HALALA',researchOnly:true,transactionAuthorized:false,statements};
}
module.exports={projectStatements,checkBalance};
