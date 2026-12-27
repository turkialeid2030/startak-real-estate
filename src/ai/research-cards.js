'use strict';
// Hypotheses for offline review only. No weights, endpoints or routing grants.
const {TASK}=require('./real-estate-model-candidates');
const docs=TASK.EVIDENCE_AND_DOCUMENT_REVIEW,summary=TASK.SOURCE_SUMMARIZATION;
const classify=TASK.BOUNDED_HIGH_VOLUME_CLASSIFICATION,finance=TASK.FINANCIAL_CHALLENGE;
const researchCards=Object.freeze([
 ['humain-ai/ALLaM-7B-Instruct-preview','a28dd1e67420cde72d3629c8633a974cf7d9c366','apache-2.0',[docs,summary]],
 ['Qwen/Qwen3-VL-8B-Instruct','0c351dd01ed87e9c1b53cbc748cba10e6187ff3b','apache-2.0',[docs,classify]],
 ['microsoft/Phi-4-multimodal-instruct','93f923e1a7727d1c4f446756212d9d3e8fcc5d81','mit',[docs,classify]],
 ['mistralai/Mistral-Small-3.1-24B-Instruct-2503','6422280d08bb8453a133c022ef110d6fdef41559','apache-2.0',[docs,summary]],
 ['meta-llama/Llama-3.3-70B-Instruct','6f6073b423013f6a7d4d9f39144961bfbfbc386b','llama3.3',[summary,classify]],
 ['google/gemma-3-12b-it','96b6f1eccf38110c56df3a15bffe176da04bfd80','gemma',[docs,classify]],
 ['deepseek-ai/DeepSeek-R1','56d4cbbb4d29f4355bab4b9a39ccb717a14ad5ad','mit',[finance]],
 ['CohereLabs/c4ai-command-r-plus','3de12c88b4c6c882389a6f424cc2074383aa17d8','cc-by-nc-4.0',[]],
].map(([id,revision,license,tasks])=>Object.freeze({id,revision,license,tasks:Object.freeze(tasks),
 externalProviderCallAuthorized:false,productionAuthorized:false})));
module.exports={researchCards};
