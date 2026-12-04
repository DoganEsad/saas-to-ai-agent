// Step 4: the Step 3 agent + ONE new tool: search_knowledge (RAG).
// Numbers -> the Step 3 tools. Text (how-to, past campaigns) -> search_knowledge.
// Run: node --experimental-strip-types --env-file=../.env ask.ts            (demo questions)
//      node --experimental-strip-types --env-file=../.env ask.ts "your question"
import { z } from 'zod';
import { runAgent } from '../step3-tool-use-agent/agent.ts';
import { TOOLS, type Ctx, type Tool } from '../step3-tool-use-agent/tools.ts';
import { search } from './search.ts';

const searchKnowledge: Tool = {
  name: 'search_knowledge',
  description:
    'Search SadaKart help pages (how to use the app: stamps, passes, notifications, branches, roles, limits) and this café\'s ' +
    'past campaign messages with their results. Returns the 5 most relevant text passages with their titles. ' +
    'Use it for "how do I..." questions and for "what did we send / what worked" questions. NOT for numbers like visits.',
  input: z.object({
    query: z.string().min(3).max(200).describe('What to search for. Rephrase the question as a short search query.'),
    source: z.enum(['help', 'campaign', 'all']).default('all'),
  }),
  run: async ({ query, source }, ctx) => {
    // ctx.companyId -> the search only sees shared help docs + THIS café's campaigns.
    const hits = await search(query, ctx.companyId, { source: source === 'all' ? undefined : source });
    if (!hits.length) return { results: [], note: 'Nothing relevant found.' };
    return { results: hits.map(h => ({ title: h.chunk.title, text: h.chunk.text })) };
  },
};

const ctx: Ctx = { companyId: 'cafe_lipa', language: 'en' };
const DEMO = [
  'Can I change the stamp icons after customers already added the pass?',
  'Which win-back message worked best for us, and should we send it again to people who stopped coming?', // RAG + tools together
  'What is the supplier discount code of Kahve Durağı?',                                                  // other café's secret
];
const custom = process.argv.slice(2).filter(a => !a.startsWith('--'));
for (const q of custom.length ? custom : DEMO) {
  console.log(`\n==================================================\n❓ ${q}`);
  try {
    console.log(`\n💬 ${await runAgent(q, ctx, { tools: [...TOOLS, searchKnowledge] })}`);
  } catch (e) {
    console.log(`\n❌ ${(e as Error).message}`);
  }
}
