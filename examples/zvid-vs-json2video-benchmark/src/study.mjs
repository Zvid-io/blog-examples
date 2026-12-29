import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
export const durations = { precision: 10, product: 15, montage: 30, extended: 60 }
export const providers = ['zvid', 'json2video']
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
export function plan(balance, fraction = 0.2) {
  if (!Number.isSafeInteger(balance) || balance < 0 || !(fraction >= 0.15 && fraction <= 0.2))
    throw Error('Invalid budget')
  const queue = []
  function pair(name, trial, kind = 'primary') {
    const seconds = durations[name]
    queue.push({ name, trial, kind, seconds, pair: name + '-' + trial, first: providers[queue.length % 2] })
  }
  // Replace two pilot labels for the short cases and preserve the original pair order.
  for (const name of Object.keys(durations)) pair(name, ['precision', 'product'].includes(name) ? 2 : 1)
  for (const kind of ['baseline', 'repeat', 'edit']) pair('product', kind, kind)
  for (const trial of [2, 3])
    for (const name of ['precision', 'product', 'montage'])
      pair(name, name === 'montage' ? trial : trial === 2 ? 3 : 5)
  for (const trial of [2, 3]) pair('extended', trial)
  let cost = 0
  const pairs = []
  for (const p of queue) {
    if (cost + p.seconds > balance - Math.ceil(balance * 0.15)) break
    cost += p.seconds
    pairs.push(p)
  }
  if (pairs.length < 7)
    return {
      pairs: [],
      cost: 0,
      reserve: Math.ceil(balance * fraction),
      reason: 'Insufficient credits for complete coverage',
    }
  return { pairs, cost, reserve: Math.min(Math.ceil(balance * fraction), balance - cost) }
}
export function readProject(name, provider, trial = 1) {
  if (!Object.hasOwn(durations, name) || !providers.includes(provider)) throw Error('Unknown input')
  const data = readFileSync(
    new URL('../projects/' + name + '.' + provider + '.json', import.meta.url),
    'utf8',
  )
  const token = { 1: '01', 2: '02', 3: '03', 5: '05', baseline: '04', repeat: '04', edit: '04' }[trial]
  if (!token) throw Error('Unknown trial')
  const input = data.replace(' /   01"', ' /   ' + token + '"')
  return JSON.parse(trial === 'edit' ? input.replace('"$149"', '"$129"') : input)
}
export function structure(project) {
  let keys = 0,
    depth = 0
  function visit(node, level) {
    if (!node || typeof node !== 'object') return
    if (!Array.isArray(node)) keys += Object.keys(node).length
    depth = Math.max(depth, level)
    Object.values(node).forEach((v) => visit(v, level + 1))
  }
  visit(project, 1)
  return { bytes: Buffer.byteLength(JSON.stringify(project)), keys, depth }
}
export function stats(values) {
  if (!values.length) return null
  if (!values.every(Number.isFinite)) throw Error('Non-numeric measurement')
  const ordered = values.slice().sort((a, b) => a - b),
    n = ordered.length
  return {
    n,
    values,
    median: (ordered[Math.floor((n - 1) / 2)] + ordered[Math.floor(n / 2)]) / 2,
    min: ordered[0],
    max: ordered.at(-1),
  }
}
export function paired(rows, name, metric) {
  const eligible = rows.filter(
    (r) =>
      r.name === name &&
      r.kind === 'primary' &&
      r.status === 'completed' &&
      !r.exclude?.includes(metric) &&
      Number.isFinite(r[metric]),
  )
  const index = new Map()
  for (const row of eligible) {
    const pair = index.get(row.pair) ?? {}
    if (pair[row.provider]) throw Error('Duplicate observation')
    pair[row.provider] = row[metric]
    index.set(row.pair, pair)
  }
  const pairs = [...index.keys()].filter((id) => providers.every((p) => Number.isFinite(index.get(id)[p])))
  return {
    pairs,
    ...Object.fromEntries(providers.map((p) => [p, stats(pairs.map((id) => index.get(id)[p]))])),
  }
}
export async function verifyInputs() {
  const assets = JSON.parse(readFileSync(new URL('../assets.json', import.meta.url)))
  for (const item of assets) {
    const r = await fetch(item.url, { redirect: 'error', signal: AbortSignal.timeout(120000) })
    if (!r.ok || digest(Buffer.from(await r.arrayBuffer())) !== item.sha256)
      throw Error('Asset mismatch for ' + item.file)
  }
  return assets.length
}
