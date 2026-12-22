/** Prints two measure.mjs results side by side as a Markdown table. */
import { readFileSync } from 'node:fs';

const [before, after] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const show = (v) => (v && typeof v === 'object' ? Object.entries(v).map(([k, n]) => `${k} ${n}`).join(', ') : String(v));
console.log(`| Scenario | Measure | ${before.label} | ${after.label} |\n|---|---|---:|---:|`);
for (const [name, values] of Object.entries(after)) {
  if (name === 'label') continue;
  for (const key of Object.keys(values)) console.log(`| ${name} | ${key} | ${show(before[name]?.[key])} | ${show(values[key])} |`);
}
