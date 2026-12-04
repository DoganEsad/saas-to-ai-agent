// Step 2 hands-on: weekly café summary as validated JSON, in EN, PL and TR.
// Run:            node --experimental-strip-types --env-file=../.env weekly-summary.ts
// Force a failure: node --experimental-strip-types --env-file=../.env weekly-summary.ts --force-fail
import { summarizeWeek } from './summarize.ts';
import { normalCafe } from './fake-data.ts';
import { LOCALES } from './schema.ts';

const forceFailFirst = process.argv.includes('--force-fail');
console.log('Input stats (computed by CODE, not by the model):');
console.log(normalCafe);

for (const locale of forceFailFirst ? (['en'] as const) : LOCALES) {
  console.log(`\n===== ${locale.toUpperCase()} =====`);
  try {
    const summary = await summarizeWeek(normalCafe, locale, { forceFailFirst });
    // From here on `summary` is a real typed object. Try typing `summary.` in your editor.
    console.log(JSON.stringify(summary, null, 2));
  } catch (e) {
    console.log(`  ❌ ${(e as Error).message}`);
  }
}
