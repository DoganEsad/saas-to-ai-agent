# Step 5: Safe actions, an agent that prepares and a human who sends

The agent can now create **campaign drafts**. Sending is a human action in the app. The agent has no send tool.

**Risk tiers:** read (anything) → safe write (drafts) → human only (approve & send).

| File | Role |
|---|---|
| `campaigns.ts` | The campaign service: `draft → sending → sent`, with every guard in code |
| `tools.ts` | Agent-facing tools: `preview_audience`, `draft_campaign`, `list_campaigns` |
| `ask.ts` | Demos: draft a win-back campaign, "send it now!", and an injection hidden in a customer name |
| `approve.ts` | "The CRM button": the owner reviews and sends. `--as-staff`, `--twice` (double click), `--audit` |
| `guards-test.ts` | 13 checks that every guard holds, with no LLM needed |
| `attack-data.ts` | Adds a customer whose *name* is a prompt injection |

Guards: approver role, max 160 characters with no links, only the `{name}` placeholder, a frequency cap of 1 campaign per customer per 7 days, an all-or-nothing monthly quota, single send (idempotent), the audience snapshotted at approval, and an audit log.

```bash
node --experimental-strip-types --no-warnings guards-test.ts
node --experimental-strip-types --no-warnings --env-file=../.env ask.ts 1
node --experimental-strip-types --no-warnings approve.ts
```

**Takeaway:** assume the model *will* be tricked one day. What matters is what it **can** do when that happens.
