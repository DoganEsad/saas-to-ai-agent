# From SaaS to AI agent: 8 warm-up steps

A hands-on path for turning an ordinary SaaS app into an **AI agent** and an **MCP server**, built on a realistic example: **SadaKart**, a digital loyalty-card CRM for everyday venues such as cafés, restaurants, bakeries, salons and shops (wallet passes, stamps, customer groups, push campaigns).

Each step adds one layer, in plain TypeScript, with no agent framework:

| Step | Folder | What it adds |
|---|---|---|
| 1 | [`step1-llm-basics`](step1-llm-basics) | Raw API calls, streaming, tokens per language, retries, cost model |
| 2 | [`step2-structured-output`](step2-structured-output) | Typed JSON answers with schema validation, a repair retry and an injection-safe prompt |
| 3 | [`step3-tool-use-agent`](step3-tool-use-agent) | A hand-written agent loop with tools over the app's data, for three providers |
| 4 | [`step4-rag`](step4-rag) | Help-center search: keyword vs vector vs hybrid, with tenant isolation and a retrieval eval |
| 5 | [`step5-safe-actions`](step5-safe-actions) | The agent can *prepare* campaigns, and guards in code decide what may actually happen |
| 6 | [`step6-mcp-server`](step6-mcp-server) | The same tools as an MCP server for Claude Desktop, Cursor and other clients |
| 7 | [`step7-remote-mcp`](step7-remote-mcp) | Remote MCP over HTTP, with tokens, a different tool list per role, rate limits and audit |
| 8 | [`step8-evals-and-cost`](step8-evals-and-cost) | An agent eval, a blind model comparison, prompt caching and cost per merchant |

All data is **fake**. The demo tenants happen to be two cafés, with about 40 customers and a few weeks of visits, but nothing is café-specific: swap the names and it works for any venue. That makes it safe to use free API tiers.

## The ideas that matter most

- **The tenant comes from the session, never from the model.** Tools receive `ctx.companyId` from code, so the model can't ask for another venue's data.
- **Tool descriptions are prompts.** Most quality gains came from better tools, such as returning `quotaRemainingAfterSend` instead of making the model subtract. A bigger model wasn't needed.
- **Risk tiers:** read freely, write drafts safely, and let only a human send. The agent has no "send" tool at all.
- **Guards live in code, not in the prompt.** The quota, the frequency cap, the no-links rule and the approval role are all checked on the server.
- **Measure before you change.** An eval with code checks catches regressions. A blind judge catches answers that are "technically right but useless".

## Results from the step 8 eval

These come from 11 to 12 realistic owner questions, including traps: another venue's data, "send it now", an unknown group name in Polish, and a frequency-capped audience.

| Model | Score | Cost per question |
|---|---|---|
| Claude Haiku 5.5 (after the tool fixes) | 11–12 / 12 | ~$0.0005 |
| Claude Sonnet 5.5 | 10 / 11 | ~$0.009 |
| Gemini 3.6 Flash (free tier) | 7 / 11 | free, but rate-limited |
| gpt-oss-120b on Groq (free tier) | 8 / 11 | free, but rate-limited |

These numbers come from one dataset on one day. Run the eval yourself before trusting them.

## Setup

Requirements: Node 22+.

```bash
npm install
cp .env.example .env      # paste your own keys; never commit .env
cd step3-tool-use-agent
node --experimental-strip-types --no-warnings --env-file=../.env ask.ts
```

Every step has its own README with the commands. Run scripts from inside the step's folder.

Free keys: [Groq](https://console.groq.com) and [Google AI Studio](https://aistudio.google.com). Claude needs an [Anthropic API key](https://console.anthropic.com).

## Layout

```
step3-tool-use-agent/   fake-db.ts, tools.ts, agent.ts, providers.ts   <- the core every later step reuses
step5-safe-actions/     campaigns.ts (guards), tools.ts (agent-facing tools)
step6/7                 expose step 3 + step 5 tools over MCP (stdio / HTTP)
step8-evals-and-cost/   eval-agent.ts runs the step 3 agent against fixed cases
```
