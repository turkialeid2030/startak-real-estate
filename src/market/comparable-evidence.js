'use strict';
const {sha256Hex}=require('../crypto/sha256');
const {createComparableEvidenceCore}=require('./comparable-evidence-core');
module.exports=createComparableEvidenceCore(value=>sha256Hex(value));
