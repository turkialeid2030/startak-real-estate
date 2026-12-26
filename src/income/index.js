'use strict';

const professionalIncomeForecast = require('./professional-income-forecast');
const governedIncomeAssetIntelligence = require('./governed-income-asset-intelligence');

// Preserve the existing forecast verifier. The governed verifier is available via its namespace.
module.exports = Object.assign({}, governedIncomeAssetIntelligence, professionalIncomeForecast, {
  professionalIncomeForecast,
  governedIncomeAssetIntelligence,
});
