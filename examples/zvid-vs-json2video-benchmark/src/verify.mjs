import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { projects, metrics, csv } from './report.mjs'
import { stats, readProject, digest, providers } from './study.mjs'

export function aggregate(rows) {
  return Object.fromEntries(
    projects.map(({ name }) => {
      const records = rows.filter((r) => r.kind === 'primary' && r.status === 'completed' && r.name === name)
      return [
        name,
        Object.fromEntries(
          metrics.map((metric) => [metric, stats(records.map((r) => r[metric]).filter(Number.isFinite))]),
        ),
      ]
    }),
  )
}
export function verifyRelease() {
  const file = (name) => readFileSync(new URL('../data/' + name, import.meta.url), 'utf8')
  const manifest = JSON.parse(file('checksums.json'))
  for (const name of ['results.json', 'results.csv'])
    assert.equal(digest(file(name).replaceAll('\r\n', '\n')), manifest[name])
  const release = JSON.parse(file('results.json'))
  assert.deepEqual(projects, release.projects)
  const rows = release.rows
  assert.equal(rows.length, 15)
  assert.equal(new Set(rows.map((r) => r.pair)).size, rows.length)
  assert.deepEqual(aggregate(rows), release.summary)
  assert.equal(csv(rows), file('results.csv').replaceAll('\r\n', '\n'))
  for (const r of rows) {
    assert.equal(r.provider, 'zvid')
    assert.equal(r.frames, 25 * r.seconds)
    assert.equal(r.spent, r.seconds)
    assert.equal(r.name + '-' + r.trial, r.pair)
    for (const p of providers)
      assert.equal(digest(JSON.stringify(readProject(r.name, p, r.trial))), r.inputs[p])
  }
  for (const { name } of projects) assert.equal(release.summary[name].notifyMs.n, 3)
  console.log('Verified', release.version, 'observations, input hashes, CSV, medians and ranges')
}
