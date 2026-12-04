// Step 1: monthly LLM cost calculator for SadaKart Merchant Copilot.
// Run: node cost-calculator.ts   (Node 22+ runs TypeScript directly)
//
// PRICES BELOW ARE EXAMPLES, not live prices. Check the provider's pricing page
// and update them before trusting the numbers.

type Model = {
  name: string;
  inputPerMillion: number;  // $ per 1M input tokens
  outputPerMillion: number; // $ per 1M output tokens
};

type Traffic = {
  merchants: number;              // venues using the Copilot
  requestsPerMerchantPerDay: number;
  avgInputTokens: number;         // system prompt + history + data per call
  avgOutputTokens: number;        // length of the answer
  cachedInputShare: number;       // 0..1, part of the input served from the prompt cache
  cacheDiscount: number;          // 0..1, e.g. 0.9 = cached tokens cost 10% of normal
};

const MODELS: Model[] = [
  { name: 'big model (example)',   inputPerMillion: 3.0, outputPerMillion: 15.0 },
  { name: 'small model (example)', inputPerMillion: 1.0, outputPerMillion: 5.0 },
];

function monthlyCost(model: Model, t: Traffic) {
  const calls = t.merchants * t.requestsPerMerchantPerDay * 30;
  const inputTokens = calls * t.avgInputTokens;
  const outputTokens = calls * t.avgOutputTokens;

  const cachedInput = inputTokens * t.cachedInputShare;
  const freshInput = inputTokens - cachedInput;
  const inputCost =
    (freshInput / 1e6) * model.inputPerMillion +
    (cachedInput / 1e6) * model.inputPerMillion * (1 - t.cacheDiscount);
  const outputCost = (outputTokens / 1e6) * model.outputPerMillion;

  return { calls, inputTokens, outputTokens, inputCost, outputCost, total: inputCost + outputCost };
}

const usd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const big = (n: number) => n.toLocaleString('en-US');

function report(label: string, t: Traffic) {
  console.log(`\n=== ${label}: ${t.merchants} merchants, ${t.requestsPerMerchantPerDay} req/day, ` +
    `${t.avgInputTokens} in / ${t.avgOutputTokens} out tokens, ${t.cachedInputShare * 100}% cached ===`);
  for (const m of MODELS) {
    const r = monthlyCost(m, t);
    console.log(
      `${m.name.padEnd(24)} calls/month ${big(r.calls).padStart(9)} | ` +
      `input ${usd(r.inputCost).padStart(10)} | output ${usd(r.outputCost).padStart(10)} | ` +
      `TOTAL ${usd(r.total).padStart(10)} | per merchant ${usd(r.total / t.merchants)}`
    );
  }
}

const base: Traffic = {
  merchants: 23,
  requestsPerMerchantPerDay: 20,
  avgInputTokens: 2000,
  avgOutputTokens: 300,
  cachedInputShare: 0,
  cacheDiscount: 0.9,
};

report('Today', base);
report('Growth', { ...base, merchants: 1000 });
report('Growth + prompt caching', { ...base, merchants: 1000, cachedInputShare: 0.7 });
