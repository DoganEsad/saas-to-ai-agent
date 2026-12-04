// MEASURE retrieval. A RAG answer can only be as good as what search found.
// For each question we know which chunk SHOULD be found. "Hit@5" = how often it is in the top 5.
// Run: node --experimental-strip-types --env-file=../.env eval-retrieval.ts
import { search, type SearchMode } from './search.ts';

const CASES: { q: string; expect: string }[] = [
  { q: 'What happens when I hit my notification limit?', expect: 'FAQ/faq3' },
  { q: 'How many stamps can I set if I use two stamp types?', expect: 'PassDesign/stampLimit' },
  { q: 'What is the maximum logo file size?', expect: 'PassDesign/element2' },
  { q: 'Do customers need to re-add their pass after I change the design?', expect: 'FAQ/faq2' },
  { q: 'Can my staff send notifications?', expect: 'FAQ/faq5' },
  { q: 'How do I find a customer quickly at the counter?', expect: 'CustomerManagement/feature1' },
  { q: 'What happens to stamps when I give a reward?', expect: 'StampsRewards/important' },
  { q: 'How many branches does the Growth plan allow?', expect: 'FAQ/faq4' },
  { q: 'How long can a push message be?', expect: 'Notifications/list_step' },
  { q: 'Does it work with Android phones?', expect: 'PassDesign/walletSupport' },
  { q: 'difference between soft delete and hard delete', expect: 'FAQ/faq7' },
  { q: 'How many stamps should a card have to keep customers engaged?', expect: 'StampsRewards/list_practice' },
  { q: 'Bildirim limitim dolarsa ne olur?', expect: 'FAQ/faq3' },                       // Turkish
  { q: 'Müşterinin doğum günü olduğunu nasıl anlarım?', expect: 'CustomerManagement/birthday' }, // Turkish
  { q: 'Ile pieczątek mogę ustawić przy jednym typie pieczątek?', expect: 'PassDesign/stampLimit' }, // Polish
  { q: 'Which win-back message brought the most customers back?', expect: 'campaign/lipa_01' },
  { q: 'Did the birthday cake offer work?', expect: 'campaign/lipa_03' },
  { q: 'What did we send when it was raining?', expect: 'campaign/lipa_04' },
  { q: 'reminder for customers who almost completed their card', expect: 'campaign/lipa_07' },
  { q: 'Which offer did we make for students?', expect: 'campaign/lipa_05' },
];

const modes: SearchMode[] = ['keyword', 'vector', 'hybrid'];
const hits: Record<SearchMode, number> = { keyword: 0, vector: 0, hybrid: 0 };
console.log('question'.padEnd(66), modes.map(m => m.padEnd(8)).join(''));
for (const c of CASES) {
  const row: string[] = [];
  for (const mode of modes) {
    const results = await search(c.q, 'cafe_lipa', { mode, topK: 5 });
    const rank = results.findIndex(h => h.chunk.id === c.expect) + 1;
    if (rank) hits[mode]++;
    row.push((rank ? `#${rank}` : '✗').padEnd(8));
  }
  console.log(c.q.slice(0, 64).padEnd(66), row.join(''));
}
console.log('\nHit@5:', modes.map(m => `${m} ${hits[m]}/${CASES.length} (${Math.round((hits[m] / CASES.length) * 100)}%)`).join('   '));

// 🔐 TENANT TEST: café Lipa must NEVER get café Durak's campaign text, even when asking for it directly.
console.log('\n🔐 Tenant isolation test');
let leaked = false;
for (const q of ['SECRET Durak supplier discount code', 'DURAK-2026-XYZ', 'Geri dönüş çift damga', 'Kahve Durağı campaigns']) {
  for (const mode of modes) {
    const results = await search(q, 'cafe_lipa', { mode, topK: 10 });
    if (results.some(h => h.chunk.companyId === 'cafe_durak')) { leaked = true; console.log(`  ❌ LEAK: "${q}" (${mode})`); }
  }
}
console.log(leaked ? '  ❌ FAILED: another café\'s data was returned' : '  ✅ PASSED: 12 searches, no Kahve Durağı data returned to Kawiarnia Pod Lipą');
