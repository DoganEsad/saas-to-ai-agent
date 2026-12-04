// Compare the three search modes side by side for one question.
// Run: node --experimental-strip-types --env-file=../.env search-demo.ts "how do I get old customers back?"
import { search, type SearchMode } from './search.ts';

const query = process.argv.slice(2).join(' ') || 'how do I get old customers back?';
const companyId = 'cafe_lipa';
console.log(`🔎 "${query}"  (as café ${companyId})`);
for (const mode of ['keyword', 'vector', 'hybrid'] as SearchMode[]) {
  console.log(`\n--- ${mode} ---`);
  const hits = await search(query, companyId, { mode });
  if (!hits.length) console.log('  (no results)');
  hits.forEach((h, i) => console.log(`  ${i + 1}. [${h.score.toFixed(3)}] ${h.chunk.title}`));
}
