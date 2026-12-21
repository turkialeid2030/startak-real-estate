'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium,firefox,webkit}=require('playwright');
async function exercise(browser,locale,width){
  const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    await page.addInitScript(lang=>localStorage.setItem('startak.presentation.locale',lang),locale);
    await page.goto((process.env.STARTAK_E2E_URL||'http://127.0.0.1:4173')+'/?ownerView=advanced',{waitUntil:'domcontentloaded'});
    const panel=page.locator('[data-project-review]');
    const field=k=>panel.locator('[data-ledger="'+k+'"]');
    const ai=k=>panel.locator('[data-review="'+k+'"]');
    const en=locale==='en';
    await ai('contracts').click();
    assert.equal(await panel.getAttribute('dir'),en?'ltr':'rtl');
    const fill=(k,v)=>field(k).fill(v);
    await fill('start','2026-12');
    await fill('openingCash',en?'100.31':'١٠٠٫٣١');
    await fill('id-0','Unit01');
    await fill('price-0','200');
    await fill('earned-0','50');
    await fill('billed-0','40');
    await fill('retain-0','4');
    await fill('received-0','36');
    await fill('cost-0','15');
    assert.equal(await field('out-cash').textContent(),'121.31');
    await panel.getByRole('button',{name:en?'Add month':'إضافة شهر'}).click();
    assert.match(await field('period').textContent(),/2027-01/);
    await fill('earned-0','150.01');
    assert.equal(await field('result').count(),0);
    await fill('earned-0','150');
    await fill('release-0','4');
    await fill('received-0','4');
    assert.equal(await field('out-cash').textContent(),'125.31');
    await panel.locator('details details summary').click();
    await fill('ref','demo-case');
    await fill('pass','synthetic-example-only');
    const download=page.waitForEvent('download');
    await panel.getByRole('button',{name:en?'Save encrypted file':'حفظ ملف مشفر'}).click();
    const file=await download;
    assert.equal(await file.failure(),null);
    const bytes=await readFile(await file.path());
    assert.ok(!bytes.includes('Unit01'));
    await fill('openingCash','0');
    await field('replace').check();
    await fill('pass','synthetic-example-only');
    await field('open').setInputFiles({name:'demo.startak',mimeType:'application/octet-stream',buffer:bytes});
    await panel.getByText(en?'Draft opened and recalculated.':'فُتحت المسودة وأُعيد الحساب.',{exact:true}).waitFor();
    assert.equal(await field('out-cash').textContent(),'121.31');
    await field('period').selectOption('1');
    assert.equal(await field('out-cash').textContent(),'125.31');
    await ai('models').click();
    await ai('add').click();
    await ai('expected0').selectOption('ABSTAIN');
    await ai('answer0').selectOption('SUPPORTED');
    await ai('confidence0').fill('80');
    await ai('cost0').fill('50');
    assert.match(await ai('score').textContent(),/0\.6400/);
    await ai('model').selectOption({index:1});
    assert.equal(await ai('score').count(),0);
    assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'panel overflow');
    console.log('PASS',locale,width);
  }finally{await context.close();}
}
(async()=>{
  for(const [key,api] of Object.entries({chromium,firefox,webkit})){
    if(process.env.STARTAK_BROWSER&&process.env.STARTAK_BROWSER!==key)continue;
    console.log(key);
    const browser=await api.launch({headless:true});
    try{
      for(const locale of ['ar-SA','en'])for(const width of [390,1366])await exercise(browser,locale,width);
    }finally{await browser.close();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
