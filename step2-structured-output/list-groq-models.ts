// Lists the models your Groq key can use.
// Run: node --experimental-strip-types --env-file=../.env list-groq-models.ts
const res = await fetch('https://api.groq.com/openai/v1/models', {
  headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
});
const data: any = await res.json();
if (!res.ok) { console.error(res.status, data); process.exit(1); }
for (const m of data.data) console.log(m.id.padEnd(45), `context ${m.context_window ?? '?'}`);
