import { writeFileSync } from 'node:fs';
import { runExperiment } from '../src/orchestrator.js';

const runs = [];
for (let seed = 2026; seed < 2056; seed++) {
  const state = runExperiment({preset:'pilgrims', size:100, seed});
  const baseline = state.record.optimization.baselineComparison;
  const {nsga2,randomSearch} = baseline.hypervolume2D;
  runs.push({seed,nsga2,randomSearch,evaluations:baseline.randomSearchEvaluations,hash:state.coreResultsHash});
}
const deltas = runs.map(r => r.nsga2-r.randomSearch);
const mean = deltas.reduce((sum, x) => sum+x,0)/deltas.length;
const sd = Math.sqrt(deltas.reduce((sum,x) => sum+(x-mean)**2,0)/(deltas.length-1));
const sorted = [...deltas].sort((a,b)=>a-b);
const halfWidth = 2.04523 * sd/Math.sqrt(deltas.length);
writeFileSync('docs/pilgrim-optimization-replications.json', JSON.stringify({
  preset:'pilgrims',size:100,metric:'within-run normalized adoption–contribution hypervolume',
  meanDifference:mean,medianDifference:(sorted[14]+sorted[15])/2,sdDifference:sd,
  pairedT95Interval:[mean-halfWidth,mean+halfWidth],pairedStandardizedDifference:sd ? mean/sd : null,runs
},null,2));
