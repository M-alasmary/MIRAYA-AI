import { readFileSync } from 'node:fs';
import { runExperiment, buildRecord } from '../../src/orchestrator.js';
import { recordMarkdown } from '../../src/ui/exporters.js';

const config = JSON.parse(readFileSync(0, 'utf8'));
const started = performance.now();
const state = runExperiment(config, { onProgress(event) {
  if (event.type === 'stage-start') process.stdout.write(JSON.stringify({stage:event.agent}) + '\n');
}});
if (state.status !== 'completed') throw new Error('Incomplete simulation: ' + state.status);
const record = buildRecord(state);
process.stdout.write(JSON.stringify({record, report:recordMarkdown(record), elapsedMs:performance.now()-started})+'\n');
