import { writeFileSync, mkdirSync, renameSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { plan, verifyInputs, providers, readProject } from './study.mjs'
import { balance, collect, receiver } from './runner.mjs'
import { verifyRelease } from './verify.mjs'
import { projects, report } from './report.mjs'
import { setTimeout as delay } from 'node:timers/promises'
import { createInterface } from 'node:readline/promises'

const [, , command = 'verify', ...args] = process.argv
const option = (k) => args.find((x) => x.startsWith('--' + k + '='))?.slice(k.length + 3)
const dir = option('out')
const keys = { zvid: process.env.ZVID_API_KEY, json2video: process.env.JSON2VIDEO_API_KEY }
const db = () => join(dir, 'run.private.json')
function save(run) {
  writeFileSync(db() + '.tmp', JSON.stringify(run, null, 2), { mode: 0o600 })
  renameSync(db() + '.tmp', db())
}
async function live() {
  const max = Number(option('max'))
  if (
    !args.includes('--execute') ||
    !dir ||
    !Number.isSafeInteger(max) ||
    max < 160 ||
    !providers.every((p) => keys[p])
  )
    throw Error('Require both keys, --execute, --max and a new --out directory')
  const opening = {}
  for (const p of providers) opening[p] = await balance(p, keys[p])
  const limit = plan(opening.json2video)
  const pairs = []
  let cost = 0
  for (const p of limit.pairs) {
    if (cost + p.seconds > Math.min(opening.zvid, max)) break
    pairs.push(p)
    cost += p.seconds
  }
  if (pairs.length < 7) throw Error('Insufficient credits or cap for coverage')
  console.log('Maximum debit per provider', cost, 'JSON2Video reserve', limit.reserve)
  await verifyInputs()
  mkdirSync(dir, { mode: 0o700 })
  const run = { opening, pairs, rows: [] }
  save(run)
  console.table(pairs.map(({ pair, first, seconds }) => ({ pair, first, creditsEach: seconds })))
  const ui = createInterface({ input: process.stdin, output: process.stdout })
  const origin = process.env.CALLBACK_ORIGIN
  const hook = origin ? receiver(origin, 34781) : null
  try {
    if (hook) {
      const response = await fetch(hook.url, {
        method: 'POST',
        body: JSON.stringify({ project: 'probe', success: true }),
        headers: { 'content-type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      })
      if (response.status !== 204 || hook.events[0]?.id !== 'probe') throw Error('Unverified callback route')
    }
    for (const p of pairs) {
      for (const provider of [p.first, providers.find((x) => x !== p.first)]) {
        const key = keys[provider],
          before = await balance(provider, key)
        const debited = opening[provider] - before
        if (
          debited !== run.rows.filter((r) => r.provider === provider).reduce((a, r) => a + r.spent, 0) ||
          before < p.seconds + (provider === 'json2video' ? limit.reserve : 0) ||
          debited + p.seconds > max
        )
          throw Error('Budget changed. Reconcile first.')
        if (
          (await ui.question(
            'Submit ' + p.pair + ' to ' + provider + ' for up to ' + p.seconds + ' credits? Type run: ',
          )) !== 'run'
        )
          throw Error('Stopped before submission')
        const i = run.rows.length
        const row = await collect({
          p,
          provider,
          key,
          hook,
          save: join(dir, p.pair + '-' + provider + '.mp4'),
          known: run.rows.filter((r) => r.provider === provider).map((r) => r.id),
          onChange: (r) => {
            run.rows[i] = { ...r, before }
            save(run)
          },
        })
        const after = await balance(provider, key)
        Object.assign(run.rows[i], { after, spent: before - after })
        save(run)
        console.log(p.pair, provider, row.status, 'balance', after)
        if (row.status !== 'completed' || row.fileError || before - after > p.seconds || before < after)
          throw Error('Paused. Inspect the private run ledger before any further submissions.')
      }
    }
    if (hook) {
      console.log('Observing late callbacks for ten minutes')
      await delay(600000)
      for (const r of run.rows) r.eventsByClose = hook.events.filter((e) => e.id === r.id).length
      save(run)
    }
  } finally {
    ui.close()
    hook?.server.close()
  }
}
async function main() {
  if (command === 'verify') {
    verifyRelease()
    console.table(
      projects.flatMap(({ name, ...p }) => providers.map((provider) => ({ name, provider, ...p[provider] }))),
    )
    for (const p of plan(600).pairs) for (const provider of providers) readProject(p.name, provider, p.trial)
    if (args.includes('--assets')) console.log('Verified files', await verifyInputs())
  } else if (command === 'estimate') console.log(plan(Number(option('balance') ?? 600)))
  else if (command === 'live') await live()
  else if (command === 'analyze' && dir) report(dir)
  else if (command === 'reconcile' && dir) {
    const row = JSON.parse(readFileSync(db())).rows.at(-1)
    if (!row?.id) throw Error('No confirmed ID. Check provider history manually. Do not resubmit.')
    const key = keys[row.provider]
    const result = await collect({ p: row, provider: row.provider, key, resume: row.id })
    console.log('Latest known request', row.pair, result.status, 'balance', await balance(row.provider, key))
  } else throw Error('See README for the supported commands')
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
