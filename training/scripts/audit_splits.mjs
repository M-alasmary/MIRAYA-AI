import {readFileSync, writeFileSync} from "node:fs";
import {checkSample} from "./mtid/validate.mjs";
const read = path => readFileSync(path,"utf8").trim().split(/\r?\n/).map(line => JSON.parse(line));
const parts = Object.fromEntries(["train","val","test"].map(split => [split,read("training/datasets/mtid-v1/"+split+".jsonl")]));
const bench = read("data/benchmarks/miraya-bench-v1.jsonl");
function signature(messages) {
  return JSON.stringify(messages.filter(m => m.role !== "system")).normalize("NFKC").toLowerCase().replace(/\d+(?:\.\d+)?/g,"#").replace(/\s+/g," ");
}
const train = new Set(parts.train.map(r => signature(r.messages.slice(0,-1))));
const result = {};
for (const [split,rows] of Object.entries(parts)){
  const failures = rows.flatMap(r => checkSample(r).map(error => ({id:r.id,error})));
  const seeds = new Set(rows.flatMap(r => r.messages.flatMap(m => (m.tool_calls || []).map(c => c.function.arguments.seed).filter(Number.isInteger))));
  const range = {train:[1,399999],val:[400000,449999],test:[450000,499999]}[split];
  result[split] = {rows:rows.length, failures, observedSeeds:seeds.size, outOfPartition:[...seeds].filter(n => n<range[0] || n>range[1]),normalizedPromptMatchesWithTrain:rows.filter(r=>train.has(signature(r.messages.slice(0,-1)))).length};
}
result.benchmark = {rows:bench.length, normalizedPromptMatchesWithTrain:bench.filter(r=>train.has(signature(r.messages))).map(r=>r.id)};
writeFileSync("models/dataset-split-checks.json",JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
