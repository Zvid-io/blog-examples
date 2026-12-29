import { performance } from 'node:perf_hooks'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFileSync } from 'node:fs'
import { digest, readProject, durations } from './study.mjs'
const root = { zvid: 'https://api.zvid.io/api', json2video: 'https://api.json2video.com/v2' }
export function receiver(origin, port, onEvent = () => {}) {
  if (new URL(origin).protocol !== 'https:' || new URL(origin).origin !== origin)
    throw Error('Expected HTTPS origin')
  const path = '/events/' + randomBytes(24).toString('hex')
  const events = []
  const server = createServer(async (req, res) => {
    if (req.url !== path || req.method !== 'POST') {
      res.writeHead(404).end()
      return
    }
    try {
      let input = ''
      for await (const buf of req) {
        input += buf
        if (input.length > 65536) throw Error('payload')
      }
      const time = performance.now(),
        body = JSON.parse(input)
      const id = body.jobId ?? body.project
      if (typeof id !== 'string' || id.length > 150) throw Error('invalid event')
      const event = {
        id,
        time,
        utc: new Date().toISOString(),
        success: body.event === 'render.completed' || body.success === true,
      }
      events.push(event)
      res.writeHead(204).end()
      onEvent(event)
    } catch {
      if (!res.headersSent) res.writeHead(400).end()
    }
  })
  server.listen(port, '127.0.0.1')
  return { events, url: origin + path, server }
}
export async function request(provider, key, route, payload) {
  if (!key) throw Error('No key')
  const r = await fetch(root[provider] + route, {
    method: payload ? 'POST' : 'GET',
    body: payload ? JSON.stringify(payload) : undefined,
    headers: { 'x-api-key': key, 'content-type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!r.ok)
    throw Error(
      'http_' + r.status + (r.headers.get('retry-after') ? '_wait_' + r.headers.get('retry-after') : ''),
    )
  return r.json()
}
export async function balance(provider, key) {
  const b =
    provider === 'zvid'
      ? (await request(provider, key, '/credits/balance')).balance
      : (await request(provider, key, '/movies?format=simple&limit=1')).remaining_quota?.time
  if (!Number.isFinite(b)) throw Error('Unknown remaining balance')
  return b
}
export function payloadFor(p, provider, hook) {
  const project = readProject(p.name, provider, p.trial)
  if (provider === 'zvid') return { payload: project, ...(hook ? { webhookUrl: hook } : {}) }
  if (hook) project.exports = [{ destinations: [{ type: 'webhook', endpoint: hook }] }]
  return project
}
export async function download(url, save) {
  const host = new URL(url)
  if (
    host.protocol !== 'https:' ||
    !/(^|\.)(zvid\.io|json2video\.com|s3\.amazonaws\.com)$/.test(host.hostname)
  )
    throw Error('Unexpected media URL')
  const start = performance.now()
  const r = await fetch(url, {
    redirect: 'error',
    headers: { 'accept-encoding': 'identity', connection: 'close' },
    signal: AbortSignal.timeout(150000),
  })
  if (!r.ok) throw Error('download_' + r.status)
  let first,
    bytes = 0
  const parts = []
  for await (const chunk of r.body) {
    first ??= performance.now()
    bytes += chunk.length
    if (bytes > 350000000) throw Error('File too large')
    parts.push(chunk)
  }
  const end = performance.now()
  const buffer = Buffer.concat(parts)
  if (buffer.toString('ascii', 4, 8) !== 'ftyp') throw Error('Not MP4')
  if (save) writeFileSync(save, buffer, { flag: 'wx' })
  return {
    bytes,
    hash: digest(buffer),
    firstMs: first - start,
    totalMs: end - start,
    mbps: (bytes * 0.008) / (end - start),
    end,
  }
}
export async function collect({
  p,
  provider,
  key,
  hook,
  save,
  onChange = () => {},
  resume,
  api = request,
  wait = delay,
  clock = () => performance.now(),
  pull = download,
  known = [],
}) {
  if (!Object.hasOwn(root, provider) || !Object.hasOwn(durations, p.name) || p.seconds !== durations[p.name])
    throw Error('Invalid workload')
  const z = provider === 'zvid',
    payload = payloadFor(p, provider, hook?.url)
  const row = {
    ...p,
    provider,
    utc: new Date().toISOString(),
    status: 'submitting',
    requestHash: digest(JSON.stringify(payload)),
  }
  onChange(row)
  const start = clock()
  try {
    if (resume) {
      row.id = resume
      row.recovered = true
    } else {
      const submitted = await api(provider, key, z ? '/render/api-key' : '/movies', payload)
      row.ackMs = clock() - start
      row.id = z ? submitted.jobId : submitted.project
      if (!row.id || typeof row.id !== 'string') throw Error('Unconfirmed submission')
      row.reserved = submitted.creditsReserved
    }
    row.status = 'pending'
    row.reusedId = known.includes(row.id)
    onChange(row)
    let attempts = 0,
      lastRead = -Infinity,
      nextRead = resume ? 0 : start + (hook ? 15000 : 5000)
    const matches = () => hook?.events.filter((e) => e.id === row.id && e.time >= start) ?? []
    while (clock() - start < 1200000) {
      const now = clock()
      if ((now < nextRead && !matches().length) || now - lastRead < 5100) {
        await wait(120)
        continue
      }
      lastRead = now
      const s = await api(
        provider,
        key,
        z
          ? '/jobs/' + encodeURIComponent(row.id)
          : '/movies?format=simple&project=' + encodeURIComponent(row.id),
      )
      const job = z ? s : s.movie
      const state = job?.state || job?.status
      row.reads = ++attempts
      nextRead = clock() + Math.min(60000, 15000 * 2 ** (attempts - 1))
      if (['failed', 'error'].includes(state)) {
        row.status = 'failed'
        break
      }
      if (!['done', 'completed'].includes(state)) continue
      const ready = clock()
      row.status = 'completed'
      if (!resume) row.observedMs = ready - start
      const epoch = (t) => (typeof t === 'number' ? t : Date.parse(t))
      const elapsed = epoch(z ? job.ts?.finished : job.ended_at) - epoch(z ? job.ts?.created : job.created_at)
      if (Number.isFinite(elapsed) && elapsed >= 0 && !row.reusedId) row.providerMs = elapsed
      const url = z ? (typeof job.result === 'string' ? job.result : job.result?.url) : job.url
      onChange(row)
      try {
        const first = await pull(url, save)
        row.bytes = first.bytes
        row.hash = first.hash
        row.firstMs = first.firstMs
        row.transferMs = first.totalMs
        row.mbps = first.mbps
        if (!resume) row.pickupMs = first.end - start
        onChange(row)
        const repeat = await pull(url)
        if (first.hash !== repeat.hash) throw Error('Changed file')
        row.repeatFirstMs = repeat.firstMs
        row.repeatMs = repeat.totalMs
        row.repeatMbps = repeat.mbps
      } catch (err) {
        row.fileError = err.message.startsWith('download_') ? err.message : 'file_unverified'
      }
      break
    }
    if (row.status === 'pending') row.status = 'unknown'
    row.deliveries = hook ? matches().length : null
    const event = matches().find((e) => e.success)
    if (event && row.status === 'completed' && !row.reusedId && !resume) row.notifyMs = event.time - start
  } catch (err) {
    row.status = 'unknown'
    row.error = /^http_\d+/.test(err.message) ? err.message : 'check_before_retry'
  }
  onChange(row)
  return row
}
