# Step 8: Evals, model choice and cost

How to decide which model and settings to ship, and what it costs per merchant.

| File | Role |
|---|---|
| `eval-agent.ts` | 12 realistic owner questions, each with code checks (right numbers, right tools, nothing sent, no links, right language…). Resets the data before every case and saves `results/<time>_<model>.json` |
| `blind-export.ts` | Hides model names behind letters for a **blind** judge (a human or an LLM) |
| `pricing.ts` | Price table and cost with and without prompt caching |
| `cost-per-merchant.ts` | Monthly cost per venue from the real token counts of the last run |

```bash
AGENT_PROVIDER=anthropic CLAUDE_MODEL=claude-haiku-5-5 CLAUDE_EFFORT=low \
  node --experimental-strip-types --no-warnings --env-file=../.env eval-agent.ts
node --experimental-strip-types --no-warnings blind-export.ts
node --experimental-strip-types --no-warnings cost-per-merchant.ts 10
```

**What the runs showed**
- Code checks catch regressions. A blind judge catches "technically right but useless" answers. You need both, and the checks need testing too (a regex can be wrong).
- Fixing **tools** beat upgrading the model. Two examples: a missing `list_groups` made every model fail a Polish request, and comparing a 4-day week with a 7-day week made the model report a false "-34%".
- **Prompt caching** (one breakpoint after tools + system prompt) served about 80–85% of input tokens from cache.
- **Effort:** on Haiku, low/medium/high scored 11/11/12 out of 12 at almost the same price. High mainly added judgement on reach and quota.
- **Routing:** decide in code, not in the prompt. Route by UI entry point (chat vs "create campaign"), and raise effort once the agent starts calling campaign tools. Keep the bigger model for deep analysis or escalation.
- **Budgets:** set a $ cap per merchant per month, with a warning at 80%, a cheaper model at 100%, and a hard stop after that.
