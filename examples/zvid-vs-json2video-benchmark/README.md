# Zvid vs JSON2Video benchmark

Compare four pairs of original JSON projects, verify the published Zvid measurements offline or run your own private evaluation. Zvid publishes this kit. The dataset covers Zvid runtimes and the structure of both request formats. No JSON2Video render, derivative media or comparative runtime ranking is included.

Companion article path upon publication: [Zvid vs JSON2Video rendering benchmark](https://zvid.io/blog/engineering/zvid-vs-json2video-rendering-benchmark). [Compare the two APIs](https://zvid.io/vs/json2video). [Shortlist alternatives](https://zvid.io/alternatives/json2video).

## Verify without an account

Use Node.js 22 or later. In the directory containing package.json run:

```sh
npm ci
npm run check
npm test
node src/cli.mjs estimate --balance=600
```

These commands make no rendering requests. The check verifies release file hashes (LF line endings), recomputes project hashes and counts, rebuilds the CSV and checks all medians and ranges. Expect 15 observations and eight project descriptions. The last command prints the schedule and maximum debit for each service. To verify the actual eight CDN inputs over the network, run `node src/cli.mjs verify --assets`. No API key is needed.

See [the field dictionary and method](METHOD.md), [reviewed data](data/results.json), [CSV](data/results.csv), [checksums](data/checksums.json) and [input manifest](assets.json). The code license does not grant rights to external media, rendered output, trademarks or third-party services. Use the linked media for these tests. Supply your own appropriately licensed inputs for new uses.

## Optional live evaluation

Rendering spends credits. Check current provider terms, usage rights, account limits, existing callbacks and downstream automations first. Use isolated accounts or projects you control. A rerun cannot see a provider's private queue. On a shared production worker verify availability separately before each submission. Never run this from unattended CI.

1. Set `ZVID_API_KEY` and `JSON2VIDEO_API_KEY` in the process environment through your secret manager. No .env file is loaded. Use [Zvid keys](https://app.zvid.io/api-keys) and your own JSON2Video account.
2. For webhook timings point an HTTPS origin you control at 127.0.0.1 port 34781. Set `CALLBACK_ORIGIN` to that origin with no path or trailing slash. Only expose that receiver. The runner generates a random path, checks a probe and verifies job status separately. Leave it unset for polling only. Webhook fields will then be unavailable.
3. Use an empty, previously nonexistent output directory. Budget up to 390 credits on **each** service for the full schedule. The minimum complete schedule needs 160 credits per side plus a JSON2Video reserve. Starting with 600 the default plan protects 120 and leaves at least 210. The published experiment also had two excluded pilots.
4. Run the command below. Read the proposed pairs. Type `run` for each request you intend to submit. Any other answer stops the session. A budget is a client guard, not an account spending limit. Changed pricing, pending jobs and outside usage can affect debits.

```sh
node src/cli.mjs live --execute --max=390 --out=my-runs
node src/cli.mjs analyze --out=my-runs
```

The second command needs FFmpeg and ffprobe on PATH. It checks original hashes, decodes the saved MP4s, then creates local measurements.private.json and measurements.private.csv. Keep the whole directory private. No raw response or key belongs in a public report. The optional receiver stays open for ten minutes after the final run. An interruption shortens that window.

### Recovery

The ledger is saved before the POST and updated when the ID arrives. A changed balance, unknown result, failed download or failed job halts the schedule. Inspect run.private.json. To check the last known ID without posting a new job run `node src/cli.mjs reconcile --out=my-runs`. This repeats status and retrieval checks, never the submission. Do not count recovered discovery times. When the ID is missing, reconcile against the provider dashboard and credit history first. A new output folder starts a new schedule, including previously completed cases. Never restart blindly.

If a CDN digest changes, stop and check the input version. If no event arrives check your HTTPS forwarding, firewall and subscription settings. A polled completion does not supply notification timing. If you receive a rate-limit error, observe the provider's retry guidance before checking again.

Support: https://zvid.io/contact
