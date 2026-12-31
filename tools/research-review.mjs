// Local, deterministic research entry point. No network or provider calls.
import {readFileSync} from 'node:fs';
import {modelMatrix,scoreReview,shortlist} from '../src/ai/model-evaluation.mjs';
import ledger from '../src/engines/financial/contract-statements.js';

const [command,...extra]=process.argv.slice(2);
const actions=new Map([['contracts',ledger.projectStatements],['score',scoreReview],['shortlist',shortlist]]);
if(extra.length||(!actions.has(command)&&command!=='matrix')){
  console.error('Usage: node tools/research-review.mjs matrix|contracts|score|shortlist');
  process.exitCode=2;
} else {
  try {
    const result=command==='matrix'?modelMatrix():actions.get(command)(JSON.parse(readFileSync(0,'utf8')));
    console.log(JSON.stringify(result,null,2));
  } catch (error) {
    console.error(error instanceof SyntaxError?'INVALID_JSON':error.message);
    process.exitCode=1;
  }
}
