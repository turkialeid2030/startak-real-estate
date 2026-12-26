import React, { useState } from 'react';
const { useLocale } = require('../i18n/LocaleContext.js');
const { parseNumericText } = require('../validation/numeric-text');
const { V2_APPROVED_ASSUMPTIONS } = require('../assumptions/assumption-model');
const { calculateUiInvestmentState } = require('../assumptions/ui-integration-controller');

const domain = require('../i18n/domain-presentation');
const options = {
  leaseStatus: domain.LEASE_STATUS_PRESENTATION_KEYS,
  buildingPermitStatus: domain.BUILDING_PERMIT_STATUS_PRESENTATION_KEYS,
  buildingTypeLabel: domain.BUILDING_TYPE_PRESENTATION_KEYS,
  financingStructureLabel: domain.FINANCING_STRUCTURE_PRESENTATION_KEYS,
};

// Use the template only for its field names and types. No sample value is copied.
export default function BlankStudy({ mode, template, onOpen, onBack }) {
  const { locale, t } = useLocale();
  const [error, setError] = useState('');
  const en = locale === 'en';
  const labels = {
    projectTitle: en ? 'Project name' : 'اسم المشروع',
    leaseStatus: en ? 'Lease status' : 'حالة التأجير',
    buildingTypeLabel: en ? 'Building type' : 'نوع المبنى',
    buildingPermitStatus: en ? 'Permit status' : 'حالة الرخصة',
    financingStructureLabel: en ? 'Financing structure' : 'صيغة التمويل',
    exitTransferFeeRate: en ? 'Exit transfer rate' : 'نسبة رسوم التخارج',
    leaseUpMonths: en ? 'Lease-up months' : 'أشهر التأجير التدريجي',
    ltv: en ? 'Loan to value' : 'نسبة التمويل إلى القيمة',
    loanRate: en ? 'Annual financing rate' : 'نسبة التمويل السنوية',
    loanTenor: en ? 'Loan term in years' : 'مدة التمويل بالسنوات',
  };
  const label = key => labels[key] || t((mode === 'land' ? 'inputLand.' : 'inputBuilding.') + key);
  const fields = Object.keys(template).filter(k => typeof template[k] !== 'boolean' && !Object.hasOwn(V2_APPROVED_ASSUMPTIONS, k));
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const inputs = {};
    for (const key of Object.keys(template)) {
      if (typeof template[key] === 'boolean') { inputs[key] = false; continue; }
      if (Object.hasOwn(V2_APPROVED_ASSUMPTIONS, key)) continue;
      const field = form.elements.namedItem(key);
      const raw = field.value.trim();
      const number = typeof template[key] === 'number';
      const parsed = number && parseNumericText(raw);
      if (!raw || (number && !parsed.ok)) {
        field.focus();
        setError(label(key));
        return;
      }
      inputs[key] = number ? parsed.value : raw;
    }
    const workspace = { mode, inputs: { ...inputs, ...V2_APPROVED_ASSUMPTIONS }, assumptionModelVersion: 'V2' };
    try {
      calculateUiInvestmentState(workspace);
    } catch (e) {
      setError((en ? e.message_en : e.message_ar) || (en ? 'Check the entered values.' : 'راجع القيم المدخلة.'));
      form.elements.namedItem(e.field)?.focus();
      return;
    }
    onOpen(mode, workspace);
  }
  return <form data-testid="blank-study" onSubmit={submit} className="text-sm space-y-3 text-white">
    <button type="button" onClick={onBack}>{en ? 'Back' : 'رجوع'}</button>
    <p>{en ? 'Enter amounts in SAR and rates as decimals (0.05 for 5%). V2 operating assumptions apply. Financing and verification start off.' : 'أدخل المبالغ بالريال والنسب كأعداد عشرية (0.05 تعني 5٪). تُطبّق افتراضات التشغيل للإصدار الثاني. يبدأ التمويل والتحقق غير مفعّلين.'}</p>
    {fields.map(key => <label key={key} className="block">{label(key)}
      {options[key] ? <select name={key} required defaultValue="" className="block w-full rounded p-2 bg-slate-800">
        <option value="" disabled>{en ? 'Select' : 'اختر'}</option>
        {Object.entries(options[key]).map(([value, token]) => <option key={value} value={value}>{t(token)}</option>)}
      </select> : <input className="rf-input block w-full rounded p-2 bg-slate-800" name={key} required
        inputMode={typeof template[key] === 'number' ? 'decimal' : 'text'} maxLength={160}/>}
    </label>)}
    {error && <p role="alert">{error}</p>}
    <button className="border rounded px-3 py-2" type="submit">{en ? 'Open study' : 'فتح الدراسة'}</button>
  </form>;
}
