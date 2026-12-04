// Step 1: call the model with plain fetch (no SDK) and read the raw JSON.
import { fetchWithRetry } from './fetch-with-retry.ts';
// Run: node --env-file=../.env raw-call.ts
const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const body = {
  // The system prompt: the model's role. Sent again on EVERY call (stateless!).
  systemInstruction: { parts: [{ text: 'You are a marketing assistant for a small café using a loyalty card app.' }] },
  // The whole conversation. To "continue" a chat you must resend all previous turns here.
  contents: [
    { role: 'user', parts: [{ text: 'Write one short push notification to bring back customers who have not visited in 30 days.' }] },
  ],
  generationConfig: { temperature: 0.9, maxOutputTokens: 400 },
};

const started = Date.now();
const res = await fetchWithRetry(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
  body: JSON.stringify(body),
});
const data: any = await res.json();
if (!res.ok) { console.error(res.status, JSON.stringify(data, null, 2)); process.exit(1); }

console.log('--- RAW JSON ---');
console.log(JSON.stringify(data, null, 2));
console.log('\n--- ANSWER ---');
console.log(data.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join(''));
console.log('\n--- USAGE (this is what you pay for) ---');
console.log(data.usageMetadata);
console.log(`took ${Date.now() - started} ms`);
