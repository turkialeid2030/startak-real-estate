'use strict';
const assert=require('node:assert/strict');
const pw=require('playwright');
const url=new URL(process.env.STARTAK_E2E_URL||'http://127.0.0.1:4252');
assert(['127.0.0.1','localhost'].includes(url.hostname));
(async()=>{
 for(const engine of [pw.chromium,pw.firefox,pw.webkit]){
  const browser=await engine.launch();
  try{
   for(const [mode,locale,width] of [['building','ar-SA',390],['land','en',1366]]){
    const page=await browser.newPage({viewport:{width,height:820}});
    page.setDefaultTimeout(7500);
    const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,400))});
    await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
    await page.addInitScript(lang=>localStorage.setItem('startak.presentation.locale',lang),locale);
    await page.goto(url.origin+'/?ownerView=advanced');
    const ui=require('../../src/i18n/locales/'+locale).savedDeals;
    const get=id=>page.getByTestId(id), open=()=>get('open-saved-deals').click();
    const dialog=page.getByRole('dialog');
    const button=name=>dialog.getByRole('button',{name,exact:true});
    async function save(name){
     await dialog.getByPlaceholder(ui.namePlaceholder).fill(name);
     await button(ui.saveButton).click();
     await button(name).waitFor();
    }
    const records=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('STARTAK_REAL_ESTATE:SAVED_DEALS:deal:')).map(k=>JSON.parse(localStorage.getItem(k))));
    await open();
    await button(mode==='building'?ui.builtinBuilding:ui.builtinLand).click();
    await open();
    await get('demo-origin').waitFor();
    await save('Sample');
    const original=(await records())[0];
    assert.equal(original.workspaceOrigin,'DEMO');
    await get('convert-demo').check();
    assert(await button(ui.updateButton).isDisabled());
    await save('Converted');
    await get('converted-origin').waitFor();
    assert.deepEqual((await records()).find(r=>r.name==='Sample'),original);
    assert.equal((await records()).find(r=>r.name==='Converted').workspaceOrigin,'CONVERTED_DEMO');
    await button('Sample').click();
    await open();
    await get('demo-origin').waitFor();
    assert(!await get('convert-demo').isChecked());
    await get('new-blank-'+mode).click();
    const form=get('blank-study');
    const fields=await form.locator('input,select').evaluateAll(nodes=>nodes.map(i=>[i.name,i.value]));
    assert(fields.length>25&&fields.every(([,v])=>v===''));
    await form.locator('button[type=submit]').click();
    assert(await form.isVisible());
    const fixture=require('../characterization/fixtures/RE-GOLD-'+(mode==='building'?'002':'001')+'-U.json').input_set;
    for(const [key] of fields){
     const field=form.locator('[name="'+key+'"]');
     if(await field.evaluate(n=>n.tagName==='SELECT')){await field.selectOption({index:1});continue;}
     const v=key==='projectTitle'?'Independent study':fixture[key]??({buildingAge:3,exitCapRate:.07,exitTransferFeeRate:0.04,leaseUpMonths:0})[key];
     assert.notEqual(v,undefined,key);
     await field.fill(String(v));
    }
    await form.locator('button[type=submit]').click();
    if(await form.getByRole('alert').count())throw Error(await form.getByRole('alert').innerText());
    await dialog.waitFor({state:'hidden'});assert.deepEqual(errors,[]);
    await open();await save('Independent');
    const fresh=(await records()).find(r=>r.name==='Independent');
    assert.equal(fresh.workspaceOrigin,'NEW');
    assert.equal(fresh.inputs.projectTitle,'Independent study');
    assert.equal(fresh.inputs.workspaceOrigin,undefined);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),mode,locale,width,fields.length,'OK');
    await page.close();
   }
  } finally {await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
