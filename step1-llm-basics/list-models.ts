// Lists the Gemini models your key can use, so we pick a model name that exists.
// Run: node --env-file=../.env list-models.ts
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
  headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY! },
});
const data: any = await res.json();
if (!res.ok) { console.error(res.status, data); process.exit(1); }
for (const m of data.models) {
  if (m.supportedGenerationMethods?.includes('generateContent')) {
    console.log(m.name.replace('models/', '').padEnd(40), `context ${m.inputTokenLimit}`);
  }
}
