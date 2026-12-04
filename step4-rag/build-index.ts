// Part 1 of RAG: INDEX once. Chunk the documents, embed every chunk, save to disk.
// (In production: a Mongo collection with Atlas Vector Search, or Postgres + pgvector. Same idea.)
// Run: node --experimental-strip-types --env-file=../.env build-index.ts
import { writeFileSync } from 'node:fs';
import { loadAllChunks } from './knowledge.ts';
import { embed } from './embeddings.ts';

const chunks = loadAllChunks();
console.log(`${chunks.length} chunks (${chunks.filter(c => c.source === 'help').length} help, ${chunks.filter(c => c.source === 'campaign').length} campaigns)`);
const started = Date.now();
const vectors = await embed(chunks.map(c => c.text), 'RETRIEVAL_DOCUMENT');
writeFileSync(new URL('./index.json', import.meta.url), JSON.stringify(chunks.map((c, i) => ({ ...c, vector: vectors[i] }))));
console.log(`Embedded in ${Date.now() - started} ms, ${vectors[0].length} numbers per chunk. Saved step4-rag/index.json`);
console.log('Example: the first 5 numbers of', chunks[0].id, '=', vectors[0].slice(0, 5).map(x => x.toFixed(4)).join(', '), '...');
