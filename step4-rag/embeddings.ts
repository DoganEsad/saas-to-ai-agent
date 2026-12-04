// Embeddings: text -> vector (a list of numbers). Similar MEANING -> vectors that point in a similar direction.
// We use Gemini's embedding model: it is multilingual (a Turkish question can find an English help page)
// and works with your existing GEMINI_API_KEY. Embedding calls are cheap and much less overloaded than chat models.
import { fetchWithRetry } from '../step1-llm-basics/fetch-with-retry.ts';

const MODEL = process.env.EMBEDDING_MODEL ?? 'gemini-embedding-001';
export const DIMENSIONS = 768; // smaller vectors = less storage, faster search, tiny quality loss

// Documents and questions are embedded slightly differently (taskType), which improves search quality.
type TaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

export async function embed(texts: string[], taskType: TaskType): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 100) {            // the API takes up to 100 texts per request
    const batch = texts.slice(i, i + 100);
    const res = await fetchWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:batchEmbedContents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
      body: JSON.stringify({
        requests: batch.map(text => ({
          model: `models/${MODEL}`, content: { parts: [{ text }] }, taskType, outputDimensionality: DIMENSIONS,
        })),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data: any = await res.json();
    if (!res.ok) throw new Error(`Embedding ${res.status}: ${data.error?.message}`);
    out.push(...data.embeddings.map((e: any) => normalize(e.values)));
  }
  return out;
}

// Scale each vector to length 1. Then cosine similarity is just a dot product.
function normalize(v: number[]): number[] {
  const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map(x => x / len);
}

// Cosine similarity: 1 = same direction (same meaning), 0 = unrelated.
export const cosine = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
