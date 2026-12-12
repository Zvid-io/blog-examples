import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export async function run({
  mode, request, apiKey, limit = 6, out = 'out',
  fetcher = fetch, pause = wait, log = console.log
}) {
  const file = name => join(out, name);
  const save = (name, value, flag = 'w') =>
    writeFile(file(name), JSON.stringify(value, null, 2) + '\n', { flag });

  if (!['build', 'validate', 'render', 'resume'].includes(mode)) {
    throw new Error('Use build, validate, render or resume.');
  }
  await mkdir(out, { recursive: true });
  if (mode !== 'resume') {
    await save('request.json', request);
    if (mode === 'build') return log('Saved out/request.json locally.');
  }
  if (!apiKey?.trim()) throw new Error('Set ZVID_API_KEY in .env.');

  async function api(path, body) {
    const response = await fetcher('https://api.zvid.io/api/' + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) {
      const info = await response.json().catch(() => ({}));
      const detail = info.details?.[0];
      const reason = detail?.message || info.message || 'Request failed';
      throw new Error(`HTTP ${response.status} ${detail?.field || path}: ${reason}`);
    }
    return response.json();
  }

  let jobId;
  if (mode === 'resume') {
    const saved = await readFile(file('job-id.json'), 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      throw new Error('No saved job ID. Inspect Renders at https://app.zvid.io before resubmitting.');
    });
    jobId = JSON.parse(saved).jobId;
  } else {
    const quote = await api('render/validate/api-key', request);
    await save('validation.json', quote);
    const cost = quote.creditsRequired;
    if (!quote.valid || !Number.isFinite(cost) || cost <= 0 || quote.warnings?.length) {
      throw new Error('Check out/validation.json for validation errors, warnings or a missing estimate.');
    }
    log(`Estimated credits: ${cost}`);
    if (!Number.isFinite(limit) || limit <= 0 || cost > limit) {
      throw new Error('Check MAX_RENDER_CREDITS against the estimate. No render submitted.');
    }
    if (mode === 'validate') return log('No render submitted.');

    // Reserve this local run before the one operation that can spend credits.
    // Keep the exact attempted input even when later validation changes request.json.
    try {
      await save('attempt.json', { time: new Date().toISOString(), request }, 'wx');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      throw new Error('An attempt exists. Use npm run resume or check dashboard Renders.');
    }
    try {
      const accepted = await api('render/api-key', request);
      jobId = accepted.jobId;
      if (typeof jobId !== 'string' || !jobId) throw new Error('No job ID returned.');
      log(`Job ID: ${jobId}`);
      await save('job-id.json', { jobId }, 'wx');
    } catch (error) {
      throw new Error(`${error.message} Check Renders at https://app.zvid.io before retrying.`);
    }
  }

  if (typeof jobId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(jobId)) {
    throw new Error('Invalid job ID. Check dashboard Renders.');
  }
  for (let poll = 0; poll < 120; poll++) {
    const job = await api('jobs/' + jobId);
    log(`Render state: ${job.state}`);
    if (job.state === 'failed') throw new Error(job.failedReason || 'Render failed. Check dashboard Renders.');
    if (job.state === 'completed') {
      const url = typeof job.result === 'string' ? job.result : job.result?.url;
      if (!url || new URL(url).protocol !== 'https:') throw new Error('No HTTPS video URL returned.');
      // Never forward the API key to the download server.
      const media = await fetcher(url, { signal: AbortSignal.timeout(120_000) });
      if (!media.ok || !media.headers.get('content-type')?.startsWith('video/')) {
        throw new Error('Could not download video. Check the job in Renders.');
      }
      const bytes = new Uint8Array(await media.arrayBuffer());
      if (!bytes.length) throw new Error('The download was empty.');
      await writeFile(file('order-status.mp4.part'), bytes);
      await rename(file('order-status.mp4.part'), file('order-status.mp4'));
      return log('Saved out/order-status.mp4');
    }
    if (!['waiting', 'prioritized', 'active', 'delayed'].includes(job.state)) {
      throw new Error('Unexpected state. Check dashboard Renders.');
    }
    await pause(Math.min(3000 + poll * 500, 10000));
  }
  throw new Error('Stopped after 120 checks. Run npm run resume to continue with the same job.');
}
