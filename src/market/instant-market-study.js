// STARTAK location-aware personal scenario engine.
// No network calls, no inferred transactions, no implicit professional approval.
'use strict';

const MAX_RESEARCH_SAR=1e15;
const ASSET_TYPES = Object.freeze({
  RESIDENTIAL_COMPOUND: 'مجمع سكني',
  RESIDENTIAL_BUILDING: 'عمارة سكنية',
  COMMERCIAL_COMPLEX: 'مجمع تجاري',
  OFFICE_TOWER: 'برج مكتبي',
  MIXED_USE: 'متعدد الاستخدامات',
  WAREHOUSE: 'مستودعات',
  HOTEL: 'فندق أو شقق فندقية',
  FUEL_STATION: 'محطة وقود (عقار وتشغيل متخصص)',
  COMMERCIAL_MALL: 'مول تجاري',
  RESIDENTIAL_VILLA: 'فلل سكنية',
  LOGISTICS_PARK: 'مجمع لوجستي',
  INDUSTRIAL_PROPERTY: 'منشأة صناعية',
  HEALTHCARE_PROPERTY: 'أصل صحي أو مستشفى',
  LAND: 'أرض',
});

// Use the same strict canonical Arabic/English numeric grammar as the
// governed financial engines. Stripping every comma or whitespace formerly
// converted malformed "1,2" and "1 2" to 12, corrupting size and sale/rent
// comparable inputs without a validation error.
const {parseNumericText}=require('../validation/numeric-text');
function number(value) {
  const parsed=parseNumericText(value);
  return parsed.ok?parsed.value:null;
}
function validCoordinate(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}
function extractCoordinates(input) {
  if (typeof input !== 'string' || input.length > 2500) return null;
  const raw = input.trim();
  const plain = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,،]\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (plain) {
    const lat = Number(plain[1]), lng = Number(plain[2]);
    return validCoordinate(lat, lng) ? { lat, lng } : null;
  }
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || !['google.com', 'www.google.com', 'maps.google.com', 'maps.app.goo.gl', 'goo.gl'].includes(url.hostname)) return null;
  // Shortened map links cannot be resolved locally. Never guess their position.
  // Prefer an explicitly pinned location (!3d..!4d) over the camera
  // center (@lat,lng). Google Maps often places the camera away from the pin.
  let match = url.href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (!match) match = url.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!match) {
    for (const key of ['q', 'query', 'll', 'center']) {
      const value = url.searchParams.get(key);
      if (value) {
        match = value.match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
        if (match) break;
      }
    }
  }
  if (!match) return null;
  const lat = Number(match[1]), lng = Number(match[2]);
  return validCoordinate(lat, lng) ? { lat, lng } : null;
}
function distanceKm(a, b) {
  if (!a || !b || !validCoordinate(a.lat, a.lng) || !validCoordinate(b.lat, b.lng)) return null;
  const radians = x => x * Math.PI / 180;
  const dLat = radians(b.lat - a.lat), dLng = radians(b.lng - a.lng);
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
}
function dateIsCurrent(date, now, maximumAgeDays) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === date &&
    parsed <= now.getTime() && Math.floor((now.getTime() - parsed) / 86400000) <= maximumAgeDays;
}
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b), half = Math.floor(sorted.length/2);
  return sorted.length % 2 ? sorted[half] : (sorted[half-1]+sorted[half])/2;
}
function isExternalEstimate(url){
  const u=new URL(url);
  // A valuation service is not evidence of the sale or lease itself.
  if(/(^|\.)tathmin\.online\.?$/i.test(u.hostname))return true;
  return /(^|\.)earthapp\.com\.sa\.?$/i.test(u.hostname) && /^\/value(?:\/|$)/i.test(u.pathname);
}
function sourceAvailable(url) {
  if (typeof url !== 'string') return false;
  try { const x = new URL(url); return x.protocol === 'https:' && !x.username && !x.password; }
  catch { return false; }
}
function evaluateMarketStudy(input = {}) {
  return studyCore(input,false);
}
// Preserve the original report shape. Only the local spatial review needs the selected rows.
function selectedSales(input){return studyCore(input,true);}
function studyCore(input,selectionOnly){
  // Imported research archives and untrusted callers may supply explicit null
  // or the wrong container types, bypassing destructuring defaults. Never
  // dereference them or treat missing sale/lease cohorts as verified evidence.
  const payload=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
  let {subject, sales = [], rentals = [], projects = [], assumptions = {}, asOf = new Date()} = payload;
  const structureIssues=[];
  if(!subject||typeof subject!=='object'||Array.isArray(subject)){
    subject={};structureIssues.push('MARKET_SUBJECT_STRUCTURE_INVALID');
  }
  if(!sales||!Array.isArray(sales)||sales.length>2000){
    sales=[];structureIssues.push('MARKET_SALES_STRUCTURE_INVALID_OR_EXCESSIVE');
  }
  if(!rentals||!Array.isArray(rentals)||rentals.length>2000){
    rentals=[];structureIssues.push('MARKET_RENTALS_STRUCTURE_INVALID_OR_EXCESSIVE');
  }
  if(!projects||!Array.isArray(projects)||projects.length>200){
    projects=[];structureIssues.push('MARKET_PROJECTS_STRUCTURE_INVALID_OR_EXCESSIVE');
  }
  if(!assumptions||typeof assumptions!=='object'||Array.isArray(assumptions)){
    assumptions={};structureIssues.push('MARKET_ASSUMPTIONS_STRUCTURE_INVALID');
  }
  const now = asOf instanceof Date ? asOf : new Date(asOf);
  if (!Number.isFinite(now.getTime())) throw new Error('AS_OF_INVALID');
  const type = subject && subject.assetType;
  const specialistAsset=['HOTEL','HEALTHCARE_PROPERTY','INDUSTRIAL_PROPERTY','FUEL_STATION'].includes(type);
  const specialistReason=specialistAsset?'SPECIALIST_ASSET_REQUIRES_SECTOR_UNDERWRITING':null;
  const location = extractCoordinates(subject?.location || '');
  const basisArea = type === 'LAND' ? number(subject?.landArea) : number(subject?.builtArea);
  const lettableArea = number(subject?.rentableArea);
  const buildings = number(subject?.buildingCount), units = number(subject?.unitCount);
  const occupancy = number(assumptions.occupancy), expenseRatio = number(assumptions.expenseRatio);
  const capRate = number(assumptions.capRate);
  // Numeric parsing returns null for absent or malformed data. JavaScript's
  // relational comparison coerces null to zero; only an explicit finite
  // numeric value may enter the income calculations.
  const occupancyValid = Number.isFinite(occupancy) && occupancy >= 0 && occupancy <= 1;
  const expenseRatioValid = Number.isFinite(expenseRatio) && expenseRatio >= 0 && expenseRatio < 1;
  const capRateValid = Number.isFinite(capRate) && capRate > 0 && capRate < 1;
  const issues = [...structureIssues];
  const boundedSar=(candidate,reason)=>{
    if(candidate===null)return null;
    if(!Number.isFinite(candidate)||candidate<0||candidate>MAX_RESEARCH_SAR){
      issues.push(reason);
      return null;
    }
    return candidate;
  };
  if (!Object.prototype.hasOwnProperty.call(ASSET_TYPES, type)) issues.push('ASSET_TYPE_REQUIRED');
  if (!location) issues.push('COORDINATES_REQUIRED');
  if (!(basisArea > 0)) issues.push('COMPARISON_AREA_REQUIRED');
  const needsIncomeInputs=type!=='LAND'&&!specialistAsset;
  const needsBuildingUnitCounts=['RESIDENTIAL_COMPOUND','RESIDENTIAL_BUILDING','COMMERCIAL_COMPLEX',
   'COMMERCIAL_MALL','OFFICE_TOWER','MIXED_USE'].includes(type);
  if (needsIncomeInputs && !(lettableArea > 0)) issues.push('RENTABLE_AREA_REQUIRED');
  if (needsBuildingUnitCounts && (!Number.isInteger(buildings) || buildings <= 0)) issues.push('BUILDING_COUNT_REQUIRED');
  if (needsBuildingUnitCounts && (!Number.isInteger(units) || units <= 0)) issues.push('UNIT_COUNT_REQUIRED');
  if (needsIncomeInputs && !occupancyValid) issues.push('OCCUPANCY_INVALID');
  if (needsIncomeInputs && !expenseRatioValid) issues.push('EXPENSE_RATIO_INVALID');
  if (needsIncomeInputs && !capRateValid) issues.push('CAP_RATE_INVALID');
  if (!(number(subject?.landArea)>0))issues.push('LAND_AREA_REQUIRED');
  if (type!=='LAND' && !(number(subject?.builtArea)>0))issues.push('BUILT_AREA_REQUIRED');
  if (type==='HOTEL' && !(number(subject?.roomCount)>0))issues.push('HOTEL_ROOM_COUNT_REQUIRED');

  const radius = 5, ageLimit = 365;
  const sameDistrict = (row) => {
    const normalize = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    return Boolean(location && normalize(subject?.city) && normalize(subject?.district) &&
      normalize(row?.city) === normalize(subject?.city) &&
      normalize(row?.district) === normalize(subject?.district));
  };
  const spatialMatch = (row) => {
    const point = extractCoordinates(row?.location || '');
    const km = distanceKm(location, point);
    // If a source has coordinate data, distance controls. A different location
    // >5km away cannot be admitted merely by asserting the same district.
    if (km !== null) return km <= radius ? 'WITHIN_5_KM' : null;
    // A supplied but unresolved point must not be downgraded to district-only.
    if(row?.location!=null&&(typeof row.location!=='string'||row.location.trim()))return null;
    return sameDistrict(row) ? 'SAME_DISTRICT_NO_PARCEL_COORDINATES' : null;
  };
  const admissible = (row, amountKey, areaKey) => {
    const amount = number(row?.[amountKey]), area = number(row?.[areaKey]);
    if(amount!==null&&amount>MAX_RESEARCH_SAR){
      const reason=amountKey==='price'?'SALE_AMOUNT_OUT_OF_RANGE':'RENT_AMOUNT_OUT_OF_RANGE';
      if(!issues.includes(reason))issues.push(reason);
      return false;
    }
    const targetArea = amountKey === 'price' ? basisArea : lettableArea;
    // Comparables with grossly different sizes must not be extrapolated as
    // a like-for-like whole-asset sale/lease without an adjustment study.
    const sizeRatio = area > 0 && targetArea > 0 ? area / targetArea : null;
    const sizeComparable = sizeRatio !== null && sizeRatio >= 0.5 && sizeRatio <= 2;
    const landSubtypeMatches=type!=='LAND'||!subject?.landSubtype||
      (row?.landSubtype && row.landSubtype===subject.landSubtype);
    return Boolean(location && amount > 0 && amount <= MAX_RESEARCH_SAR &&
      area > 0 && sizeComparable && landSubtypeMatches &&
      row?.assetType === type && row?.status === 'EXECUTED' &&
      sourceAvailable(row?.sourceUrl) && dateIsCurrent(row?.date, now, ageLimit) &&
      spatialMatch(row));
  };
  const uniqueEligible = (rows,amountKey,areaKey) => {
    const groups = new Map();
    const conflicts = new Set();
    for (const row of rows) {
      const eligible = admissible(row,amountKey,areaKey) && !isExternalEstimate(row.sourceUrl);
      // Inspect a stable provider identity before filtering by eligibility.
      // A contradictory status, date, amount or area is not resolved merely
      // because one copy would have been excluded from this cohort.
      if (!sourceAvailable(row?.sourceUrl)) continue;
      const stableId = String(row?.sourceRecordId || '').trim();
      if (!stableId && !eligible) continue;
      const sourceHost = new URL(row.sourceUrl).hostname.toLowerCase();
      const key = stableId ? sourceHost + '|id|' + stableId :
        JSON.stringify([row.sourceUrl,row.date,row.assetType,number(row[amountKey]),number(row[areaKey]),row.location,row.city,row.district]);
      const point = extractCoordinates(row.location || '');
      const normalize = v => String(v || '').trim().replace(/\s+/g,' ').toLowerCase();
      const signature = JSON.stringify([
        row.status,row.date,row.assetType,number(row[amountKey]),number(row[areaKey]),
        row.assetType==='LAND' ? String(row.landSubtype || '') : '',
        point ? [point.lat,point.lng] : [normalize(row.city),normalize(row.district),String(row.location??'').trim()]
      ]);
      if (!groups.has(key)) groups.set(key,{row,signature,eligible});
      else if (groups.get(key).signature !== signature) conflicts.add(key);
      else if (eligible && !groups.get(key).eligible) groups.set(key,{row,signature,eligible});
    }
    if(conflicts.size){
      const reason=amountKey==='price'?'SALE_SOURCE_RECORD_CONFLICT':'RENT_SOURCE_RECORD_CONFLICT';
      if(!issues.includes(reason))issues.push(reason);
    }
    return [...groups].filter(([key,entry])=>entry.eligible&&!conflicts.has(key)).map(([,entry])=>entry.row);
  };
  const eligibleSales = uniqueEligible(sales, 'price', type === 'LAND' ? 'landArea' : 'builtArea');
  if(selectionOnly)return {eligibleSales,issues,location};
  const eligibleRentals = needsIncomeInputs ? uniqueEligible(rentals, 'annualRent', 'rentableArea') : [];
  const saleUnitValues = eligibleSales.map(r => number(r.price) / number(type === 'LAND' ? r.landArea : r.builtArea));
  const rentUnitValues = eligibleRentals.map(r => number(r.annualRent) / number(r.rentableArea));
  const perSqmSale = eligibleSales.length >= 3 ?
    boundedSar(median(saleUnitValues),'SALE_UNIT_RATE_OUT_OF_RANGE') : null;
  const perSqmRent = eligibleRentals.length >= 3 ?
    boundedSar(median(rentUnitValues),'RENT_UNIT_RATE_OUT_OF_RANGE') : null;
  const saleIndication = perSqmSale !== null && basisArea > 0 ?
    boundedSar(perSqmSale * basisArea,'SALE_INDICATION_OUT_OF_RANGE') : null;
  // Hotels, fuel stations, healthcare and industrial properties may include business or fit-out value:
  // a generic NLA rental model is not sufficient for an economic rent conclusion.
  const marketRentPotential = !specialistAsset && perSqmRent !== null && lettableArea > 0 ?
    boundedSar(perSqmRent * lettableArea,'MARKET_ANNUAL_RENT_OUT_OF_RANGE') : null;
  const annualOccupiedRent = marketRentPotential !== null && occupancyValid ?
    boundedSar(marketRentPotential * occupancy,'OCCUPIED_RENT_OUT_OF_RANGE') : null;
  const annualNOI = annualOccupiedRent !== null && expenseRatioValid ?
    boundedSar(annualOccupiedRent * (1 - expenseRatio),'NOI_OUT_OF_RANGE') : null;
  const incomeIndication = annualNOI !== null && capRateValid ?
    boundedSar(annualNOI / capRate,'INCOME_INDICATION_OUT_OF_RANGE') : null;
  const values = [saleIndication, incomeIndication].filter(x => x !== null);
  // The two methods are INDEPENDENT indicators. An unexplained >=20% spread
  // requires an explicit human reconciliation; do not average away a material conflict.
  const methodGapPct=saleIndication!==null&&incomeIndication!==null &&
    Math.max(saleIndication,incomeIndication)>0 ?
      Math.abs(saleIndication-incomeIndication)/Math.max(saleIndication,incomeIndication)*100:null;
  const materialMethodGap=methodGapPct!==null&&methodGapPct>=20;
  if(materialMethodGap)issues.push('MATERIAL_MARKET_INCOME_GAP_REQUIRES_RECONCILIATION');
  const overRange=issues.some(reason=>reason.endsWith('_OUT_OF_RANGE'));
  const sourceConflict = issues.includes('SALE_SOURCE_RECORD_CONFLICT') || issues.includes('RENT_SOURCE_RECORD_CONFLICT');
  const todayValueScenario = !structureIssues.length && !overRange && !sourceConflict &&
    !specialistAsset && !materialMethodGap && values.length ?
    values.reduce((x,y)=>x+y, 0)/values.length : null;
  if(specialistReason) issues.push(specialistReason);
  const confidence = structureIssues.length?'INVALID_MARKET_INPUT_STRUCTURE':
    overRange?'MARKET_CALCULATION_OUT_OF_RANGE':
    sourceConflict?'UNRESOLVED_SOURCE_RECORD_CONFLICT':
    !values.length || specialistAsset?'NO_SUPPORTED_PRIMARY_VALUE':
    materialMethodGap?'UNRECONCILED_METHODS_NO_PRIMARY_VALUE':
    'PRELIMINARY_UNVERIFIED_REQUIRES_INDEPENDENT_REVIEW';
  const saleDispersion = saleUnitValues.length>=3 ? {
    min:Math.min(...saleUnitValues),max:Math.max(...saleUnitValues),
    spreadToMedian:perSqmSale>0?(Math.max(...saleUnitValues)-Math.min(...saleUnitValues))/perSqmSale:null,
  }:null;
  const rentDispersion = rentUnitValues.length>=3 ? {
    min:Math.min(...rentUnitValues),max:Math.max(...rentUnitValues),
    spreadToMedian:perSqmRent>0?(Math.max(...rentUnitValues)-Math.min(...rentUnitValues))/perSqmRent:null,
  }:null;
  const nearbyProjects = projects.map(row => ({
    name: String(row?.name || '').trim().slice(0, 120),
    status: row?.status || 'UNKNOWN',
    sourceUrl: row?.sourceUrl || '',
    distanceKm: distanceKm(location, extractCoordinates(row?.location || '')),
    claimedImpactPct: number(row?.impactPct),
  })).filter(x => x.name && x.distanceKm !== null && x.distanceKm <= 10);
  const supportedProjects = nearbyProjects.filter(x => sourceAvailable(x.sourceUrl));
  // Catalysts are displayed as separately claimed scenarios; never baked into the primary valuation.
  const impacts = supportedProjects.map(x => x.claimedImpactPct)
    .filter(v => v !== null && v >= -0.1 && v <= 0.1);
  const overallScenarioImpact = Math.max(-0.2, Math.min(0.2, impacts.reduce((a,b)=>a+b,0)));
  const projectScenario = todayValueScenario !== null && impacts.length ?
    boundedSar(todayValueScenario * (1 + overallScenarioImpact),'PROJECT_SCENARIO_OUT_OF_RANGE') : null;
  const inRiyadh = String(subject?.city || '').trim() === 'الرياض';
  const rentRegulation = !inRiyadh || subject?.urbanBoundary !== 'YES' ? 'SCOPE_VERIFICATION_REQUIRED' :
    subject?.leaseHistory === 'FIRST_LEASE' ? 'FIRST_LEASE_TERMS_REQUIRE_REVIEW' :
    subject?.leaseHistory === 'PREVIOUSLY_LEASED' ? 'EXISTING_RENT_FREEZE_REQUIRES_EJAR_REVIEW' : 'LEASE_HISTORY_REQUIRED';
  return {
    asOf: now.toISOString(), location, assetType: type, subjectArea: basisArea,
    eligibleSalesCount: eligibleSales.length, eligibleRentalsCount: eligibleRentals.length,
    districtOnlySalesCount: eligibleSales.filter(r=>spatialMatch(r)==='SAME_DISTRICT_NO_PARCEL_COORDINATES').length,
    districtOnlyRentalsCount: eligibleRentals.filter(r=>spatialMatch(r)==='SAME_DISTRICT_NO_PARCEL_COORDINATES').length,
    excludedSalesCount: sales.length - eligibleSales.length,
    excludedRentalsCount: rentals.length - eligibleRentals.length,
    medianExecutedSaleSarPerSqm: perSqmSale, medianExecutedRentSarPerSqmYear: perSqmRent,
    saleIndicationSar: saleIndication, marketAnnualRentPotentialSar: marketRentPotential,
    confidence, specialistReason, saleDispersion, rentDispersion,
    expectedCollectedAnnualRentSar: annualOccupiedRent, estimatedAnnualNoiSar: annualNOI,
    incomeIndicationSar: incomeIndication, methodGapPct,materialMethodGap,
    todayValueScenarioSar: todayValueScenario,
    averageMarketAnnualRentPerUnitSar: marketRentPotential !== null && units > 0 ? marketRentPotential / units : null,
    nearbyProjects: supportedProjects, projectScenarioSar: projectScenario,
    claimedProjectScenarioImpactPct: impacts.length ? overallScenarioImpact : null,
    rentRegulation, issues,
    hasLiveLicensedFeed: false, independentlyVerified: false, certifiedMarketValue: false,
    evidenceStatus: 'USER_ENTERED_UNVERIFIED',
    methodology: 'Median of at least three recent (<=365 days), same-type, user-supplied executed transactions or leases: within 5 km where coordinates are available, otherwise only same declared city and district. District approximation disclosed. Two independent methods may be averaged solely for an illustrative scenario if their gap is below 20%; at or above 20% the primary value is withheld for explicit reconciliation. Subject land/built/rentable areas must use matching bases, and comparisons outside 50–200% of subject area are excluded from the simple extrapolation. Same-source record IDs deduplicated across URLs; conflicting identities withhold the combined value and project-impact scenario pending reconciliation. No automatic project uplift.',
  };
}
module.exports = { ASSET_TYPES, number, extractCoordinates, distanceKm, evaluateMarketStudy, selectedSales, median };
