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
    await fill('pass','synthetic-example-only');
    await field('auto').click();
    const savedText=en?'Encrypted tab copy saved':'حُفظت نسخة مشفرة في التبويب';
    await panel.getByText(savedText,{exact:true}).waitFor();
    await fill('openingCash','110.31');
    await panel.getByText(en?'Changes pending':'بانتظار حفظ التغييرات',{exact:true}).waitFor();
    await panel.getByText(savedText,{exact:true}).waitFor();
    assert.equal(await field('out-cash').textContent(),'135.31');
    await page.reload({waitUntil:'domcontentloaded'});
    await ai('contracts').click();
    await panel.locator('details details summary').press('Enter');
    await fill('ref','demo-case');
    await fill('pass','synthetic-example-only');
    await field('recover').click();
    await panel.getByText(en?'Tab copy restored':'تمت الاستعادة من التبويب',{exact:true}).waitFor();
    assert.equal(await field('out-cash').textContent(),'131.31');
    page.once('dialog',d=>d.accept());
    await field('forget').click();
    await panel.getByText(en?'Tab copy deleted':'مُسحت نسخة التبويب',{exact:true}).waitFor();
    await ai('models').click();
    const {specialists,candidatesFor}=require('../../src/ai/specialists');
    assert.equal(await ai('model').locator('option').count(),12);
    for(const role of specialists){
      await ai('specialist').selectOption(role.id);
      assert.equal(await ai('task').inputValue(),role.task);
      assert.equal(await ai('task').isDisabled(),true);
      assert.deepEqual(await ai('model').locator('option').allTextContents(),candidatesFor(role.id).map(m=>m.id));
      assert.ok((await ai('engine').textContent()).includes(role.engine));
    }
    await ai('specialist').selectOption('');
    await ai('add').click();
    await ai('expected0').selectOption('ABSTAIN');
    await ai('answer0').selectOption('SUPPORTED');
    await ai('confidence0').fill('80');
    await ai('cost0').fill('50');
    assert.match(await ai('score').textContent(),/0\.6400/);
    await ai('model').selectOption({index:1});
    assert.equal(await ai('score').count(),0);
    await ai('model').selectOption({index:0});
    await ai('add').click();
    await ai('expected0').selectOption('ABSTAIN');
    async function pin(answer){
      await ai('answer0').selectOption(answer);
      await ai('confidence0').fill('90');
      await ai('cost0').fill('10');
      await ai('pin').click();
    }
    await pin('SUPPORTED');
    assert.ok(await ai('expected0').isDisabled());
    assert.ok(await ai('task').isDisabled());
    await ai('model').selectOption({index:1});
    const selected=await ai('model').inputValue();
    assert.equal(await ai('expected0').inputValue(),'ABSTAIN');
    assert.equal(await ai('answer0').inputValue(),'');
    await pin('ABSTAIN');
    await ai('maxCostMicros').fill('10');
    await ai('minimumAccuracy').fill('0');
    await ai('maximumBrier').fill('1');
    assert.ok((await ai('ranking').textContent()).endsWith(' · '+selected));
    assert.ok((await ai('sample-screen').textContent()).includes(en?'No qualifying sample':'لا توجد عينة مؤهلة'));
    await ai('diagnostics').locator('summary').click();
    await ai('minimumClassRecall').fill('100');
    assert.equal(await ai('low-recall').count(),1);
    await ai('minimumClassRecall').fill('0');
    assert.equal(await ai('low-recall').count(),0);
    await ai('minimumPerClass').fill('2');
    assert.ok(await ai('thin').count()>0);
    await ai('minimumPerClass').fill('1');
    assert.equal(await ai('thin').count(),0);
    assert.ok((await ai('paired-decisions').first().textContent()).includes(en?'Both correct':'كلاهما صحيح'));
    assert.ok((await ai('diagnostics').textContent()).includes(en?'Missing reference classes':'فئات غائبة عن العينة'));
    assert.ok((await ai('diagnostics').textContent()).includes(en?'Missed abstention':'إخفاق في الامتناع'));
    assert.ok((await ai('diagnostics').textContent()).includes(en?'Sample 1':'عينة 1'));
    assert.ok((await ai('diagnostics').textContent()).includes(en?'Non-abstaining answers':'الإجابات دون الامتناع'));
    await ai('maxCostMicros').fill('9');
    assert.equal(await ai('ranking').textContent(),en?'No eligible result':'لا نتيجة مؤهلة');
    await ai('clear').click();
    assert.ok(await ai('expected0').isEnabled());
    await ai('study').click();
    const study=k=>panel.locator('[data-study="'+k+'"]');
    async function enter(values){
      for(const [key,value] of Object.entries(values))await study(key).fill(value);
    }
    await enter({caseId:'sample',period:'2030',source:'synthetic',flow:'120',wacc:'2',growth:'2'});
    assert.ok(await study('freeze').isDisabled());
    await study('wacc').fill(en?'10':'١٠');
    assert.match(await study('result').textContent(),en?/1500\.00 SAR/:/1500\.00 ر\.س/);
    await study('freeze').click();
    const pending=page.waitForEvent('download');
    await study('export').click();
    const report=JSON.parse(await readFile(await (await pending).path(),'utf8'));
    assert.equal(report.results.terminalHalalas,150000);
    assert.equal(report.transactionAuthorized,false);
    assert.equal(report.source,'synthetic');
    for(const format of ['html','xlsx']){
      const ready=page.waitForEvent('download');
      await study(format).click();
      const exported=await ready;
      assert.equal(exported.suggestedFilename(),'research-terminal.'+format);
      const bytes=await readFile(await exported.path());
      if(format==='html')assert.match(bytes.toString('utf8'),/القيمة النهائية بالريال.*1500\.00.*Terminal value/);
      else{
        const files=require('fflate').unzipSync(bytes);
        assert.match(Buffer.from(files['xl/worksheets/sheet1.xml']).toString('utf8'),/1500\.00/);
      }
    }
    assert.equal(await study('attempts').locator('p').count(),3);
    await study('flow').fill('100');
    assert.equal(await study('attempts').count(),0);
    assert.equal(await study('export').count(),0);
    await study('kind').selectOption('exposure');
    await study('add-customers').click();
    await enter({'customers-0-id':'A','customers-0-value':'60','customers-1-id':'B','customers-1-value':'40',
      'suppliers-0-id':'A','suppliers-0-value':'20'});
    assert.match(await study('result').textContent(),/0\.5200.*1\.0000/);
    await study('kind').selectOption('risk');
    await enter({'components-0-id':'market','components-0-score':'60','components-0-weight':'99','components-0-reason':'sample'});
    assert.ok(await study('freeze').isDisabled());
    await study('components-0-weight').fill('100');
    assert.match(await study('result').textContent(),/60\.0000/);
    assert.deepEqual(await study('result').locator('[data-user-content]').allTextContents(),['market','sample']);
    assert.ok(!(await study('result').textContent()).includes('نص يحتاج استكمال التعريب'));
    assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'panel overflow');
    const challenger=page.getByTestId('challenger-benchmark-research');
    const header='modelId,propertyRef,assetType,city,district,predictedAsOf,predictedValueSar,executedPriceSar,executionDate';
    const records=Array.from({length:30},(_,i)=>['STARTAK','GREM_AI'].map(model=>
      [model,'SYN-'+i,'OFFICE','Riyadh','District','2026-01-01',i?100:120,100,'2026-02-01'].join(','))).flat();
    async function upload(rows,columns=header){
      await page.getByTestId('challenger-csv').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',
        buffer:Buffer.from([columns,...rows].join('\n'))});
    }
    await upload(records);
    await challenger.locator('table').waitFor({state:'attached'});
    assert.equal(await challenger.locator('tbody tr').count(),2);
    assert.equal(await challenger.locator('tbody td').first().textContent(),'GREM_AI');
    assert.ok(!(await challenger.locator("table").textContent()).includes("نص يحتاج استكمال"));
    assert.equal(await challenger.getByTestId('benchmark-misses').locator('li').count(),2);
    assert.ok((await challenger.getByTestId('challenger-segments').textContent()).includes('0/1'));
    await upload(records.map(r=>r+',OWNERSHIP'),header+',rightType');
    await challenger.getByTestId('challenger-segments').filter({hasText:'1/1'}).waitFor({state:'attached'});
    await upload([...records,records[0].replace('120','bad')]);
    await challenger.locator('table').waitFor({state:'detached'});
    await challenger.getByTestId('challenger-import-status').filter({hasText:en?'held':'توقفت'}).waitFor({state:'attached'});
    const csvFile=(model,rows)=>({name:model+'.csv',mimeType:'text/csv',buffer:Buffer.from([header,...rows].join('\n'))});
    const files=['STARTAK','GREM_AI'].map(id=>csvFile(id,records.filter(r=>r.startsWith(id+','))));
    await page.getByTestId('challenger-csv').setInputFiles(files);
    await challenger.locator('table').waitFor({state:'attached'});
    assert.equal(await challenger.locator('tbody tr').count(),2);
    await page.getByTestId('challenger-csv').setInputFiles([files[0],csvFile('bad',[records[1].replace('120','bad')])]);
    await challenger.locator('table').waitFor({state:'detached'});
    await challenger.getByTestId('challenger-import-status').filter({hasText:'2/'}).waitFor({state:'attached'});
    const notice=page.getByTestId('land-development-institutional-hold');
    await page.getByTestId('study-mode-land').click();
    await notice.waitFor({state:'visible'});
    assert.equal(await notice.getAttribute('dir'),en?'ltr':'rtl');
    assert.equal(await notice.getAttribute('data-c64-status'),'HOLD_LAND_DEVELOPMENT_INSTITUTIONAL_EVIDENCE');
    assert.equal(await notice.locator('li').count(),4);
    await page.getByTestId('study-mode-building').click();
    await notice.waitFor({state:'detached'});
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
