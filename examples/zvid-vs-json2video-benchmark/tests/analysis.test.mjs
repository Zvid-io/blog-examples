import { test } from 'node:test'
import assert from 'node:assert/strict'
import { audioClicks, markerAnalysis } from '../src/media.mjs'
import { csv } from '../src/report.mjs'
import { verifyRelease } from '../src/verify.mjs'
import { collect } from '../src/runner.mjs'
import { plan } from '../src/study.mjs'

test('the distributed evidence can be verified without keys', verifyRelease)
test('detect late and missing clicks, extra visible frames and stationary steps', () => {
  const pcm = Buffer.alloc(4 * 480000)
  pcm.writeFloatLE(0.4, 4 * 48000)
  pcm.writeFloatLE(-0.5, 4 * 240048)
  const times = Array.from({ length: 250 }, (_, i) => i * 40)
  const levels = times.map((_, i) => ([25, 26, 125, 126, 127].includes(i) ? 250 : 19))
  const edge = times.map((_, i) => Math.round(1920 - (i - 75) * 19.2))
  edge[101] = edge[100]
  const analysis = markerAnalysis(times, levels, edge, audioClicks(pcm, 0))
  assert.deepEqual(
    analysis.markers.map((m) => m.audioMinusVideoMs),
    [0, 1, null],
  )
  assert.equal(analysis.markers[1].frames, 3)
  assert.equal(analysis.maxSyncErrorMs, null)
  assert.equal(analysis.staticSteps, 1)
})
test('CSV rejects formulas and omits private fields', () => {
  assert.throws(() => csv([{ provider: '=1+1' }]))
  assert.ok(!csv([{ provider: 'zvid', id: 'secret' }]).includes('secret'))
})
test('recover by GET without a second POST or a manufactured notification time', async () => {
  const calls = []
  const result = await collect({
    provider: 'json2video',
    p: plan(600).pairs[0],
    resume: 'existing',
    api: async (p, k, path, body) => {
      calls.push(body)
      return { movie: { status: 'done' } }
    },
    pull: async () => ({ bytes: 42, hash: 'same' }),
  })
  assert.deepEqual(calls, [undefined])
  assert.equal(result.notifyMs, undefined)
  assert.equal(result.deliveries, null)
  assert.equal(result.bytes, 42)
})
