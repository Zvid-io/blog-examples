import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildRequest } from '../src/card.js';
import { run } from '../src/render.js';

const input = JSON.parse(await readFile(new URL('../data/product.json', import.meta.url), 'utf8'));
const quote = { valid: true, creditsRequired: 1, warnings: [] };
const png = Buffer.from('89504e470d0a1a0a', 'hex');
const media = 'https://cdn.example.org/product-card.png';

async function setup(t, responses) {
  const folder = await mkdtemp(join(tmpdir(), 'product-card-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, ...init });
    assert.ok(responses.length, 'Unexpected request');
    const item = responses.shift();
    if (item instanceof Error) throw item;
    return item instanceof Response ? item : Response.json(item);
  };
  const options = { input, folder, key: 'test', fetcher, log: () => {}, sleep: async () => {} };
  return { folder, calls, perform: (mode, extras) => run(mode, { ...options, ...extras }) };
}

test('fixed image dimensions, format rules and bounded input', () => {
  for (const format of ['png', 'jpg', 'webp']) {
    const { payload } = buildRequest({ ...input, format });
    assert.equal(payload.type, 'image');
    assert.equal(payload.width, 1200);
    assert.equal(payload.height, 630);
    assert.equal(payload.outputFormat, format);
    assert.equal(payload.quality, format === 'png' ? undefined : 90);
    const [copy, picture] = payload.visuals;
    assert.match(copy.html, />Studio One</);
    assert.match(copy.html, />\$149</);
    assert.equal(picture.src, input.photo);
    assert.equal(picture.type, 'IMAGE');
    assert.equal(copy.width + picture.width, 1200);
    assert.equal(picture.height, 630);
    assert.deepEqual(picture.cropParams, { x: 80, y: 555, width: 1120, height: 1120 });
  }
  assert.throws(() => buildRequest({ ...input, format: 'mp4' }));
  assert.throws(() => buildRequest({ ...input, name: '<b>x</b>' }));
  for (const price of ['$149', 0, 10000, 1.5]) assert.throws(() => buildRequest({ ...input, price }));
  for (const photo of ['photo.jpg', 'http://example.com/a.jpg', 'https://user@example.com/a.jpg']) {
    assert.throws(() => buildRequest({ ...input, photo }));
  }
});

test('changing the price updates the card without changing the photo', () => {
  const { payload } = buildRequest({ ...input, price: 129 });
  assert.match(payload.visuals[0].html, />\$129</);
  assert.doesNotMatch(payload.visuals[0].html, /\$149/);
  assert.equal(payload.visuals[1].src, input.photo);
});

test('default check only validates', async t => {
  const { calls, perform } = await setup(t, [quote]);
  await perform('validate');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.zvid.io/api/render/validate/api-key');
  assert.deepEqual(JSON.parse(calls[0].body), buildRequest(input));
});

test('stop on failed validation, warnings or a different price', async t => {
  for (const item of [{ creditsRequired: 2 }, { valid: false }, { warnings: ['layout'] }]) {
    const { calls, perform } = await setup(t, [{ ...quote, ...item }]);
    await assert.rejects(perform('render'), /one-credit/);
    assert.equal(calls.length, 1);
  }
});

test('poll beyond 100% progress and keep the key off the image request', async t => {
  const { calls, folder, perform } = await setup(t, [
    quote, { jobId: 'abc' }, { state: 'active', progress: 100 },
    { state: 'completed', result: { url: media } }, new Response(png)
  ]);
  await perform('render');
  assert.equal(calls[0].body, calls[1].body);
  assert.equal(calls[1].url, 'https://api.zvid.io/api/render/image/api-key');
  assert.equal(calls[2].url, 'https://api.zvid.io/api/jobs/abc');
  assert.equal(calls[3].headers['x-api-key'], 'test');
  assert.equal(calls[4].url, media);
  assert.equal(calls[4].headers, undefined);
  assert.deepEqual(await readFile(join(folder, 'product-card.png')), png);
});

test('resume an interrupted job from disk even after an input change', async t => {
  const { calls, perform } = await setup(t, [
    quote, { jobId: 'abc' }, { state: 'completed', result: media }, new Response(png)
  ]);
  await assert.rejects(perform('render', { deadlineMs: 0 }), /Polling timed out/);
  await perform('resume', { input: undefined });
  assert.equal(calls.length, 4);
  assert.equal(calls[2].method, 'GET');
});

test('no repeated submission after a lost response', async t => {
  const { calls, perform } = await setup(t, [quote, new Error('offline'), quote]);
  await assert.rejects(perform('render'), /offline/);
  await assert.rejects(perform('render'), /attempt exists/);
  assert.equal(calls.length, 3);
});

test('fail on render errors, missing results or invalid downloads', async t => {
  const { perform } = await setup(t, [
    quote, { jobId: 'abc' }, { state: 'failed', failedReason: 'Bad layout' },
    { state: 'completed', result: null },
    { state: 'completed', result: media }, new Response('<html>')
  ]);
  await assert.rejects(perform('render'), /Bad layout/);
  await assert.rejects(perform('resume'), /No usable/);
  await assert.rejects(perform('resume'), /signature/);
});
