import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { durations, providers, paired, structure, readProject, digest } from './study.mjs'
import { analyze } from './media.mjs'

export const metrics = [
  'ackMs',
  'notifyMs',
  'waitRatio',
  'mib',
  'averageMbps',
  'durationErrorMs',
  'observedMs',
  'providerMs',
  'pickupMs',
  'deliveries',
  'bytes',
  'firstMs',
  'transferMs',
  'mbps',
  'repeatFirstMs',
  'repeatMs',
  'repeatMbps',
  'spent',
  'durationMs',
  'frames',
  'frameDelta',
  'irregularGaps',
  'staticSteps',
  'backwardSteps',
  'maxPositionErrorPx',
  'maxSyncErrorMs',
  'driftMs',
]
export const projects = Object.keys(durations).map((name) => ({
  name,
  seconds: durations[name],
  ...Object.fromEntries(
    providers.map((p) => [
      p,
      {
        ...structure(readProject(name, p)),
        normalizedBytes: structure(
          JSON.parse(JSON.stringify(readProject(name, p)).replace(/https:[^" ]+/g, 'ASSET')),
        ).bytes,
      },
    ]),
  ),
}))
export function summary(rows) {
  return projects.map((p) => ({
    ...p,
    measurements: Object.fromEntries(metrics.map((m) => [m, paired(rows, p.name, m)])),
  }))
}
export function measure(dir, r) {
  if (
    !providers.includes(r.provider) ||
    !Object.hasOwn(durations, r.name) ||
    r.pair !== r.name + '-' + r.trial ||
    !/^\w+-\w+$/.test(r.pair)
  )
    throw Error('Unexpected row')
  const path = join(dir, r.pair + '-' + r.provider + '.mp4')
  if (!r.hash || !existsSync(path)) return r
  if (digest(readFileSync(path)) !== r.hash) throw Error('File changed')
  return {
    ...r,
    waitRatio: r.notifyMs == null ? null : r.notifyMs / (1000 * r.seconds),
    ...analyze(path, r.name),
  }
}
export function csv(rows) {
  const fields = [
    'pair',
    'kind',
    'provider',
    'status',
    'utc',
    ...metrics,
    'width',
    'height',
    'fps',
    'codec',
    'audio',
    'hash',
  ]
  return (
    [
      fields.join(','),
      ...rows.map((r) =>
        fields
          .map((k) => {
            const v = String(r[k] ?? '')
            if (!/^[\w.:/+\-]*$/.test(v) || /^[=+@]/.test(v) || (/^-/.test(v) && !Number.isFinite(Number(v))))
              throw Error('Unsafe column')
            return v
          })
          .join(','),
      ),
    ].join('\n') + '\n'
  )
}
export function report(dir) {
  const { rows } = JSON.parse(readFileSync(join(dir, 'run.private.json')))
  const results = rows.map((r) => measure(dir, r))
  writeFileSync(
    join(dir, 'measurements.private.json'),
    JSON.stringify({ results, matched: summary(results) }, null, 2),
  )
  writeFileSync(join(dir, 'measurements.private.csv'), csv(results))
}
