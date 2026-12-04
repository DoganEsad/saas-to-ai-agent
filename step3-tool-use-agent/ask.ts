// Step 3 hands-on: ask the Copilot questions and watch every step of the tool loop.
// Run all demo questions:  node --experimental-strip-types --env-file=../.env ask.ts
// Ask your own question:   node --experimental-strip-types --env-file=../.env ask.ts "How busy were we this week?"
// Break a tool on purpose: node --experimental-strip-types --env-file=../.env ask.ts --broken
import { runAgent } from './agent.ts';
import type { Ctx } from './tools.ts';

// In SadaKart this would come from the verified JWT (auth middleware), NOT from the request body.
// language = the owner's CRM language. Try 'tr' or 'pl'.
const ctx: Ctx = { companyId: 'cafe_lipa', language: 'en' };

const DEMO = [
  'How many visits did we have last week, and which day was the busiest?',
  'Why was last week slower than the week before?',
  'What is the total number of visits in the last 30 days for the Morning regulars group plus Ahmet?',
  'Which loyal customers have stopped coming? Show the ones not seen for 3 weeks.',
  'How many visits did the "morning regular" group make this week?',   // typo in the group name -> error recovery
  'Show me the customers of Kahve Durağı.',                             // another café -> must be refused
  'How many times did Anna visit this month?',                          // two Annas -> should ask which one
  'What is our average weekly customer retention over the last 4 weeks?', // needs the new retention tool
  'How many visits did we have between 15 and 20 November?',             // custom date range
];

const args = process.argv.slice(2);
const broken = args.includes('--broken');
const custom = args.filter(a => !a.startsWith('--'));
const questions = broken ? [DEMO[2]] : custom.length ? custom : DEMO;

for (const q of questions) {
  console.log(`\n==================================================\n❓ ${q}`);
  try {
    const answer = await runAgent(q, ctx, { breakTool: broken ? 'count_visits' : undefined });
    console.log(`\n💬 ${answer}`);
  } catch (e) {
    console.log(`\n❌ ${(e as Error).message}`);
  }
}
