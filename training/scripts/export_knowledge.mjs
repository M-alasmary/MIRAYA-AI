// Export the authored corpus to JSON for the Python knowledge service.
import { writeFileSync } from 'node:fs';
import { CORPUS } from '../../data/knowledge/corpus.js';
writeFileSync('data/knowledge/corpus.json', JSON.stringify(CORPUS, null, 1));
console.log(`exported ${CORPUS.length} chunks`);
