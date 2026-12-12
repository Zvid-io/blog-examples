import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { run } from '../src/client.js';
import { buildRequest } from '../src/project.js';

const input = { shop: 'Field & Finch', order: '1842' };
const request = buildRequest(input);
const quote = { valid: true, creditsRequired: 6, warnings: [] };
const accepted = { jobId: 'demo-42' };
const complete = { state: 'completed', result: { url: 'https://example.org/video.mp4' } };
const video = () => new Response('demo', { headers: { 'content-type': 'video/mp4' } });

async function fixture(t, ...replies) {
  const out = await mkdtemp(join(tmpdir(), 'zvid-order-'));
  t.after(() => rm(out, { force: true, recursive: true }));
  const calls = [];
  async function fetcher(url, init) {
    calls.push({ url, ...init });
    assert.ok(replies.length, 'Unexpected network operation');
    const value = replies.shift();
    if (value instanceof Error) throw value;
    return value instanceof Response ? value : Response.json(value);
  }
  const go = mode => run({ mode, request, apiKey: 'offline', fetcher, pause: async () => {}, out, log() {} });
  return { go, calls, read: name => readFile(join(out, name), 'utf8') };
}

test('one CSS animation fills the six-second timeline and encodes text', () => {
  const { payload } = request;
  assert.deepEqual([payload.width, payload.height, payload.frameRate], [1280, 720, 30]);
  assert.equal(payload.visuals.length, 1);
  const layer = payload.visuals[0];
  assert.equal(layer.type, 'TEXT');
  assert.match(layer.html, /Field &amp; Finch/);
  assert.match(layer.html, /Order #1842/);
  assert.match(layer.html, /Packed[\s\S]*In transit[\s\S]*Delivered/);
  assert.equal(layer.customCode.animationDuration, 6);
  assert.equal(layer.exitEnd, payload.duration);
  assert.equal(payload.duration, 6);
  assert.match(layer.customCode.css, /travel 6s/);
  assert.match(layer.customCode.css, /@keyframes travel/);
  assert.match(buildRequest({ shop: 'A', order: '007' }).payload.visuals[0].html, /Order #007/);
  for (const shop of ['<b>Shop</b>', '{{name}}', ' ', 'a'.repeat(19)]) {
    assert.throws(() => buildRequest({ ...input, shop }), /shop/);
  }
  assert.throws(() => buildRequest({ ...input, order: 123 }), /order/);
});

test('build is offline, validation stops before submission', async t => {
  const f = await fixture(t, quote);
  await f.go('build');
  assert.equal(f.calls.length, 0);
  assert.deepEqual(JSON.parse(await f.read('request.json')), request);
  await f.go('validate');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://api.zvid.io/api/render/validate/api-key');
  assert.equal(f.calls[0].headers['x-api-key'], 'offline');
  assert.deepEqual(JSON.parse(f.calls[0].body), request);
});

test('an invalid quote, a warning or a high estimate prevents submission', async t => {
  const f = await fixture(t, { ...quote, valid: false }, { ...quote, warnings: ['Review'] }, { ...quote, creditsRequired: 7 });
  await assert.rejects(f.go('render'), /validation/);
  await assert.rejects(f.go('render'), /warnings/);
  await assert.rejects(f.go('render'), /MAX_RENDER_CREDITS/);
  assert.equal(f.calls.length, 3);
});

test('no retry after an ambiguous submit response', async t => {
  const f = await fixture(t, quote, new Error('timeout'), quote);
  await assert.rejects(f.go('render'), /Check Renders/);
  await assert.rejects(f.go('render'), /attempt exists/);
  await assert.rejects(f.go('resume'), /No saved job ID/);
  assert.deepEqual(JSON.parse(await f.read('attempt.json')).request, request);
  assert.equal(f.calls.filter(r => r.url.endsWith('render/api-key')).length, 1);
});

test('a polling interruption keeps the ID and resume downloads without credentials', async t => {
  const f = await fixture(t, quote, accepted, { state: 'active', progress: 100 }, new Error('network'), complete, video());
  await assert.rejects(f.go('render'), /network/);
  assert.deepEqual(JSON.parse(await f.read('job-id.json')), accepted);
  await f.go('resume');
  assert.equal(f.calls.at(-2).url, 'https://api.zvid.io/api/jobs/demo-42');
  assert.equal(f.calls.at(-1).url, complete.result.url);
  assert.equal(f.calls.at(-1).headers, undefined);
  assert.equal(f.calls.filter(r => r.method === 'POST').length, 2);
  assert.equal(await f.read('order-status.mp4'), 'demo');
});

test('a failed job stops and does not download', async t => {
  const f = await fixture(t, quote, accepted, { state: 'failed', failedReason: 'Invalid media' });
  await assert.rejects(f.go('render'), /Invalid media/);
  assert.equal(f.calls.length, 3);
});

test('queued jobs can finish with a URL string, while expired results have no video', async t => {
  const f = await fixture(t, quote, accepted, { state: 'prioritized' }, { state: 'delayed' },
    { state: 'completed', result: complete.result.url }, video(), { state: 'completed', result: null });
  await f.go('render');
  assert.equal(await f.read('order-status.mp4'), 'demo');
  await assert.rejects(f.go('resume'), /No HTTPS video URL/);
  assert.equal(f.calls.length, 7);
});
