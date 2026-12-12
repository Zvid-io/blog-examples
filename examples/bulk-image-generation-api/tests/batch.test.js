import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { apiClient, renderPath, run, validatePath } from '../src/batch.js';
import { buildBatch, payload } from '../src/design.js';

const rows = JSON.parse(await readFile(new URL('../data/products.json', import.meta.url)));
const valid = { valid: true, payload, warnings: [], creditsRequired: 1 };
const receipt = {
  bulkId: 'demo',
  jobs: rows.map(({ sku }, index) => ({ index, jobId: sku + '-job' }))
};
const jobs = receipt.jobs.map(({ jobId }) => ({
  id: jobId, status: 'completed', outputUrl: 'https://example.com/' + jobId
})).reverse();

async function fixture(t, overrides = {}) {
  const out = await mkdtemp(join(tmpdir(), 'zvid-example-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  const calls = [];
  return {
    mode: 'render', out, rows, calls, log() {}, maxPolls: 1,
    async getImage(url) {
      // Synthetic PNG header and trailer for the file checks. No network calls.
      const header = Buffer.from('89504e470d0a1a0a0000000d49484452000004b000000276', 'hex');
      return Buffer.concat([header, Buffer.from(url), Buffer.from('IENDxxxx')]);
    },
    async api(path, body) {
      calls.push({ path, body });
      if (path === validatePath) return overrides.validation ?? valid;
      if (path === renderPath) {
        if (overrides.disconnect) throw Error('Lost response');
        return overrides.receipt ?? receipt;
      }
      assert.equal(path, '/api/render/bulk/demo');
      assert.equal(body, undefined);
      return { jobs: overrides.jobs ?? jobs };
    }
  };
}

test('one shared PNG design with row-specific products and a hard sample limit', () => {
  const batch = buildBatch(rows);
  assert.equal(batch.payload.type, 'image');
  assert.match(batch.payload.visuals[0].svg, /{{firstLine}}/);
  assert.equal(batch.payload.visuals[1].src, '{{photo}}');
  assert.equal(batch.items[1].variables.firstLine, 'Gentle');
  assert.equal(batch.items[1].variables.lastLine, 'Cleanser');
  assert.equal(batch.items[1].variables.photo, rows[1].photo);
  assert.equal(batch.items[1].variables.price, '$18');
  assert.equal(batch.items[1].name, 'CL-102');
  assert.throws(() => buildBatch([...rows, rows[0]]), /three/);
  assert.throws(() => buildBatch([rows[0], rows[0]]), /unique/);
  assert.throws(() => buildBatch([{ ...rows[0], name: '<svg>' }]), /Review/);
  assert.throws(() => buildBatch([{ ...rows[0], sku: '../x' }]), /unique/);
});

test('rejects unsafe or malformed product fields before submitting', () => {
  for (const patch of [
    { photo: 'http://example.com/cream.png' }, { photo: 'file:///picture.png' },
    { photo: 'https://example.com/private.png?token=123' }, { color: 'brown' },
    { name: 'Oversized Cream Collection' }, { price: '18' }, { size: '100' }
  ]) {
    assert.throws(() => buildBatch([{ ...rows[0], ...patch }]), /CR-101/);
  }
});

test('validation checks each row and makes no submission', async t => {
  const cfg = await fixture(t);
  await run({ ...cfg, mode: 'validate' });
  assert.deepEqual(cfg.calls.map(c => c.path), rows.map(() => validatePath));
  assert.equal(cfg.calls[1].body.variables.sku, 'CL-102');
  assert.deepEqual(await readdir(cfg.out), []);
});

test('warnings or an unexpected quote prevent a paid request', async t => {
  for (const change of [{ creditsRequired: 2 }, { warnings: ['Check layout'] }, { valid: false }]) {
    const cfg = await fixture(t, { validation: { ...valid, ...change } });
    await assert.rejects(run(cfg), /CR-101:/);
    assert.equal(cfg.calls.length, 1);
  }
});

test('out-of-order results map to original names and a duplicate submit stops', async t => {
  const cfg = await fixture(t);
  await run(cfg);
  for (const row of rows) {
    assert.ok((await readFile(join(cfg.out, row.sku + '.png'))).includes(row.sku + '-job'));
  }
  await assert.rejects(run(cfg), /Existing attempt/);
  assert.equal(cfg.calls.filter(c => c.path === renderPath).length, 1);
});

test('rejected rows and failed jobs leave successful files intact', async t => {
  const cfg = await fixture(t, {
    receipt: { ...receipt, jobs: [receipt.jobs[0], receipt.jobs[2]], errors: [{ item: 1, error: 'price' }] },
    jobs: [jobs[0], { id: 'CR-101-job', status: 'failed' }]
  });
  await assert.rejects(run(cfg), /CL-102: rejected, price\nCR-101: failed/);
  assert.deepEqual((await readdir(cfg.out)).sort(), ['BL-103.png', 'attempt.json', 'receipt.json']);
});

test('resume uses the saved order and downloads only missing files', async t => {
  const cfg = await fixture(t, { jobs: [jobs[2]] });
  await assert.rejects(run(cfg), /Still waiting/);
  const downloads = [];
  await run({ ...cfg, rows: [], mode: 'resume',
    api: async (path, body) => {
      assert.equal(path, '/api/render/bulk/demo');
      assert.equal(body, undefined);
      return { jobs };
    },
    getImage: url => { downloads.push(url); return cfg.getImage(url); }
  });
  assert.deepEqual(downloads, [jobs[0].outputUrl, jobs[1].outputUrl]);
});

test('a lost response leaves an attempt file that blocks resubmission', async t => {
  const cfg = await fixture(t, { disconnect: true });
  await assert.rejects(run(cfg), /Lost response/);
  await assert.rejects(run(cfg), /Existing attempt/);
  assert.deepEqual(await readdir(cfg.out), ['attempt.json']);
  assert.equal(cfg.calls.filter(c => c.path === renderPath).length, 1);
});

test('invalid downloads do not create final files', async t => {
  const cfg = await fixture(t);
  await assert.rejects(run({ ...cfg, getImage: async () => Buffer.from('oops') }), /PNG/);
  assert.deepEqual(await readdir(cfg.out), ['attempt.json', 'receipt.json']);
});

test('requests use the API key header and refuse redirects', async () => {
  const api = apiClient('test', async (url, init) => {
    assert.equal(url, 'https://api.zvid.io' + renderPath);
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['x-api-key'], 'test');
    assert.equal(init.redirect, 'error');
    return Response.json(receipt, { status: 202 });
  });
  assert.deepEqual(await api(renderPath, buildBatch(rows)), receipt);
});
