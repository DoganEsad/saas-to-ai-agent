// Part 2 of RAG: SEARCH. Three ways, so we can compare them:
//   vector  = by meaning (embeddings)        -> good for "how do I get people back?" ~ "win-back"
//   keyword = by exact words (BM25)          -> good for "3MB", "80%", "Fast Lookup", codes, names
//   hybrid  = both, merged (reciprocal rank fusion) -> usually the best of both
import { readFileSync, existsSync } from 'node:fs';
import type { Chunk } from './knowledge.ts';
import { embed, cosine } from './embeddings.ts';

type IndexedChunk = Chunk & { vector: number[] };
export type Hit = { chunk: Chunk; score: number };
export type SearchMode = 'vector' | 'keyword' | 'hybrid';

const INDEX_FILE = new URL('./index.json', import.meta.url);
let index: IndexedChunk[] | null = null;
function loadIndex(): IndexedChunk[] {
  if (!index) {
    if (!existsSync(INDEX_FILE)) throw new Error('No index yet. Run build-index.ts first.');
    index = JSON.parse(readFileSync(INDEX_FILE, 'utf8'));
  }
  return index!;
}

// 🔐 PERMISSIONS FIRST. Shared help docs + only THIS café's own campaigns.
// The filter runs BEFORE any scoring, so another café's text never even becomes a candidate.
const visibleTo = (companyId: string) => (c: Chunk) => c.companyId === null || c.companyId === companyId;

// ---------------------------------------------------------------- keyword search (BM25, simplified)
const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'is', 'it', 'for', 'on', 'my', 'i', 'do', 'how', 'can', 'what', 'with', 'you', 'your', 'are', 'be', 'when', 'if']);
const tokenize = (t: string) => t.toLocaleLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(w => w.length > 1 && !STOP.has(w));

function keywordSearch(query: string, docs: Chunk[]): Hit[] {
  const q = tokenize(query);
  const docTokens = docs.map(d => tokenize(d.title + ' ' + d.text));
  const avgLen = docTokens.reduce((s, t) => s + t.length, 0) / docTokens.length;
  const df = (w: string) => docTokens.filter(t => t.includes(w)).length;
  return docs.map((chunk, i) => {
    const tokens = docTokens[i];
    let score = 0;
    for (const w of q) {
      const tf = tokens.filter(t => t === w).length;
      if (!tf) continue;
      const idf = Math.log(1 + (docs.length - df(w) + 0.5) / (df(w) + 0.5)); // rare words count more
      score += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * tokens.length / avgLen));
    }
    return { chunk, score };
  }).filter(h => h.score > 0).sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- vector search
async function vectorSearch(query: string, docs: IndexedChunk[]): Promise<Hit[]> {
  const [qv] = await embed([query], 'RETRIEVAL_QUERY');
  return docs.map(chunk => ({ chunk, score: cosine(qv, chunk.vector) })).sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------- hybrid: reciprocal rank fusion
// Each list votes by RANK (1st, 2nd, ...), not by score, because the two scores are on different scales.
function fuse(lists: Hit[][], k = 60): Hit[] {
  const scores = new Map<string, { chunk: Chunk; score: number }>();
  for (const list of lists) list.forEach((h, rank) => {
    const prev = scores.get(h.chunk.id) ?? { chunk: h.chunk, score: 0 };
    scores.set(h.chunk.id, { chunk: h.chunk, score: prev.score + 1 / (k + rank + 1) });
  });
  return [...scores.values()].sort((a, b) => b.score - a.score);
}

export async function search(query: string, companyId: string, opts: { mode?: SearchMode; topK?: number; source?: Chunk['source'] } = {}): Promise<Hit[]> {
  const mode = opts.mode ?? 'hybrid';
  const docs = loadIndex()
    .filter(visibleTo(companyId))                              // 1. permissions
    .filter(c => !opts.source || c.source === opts.source);    // 2. optional source filter
  let hits: Hit[];
  if (mode === 'keyword') hits = keywordSearch(query, docs);
  else if (mode === 'vector') hits = await vectorSearch(query, docs);
  else hits = fuse([await vectorSearch(query, docs), keywordSearch(query, docs)]);
  // strip the vectors before returning: nobody downstream needs 768 numbers per hit
  return hits.slice(0, opts.topK ?? 5).map(h => ({ score: h.score, chunk: { ...h.chunk, vector: undefined } as Chunk }));
}
