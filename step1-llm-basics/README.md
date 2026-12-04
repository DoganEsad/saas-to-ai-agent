# Step 1: LLM basics

The raw building blocks, before any wrapper or SDK.

| File | What it shows |
|---|---|
| `raw-call.ts` | One `fetch` to the model, and the raw JSON response with its usage numbers |
| `stream.ts` | Streaming and time to first token |
| `count-tokens.ts` | The same message in EN/TR/PL/DE/FR. Non-English text costs more tokens (in our measurement, TR about 1.5× and PL about 1.3×) |
| `thinking-compare.ts` | The same question at different thinking levels: tokens, time and answer |
| `fetch-with-retry.ts` | Retry 429/5xx with backoff and jitter. Never retry 400/401/404 |
| `list-models.ts`, `try-models.ts` | Find which model names your key can use right now |
| `cost-calculator.ts` | Monthly cost = merchants × requests × tokens × price, with example prices |

```bash
node --experimental-strip-types --env-file=../.env raw-call.ts
node --experimental-strip-types cost-calculator.ts
```

These scripts call the Gemini REST API directly (`GEMINI_API_KEY`, `GEMINI_MODEL`).

**Takeaways:** you pay per token, both input and output. Language changes the token count. Retries must be selective. Do a cost estimate before you build, not after.
