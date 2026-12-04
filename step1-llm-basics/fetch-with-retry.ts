// Retry transient errors (429 rate limit, 500/503 overloaded) with exponential backoff + jitter.
// Never retry 400/401/404: those are bugs or config errors, retrying just wastes time.
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

export async function fetchWithRetry(url: string, init: RequestInit, maxAttempts = 4): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, init);
    if (!RETRYABLE.has(res.status) || attempt === maxAttempts) return res;
    const delayMs = 1000 * 2 ** (attempt - 1) + Math.random() * 500; // ~1s, 2s, 4s
    console.error(`HTTP ${res.status}, retry ${attempt}/${maxAttempts - 1} in ${Math.round(delayMs)} ms`);
    await new Promise(r => setTimeout(r, delayMs));
  }
}
