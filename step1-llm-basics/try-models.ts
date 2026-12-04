// Sends one tiny request to several models and reports which ones answer right now.
// Run: node --experimental-strip-types --env-file=../.env try-models.ts
const candidates = [
  'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash',
  'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest',
  'gemini-flash-latest', 'gemma-4-31b-it',
];
for (const model of candidates) {
  const started = Date.now();
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Say OK' }] }] }),
  });
  const data: any = await res.json().catch(() => ({}));
  const note = res.ok ? 'OK' : (data.error?.message ?? '').slice(0, 70);
  console.log(`${model.padEnd(26)} ${res.status}  ${String(Date.now() - started).padStart(5)} ms  ${note}`);
}
