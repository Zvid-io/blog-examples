import { existsSync, readFileSync } from 'node:fs';
import { run } from './render.js';

const mode = process.argv[2];
try {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const input = mode === 'resume' ? undefined : JSON.parse(readFileSync('data/release.json', 'utf8'));
  await run(mode, { key: process.env.ZVID_API_KEY, input });
} catch (error) {
  console.error(error.message);
  if (existsSync('out/job.json')) {
    console.error('Keep out/job.json. To recheck that job, use npm run resume.');
  } else if (existsSync('out/attempt.json')) {
    console.error('No saved job ID. Check Renders at https://app.zvid.io before submitting again.');
  }
  process.exitCode = 1;
}
