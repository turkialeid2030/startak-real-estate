'use strict';
const {zipSync,strToU8}=require('fflate');
function sar(x){
  const digits=Math.abs(x).toString().padStart(3,'0');
  return (x<0?'-':'')+digits.slice(0,-2)+'.'+digits.slice(-2);
}
const ratio=x=>x===null?'غير معرّف / Undefined':x.toFixed(4);
function rows(report){
  if(report?.schema!=='research-review/v1'||report.transactionAuthorized!==false||
    report.independentlyVerified!==false||report.currency!=='SAR')throw Error('RESEARCH_ONLY');
  const r=report.results;
  const list=[
    ['الصفة','Status','مسودة بحثية / Research draft'],
    ['مرجع الدراسة','Study reference',report.caseId],
    ['الفترة','Period',report.period],
    ['مرجع الدليل أو المنهج','Source or method reference',report.source],
    ['مسؤولية المراجعة','Review responsibility',report.notice.ar+' '+report.notice.en]
  ];
  if(report.kind==='terminal'){
    list.push(['تدفق السنة التالية بالريال','Next year cash flow (SAR)',sar(r.flowHalalas)],
      ['تكلفة رأس المال','WACC',r.waccBps/100+'%'],['النمو السنوي','Annual growth',r.growthBps/100+'%'],
      ['القيمة النهائية بالريال','Terminal value (SAR)',sar(r.terminalHalalas)],
      ['التفسير','Calculation','تدفق السنة التالية ÷ (تكلفة رأس المال − النمو) / Next cash flow ÷ (WACC − growth)']);
  }else if(report.kind==='risk'){
    list.push(['درجة الخطر من مئة','Risk score out of 100',ratio(r.score)]);
    for(const c of r.components)list.push(['عنصر الخطر','Risk component',c.id],
      ['الدرجة','Score',String(c.score)],['الوزن','Weight',c.bps/100+'%'],
      ['المساهمة','Contribution',ratio(c.contribution)],['المبرر','Reason',c.reason]);
  }else if(report.kind==='exposure'){
    for(const [g,ar,en] of [['customers','العملاء','Customers'],['suppliers','الموردون','Suppliers']]){
      list.push([ar+' بالريال',en+' (SAR)',sar(r[g].totalHalalas)],
        ['مؤشر التركّز','HHI',ratio(r[g].hhi)],['أكبر حصة','Largest share',ratio(r[g].largest)]);
      for(const p of r[g].parties)list.push(['الطرف','Party',p.id],['المبلغ بالريال','Amount (SAR)',sar(p.halalas)],['الحصة','Share',ratio(p.share)]);
    }
  }else throw Error('METHOD');
  return list;
}
function escapeText(s){
  if(typeof s!=='string'||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(s))throw Error('INVALID_TEXT');
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
function printable(report){
  const body=rows(report).map(([a,b,v])=>'<tr><th lang="ar" dir="rtl">'+escapeText(a)+'</th><td dir="auto">'+
    escapeText(v)+'</td><th lang="en" dir="ltr">'+escapeText(b)+'</th></tr>').join('');
  return '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>ستارتك | Research</title>'+
    '<style>body{font:16px/1.6 Arial,sans-serif;max-width:960px;margin:4% auto;padding:0 2%;color:#103336}h1{font-size:1.4rem}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border-bottom:1px solid #bed0cd;padding:.55em;overflow-wrap:anywhere;text-align:start}td{width:44%;white-space:pre-wrap}tr{break-inside:avoid}th{color:#12635d}@media print{body{font-size:11pt}}</style>'+
    '<h1>ستارتك العقارية · مسودة بحثية / Research draft</h1><table><tbody>'+body+'</tbody></table></html>';
}
// Literal inline strings preserve IDs, leading zeroes and the displayed
// precision even for amounts beyond the spreadsheet numeric precision.
function workbook(report){
  const ns='http://schemas.openxmlformats.org/';
  const doc=ns+'officeDocument/2006/relationships';
  const sheet=ns+'spreadsheetml/2006/main';
  const relationships=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+doc+'/'+type+'" Target="'+target+'"/></Relationships>';
  const body=rows(report).map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>
    '<c r="'+'ABC'[j]+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escapeText(v).replace(/_x[0-9a-f]{4}_/gi,m=>'_x005F_'+m.slice(1))+'</t></is></c>').join('')+'</row>').join('');
  return zipSync({
    '[Content_Types].xml':strToU8('<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    '_rels/.rels':strToU8(relationships('officeDocument','xl/workbook.xml')),
    'xl/workbook.xml':strToU8('<workbook xmlns="'+sheet+'" xmlns:r="'+doc+'"><sheets><sheet name="Research" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':strToU8(relationships('worksheet','worksheets/sheet1.xml')),
    'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="'+sheet+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="2" width="34" customWidth="1"/><col min="3" max="3" width="80" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>')
  });
}
module.exports={rows,printable,workbook,sar,ratio};
