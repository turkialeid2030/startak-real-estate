'use strict';
const crypto=require('node:crypto');
const {createRentalRegulationCore}=require('./governed-rental-regulation-core');
module.exports=createRentalRegulationCore(value=>crypto.createHash('sha256').update(value).digest('hex'),require('../market/lease-income-evidence'));
