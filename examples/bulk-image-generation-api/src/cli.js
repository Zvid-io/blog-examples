import { readFile } from 'node:fs/promises';
import { apiClient, run } from './batch.js';

const mode = process.argv[2];
try {
  const api = apiClient(process.env.ZVID_API_KEY);
  const rows = mode === 'resume'
    ? undefined
    : JSON.parse(await readFile('data/products.json', 'utf8'));
  await run({ mode, rows, api });
} catch (error) {
  console.error(error.message);
  if (mode !== 'validate') {
    console.error('Check your dashboard before submitting anything again. With a receipt, use npm run resume.');
  }
  process.exitCode = 1;
}
