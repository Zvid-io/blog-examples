import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildBatch } from './design.js';

export const validatePath = '/api/render/validate/api-key';
export const renderPath = '/api/render/image/bulk/api-key';

export function apiClient(key, request = fetch) {
  if (!key?.trim()) throw Error('Set ZVID_API_KEY in .env first.');
  return async (path, body) => {
    const response = await request('https://api.zvid.io' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    });
    const data = await response.json();
    if (!response.ok) {
      throw Error(`HTTP ${response.status}: ${data.message || data.error || 'Request failed'}`);
    }
    return data;
  };
}

export async function download(url) {
  if (new URL(url).protocol !== 'https:') throw Error('Expected an HTTPS download.');
  // This request never receives the API key.
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw Error(`Download returned HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function checkPng(bytes) {
  if (bytes.length < 32 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      bytes.readUInt32BE(16) !== 1200 || bytes.readUInt32BE(20) !== 630 ||
      bytes.toString('ascii', bytes.length - 8, bytes.length - 4) !== 'IEND') {
    throw Error('Expected a complete 1200 x 630 PNG.');
  }
}

async function preflight(batch, api, log) {
  for (const { name, variables } of batch.items) {
    try {
      const result = await api(validatePath, { payload: batch.payload, variables });
      const p = result.payload;
      if (result.warnings?.length) throw Error(JSON.stringify(result.warnings));
      if (!result.valid || result.creditsRequired !== 1 || p?.type !== 'image' ||
          p.outputFormat !== 'png' || p.width !== 1200 || p.height !== 630) {
        throw Error('Expected one credit for a 1200 x 630 PNG. Review the design and quote.');
      }
      log(`${name}: valid, 1 credit`);
    } catch (error) {
      throw Error(`${name}: ${error.message}`);
    }
  }
  log(`Estimated credits: ${batch.items.length}. Validation spends 0.`);
}

async function savePng(file, url, getImage) {
  try {
    checkPng(await readFile(file));
    return;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!url) throw Error('No output URL. Check expiry in the dashboard.');
  const bytes = await getImage(url);
  checkPng(bytes);
  await writeFile(file + '.part', bytes);
  await rename(file + '.part', file);
}

export async function run({
  mode, rows, api, out = 'output', getImage = download, pause = sleep,
  maxPolls = 60, log = console.log
}) {
  if (!['validate', 'render', 'resume'].includes(mode)) throw Error('Unknown command.');
  const attempt = join(out, 'attempt.json');
  const receipt = join(out, 'receipt.json');
  let submission;
  let items;
  if (mode === 'resume') {
    // Keep the original row order even if the user has edited products.json.
    items = buildBatch(JSON.parse(await readFile(attempt, 'utf8'))).items;
    submission = JSON.parse(await readFile(receipt, 'utf8'));
  } else {
    const batch = buildBatch(rows);
    await preflight(batch, api, log);
    if (mode === 'validate') return;
    items = batch.items;
    await mkdir(out, { recursive: true });
    // Exclusive creation prevents a second paid request after a lost response.
    try {
      await writeFile(attempt, JSON.stringify(rows, null, 2), { flag: 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') throw Error('Existing attempt. Check the dashboard or use npm run resume.');
      throw error;
    }
    submission = await api(renderPath, batch);
    log(`Batch: ${submission.bulkId}`);
    await writeFile(receipt, JSON.stringify(submission, null, 2), { flag: 'wx' });
  }

  const { bulkId, jobs, errors = [], failedToQueue = 0 } = submission;
  if (!bulkId || !jobs?.length) throw Error('Missing batch or jobs. Check your dashboard.');
  const problems = errors.map(({ item, error }) => `${items[item]?.name}: rejected, ${error}`);
  if (failedToQueue) problems.push(`${failedToQueue} could not queue. Check your dashboard.`);
  const pending = new Map(jobs.map(({ jobId, index }) => [jobId, items[index].name]));
  for (let poll = 0; poll < maxPolls && pending.size; poll++) {
    if (poll) await pause(5000);
    const status = await api('/api/render/bulk/' + encodeURIComponent(bulkId));
    for (const job of status.jobs) {
      const name = pending.get(job.id);
      if (!name) continue;
      if (job.status === 'completed') {
        const file = join(out, name + '.png');
        try {
          await savePng(file, job.outputUrl, getImage);
          log(`Ready: ${file}`);
        } catch (error) {
          problems.push(`${name}: download problem, ${error.message}`);
        }
      } else if (job.status === 'failed') {
        problems.push(`${name}: failed, ${job.errorMessage || 'check your dashboard'}`);
      } else continue;
      pending.delete(job.id);
    }
  }
  if (pending.size) problems.push('Still waiting. Run npm run resume to continue.');
  if (problems.length) throw Error(problems.join('\n'));
  log('All cards saved.');
}
