import {preview} from 'vite';
import {chromium} from 'playwright';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {findChromiumExecutable}=require('../config/paths');
const evidenceDir='runtime-evidence/location-market-study';
fs.mkdirSync(evidenceDir,{recursive:true});
const result={suite:'STARTAK_LOCATION_MARKET_USER_JOURNEY_V1',tasks:{},errors:[]};
let server,browser;
const mark=(name,ok,note='')=>{result.tasks[name]={status:ok?'PASS':'FAIL',note};if(!ok)throw Error(name+': '+note);};
const assert=(cond,note)=>{if(!cond)throw Error(note);};
const salesCsv=[
'نوع العقار,حالة الصفقة,تاريخ الصفقة,قيمة الصفقة,المساحة المبنية,المدينة,الحي,رقم الصفقة',
'مجمع سكني,إفراغ,2026-10-01,120000000,20000,الرياض,الملقا,S01',
'مجمع سكني,إفراغ,2026-10-01,126000000,20000,الرياض,الملقا,S02',
'مجمع سكني,إفراغ,2026-10-01,114000000,20000,الرياض,الملقا,S03',
].join('\n');
const rentsCsv=[
'نوع العقار,حالة الصفقة,تاريخ العقد,الإيجار السنوي,المساحة التأجيرية,المدينة,الحي,رقم العقد',
'مجمع سكني,موثق,2026-10-01,15000000,20000,الرياض,الملقا,R01',
'مجمع سكني,موثق,2026-10-01,16000000,20000,الرياض,الملقا,R02',
'مجمع سكني,موثق,2026-10-01,14000000,20000,الرياض,الملقا,R03',
].join('\n');
try{
 server=await preview({preview:{host:'127.0.0.1',port:4174,strictPort:true}});
 const addr=server.httpServer.address();const url='http://127.0.0.1:'+addr.port+'/';
 browser=await chromium.launch({headless:true,executablePath:findChromiumExecutable(),
 args:['--no-sandbox','--disable-gpu']});
 const page=await browser.newPage({viewport:{width:1280,height:960},locale:'ar-SA',acceptDownloads:true});
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>result.errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')result.errors.push('BROWSER_CONSOLE:'+msg.text());});
 await page.addInitScript(()=>{
  const prefix='STARTAK_REAL_ESTATE:SAVED_DEALS:';
  const id='SYNTH-MKT-BUILD-01';
  const index=[{id,name:'مجمع تجريبي محفوظ'}];
  const deal={id,name:'مجمع تجريبي محفوظ',mode:'building',inputs:{},savedAt:'2026-10-27T00:00:00.000Z'};
  localStorage.setItem(prefix+'deals-index',JSON.stringify(index));
  localStorage.setItem(prefix+'deal:'+id,JSON.stringify(deal));
 });

 const openQuarterFixture=[
  'المنطقة,المدينة,المدينة / الحي,الرقم المرجعي للصفقة,تاريخ الصفقة ميلادي,تصنيف العقار,عدد العقارات,السعر,المساحة',
  'منطقة الرياض,الرياض,الرياض/الملقا,91001,2026/02/15,سكني,1,1200000,600',
  'منطقة الرياض,الرياض,الرياض/الملقا,91002,2026/02/16,سكني,1,1800000,600',
  'منطقة الرياض,الرياض,الرياض/الملقا,91003,2026/02/17,سكني,1,2400000,600',
 ].join('\n');
 await page.route('https://raw.githubusercontent.com/civillizard/Saudi-Real-Estate-Data/main/moj/sales/**',
  async(route)=>{await route.fulfill({status:200,body:openQuarterFixture,
    headers:{'content-type':'text/csv; charset=utf-8','access-control-allow-origin':'*'}});});

 const legacyUrl=new URL(url);legacyUrl.searchParams.set('ownerView','advanced');
 await page.goto(legacyUrl.href,{waitUntil:'domcontentloaded'});
 const panel=page.locator('[data-testid="location-market-study"]');
 await panel.waitFor({state:'visible'});
 mark('PANEL_MOUNT',await panel.isVisible());
 const nationalSources=panel.getByTestId('national-intelligence-sources');
 await nationalSources.waitFor({state:'visible'});
 // Real-browser workflow: an authenticated government portal is opened only
 // as a link. A manual reference is kept locally, never a certified value.
 const noapi=nationalSources.getByTestId('no-api-source-bridge');
 await noapi.waitFor({state:'visible'});
 // Real user-facing navigation between exact historic provider service pages;
 // choosing a page never creates an authenticated sale or makes an API call.
 for(const probe of [
   {source:'SUHAIL',entry:'SUHAIL_TRANSACTIONS',
    href:'https://www.suhail.ai/Riyadh/transactions'},
   {source:'PASEETAH',entry:'PASEETAH_RECORD',href:'https://paseetah.com/p-record'},
   {source:'PASEETAH',entry:'PASEETAH_TERMS',href:'https://paseetah.com/terms-and-conditions'},
   {source:'SUHAIL',entry:'SUHAIL_METRICS',
    href:'https://www.suhail.ai/Riyadh/metrics'},
   {source:'EARTH',entry:'EARTH_VALUE',
    href:'https://map.earthapp.com.sa/value'},
   {source:'EARTH',entry:'EARTH_OFFERS',
    href:'https://map.earthapp.com.sa/offers'},
   {source:'REGA_DEALS',entry:'REGA_CLEANED',
    href:'https://rei.rega.gov.sa/ar/advanced-search/deals'},
   {source:'AQAR',entry:'AQAR_OFFERS',
    href:'https://sa.aqar.fm/'},
   {source:'INFATH',entry:'INFATH_AUCTIONS',
    href:'https://infath.gov.sa/auctions'},
   {source:'SBC',entry:'SBC_CODE',
    href:'https://www.sbc.gov.sa/ar/Pages/default.aspx'},
 ]){
  await noapi.getByTestId('noapi-source-select').selectOption(probe.source);
  await noapi.getByTestId('noapi-entrypoint-select').selectOption(probe.entry);
  assert(await noapi.getByTestId('noapi-open-source').getAttribute('href')===probe.href,
    'selected provider deep link must be exact: '+probe.entry);
  assert(await noapi.getByTestId('noapi-source-url').inputValue()===probe.href,
    'selected provider must populate the local research-reference URL');
  assert((await noapi.getByTestId('noapi-reference-count').innerText()).includes('0'),
    'page navigation alone must not create a qualified research reference');
 }
 mark('NO_API_OWNER_DEEP_LINK_NAVIGATION_REAL_CHROMIUM',true);
 await noapi.getByTestId('noapi-source-select').selectOption('UMAPS');
 assert((await noapi.getByTestId('noapi-open-source').getAttribute('href'))===
   'https://umaps.momah.gov.sa/','portal link must be the official exact host');
 assert((await noapi.getByTestId('noapi-open-source').getAttribute('rel'))===
   'noopener noreferrer','external link must isolate browser opener');
 await noapi.getByTestId('noapi-source-url').fill(
   'https://umaps.momah.gov.sa/manual/research?session=private#marker');
 await noapi.getByTestId('noapi-observed-on').fill('2026-10-28');
 await noapi.getByTestId('noapi-city').fill('الرياض');
 await noapi.getByTestId('noapi-district').fill('الملقا');
 await noapi.getByTestId('noapi-add-link').click();
 assert((await noapi.getByTestId('noapi-reference-count').innerText()).includes('1'),
   'manual research note was not recorded');
 const [manualDownload]=await Promise.all([
  page.waitForEvent('download'),noapi.getByTestId('noapi-export').click()]);
 const manualJson=JSON.parse(fs.readFileSync(await manualDownload.path(),'utf8'));
 assert(manualJson.references.length===1,'exactly one note should export');
 assert(manualJson.references[0].sourceUrl==='https://umaps.momah.gov.sa/manual/research',
   'all query/session and fragment parameters must be stripped');
 assert(!JSON.stringify(manualJson).includes('decisionReady')&&
  !JSON.stringify(manualJson).includes('valuationSar'),
  'manual export cannot contain approval or market value fields');
 await noapi.getByTestId('noapi-import').setInputFiles({
  name:'synthetic-noapi-reference.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify(manualJson)),
 });
 assert((await noapi.getByTestId('noapi-reference-count').innerText()).includes('1'),
  'importing an existing reference must dedupe without changing value');
 mark('NO_API_MANUAL_UMAPS_REFERENCE_EXPORT_AND_RESTORE_REAL_CHROMIUM',true);
 const qualification=nationalSources.getByTestId('evidence-qualification-gate');
 await qualification.waitFor({state:'visible'});
 assert((await qualification.getByTestId('qualification-decision').innerText())
   .includes('تعليق الاعتماد'),'research source must not certify the current property');
 assert((await qualification.getByTestId('qualification-summary').innerText()).includes('1'),
  'owner-selected UMAPS manual reference should contribute to the HOLD review counts');
 mark('QUALIFICATION_MANUAL_REFERENCE_HOLD_REAL_CHROMIUM',true);
 assert((await nationalSources.getByTestId('national-sources-links').locator('a').count())===12,
  'Twelve distinct public real estate source reference URLs must be visible');
 const official= nationalSources.getByTestId('national-official-entrypoints');
 await official.waitFor({state:'visible'});
 assert((await official.locator('a').count())===4,'four distinct official REGA/MOJ verification destinations required');
 for(const entry of ['REGA_DAILY_RAW','REGA_HISTORICAL_CLEANED','REGA_RENT_INDICATORS','MOJ_INTERACTIVE_REPORTS']){
  const link=official.getByTestId('official-entry-'+entry);
  assert(await link.getAttribute('target')==='_blank','official research portal must not replace the study');
  assert(await link.getAttribute('rel')==='noopener noreferrer','external portal must block tab-opener privileges');
 }
 const officialDisclosure=(await official.locator('p').first().textContent()||'').replace(/\s+/g,' ');
 // Validate the no-API/no-auto-valuation meaning, not transliteration of the brand.
 const apiDisclosure=officialDisclosure.includes('واجهة برمجة التطبيقات')||
   officialDisclosure.includes('API');
 const noAutomaticValuation=officialDisclosure.includes('ولا تُدرج')&&
   officialDisclosure.includes('آليًا');
 assert(apiDisclosure&&officialDisclosure.includes('ليست تكامل')&&noAutomaticValuation,
  'official source research disclaimer absent; observed='+JSON.stringify(officialDisclosure.slice(0,300)));
 mark('FOUR_OFFICIAL_RESEARCH_ROUTES_VISIBLE_WITH_EXPLICIT_NO_API_CLAIM',true);
 const nationalResearchCSV=[
  'source,city,district,kind,recordId,eventDate,periodStart,periodEnd,metricName,metricValue,unit,sourceUrl,assetType',
  'REGA_REI,الرياض,الملقا,OFFICIAL_AGGREGATE,,,2026-07-01,2026-09-30,deal_count,20,COUNT,https://rei.rega.gov.sa/ar,LAND',
  'GREM_AI,جدة,السلامة,EXTERNAL_AVM_ESTIMATE,SYN-AVM-1,,,,estimated_value_sar,1800000,SAR,https://ai.grem.capital/ar,APARTMENT',
  'MOJ_SREM,الخبر,العليا,OFFICIAL_REPORTED_SALE,SYN-TRAN-1,2026-10-22,,,sale_price_sar,4500000,SAR,https://srem.moj.gov.sa/,LAND',
 ].join('\n');
 await nationalSources.getByTestId('national-observed-on').fill('2026-10-28');
 // A browser user may not upload an unlicensed CSV without acknowledging rights.
 await nationalSources.getByTestId('national-import-csv').setInputFiles({
  name:'synthetic-nine-sources.csv',mimeType:'text/csv',buffer:Buffer.from(nationalResearchCSV)});
 await nationalSources.getByTestId('national-import-status').filter({hasText:'الاستيراد موقوف'}).waitFor();
 assert((await nationalSources.getByTestId('national-summary').innerText()).includes('الصفوف المستوردة: 0'),
   'No research rows should import without manual rights acknowledgement');
 await nationalSources.getByTestId('national-csv-rights-acknowledgement').check();
 await nationalSources.getByTestId('national-import-csv').setInputFiles({
  name:'synthetic-nine-sources.csv',mimeType:'text/csv',buffer:Buffer.from(nationalResearchCSV)});
 await nationalSources.getByTestId('national-import-status').filter({hasText:'أضيف 3'}).waitFor();
 assert(!(await nationalSources.getByTestId('national-csv-rights-acknowledgement').isChecked()),
   'New file must require new declaration');
 mark('NO_API_RESEARCH_CSV_RIGHTS_PER_FILE_REAL_CHROMIUM',true);
 const [qualificationFile]=await Promise.all([
  page.waitForEvent('download'),qualification.getByTestId('qualification-download-review').click()]);
 const review=JSON.parse(fs.readFileSync(await qualificationFile.path(),'utf8'));
 assert(review.sourceReview.length===3&&review.referenceReview.length===1,
  'review docket should combine the actual imported research with the captured UMAPS reference');
 assert(review.decision==='HOLD_EXTERNAL_VERIFICATION_REQUIRED'&&
  review.certifiedMarketValueSar===null&&review.certifiedMarketRentSar===null,
  'no imported CSV entry may grant a certified value or annual market rent');
 assert(!JSON.stringify(review).includes('4500000')&&
  !JSON.stringify(review).includes('umaps.momah.gov.sa'),
  'review docket must exclude unlicensed sale amounts and manual property links');
 mark('CSV_TO_QUALIFICATION_REVIEW_HOLD_AND_DATA_MINIMIZATION_REAL_CHROMIUM',true);
 await nationalSources.getByTestId('national-source-filter').selectOption('GREM_AI');
 assert((await nationalSources.locator('tbody tr').count())===1,
  'AVM provider must be isolated as an estimate rather than an executed sale');
 assert((await nationalSources.locator('tbody').innerText()).includes('تقدير آلي'),
  'External model output classification not visible');
 await nationalSources.getByTestId('national-city-filter').selectOption('الرياض');
 assert((await nationalSources.locator('tbody tr').count())===0,
  'Foreign city AVM leaked into Riyadh results');
 await nationalSources.getByTestId('national-source-filter').selectOption('MOJ_SREM');
 await nationalSources.getByTestId('national-city-filter').selectOption('الخبر');
 assert((await nationalSources.locator('tbody tr').count())===1,
  'Saudi Ministry of Justice research row not filterable by the correct city');
 assert((await nationalSources.getByTestId('national-summary').innerText()).includes('الصفقات الفردية المثبتة: 0'),
  'Imported public-facing MOJ research cannot self-certify an executed deal');
 mark('NINE_NATIONAL_SOURCES_TYPED_RESEARCH_UI_AND_NO_AUTOVALUATION',true);
 await nationalSources.getByTestId('national-csv-rights-acknowledgement').check();
 const truCsv=[
 'source,city,district,kind,recordId,eventDate,periodStart,periodEnd,metricName,metricValue,unit,sourceUrl,assetType,rangeLowSar,rangeHighSar,confidenceLabel',
 'BAYUT_TRUVALUE,مكة المكرمة,العوالي,EXTERNAL_AVM_ESTIMATE,SYN-T-1,,,,estimated_value_sar,1800000,SAR,https://www.bayut.sa/property-market-analysis/tru-value/,APARTMENT,1700000,1900000,HIGH'
 ].join('\n');
 await nationalSources.getByTestId('national-import-csv').setInputFiles({
  name:'synthetic-truvalue.csv',mimeType:'text/csv',buffer:Buffer.from(truCsv)});
 await nationalSources.getByTestId('national-import-status').filter({hasText:'أضيف 1'}).waitFor();
 await nationalSources.getByTestId('national-city-filter').selectOption('');
 await nationalSources.getByTestId('national-class-filter').selectOption('');
 await nationalSources.getByTestId('national-source-filter').selectOption('BAYUT_TRUVALUE');
 const bayutMatching= nationalSources.locator('tbody tr').filter({hasText:'ثقة المزود المعلنة: مرتفعة'});
 try { await bayutMatching.waitFor(); }
 catch(e){
  const debug={
   selectedSource:await nationalSources.getByTestId('national-source-filter').inputValue(),
   selectedCity:await nationalSources.getByTestId('national-city-filter').inputValue(),
   selectedClass:await nationalSources.getByTestId('national-class-filter').inputValue(),
   notice:await nationalSources.getByTestId('national-import-status').innerText(),
   rows:await nationalSources.locator('tbody').innerText(),
   summary:await nationalSources.getByTestId('national-summary').innerText(),
  };
  throw Error('BAYUT_TRUVALUE_VIEW_DIAGNOSTIC: '+JSON.stringify(debug)+'; '+e.message);
 }
 assert(await nationalSources.locator('tbody tr').count()===1,'TruValue estimate isolated from official sales');
 assert((await nationalSources.locator('tbody').innerText()).includes('ثقة المزود المعلنة: مرتفعة'),
  'Bayut provider-stated confidence must remain labelled advisory in Arabic');
 mark('BAYUT_TRUVALUE_ADVISORY_INTERVAL_WITHOUT_CLAIMED_MARKET_ACCURACY',true);

 const earth=panel.getByTestId('earth-national-research');
 await earth.waitFor({state:'visible'});
 assert((await earth.getByTestId('earth-links').locator('a').count())===10,
  'All ten exact Earth portal sections must be linked');
 await earth.getByTestId('earth-observed-on').fill('2026-10-28');
 const earthCsv=['المدينة,الحي,رقم الصفقة,تاريخ الصفقة,قيمة الصفقة,المساحة,رقم المخطط,رقم القطعة',
  'الرياض,الملقا,SYN-EARTH-100,2026-10-23,5000000,1000,15,012',
  'جدة,السلامة,SYN-EARTH-101,2026-10-22,1200000,330,15,01-2'].join('\n');
 await earth.getByTestId('earth-import-csv').setInputFiles({
  name:'synthetic-earth-transactions.csv',mimeType:'text/csv',buffer:Buffer.from(earthCsv)});
 await earth.getByTestId('earth-import-status').filter({hasText:'أضيف 2'}).waitFor();
 await earth.getByTestId('earth-city-filter').selectOption('جدة');
 assert(await earth.locator('tbody tr').count()===1,
  'Earth research national city segregation failed');
 assert((await earth.getByTestId('earth-summary').innerText()).includes('صفقات منفذة مؤكدة: 0'),
  'Third-party reported Earth transaction must never be treated as a certified executed deed');
 await earth.getByTestId('earth-filter-district').fill('السلامة');
 await earth.getByTestId('earth-filter-planNumber').fill('١٥');
 await earth.getByTestId('earth-filter-parcelNumber').fill('٠١٢');
 assert(await earth.locator('tbody tr').count()===0,'Parcel separator lost');
 await earth.getByTestId('earth-filter-parcelNumber').fill('٠١-٢');
 assert((await earth.locator('tbody').innerText()).includes('SYN-EARTH-101'),'Local plot lookup failed');
 await earth.getByTestId('earth-reset').click();
 assert(await earth.locator('tbody tr').count()===2,'Earth reset must restore the full local view');
 mark('EARTH_TEN_SECTION_CATALOG_AND_UNVERIFIED_NATIONAL_IMPORT',true);

 const catalogs=panel.getByTestId('saudi-listing-research');
 await catalogs.waitFor({state:'visible'});
 assert(await catalogs.getByTestId('saudi-listing-sources').locator('a').count()===7,
  'all seven reviewed real estate source links must appear');
 const researchCsv=[
  'source,city,district,kind,priceSar,areaSqm,listingUrl,listingId,assetType,listingDate',
  'عقار,الرياض,الملقا,SALE_OFFER,1500000,300,https://sa.aqar.fm/a/100,100,RESIDENTIAL_VILLA,2026-10-26',
  'ديل,الخبر,العليا,BUYER_REQUEST,900000,300,https://dealapp.sa/ar/tabs/home,200,RESIDENTIAL_VILLA,2026-10-26',
  'سكني,جدة,السلامة,PROJECT_INDICATIVE,900000,170,https://sakani.sa/services/off-plan-projects,300,RESIDENTIAL_VILLA,2026-10-26',
 ].join('\n');
 await catalogs.getByTestId('listing-observed-on').fill('2026-10-28');
 await catalogs.getByTestId('listing-source-csv').setInputFiles({
  name:'synthetic-source-research.csv',mimeType:'text/csv',buffer:Buffer.from(researchCsv)
 });
 await catalogs.getByTestId('listing-import-notice').filter({hasText:'استيراد العروض موقوف'}).waitFor();
 assert((await catalogs.getByTestId('listing-research-scope').innerText()).includes('السجلات المستوردة: 0'),
  'no listing records may be imported without a per-file rights declaration');
 await catalogs.getByTestId('listing-csv-rights-acknowledgement').check();
 await catalogs.getByTestId('listing-source-csv').setInputFiles({
  name:'synthetic-source-research.csv',mimeType:'text/csv',buffer:Buffer.from(researchCsv)
 });
 await catalogs.getByTestId('listing-import-notice').filter({hasText:'أُضيف 3'}).waitFor();
 assert(!(await catalogs.getByTestId('listing-csv-rights-acknowledgement').isChecked()),
  'listing source rights declaration must reset after one import');
 mark('LISTING_CSV_PER_BATCH_RIGHTS_ACKNOWLEDGEMENT_REAL_CHROMIUM',true);
 await catalogs.getByTestId('listing-platform-filter').selectOption('DEAL');
 assert((await catalogs.locator('tbody tr').count())===1,'Deal requester must not merge into sales');
 assert((await catalogs.locator('tbody').innerText()).includes('طلب عقاري'),
  'buyer-request classification not displayed separately');
 await catalogs.getByTestId('listing-city-filter').selectOption('الرياض');
 assert((await catalogs.locator('tbody tr').count())===0,'cross-city and source leak detected');
 await catalogs.getByTestId('listing-platform-filter').selectOption('');
 assert((await catalogs.locator('tbody tr').count())===1,'Riyadh sale offer missing from catalog');
 mark('SAUDI_SEVEN_SOURCE_NATIONAL_CSV_AND_DEMAND_SEGREGATION',true);

 const national=panel.getByTestId('suhail-national-research');
 await national.waitFor({state:'visible'});
 assert((await national.getByTestId('suhail-scope').innerText()).includes('6'),
  'public Suhail indexed city count should include all 6 city labels, not just Riyadh');
 await national.getByTestId('suhail-city').selectOption('وادي الدواسر');
 assert((await national.locator('tbody tr').count())===2,
  'Wadi Al Dawasir must display two neighborhood rows from public sample');
 assert((await national.locator('tbody').innerText()).includes('أم سمرة'),
  'Wadi Al Dawasir record missing from national source research');
 mark('SUHAIL_NATIONAL_CITY_FILTER_NOT_RIYADH_ONLY',true);
 const nationalCsv=['city,district,transferCount,totalValueSar,residentialSarSqm','جدة,الصفا,2,1500000,5000','الخبر,العليا,1,3500000,6000'].join('\n');
 await national.getByTestId('suhail-research-import').setInputFiles({
  name:'national-research.csv',mimeType:'text/csv',buffer:Buffer.from(nationalCsv)
 });
 await national.getByTestId('suhail-import-status').filter({hasText:'أضيف 2'}).waitFor();
 assert((await national.getByTestId('suhail-import-status').innerText()).includes('أضيف 2'),
  'national CSV import must confirm two new rows');
 assert((await national.getByTestId('suhail-scope').innerText()).includes('8'),
  'National CSV cities must merge into 6 existing cities rather than erasing the original sample');
 assert((await national.getByTestId('suhail-import-status').innerText()).includes('أضيف 2'),
  'National CSV import did not add both records');
 await national.getByTestId('suhail-city').selectOption('الخبر');
 assert((await national.locator('tbody tr').count())===1,
  'Local imported Al Khobar neighborhood must remain separate from Jeddah');
 mark('SUHAIL_NATIONAL_LOCAL_CSV_CITY_DISTRICT_ISOLATION',true);
 await national.getByTestId('suhail-research-import').setInputFiles({
  name:'duplicate-national-research.csv',mimeType:'text/csv',buffer:Buffer.from(nationalCsv)
 });
 await national.getByTestId('suhail-import-status').filter({hasText:'مكرر 2'}).waitFor();
 assert((await national.getByTestId('suhail-import-status').innerText()).includes('مكرر 2'),
  'reimporting identical neighborhood snapshots must deduplicate without new records');
 mark('SUHAIL_CSV_DUPLICATE_DETECTION',true);
 const valuation=panel.getByText('القيمة التقديرية الحسابية اليوم')
   .locator('xpath=..').locator('strong');
 assert((await valuation.innerText()).includes('غير قابل للحساب'),'empty comparable must fail closed');
 mark('NO_DEFAULT_FAKE_MARKET_VALUE',true);
 const fill=async(label,value)=>panel.getByLabel(label,{exact:false}).first().fill(value);
 await fill('اسم العقار','مجمع تجريبي محفوظ');
 await fill('الحي','الملقا');
 await fill('رابط موقع العقار من خرائط جوجل أو الإحداثيات','24.75,46.65');
 await fill('مساحة الأرض (م²)','10000');
 await fill('إجمالي المساحات المبنية لكل المباني (م²)','30000');
 await fill('إجمالي المساحة القابلة للتأجير (م²)','25000');
 await fill('عدد العمائر/المباني','5');
 await fill('عدد الوحدات','200');
 await panel.getByLabel('غرض دراسة التقييم').selectOption('ACQUISITION');
 await fill('تاريخ القيمة المطلوب دراستها','2026-10-27');
 await panel.getByLabel('نوع الحق العقاري (يحتاج تحقق)').selectOption('FULL_OWNERSHIP');
 await fill('التصنيف التنظيمي أو الاستعمال المسموح','سكني');
 await panel.getByLabel('حالة المعاينة الفعلية').selectOption('ON_SITE');
 await fill('تاريخ المعاينة الميدانية','2026-10-26');
 mark('LOCATION_PROPERTY_COMPOSITION',((await panel.innerText()).includes('الإحداثيات المستخرجة')));
 // This same browser deliberately captured manual source records before the
 // owner supplied a property name/parcel. The owner must explicitly decide
 // whether to retain them for the now-defined property; no silent reuse.
 await panel.getByTestId('market-evidence-scope-hold').waitFor({state:'visible'});
 assert(await nationalSources.getByTestId('personal-noapi-subject-scope-hold').isVisible(),
  'manual national records originally entered for an unnamed property must remain isolated');
 await panel.getByTestId('market-evidence-subject-reconfirm').click();
 await panel.getByTestId('market-evidence-scope-hold').waitFor({state:'hidden'});
 mark('OWNER_EARLY_SOURCE_RESEARCH_RECONFIRMED_FOR_DEFINED_PROPERTY',true);
 // Generic reconfirmation cannot silently reassign the national register.
 await panel.getByTestId('personal-market-study-export').click();
 await panel.getByText('تصدير نتائج الدراسة محجوب',{exact:false}).waitFor();
 await nationalSources.getByTestId('personal-noapi-clear-for-new-property').click();
 await nationalSources.getByTestId('personal-noapi-subject-scope-hold').waitFor({state:'hidden'});
 await noapi.getByTestId('noapi-import').setInputFiles({
   name:'current-property-reference.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify(manualJson)),
 });
 await nationalSources.getByTestId('national-observed-on').fill('2026-10-28');
 await nationalSources.getByTestId('national-csv-rights-acknowledgement').check();
 await nationalSources.getByTestId('national-import-csv').setInputFiles({
   name:'current-property-market.csv',mimeType:'text/csv',
   buffer:Buffer.from(nationalResearchCSV.split('\n').slice(0,2).join('\n')),
 });
 await nationalSources.getByTestId('national-import-status').filter({hasText:'أضيف 1'}).waitFor();
 mark('UNIFIED_REGISTER_BLOCKS_CROSS_PROPERTY_EXPORT_AND_EXPLICIT_NEW_CAPTURE',true);
 const autoResearch=panel.locator('[data-testid="public-moJ-research"]');
 await autoResearch.getByRole('button',{name:'جلب الصفقات المفتوحة الآن وتحليل الحي'}).click();
 await autoResearch.getByText(/صفقات الحي المؤهلة حسب التصنيف العام: 3/).waitFor();
 mark('AUTO_OPEN_LICENSED_MOJ_DOWNLOAD_AND_NEIGHBORHOOD_CONTEXT',true);
 assert((await valuation.innerText()).includes('غير قابل للحساب'),
   'classification-only neighborhood data must NOT turn into a compound valuation');
 mark('OPEN_DATA_SUBTYPE_NON_CONFLATION',true);

 await fill('رابط مجموعة البيانات المفتوحة','https://data.gov.sa/datasets/research-example');
 await panel.getByLabel('أؤكد أن لي حق استخدام هذه البيانات').check();
 const salesInput=panel.locator('[data-testid="public-csv-import"] input[type=file]').nth(0);
 const rentInput=panel.locator('[data-testid="public-csv-import"] input[type=file]').nth(1);
 await salesInput.setInputFiles({name:'sales.csv',mimeType:'text/csv',buffer:Buffer.from(salesCsv,'utf8')});
 await panel.getByText('سجلات البيع المستوردة: 3').waitFor();
 mark('OPEN_DATA_SALES_IMPORT',true);
 await rentInput.setInputFiles({name:'rentals.csv',mimeType:'text/csv',buffer:Buffer.from(rentsCsv,'utf8')});
 await panel.getByText('سجلات الإيجار المستوردة: 3').waitFor();
 mark('OPEN_DATA_RENT_IMPORT',true);
 await panel.getByText(/مقارنات البيع المقبولة: 3/).waitFor();
 const valueAfter=await valuation.innerText();
 assert(!valueAfter.includes('غير قابل للحساب'),'market value should become calculable after 3+3 comps');
 const rentValue=await panel.getByText('الإيجار السوقي السنوي المحتمل').locator('xpath=..').locator('strong').innerText();
 assert(!rentValue.includes('غير قابل للحساب'),'rental estimate should become calculable');
 mark('MARKET_VALUE_AND_RENT_COMPUTED',true,valueAfter+' | '+rentValue);
 const noGap=panel.getByText('فارق مؤشري السوق والدخل:',{exact:false});
 assert((await noGap.innerText()).includes('0.0%'),
  'balanced sale and income methods should agree without a reconciliation hold');
 mark('MARKET_INCOME_BLEND_ONLY_WHEN_COHERENT',true);
 const quality=panel.locator('[data-testid="valuation-quality-gates"]');
 await quality.getByText('مسموح للبحث الشخصي فقط').waitFor();
 await quality.locator('[data-testid="appraisal-report-checklist"] summary').click();
 assert((await quality.innerText()).includes('المراجعة المهنية المستقلة'),
  'report checklist must include external reviewer');
 assert((await quality.innerText()).includes('يتطلب مراجعة خارجية'),
  'a personal research draft must not self-certify an appraisal report');
 mark('QUALITY_GATE_AND_EXTERNAL_PROFESSIONAL_REVIEW_CHECKLIST',true);
 await fill('عدد العمائر/المباني','');
 assert((await valuation.innerText()).includes('غير قابل للحساب'),
   'missing building count must disable blended property price even when financial comparisons exist');
 await fill('عدد العمائر/المباني','5');
 assert((await valuation.innerText())===valueAfter,'corrected subject metadata should reinstate preliminary price');
 mark('BUILDING_COUNT_QUALITY_HARD_GATE_REVALIDATION',true);
 await fill('معدل الرسملة ككسر','0.05');
 assert((await valuation.innerText()).includes('غير قابل للحساب'),
   'material income-vs-comparable conflict must disable blended price');
 await fill('معدل الرسملة ككسر','0.075');
 assert((await valuation.innerText())===valueAfter,'resolved method conflict should restore preliminary price');
 mark('MATERIAL_METHOD_CONFLICT_HARD_GATE_REVALIDATION',true);



 await fill('الإيجار السنوي السابق','999999999');
 const changed=await valuation.innerText();
 assert(changed===valueAfter,'old rent must not change market value');
 mark('OLD_RENT_SEPARATE_FROM_MARKET',true);
 assert((await panel.innerText()).includes('بيع 3، إيجار 3'),'district-only reference must be disclosed');
 mark('DISTRICT_ONLY_MATCH_DISCLOSURE',true);
 const asking=panel.locator('[data-testid="asking-offer-research"]');
 await asking.locator('summary').click();
 const valueBeforeOffers=await valuation.innerText();
 const askingCsv=[
   'نوع العرض,نوع العقار,حالة السعر,تاريخ الإعلان,رابط الإعلان,السعر المطلوب,المساحة المبنية,المدينة,الحي',
   'بيع,مجمع سكني,عرض,2026-10-12,https://sa.aqar.fm/listing/1,6000000,3000,الرياض,الملقا',
   'بيع,مجمع سكني,عرض,2026-10-12,https://sa.aqar.fm/listing/2,9000000,3000,الرياض,الملقا',
   'بيع,مجمع سكني,عرض,2026-10-12,https://sa.aqar.fm/listing/3,12000000,3000,الرياض,الملقا',
 ].join('\n');
 await asking.getByLabel('أؤكد امتلاكي حق استخدام بيانات ملف الإعلانات').check();
 await asking.locator('input[type=file]').setInputFiles({
  name:'asking.csv',mimeType:'text/csv',buffer:Buffer.from(askingCsv,'utf8')
 });
 await asking.getByText('عروض مؤهلة: 3').first().waitFor();
 const offerText=await asking.innerText();
 assert(offerText.includes('مؤشر سعر البيع المطلوب /م²'), 'asking-only sale indicator missing');
 assert((await valuation.innerText())===valueBeforeOffers,
  'asking prices must never affect primary estimated property value');
 mark('AQAR_ASKING_OFFERS_SALE_METER_ISOLATED_FROM_PRIMARY_VALUE',true);

 const professional=panel.locator('[data-testid="professional-comparables"]');
 await professional.locator('summary').first().click();
 mark('PROFESSIONAL_AUDIT_PANEL_VISIBLE',await professional.isVisible());
 await professional.getByLabel('أساس المقارنة (مطابق لكل المقارنات)').selectOption('BUILT_SQM');
 await professional.getByRole('button',{name:'إحضار مقارنات البيع المدخلة للمراجعة'}).click();
 await professional.getByText('سعر المتر المرجّح بعد التقريب إلى هللتين:',{exact:false}).waitFor();
 const gridStatus=await professional.innerText();
 assert(gridStatus.includes('الصفقات المنفذة: 3'),'professional audit did not inherit three source rows');
 assert(!gridStatus.includes('المدخلات غير مكتملة'),'professional audit could not compute with three imported sales');
 mark('PROFESSIONAL_COMPARABLE_IMPORT_AND_ROUNDING',true);
 const method=panel.locator('[data-testid="cross-method-reconciliation"]');
 await method.locator('summary').click();
 await method.getByLabel('سعر المتر للأرض وفق مقارنة موثقة').fill('1000');
 await method.getByLabel('تكلفة إحلال متر المبنى').fill('500');
 await method.getByLabel('الإهلاك المادي والوظيفي الإجمالي').fill('10');
 await method.getByLabel('صافي الدخل التشغيلي السنوي').fill('1000000');
 await method.getByLabel('معدل الرسملة (%)').fill('7');
 await method.getByLabel('إيجار المقارنات السنوي').fill('300');
 await method.getByLabel('إيجار افتراضي كنسبة').fill('5');
 const methodText=await method.innerText();
 assert(methodText.includes('وقف التسوية الآلية بسبب فرق جوهري'),
   'cross-method evidence must HOLD when cost/sales/income spread >20%');
 assert(methodText.includes('فارق الإيجارين'),
   'comparison-based rent versus value percentage should appear separately');
 mark('COST_MARKET_INCOME_RECONCILIATION_HOLD_AND_RENT_BRIDGE',true);
 const unitMix=panel.locator('[data-testid="cohort-unit-mix"]');
 await unitMix.locator('summary').click();
 await unitMix.getByText('لا توجد مجموعتان مؤهلتان',{exact:false}).waitFor();
 mark('COHORT_ASKING_VS_EXECUTED_NOT_ASSUMED_MATCHED',true);
 await unitMix.getByRole('button',{name:'إضافة فئة وحدات'}).click();
 await unitMix.getByLabel('فئة الوحدة').selectOption('APARTMENT_2BR');
 await unitMix.getByLabel('عدد وحدات الفئة').fill('200');
 await unitMix.getByLabel('متوسط المساحة لكل وحدة (م²)').fill('125');
 const today='2026-10-27'; // Same explicit valuation-as-of day supplied above.
 for(let i=0;i<3;i++){
  await unitMix.getByRole('button',{name:'إضافة عقد إيجار مقارن'}).click();
  await unitMix.getByLabel('نوع الوحدة المطابق').nth(i).selectOption('APARTMENT_2BR');
  await unitMix.getByLabel('تاريخ العقد').nth(i).fill(today);
  await unitMix.getByLabel('الإيجار السنوي للعقد (ريال)').nth(i).fill(String((80+i*5)*1000));
  await unitMix.getByLabel('المساحة التأجيرية للعقد (م²)').nth(i).fill('125');
  await unitMix.getByLabel('معرّف غير شخصي للعقد').nth(i).fill('SYNTH-L'+i);
  await unitMix.getByLabel('رابط الدليل الأصلي (رابط آمن)').nth(i)
   .fill('https://data.gov.sa/synthetic-contract-'+i);
 }
 await unitMix.getByText('الإيجار السوقي السنوي الإجمالي المحتمل:',{exact:false})
  .waitFor();
 const segmentText=await unitMix.innerText();
 assert(segmentText.includes('17,000,000')||segmentText.includes('١٧٬٠٠٠٬٠٠٠'),
  'unit-class rent should match 200 x 125 sqm x annual lease median');
 mark('UNIT_CLASS_CONTRACT_RENT_RECONCILIATION_AND_FORM',true);
 const exportButton=panel.getByTestId('personal-market-study-export');
 await exportButton.scrollIntoViewIfNeeded();
 // Settle both operations so click failures cannot be masked by an unhandled
 // download listener rejected when the test closes the browser.
 const outcomes=await Promise.allSettled([
   page.waitForEvent('download',{timeout:20000}),
   exportButton.click({timeout:12000}),
 ]);
 if(outcomes.some(x=>x.status==='rejected')){
   const statuses=await panel.locator('p[role="status"]').allTextContents();
   throw new Error('PERSONAL_STUDY_DOWNLOAD_FAILURE; click='+
     (outcomes[1].status==='rejected'?outcomes[1].reason?.message:'OK')+
     '; download='+(outcomes[0].status==='rejected'?outcomes[0].reason?.message:'OK')+
     '; ui='+statuses.filter(x=>/تنزيل|تصدير|خطأ|تعذر/.test(x)).join(' | ').slice(0,700)+
     '; browserErrors='+result.errors.slice(-4).join(' | '));
 }
 const download=outcomes[0].value;
 const saved=await download.path();
 const exported=JSON.parse(fs.readFileSync(saved,'utf8'));
 assert(exported.kind==='STARTAK_PERSONAL_MARKET_STUDY','missing study identity');
 assert(exported.nationalResearch?.records?.records?.length===1&&
   exported.nationalResearch?.references?.references?.length===1,
   'study JSON must include the property-bound national record and manual reference');
 assert(exported.supplementalResearch?.suhail?.length===2&&exported.supplementalResearch?.earth?.length===2&&exported.supplementalResearch?.listings?.length===3,
   'full study must include all imported supplemental provider records but not the built-in sample');
 assert(exported.nationalResearch.records.records[0].marketValuationEligible===false,
   'portable research cannot become authorized by study export');
 assert(exported.unitMix?.length===1&&exported.leaseComparables?.length===3,
  'segmented unit mix and lease comparables missing from exported study');
 assert(exported.segmentedMarketRents?.grossPotentialNewAnnualRentSar===17000000,
  'new class-level rent does not reconcile to exported study');
 assert(exported.askingVsExecutedCohorts?.notSamePropertyProof===true,
  'executed vs asking cohorts were misleadingly treated as identical asset deals');
 assert(exported.valuationReadiness?.status==='PRELIMINARY_CALCULATION_UNVERIFIED',
  'preliminary value export must contain case evidence gate');
 assert(exported.appraisalQuality?.certifiedReportExportAllowed===false,
  'researcher-supplied metadata cannot certify a professional valuation');
 assert(exported.subject?.valuationPurpose==='ACQUISITION',
  'appraisal purpose metadata missing from saved study');
 assert(exported.rentAssumptions?.stabilizedOccupancy==='0.90',
  'rent operating assumption missing from export');
 mark('FULL_PERSONAL_STUDY_EXPORT_INCLUDES_UNIT_MIX_LEASE_EVIDENCE',true);
 await fill('الإيجار السنوي السابق','1');
 await panel.getByTestId('personal-market-study-import').setInputFiles({
  name:'restored-startak.json',mimeType:'application/json',
  buffer:Buffer.from(fs.readFileSync(saved))
 });
 await panel.getByText('استُعيدت مدخلات الدراسة الخاصة محليًا',{exact:false}).waitFor();
 assert((await unitMix.innerText()).includes('17,000,000')||
    (await unitMix.innerText()).includes('١٧٬٠٠٠٬٠٠٠'),
   'restoring study must recalculate the same new-rent output');
 const historicalAfterImport=await panel.getByLabel('الإيجار السنوي السابق').first().inputValue();
 assert(historicalAfterImport==='999999999','restored prior rent input did not round-trip');
 mark('REIMPORT_PERSONAL_STUDY_RESTORES_INPUTS_AND_RECALCULATES_RESULTS',true);
 const resetFusion=panel.getByTestId('research-evidence-fusion');
 const resetText=await resetFusion.getByTestId('fusion-statistics').innerText();
 assert(resetText.includes('السجلات البحثية: 18'),
   'restore must include 10 public sample rows, 7 supplemental rows and one national row');
 assert((await earth.getByTestId('earth-summary').innerText()).includes('صفقات منفذة مؤكدة: 0'),'restored Earth evidence remains unverified');
 assert(await earth.locator('tbody tr').count()===2,'Earth records must rehydrate the visible table');
 assert(await catalogs.locator('tbody tr').count()===3,'listing records must rehydrate the visible table');
 assert(await national.locator('tbody tr').count()===12,'Suhail imported rows and built-in sample must rehydrate the visible table');
 assert((await nationalSources.getByTestId('national-summary').innerText()).includes('الصفوف المستوردة: 1'),
   'restored national records must be visible in the actual panel');
 assert((await noapi.getByTestId('noapi-reference-count').innerText()).includes('1'),
   'restored manual reference must be visible in the actual panel');
 mark('RESTORED_CASE_RESEARCH_CONTEXT_ISOLATION',true);
 const linked=panel.locator('[data-testid="saved-deal-market-study-link"]');
 await linked.getByRole('button',{name:'تحديث قائمة الصفقات المحفوظة'}).click();
 await linked.getByLabel('اختيار الصفقة لربط دراسة السوق').selectOption('SYNTH-MKT-BUILD-01');
 // The owner checkbox must NEVER bypass a different named asset even when
 // no professional appraisal was linked to this user-authored research.
 await fill('اسم العقار','SYNTHETIC-DIFFERENT-PROPERTY');
 await linked.getByTestId('appraisal-sidecar-name-mismatch').waitFor();
 assert(await linked.getByRole('button',{name:'حفظ ملحق الدراسة للصفقة المختارة'}).isDisabled(),
  'different named owner subject must disable sidecar persistence with no appraisal link');
 await fill('اسم العقار','مجمع تجريبي محفوظ');
 await linked.getByTestId('appraisal-sidecar-name-mismatch').waitFor({state:'detached'});
 mark('RESEARCH_SIDECAR_STANDALONE_DEAL_NAME_MISMATCH_HOLD',true);
 const savedDealBefore=await page.evaluate(()=>
  localStorage.getItem('STARTAK_REAL_ESTATE:SAVED_DEALS:deal:SYNTH-MKT-BUILD-01'));
 await linked.getByLabel('أؤكد أن الدراسة تخص العقار نفسه').check();
 await linked.getByRole('button',{name:'حفظ ملحق الدراسة للصفقة المختارة'}).click();
 await linked.getByText('تم حفظ ملحق الدراسة البحثية للصفقة',{exact:false}).waitFor();
 const sidecar=await page.evaluate(()=>localStorage.getItem(
  'STARTAK_REAL_ESTATE:SAVED_DEALS:market-study-sidecar:v1:SYNTH-MKT-BUILD-01'));
 const decoded=JSON.parse(sidecar);
 assert(decoded.researchScope==='PERSONAL_UNVERIFIED_INPUTS_ONLY'&&decoded.studyInputs.unitMix.length===1,
  'research must be linked solely as unapproved inputs');
 assert(JSON.stringify(decoded.studyInputs.nationalResearch)===JSON.stringify(exported.nationalResearch),'saved-deal sidecar must retain the same scoped register');
 assert(JSON.stringify(decoded.studyInputs.supplementalResearch)===JSON.stringify(exported.supplementalResearch),'saved-deal sidecar must retain all supplemental research');
 assert(decoded.studyInputs.appraisalQuality===undefined&&decoded.studyInputs.report===undefined,
  'certified outputs must not persist in canonical sidecar');
 assert((await page.evaluate(()=>localStorage.getItem(
  'STARTAK_REAL_ESTATE:SAVED_DEALS:deal:SYNTH-MKT-BUILD-01')))===savedDealBefore,
  'canonical saved-deal record was modified by research sidecar');
 mark('CANONICAL_DEAL_LINKED_RESEARCH_INPUTS_ISOLATED',true);
 await linked.getByRole('button',{name:'حفظ ملحق الدراسة للصفقة المختارة'}).click();
 await linked.getByText('هذه الصفقة مرتبطة بدراسة سابقة',{exact:false}).waitFor();
 mark('RESEARCH_SIDECAR_OVERWRITE_REQUIRES_EXPLICIT_CONSENT',true);
 // The selector uses deals-index, but the sidecar must bind to the current
 // canonical deal:<id>. A stale index name or duplicate ID is not proof.
 const indexKey='STARTAK_REAL_ESTATE:SAVED_DEALS:deals-index';
 const originalDealIndex=await page.evaluate(k=>localStorage.getItem(k),indexKey);
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify([
  {id:'SYNTH-MKT-BUILD-01',name:'SYNTHETIC-STALE-INDEX-PROPERTY'}])),indexKey);
 await linked.getByRole('button',{name:'استعادة ملحق الدراسة المرتبط'}).click();
 await linked.getByText('سجل الصفقات المحفوظة لا يطابق',{exact:false}).waitFor();
 mark('RESEARCH_SIDECAR_STALE_DEAL_INDEX_HOLD',true);
 await page.evaluate(k=>localStorage.setItem(k,JSON.stringify([
  {id:'SYNTH-MKT-BUILD-01',name:'مجمع تجريبي محفوظ'},
  {id:'SYNTH-MKT-BUILD-01',name:'مجمع تجريبي محفوظ'}])),indexKey);
 await linked.getByRole('button',{name:'استعادة ملحق الدراسة المرتبط'}).click();
 await linked.getByText('سجل الصفقات المحفوظة لا يطابق',{exact:false}).waitFor();
 mark('RESEARCH_SIDECAR_DUPLICATE_DEAL_ID_HOLD',true);
 await page.evaluate(([k,v])=>localStorage.setItem(k,v),[indexKey,originalDealIndex]);
 await linked.getByRole('button',{name:'استعادة ملحق الدراسة المرتبط'}).click();
 await linked.getByText('استُعيدت مدخلات الملحق المرتبط بالصفقة',{exact:false}).waitFor();
 assert((await nationalSources.getByTestId('national-summary').innerText()).includes('الصفوف المستوردة: 1'),'sidecar restores actual national panel');
 assert((await noapi.getByTestId('noapi-reference-count').innerText()).includes('1'),'sidecar restores actual references');
 assert(await earth.locator('tbody tr').count()===2,'sidecar restores Earth table');
 assert(await catalogs.locator('tbody tr').count()===3,'sidecar restores listing table');
 assert(await national.locator('tbody tr').count()===12,'sidecar restores Suhail table');
 mark('SUPPLEMENTAL_PROVIDER_REGISTER_BROWSER_AND_SIDECAR_ROUNDTRIP',true);
 mark('UNIFIED_NATIONAL_REGISTER_BROWSER_AND_SIDECAR_ROUNDTRIP',true);
 mark('CANONICAL_DEAL_RESEARCH_RESTORE_RECALCULATES',true);






 const fusion=panel.getByTestId('research-evidence-fusion');
 await fusion.waitFor({state:'visible'});
 assert((await fusion.getByTestId('fusion-statistics').innerText()).includes('السجلات البحثية:'),
  'Unified multi-source research totals must be shown');
 const fusionRiskSurface=fusion.getByTestId('fusion-risk-codes');
 assert(await fusionRiskSurface.locator('[data-diagnostic-code="RESEARCH_ONLY_NOT_INDEPENDENTLY_VERIFIED"]').count()>0
  && !(await fusionRiskSurface.innerText()).includes('RESEARCH_ONLY_NOT_INDEPENDENTLY_VERIFIED'),
  'Combined research retains internal hold status without showing raw diagnostic codes');
 const [fusionDownload]=await Promise.all([
  page.waitForEvent('download'),fusion.getByTestId('fusion-export').click()]);
 const fusionJson=JSON.parse(fs.readFileSync(await fusionDownload.path(),'utf8'));
 assert(fusionJson.openDataAnnex?.professionalComparableEligible===false,
  'Public historic neighborhood data may not become professional comparable automatically');
 assert(fusionJson.valuationSar===null&&fusionJson.maximumPurchaseSar===null&&
  fusionJson.investmentDecision==='HOLD_REQUIRES_INDEPENDENT_MARKET_AND_FINANCIAL_EVIDENCE',
  'Research evidence export must not contain an invented certified market value or buy price');
 assert(fusionJson.studySummary.validRows>=10,
  'Public Suhail sample must be included in the unified source evidence context');
 const [htmlDownload]=await Promise.all([page.waitForEvent('download'),
  fusion.getByTestId('fusion-export-html').click()]);
 const htmlReport=fs.readFileSync(await htmlDownload.path(),'utf8');
 assert(htmlReport.includes('تقرير بحث عقاري واستثماري')&&
  htmlReport.includes('تعليق القرار')&&htmlReport.includes('غير معتمد'),
  'Arabic evidence brief must be available as a properly labelled research document');
 mark('ARABIC_RESEARCH_REPORT_HTML_EXPORT',true);
 mark('UNIFIED_RESEARCH_EVIDENCE_JOIN_AND_SAFE_EXPORT',true);
 // Personal source linking does not need a provider API, broker token or
 // scraped page. In a real browser, the owner manually captures the source
 // record and backs up/restores the research data as local JSON only.
 const personalNoApi=nationalSources.getByTestId('personal-noapi-market-entry');
 await personalNoApi.waitFor({state:'visible'});
 const providerCalls=[];
 page.on('request',req=>{
  if(req.url().startsWith('https://rei.rega.gov.sa/'))providerCalls.push(req.url());
 });
 await personalNoApi.getByTestId('personal-noapi-source').selectOption('REGA_REI');
 await personalNoApi.getByTestId('personal-noapi-kind').selectOption('OFFICIAL_REPORTED_SALE');
 await personalNoApi.getByTestId('personal-noapi-city').fill('الرياض');
 await personalNoApi.getByTestId('personal-noapi-district').fill('الملقا');
 await personalNoApi.getByTestId('personal-noapi-observed').fill('2026-10-28');
 await personalNoApi.getByTestId('personal-noapi-record-id').fill('NOAPI-OWNER-BROWSER-001');
 await personalNoApi.getByTestId('personal-noapi-event-date').fill('2026-10-27');
 await personalNoApi.getByTestId('personal-noapi-value').fill('2,500,000');
 await personalNoApi.getByTestId('personal-noapi-add').click();
 await personalNoApi.getByTestId('personal-noapi-status').getByText('أُضيف',{exact:false}).waitFor();
 assert((await nationalSources.getByTestId('national-source-filter').inputValue())==='REGA_REI',
  'manual owner-reported sale should be visible under its original source');
 assert(providerCalls.length===0,'manual source intake must not contact provider APIs or scrape websites');
 const [personalResearchDownload]=await Promise.all([
  page.waitForEvent('download'),
  nationalSources.getByTestId('personal-noapi-download-research').click()
 ]);
 const portable=JSON.parse(fs.readFileSync(await personalResearchDownload.path(),'utf8'));
 const captured=portable.records.find(r=>r.recordId==='NOAPI-OWNER-BROWSER-001');
 assert(captured&&captured.metricValue===2500000&&captured.sourceId==='REGA_REI'&&
  captured.marketValuationEligible===false&&captured.executedTransactionRecord===false,
  'manual browser observation must round-trip as research-only source record');
 assert(!JSON.stringify(portable).includes('personalAccessToken'),
  'portable research JSON must not include credentials');
 await nationalSources.getByTestId('personal-noapi-restore-research').setInputFiles({
  name:'startak-personal-market-research.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify(portable)),
 });
 await nationalSources.getByTestId('national-import-status').getByText('استُعيد',{exact:false}).waitFor();
 assert((await nationalSources.getByTestId('national-import-status').innerText()).includes('مكرر'),
  'restoring the same manual market rows must deduplicate them');
 const forged=structuredClone(portable);
 forged.records.find(r=>r.recordId==='NOAPI-OWNER-BROWSER-001').marketValuationEligible=true;
 await nationalSources.getByTestId('personal-noapi-restore-research').setInputFiles({
  name:'forged-personal-market-research.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify(forged)),
 });
 await nationalSources.getByTestId('national-import-status').getByText('غير صالح',{exact:false}).waitFor();
 assert(providerCalls.length===0,
  'download, restore and rejected restore may not communicate with the market provider');
 mark('OWNER_NO_API_TYPED_RESEARCH_BROWSER_AND_PORTABLE_RESTORE',true);
 // Research captured for one owner case cannot silently attach to another.
 await fill('اسم العقار','SYNTHETIC-NOAPI-DIFFERENT-PROPERTY');
 await nationalSources.getByTestId('personal-noapi-subject-scope-hold').waitFor({state:'visible'});
 assert(await nationalSources.getByTestId('personal-noapi-add').isDisabled(),
  'owner must not capture further source rows for a different subject');
 assert(await nationalSources.getByTestId('noapi-add-link').isDisabled(),
  'no-API link capture must remain bound to the original property');
 const [backupBeforeReset]=await Promise.all([page.waitForEvent('download'),
  nationalSources.getByTestId('personal-noapi-download-research').click()]);
 const previous=JSON.parse(fs.readFileSync(await backupBeforeReset.path(),'utf8'));
 assert(previous.records.some(r=>r.recordId==='NOAPI-OWNER-BROWSER-001'),
  'owner must be able to export the old property research before clearing');
 await nationalSources.getByTestId('personal-noapi-clear-for-new-property').click();
 await nationalSources.getByTestId('personal-noapi-subject-scope-hold').waitFor({state:'hidden'});
 assert(await nationalSources.getByTestId('personal-noapi-add').isEnabled(),
  'user may enter new property research after explicit reset');
 assert((await nationalSources.getByTestId('national-summary').innerText())
  .includes('الصفوف المستوردة: 0'),
  'previous property research cannot remain in a different property');
 mark('OWNER_NO_API_CROSS_PROPERTY_SCOPE_HOLD_AND_EXPLICIT_RESET',true);
 await page.setViewportSize({width:390,height:844});
 const geom=await page.evaluate(()=>({width:document.documentElement.scrollWidth,
 viewport:document.documentElement.clientWidth}));
 mark('MOBILE_NO_OVERFLOW',geom.width<=geom.viewport+5,JSON.stringify(geom));
 mark('NO_RUNTIME_PAGE_ERRORS',result.errors.length===0,JSON.stringify(result.errors));
}catch(e){
 result.error=e.stack||e.message;process.exitCode=1;
}finally{
 if(browser)await browser.close();
 if(server)await new Promise(done=>server.httpServer.close(done));
 fs.writeFileSync(evidenceDir+'/browser-e2e.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}
