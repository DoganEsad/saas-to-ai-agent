// The heart of Step 2: ask -> parse -> validate -> (repair once) -> return typed data or fail loudly.
import { generate } from './llm.ts';
import { WeeklySummarySchema, weeklySummaryJsonSchema, type WeeklySummary, type Locale } from './schema.ts';
import { PROMPT_VERSION, buildSystemPrompt, buildUserMessage } from './prompts/weekly-summary.v3.ts';
import type { WeekStats } from './fake-data.ts';

type Attempt = { ok: true; summary: WeeklySummary } | { ok: false; error: string; raw: string };

// Step A: one call to the model, then every check we can think of.
async function attempt(stats: WeekStats, locale: Locale, extraUserText: string, maxOutputTokens: number): Promise<Attempt> {
  const r = await generate({
    system: buildSystemPrompt(locale),
    user: buildUserMessage(stats) + extraUserText,
    jsonSchema: weeklySummaryJsonSchema,
    temperature: 0.4,
    maxOutputTokens,
  });
  console.log(`  [${PROMPT_VERSION}] ${r.ms} ms, tokens in ${r.usage.input} / thinking ${r.usage.thinking} / out ${r.usage.output}, finish ${r.finishReason}`);

  // Check 1: was the answer cut off? (Step 1!)
  if (r.finishReason !== 'STOP') return { ok: false, error: `finishReason was ${r.finishReason}, answer is incomplete`, raw: r.text };

  // Check 2: is it JSON at all?
  let json: unknown;
  try { json = JSON.parse(r.text); } catch (e) { return { ok: false, error: `Not valid JSON: ${(e as Error).message}`, raw: r.text }; }

  // Check 3: does it match our schema? (types, lengths, exactly 3 numbers, allowed locale...)
  const parsed = WeeklySummarySchema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    return { ok: false, error: `Schema validation failed: ${issues}`, raw: r.text };
  }

  // Check 4: business rules the schema cannot express.
  const summary = parsed.data;
  if (summary.locale !== locale) return { ok: false, error: `locale must be "${locale}" but was "${summary.locale}"`, raw: r.text };
  const allowedNumbers = new Set(Object.values(stats).filter((v): v is number => typeof v === 'number'));
  const invented = summary.keyNumbers.filter(n => !allowedNumbers.has(n.value));
  if (invented.length) {
    return { ok: false, error: `keyNumbers contain values not in the data (hallucinated?): ${invented.map(n => n.value).join(', ')}`, raw: r.text };
  }

  return { ok: true, summary };
}

// Step B: try once; if it fails, retry ONCE with the error message so the model can fix it.
export async function summarizeWeek(stats: WeekStats, locale: Locale, opts: { forceFailFirst?: boolean } = {}): Promise<WeeklySummary> {
  const first = await attempt(stats, locale, '', opts.forceFailFirst ? 40 : 2000);
  if (first.ok) return first.summary;

  console.log(`  ⚠️  attempt 1 failed: ${first.error}`);
  console.log(`  🔧 repair retry with the error included...`);

  const repairNote =
    `\n\n<previous_attempt_error>\nYour previous answer was rejected: ${first.error}\n` +
    `Return a corrected, complete answer that follows the schema and the rules.\n</previous_attempt_error>`;
  const second = await attempt(stats, locale, repairNote, 2000);
  if (second.ok) return second.summary;

  // Never pass broken output on to users or the database. Fail loudly and log.
  throw new Error(`Summary failed after repair retry: ${second.error}\nRaw: ${second.raw.slice(0, 300)}`);
}
