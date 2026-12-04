# Step 2: Structured output

Turn a week of visit numbers into a **typed** summary that the app can render. It's not free text.

Flow in `summarize.ts`: **ask → parse JSON → validate with Zod → repair once if invalid → return typed data or fail loudly.**

| File | Role |
|---|---|
| `llm.ts` | A small provider wrapper (Groq or Gemini through `LLM_PROVIDER`). Switching provider means changing one file |
| `schema.ts` | Zod schema plus the JSON Schema sent to the model. Nullable fields where the data can be missing |
| `prompts/weekly-summary.v3.ts` | A versioned prompt. Data goes inside tags, and `<` `>` are escaped so data can't close the tag |
| `fake-data.ts` | Generates weekly stats. **Numbers are computed in code, not by the model** |
| `weekly-summary.ts` | Runs the happy path |
| `edge-cases.ts` | An empty week, a brand-new venue, an 80% drop, and two prompt injections hidden in the data |

```bash
node --experimental-strip-types --env-file=../.env weekly-summary.ts
node --experimental-strip-types --env-file=../.env edge-cases.ts
```

**Takeaways:** validate everything the model returns. Give prompts versions. Keep maths in code. Treat data as data, never as instructions.
