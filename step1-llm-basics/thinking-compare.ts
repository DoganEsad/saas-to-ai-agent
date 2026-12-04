// Step 1, extra: same question, different thinking levels. Compare tokens, time and answer.
// Run: node --experimental-strip-types --env-file=../.env thinking-compare.ts
import { fetchWithRetry } from './fetch-with-retry.ts';

const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

// A question with a small trap, so thinking has something to do.
const QUESTION =
  'A café gives 1 stamp per visit and a free coffee at 10 stamps. The stamp card resets after the reward. ' +
  'Ayşe visits 3 times a week for 7 weeks. How many free coffees has she earned and how many stamps are on her card now? ' +
  'Answer in two short lines.';

// Gemini 3.x uses thinkingLevel; older 2.5 models used thinkingBudget (a token number).
// If a level is not supported by your model, the API says so and we print the error.
const LEVELS = ['minimal', 'low', 'high'];

for (const level of LEVELS) {
  const started = Date.now();
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: QUESTION }] }],
      generationConfig: {
        maxOutputTokens: 4000,
        thinkingConfig: { thinkingLevel: level, includeThoughts: true }, // includeThoughts = return a SUMMARY of the thinking
      },
    }),
  });
  const data: any = await res.json();
  console.log(`\n================ thinkingLevel: ${level} ================`);
  if (!res.ok) { console.log(`error ${res.status}: ${data.error?.message}`); continue; }

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const thoughtSummary = parts.filter((p: any) => p.thought).map((p: any) => p.text).join('');
  const answer = parts.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('');
  const u = data.usageMetadata ?? {};

  console.log(`input ${u.promptTokenCount} | thinking ${u.thoughtsTokenCount ?? 0} | answer ${u.candidatesTokenCount} | ` +
    `finish ${data.candidates?.[0]?.finishReason} | ${Date.now() - started} ms`);
  if (thoughtSummary) console.log(`--- thought summary (what the provider lets you see) ---\n${thoughtSummary.trim()}`);
  console.log(`--- answer ---\n${answer.trim()}`);
}
console.log('\nCorrect answer: 21 visits -> 2 free coffees, 1 stamp on the card.');
