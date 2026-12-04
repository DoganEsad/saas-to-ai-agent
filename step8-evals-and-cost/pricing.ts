// Step 8: what would this cost on CLAUDE in production?
// Prices in USD per 1 million tokens (Anthropic first-party API, checked 2026-12). Prices change: check
// https://www.anthropic.com/pricing before you use these numbers for a business decision.
export const CLAUDE = {
  'claude-haiku-5-5':  { input: 0.10, output: 0.50, cacheRead: 0.01 }, // input price is for prompts up to 100K tokens
  'claude-sonnet-5-5': { input: 2.00, output: 10.00, cacheRead: 0.10 },
  'claude-opus-5-5':   { input: 4.00, output: 20.00, cacheRead: 0.20 },
} as const;
export type ClaudeModel = keyof typeof CLAUDE;
const CACHE_WRITE = 1.25; // writing to the 5-minute cache costs 1.25x the normal input price

// One agent step = one model call: how many tokens went in and out.
export type Step = { promptTokens: number; completionTokens: number };

// Cost of ONE question (all its steps) WITHOUT caching: every step pays full price for its whole input.
export function costPlain(steps: Step[], model: ClaudeModel): number {
  const p = CLAUDE[model];
  return steps.reduce((sum, s) => sum + s.promptTokens * p.input + s.completionTokens * p.output, 0) / 1e6;
}

// WITH prompt caching. In a tool loop each step's input = the previous step's input + a little more
// (the model's tool call + the tool result). So almost all of it was ALREADY sent a second ago:
//   step 1: system prompt + tool definitions are read from cache (warm if another question came < 5 min ago),
//           only the new question is written
//   step n: everything from step n-1 is read from cache, only the new part is written
export function costCached(steps: Step[], model: ClaudeModel, staticPrefix: number): number {
  const p = CLAUDE[model];
  let total = 0, prev = 0;
  steps.forEach((s, i) => {
    const read = Math.min(i === 0 ? staticPrefix : prev, s.promptTokens);
    const written = s.promptTokens - read;
    total += read * p.cacheRead + written * p.input * CACHE_WRITE + s.completionTokens * p.output;
    prev = s.promptTokens;
  });
  return total / 1e6;
}

export const usd = (x: number) => (x < 0.01 ? `$${x.toFixed(5)}` : `$${x.toFixed(4)}`);

// REAL Claude cost from the API's own usage numbers (input = uncached part; cache read/write reported separately).
export function costActual(steps: (Step & { cacheRead?: number; cacheWrite?: number })[], model: ClaudeModel): number {
  const p = CLAUDE[model];
  return steps.reduce((sum, s) => {
    const read = s.cacheRead ?? 0, write = s.cacheWrite ?? 0, fresh = s.promptTokens - read - write;
    return sum + fresh * p.input + write * p.input * CACHE_WRITE + read * p.cacheRead + s.completionTokens * p.output;
  }, 0) / 1e6;
}
