'use strict';
const {sha256Hex}=require('../../crypto/sha256');
const {verifyCostApproachInputPacketIntegrity}=require('../../cost/cost-approach-inputs');
const {COST_APPROACH_MODEL_VERSION,COST_APPROACH_RESULT_STATUS,calculateCostApproachCore,canonicalCostSerialization}=require('./cost-approach-core');
function calculateCostApproachIndication(packet){
 return calculateCostApproachCore(packet,verifyCostApproachInputPacketIntegrity(packet),value=>sha256Hex(canonicalCostSerialization(value)));
}
module.exports={COST_APPROACH_MODEL_VERSION,COST_APPROACH_RESULT_STATUS,calculateCostApproachIndication};
