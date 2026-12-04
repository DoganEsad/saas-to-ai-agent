# Step 3: Tool use, a hand-written agent loop

The owner asks in plain language ("How was last week?"). The model picks tools, **our code runs them**, and the model answers from real results.

| File | Role |
|---|---|
| `fake-db.ts` | Two demo venues (both cafés), customers, groups and visits. The date is fixed (2026-11-26) so results are reproducible |
| `tools.ts` | 8 read tools: visit stats, compare periods, lapsed customers, groups, retention… |
| `agent.ts` | The loop: call the model → run the requested tools → feed the results back → repeat, with a step limit |
| `providers.ts` | One interface for Groq, Gemini (OpenAI-compatible) and Claude (Anthropic SDK, with prompt caching) |
| `ask.ts` | Demo questions in EN/TR/PL, plus a `--broken` mode to see error recovery |

```bash
node --experimental-strip-types --no-warnings --env-file=../.env ask.ts
AGENT_PROVIDER=anthropic node --experimental-strip-types --no-warnings --env-file=../.env ask.ts
```

**Design rules**
- `companyId` is never a tool argument. It comes from `ctx`, which is set from the session.
- Use named periods (`last_week`) instead of free dates. Results carry the real dates and say when a period is incomplete.
- Calculate differences in code (`compare_periods`), and tell the model to report them, not recalculate them.
- Errors become *results* with a hint ("Valid group names: …"), so the model can fix its next call.
- Add a discovery tool (`list_groups`) so the model never has to guess names.
