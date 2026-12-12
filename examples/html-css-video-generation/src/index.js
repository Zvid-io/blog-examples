import { readFile } from 'node:fs/promises';
import { run } from './client.js';
import { buildRequest } from './project.js';

try {
  if (process.argv.length !== 3) throw new Error('Use one of the documented npm commands.');
  const mode = process.argv[2];
  const request = mode === 'resume'
    ? undefined
    : buildRequest(JSON.parse(await readFile('data/order.json', 'utf8')));
  await run({
    mode, request, apiKey: process.env.ZVID_API_KEY,
    limit: Number(process.env.MAX_RENDER_CREDITS || 6)
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
