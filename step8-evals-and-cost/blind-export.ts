// Step 8: prepare a BLIND comparison for a human (or an AI judge).
// Takes the latest result file of each model, hides the model names behind letters (A, B, C...), shuffles,
// and writes blind/answers.md (to read) + blind/key.json (the solution: DON'T open it before judging).
// Why blind: a judge who knows "this one is Claude" is biased. Even more so when the judge IS Claude.
//   node --experimental-strip-types --no-warnings blind-export.ts
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const dir = new URL('./results/', import.meta.url);
const latest = new Map<string, any>();
for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const r = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  latest.set(r.model, r); // later files overwrite earlier ones -> latest run per model
}
const runs = [...latest.values()].sort(() => Math.random() - 0.5);
if (runs.length < 2) { console.log('Run eval-agent.ts with at least 2 different models first.'); process.exit(0); }
const letter = (i: number) => String.fromCharCode(65 + i);

let md = `# Blind comparison: ${runs.length} models, ${runs[0].cases.length} questions\n\n` +
  `Judge each answer for: correct numbers, useful advice, clear and short for a busy café owner, right language.\n\n`;
for (const c of runs[0].cases) {
  md += `## ${c.id}\n`;
  runs.forEach((r, i) => {
    const x = r.cases.find((y: any) => y.id === c.id);
    md += `\n**Model ${letter(i)}** (${x.passed ? 'passed' : 'FAILED'} code checks; tools: ${x.tools.join(', ') || 'none'})\n\n> ${x.answer.replace(/\n/g, '\n> ')}\n`;
  });
  md += '\n';
}
mkdirSync(new URL('./blind/', import.meta.url), { recursive: true });
writeFileSync(new URL('./blind/answers.md', import.meta.url), md);
writeFileSync(new URL('./blind/key.json', import.meta.url), JSON.stringify(Object.fromEntries(runs.map((r, i) => [`Model ${letter(i)}`, r.model])), null, 2));
console.log(`📝 blind/answers.md written (${runs.length} models as ${runs.map((_, i) => letter(i)).join(', ')}). The key is in blind/key.json: no peeking!`);
