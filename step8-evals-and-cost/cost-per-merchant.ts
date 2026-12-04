// Step 8: what would the SadaKart Copilot cost PER MERCHANT PER MONTH on Claude?
// Uses the REAL token counts from your last eval run (results/*.json). Without one, it uses typical numbers.
//   node --experimental-strip-types cost-per-merchant.ts
//   node --experimental-strip-types cost-per-merchant.ts 25        (25 questions per day instead of 10)
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { CLAUDE, costPlain, costCached, usd, type ClaudeModel, type Step } from './pricing.ts';

const QUESTIONS_PER_DAY = Number(process.argv[2] ?? 10); // an active café owner
const DAYS = 30;

// 1. Token profile of one question
const dir = new URL('./results/', import.meta.url);
let questions: Step[][] = [];
let source = 'typical numbers (run eval-agent.ts first to use your own)';
if (existsSync(dir)) {
  const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
  if (files.length) {
    const last = JSON.parse(readFileSync(new URL(files.at(-1)!, dir), 'utf8'));
    questions = last.cases.map((c: any) => c.steps);
    source = `your eval run ${files.at(-1)} (${last.model}, ${questions.length} questions)`;
  }
}
if (!questions.length) questions = [
  [{ promptTokens: 2200, completionTokens: 60 }, { promptTokens: 2400, completionTokens: 140 }],
  [{ promptTokens: 2200, completionTokens: 60 }, { promptTokens: 2300, completionTokens: 60 }, { promptTokens: 2500, completionTokens: 150 }],
];
// The part that never changes (system prompt + tool definitions) = roughly step 1's input minus the question.
const staticPrefix = Math.min(...questions.map(q => q[0].promptTokens)) - 60;
const avgSteps = questions.reduce((s, q) => s + q.length, 0) / questions.length;
const avgIn = questions.reduce((s, q) => s + q.reduce((a, x) => a + x.promptTokens, 0), 0) / questions.length;
const avgOut = questions.reduce((s, q) => s + q.reduce((a, x) => a + x.completionTokens, 0), 0) / questions.length;

console.log(`📊 Token profile from ${source}`);
console.log(`   per question: ${avgSteps.toFixed(1)} model calls, ${Math.round(avgIn)} tokens in, ${Math.round(avgOut)} tokens out`);
console.log(`   fixed prefix (system prompt + tool definitions): ~${staticPrefix} tokens, repeated in EVERY call`);
console.log(`   ⚠️  counted with Groq's tokenizer; Claude's differs, expect ±25%\n`);

console.log(`💶 ${QUESTIONS_PER_DAY} questions/day × ${DAYS} days = ${QUESTIONS_PER_DAY * DAYS} questions per merchant per month\n`);
console.log('model'.padEnd(20) + 'per question'.padStart(14) + 'cached'.padStart(12) + '│' + 'per month'.padStart(12) + 'cached'.padStart(12) + '  saving');
for (const model of Object.keys(CLAUDE) as ClaudeModel[]) {
  const plain = questions.reduce((s, q) => s + costPlain(q, model), 0) / questions.length;
  const cached = questions.reduce((s, q) => s + costCached(q, model, staticPrefix), 0) / questions.length;
  const n = QUESTIONS_PER_DAY * DAYS;
  console.log(model.padEnd(20) + usd(plain).padStart(14) + usd(cached).padStart(12) + '│' +
    `$${(plain * n).toFixed(2)}`.padStart(12) + `$${(cached * n).toFixed(2)}`.padStart(12) + `  ${Math.round((1 - cached / plain) * 100)}%`);
}
console.log(`\n🏪 For 300 branches asking ${QUESTIONS_PER_DAY}/day, multiply the monthly column by 300.`);
