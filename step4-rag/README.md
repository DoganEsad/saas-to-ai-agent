# Step 4: RAG over help docs and past campaigns

Answers questions like "What happens when I hit my notification limit?" or "Which win-back message worked best?" by searching text, not tables.

| File | Role |
|---|---|
| `help-docs.ts` | Sample help-center articles, shared by all tenants |
| `knowledge.ts` | Builds chunks from the help docs and from fake past campaigns. Each campaign belongs to one venue |
| `embeddings.ts` | Gemini embeddings (`RETRIEVAL_DOCUMENT` for docs, `RETRIEVAL_QUERY` for questions) |
| `build-index.ts` | Embeds once and saves `index.json` |
| `search.ts` | Keyword (BM25), vector (cosine) and hybrid (reciprocal rank fusion). **The tenant filter runs before scoring** |
| `eval-retrieval.ts` | 20 questions with a known right chunk. Reports Hit@5 per mode |
| `ask.ts` | The agent from step 3, plus a `search_knowledge` tool |

```bash
node --experimental-strip-types --no-warnings --env-file=../.env build-index.ts
node --experimental-strip-types --no-warnings --env-file=../.env eval-retrieval.ts
node --experimental-strip-types --no-warnings --env-file=../.env search-demo.ts "how do I get old customers back?"
```

**Takeaways**
- Vector search wins on meaning, keyword search wins on exact terms ("3 MB", "80%"), and hybrid is the safe default.
- Re-embed everything when you change the embedding model.
- RAG is the wrong tool for counting and sorting. Use a tool for numbers.
- A hidden "SECRET" chunk from another venue is there to prove isolation: it must never show up.
