import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ingestSnapshot, closeDb } from './db.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const jsonPath = process.argv[2] || join(__dirname, '..', 'data', 'all-markets.json');

console.log(`Ingesting from ${jsonPath}...`);
const rows = JSON.parse(readFileSync(jsonPath, 'utf-8'));
console.log(`  ${rows.length} market rows`);

const t0 = Date.now();
const result = ingestSnapshot(rows);
const elapsed = Date.now() - t0;

console.log(`  Run #${result.runId}: ${result.inserted} changed, ${result.unchanged} unchanged in ${elapsed}ms`);
closeDb();
