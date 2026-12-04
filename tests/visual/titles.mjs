/** Prints headline line counts (original vs clone) per list from a probe JSON. */
import { readFileSync } from 'node:fs';
const width = process.argv[2] ?? '1440';
const j = JSON.parse(readFileSync(`research/measurements/v2/probe-${width}.json`, 'utf8'));
let bad = 0;
for (const k of Object.keys(j.titles.original)) {
  const o = j.titles.original[k].map((t) => t.lines); const c = (j.titles.clone[k] ?? []).map((t) => t.lines);
  const diff = o.map((v, i) => (c[i] === v ? '.' : 'X')).join('');
  bad += [...diff].filter((d) => d === 'X').length;
  console.log(k.padEnd(8), 'orig', o.join(' ').padEnd(44), 'clone', c.join(' ').padEnd(44), diff);
}
console.log('mismatched headlines:', bad);
