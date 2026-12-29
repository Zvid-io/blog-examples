import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paired, plan, stats, readProject, structure, durations, providers } from '../src/study.mjs'
import { collect, payloadFor } from '../src/runner.mjs'
test('reserve, workload coverage and paired ordering', () => {
  for (let b = 0; b <= 600; b++) {
    const s = plan(b)
    assert.ok(s.cost + s.reserve <= b && s.reserve >= Math.ceil(b * 0.15))
    if (b < 189) assert.equal(s.pairs.length, 0)
    else {
      assert.deepEqual(
        s.pairs.slice(0, 4).map((p) => p.seconds),
        [10, 15, 30, 60],
      )
      assert.equal(
        s.pairs.slice(4, 7).reduce((a, p) => a + p.seconds, 0),
        45,
      )
      if (s.pairs.filter((p) => p.name === 'extended').length > 1)
        assert.equal(s.pairs.filter((p) => p.name === 'montage').length, 3)
    }
  }
  assert.deepEqual(
    [189, 253, 318, 389, 459, 600].map((b) => plan(b).cost),
    [160, 215, 270, 330, 390, 390],
  )
})
test('verify intended timelines, unique primary labels and exact replay', () => {
  for (const provider of providers) {
    for (const [name, seconds] of Object.entries(durations)) {
      const p = readProject(name, provider)
      const duration = p.scenes.reduce(
        (a, s) => a + s.duration - (s.transitionDuration || s.transition?.duration || 0),
        0,
      )
      assert.equal(Math.round(duration * 25), seconds * 25)
      assert.equal(p.frameRate ?? p.fps, 25)
      assert.ok(structure(p).keys > 0)
      assert.notDeepEqual(p, readProject(name, provider, 2))
    }
    const [baseline, replay, edit] = plan(600)
      .pairs.slice(4, 7)
      .map((p) => JSON.stringify(payloadFor(p, provider)))
    assert.equal(baseline, replay)
    assert.equal(replay.replace('$149', '$129'), edit)
  }
})
test('use only matched valid pairs', () => {
  const rows = [
    ...providers.map((provider, i) => ({
      provider,
      name: 'test',
      pair: 'a',
      kind: 'primary',
      status: 'completed',
      size: i + 10,
    })),
    { provider: 'zvid', name: 'test', pair: 'b', kind: 'primary', status: 'completed', size: 20 },
  ]
  assert.deepEqual(paired(rows, 'test', 'size').zvid, stats([10]))
  assert.equal(stats([9, 2, 3]).median, 3)
  assert.equal(stats([3, 1]).median, 2)
  assert.equal(stats([]), null)
})
test('an uncertain submission is never retried', async () => {
  let n = 0
  const row = await collect({
    p: plan(600).pairs[0],
    provider: 'zvid',
    api: async () => {
      n++
      throw Error('lost')
    },
  })
  assert.equal(n, 1)
  assert.equal(row.status, 'unknown')
})
test('early callback and duplicate, failed download and repeated identity', async () => {
  for (const id of ['new', 'used']) {
    let now = 0
    const events = []
    const row = await collect({
      p: plan(600).pairs[0],
      provider: 'json2video',
      hook: { events },
      clock: () => now,
      known: ['used'],
      api: async (_, __, ___, body) => {
        if (body) {
          events.push({ id, time: 5, success: true }, { id, time: 7, success: true })
          now = 10
          return { project: id }
        }
        return { movie: { status: 'done' } }
      },
      pull: async () => {
        throw Error('missing')
      },
    })
    assert.equal(row.deliveries, 2)
    assert.equal(row.notifyMs, id === 'used' ? undefined : 5)
    assert.equal(row.status, 'completed')
    assert.ok(row.fileError)
  }
})
