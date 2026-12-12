import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { buildRequest } from './card.js';

const formats = {
  png: bytes => bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
  jpg: bytes => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
  webp: bytes => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
};

export async function run(mode, { key, folder = 'out', input, fetcher = fetch,
  sleep = wait, log = console.log, deadlineMs = 300_000 }) {
  if (!['validate', 'render', 'resume'].includes(mode)) throw new Error('Unknown action.');
  if (!key?.trim()) throw new Error('Add ZVID_API_KEY to .env before running.');
  await mkdir(folder, { recursive: true });
  const file = name => join(folder, name);
  const record = (name, value, flag = 'w') =>
    writeFile(file(name), JSON.stringify(value, null, 2) + '\n', { flag });

  async function api(path, payload) {
    const response = await fetcher('https://api.zvid.io/api' + path, {
      method: payload ? 'POST' : 'GET',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(30_000), redirect: 'error'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (path === '/render/validate/api-key') await record('validation.json', data);
      throw new Error(`HTTP ${response.status} at ${path}. ${data.message || 'Check access and request.'}`);
    }
    return data;
  }

  let ticket;
  if (mode === 'resume') {
    ticket = JSON.parse(await readFile(file('job.json'), 'utf8'));
  } else {
    const request = buildRequest(input);
    await record('request.json', request);
    const quote = await api('/render/validate/api-key', request);
    await record('validation.json', quote);
    if (quote.valid !== true || quote.creditsRequired !== 1 || quote.warnings?.length) {
      throw new Error('Expected a valid one-credit request without warnings. Check out/validation.json.');
    }
    log('Valid. Estimated cost: 1 credit.');
    if (mode === 'validate') {
      log('No render submitted.');
      return;
    }

    // An interrupted submission could have been accepted. Stop before any second charge.
    try {
      await record('attempt.json', request, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      throw new Error('An attempt exists. Resume that job or check Renders before renaming out.');
    }
    const { jobId } = await api('/render/image/api-key', request);
    if (!jobId) throw new Error('No job ID returned. Check Renders before trying again.');
    log(`Job: ${jobId}`);
    ticket = { jobId, format: request.payload.outputFormat };
    await record('job.json', ticket, 'wx');
  }

  const { jobId, format } = ticket;
  if (!jobId || !Object.hasOwn(formats, format)) throw new Error('Check out/job.json.');
  const deadline = Date.now() + deadlineMs;
  let previous;
  while (Date.now() < deadline) {
    const job = await api('/jobs/' + encodeURIComponent(jobId));
    if (previous !== job.state) log(`State: ${job.state}`);
    previous = job.state;
    if (job.state === 'failed') throw new Error(job.failedReason || 'Render failed. Check Renders.');
    if (job.state !== 'completed') {
      await sleep(2500);
      continue;
    }

    const url = typeof job.result === 'string' ? job.result : job.result?.url;
    if (job.outputExpiredAt || Date.parse(job.outputExpiresAt) <= Date.now() ||
        !url || new URL(url).protocol !== 'https:') {
      throw new Error('No usable HTTPS output. Check job status and retention.');
    }
    // Never forward the API key to the media host.
    const image = await fetcher(url, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
    if (!image.ok) throw new Error(`Image download returned HTTP ${image.status}.`);
    const bytes = Buffer.from(await image.arrayBuffer());
    if (!formats[format](bytes)) throw new Error(`Download lacks the expected ${format} signature.`);
    const target = file('product-card.' + format);
    await writeFile(target + '.part', bytes);
    await rename(target + '.part', target);
    log(`Saved ${folder}/product-card.${format}`);
    return;
  }
  throw new Error('Polling timed out. Run npm run resume to check the same job.');
}
