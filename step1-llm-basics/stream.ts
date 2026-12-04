// Step 1: stream the answer and measure time to first token (TTFT).
import { fetchWithRetry } from './fetch-with-retry.ts';
// Run: node --env-file=../.env stream.ts
const model = process.env.GEMINI_MODEL ?? 'gemini-3.8-flash';
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

const started = Date.now();
let firstTokenAt = 0;
const res = await fetchWithRetry(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
  body: JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: 'Give a café owner 5 ideas to reward loyal customers, one paragraph each.' }] }],
  }),
});
if (!res.ok || !res.body) { console.error(res.status, await res.text()); process.exit(1); }

// The server sends Server-Sent Events: lines starting with "data: {json}".
const decoder = new TextDecoder();
let buffer = '';
for await (const chunk of res.body) {
  buffer += decoder.decode(chunk, { stream: true });
  const lines = buffer.split('\n');
  buffer = lines.pop()!;
  for (const line of lines) {
    if (!line.startsWith('data: ')) continue;
    const event = JSON.parse(line.slice(6));
    const text = event.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
    if (text && !firstTokenAt) firstTokenAt = Date.now();
    process.stdout.write(text);
  }
}
const total = Date.now() - started;
console.log(`\n\ntime to first token: ${firstTokenAt - started} ms | total: ${total} ms`);
