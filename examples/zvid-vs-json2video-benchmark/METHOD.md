# Reproducing the four projects

Release 2026-12-29.1. Zvid is the publisher and a tested provider. Values are descriptive. With three variants, the middle observation is sensitive to queueing and cache effects. Use the range and all three values. Report a single value as one observation. A missing value is unavailable.

## Inputs and output

See [the manifest](assets.json) and [eight original files](projects/). Use identical media bytes. Target MP4 at 25 fps, 1920 by 1080 except the 1080 by 1920 ad. Request Arial by name. A renderer can substitute another font, change spacing or add a silent track. The examples use JSON2Video high quality and the Zvid default. Encoding settings may differ. Inspect original files without transcoding.

| Case | Timeline | Frame checks |
| --- | --- | --- |
| precision | Two seven-second scenes overlap for four seconds. A horizontal edge travels from right to left between seconds 3 and 7. Flashes last 80 ms. | 250 frames. Markers at 25, 125 and 225. |
| product | Three five-second cards. A portrait product shot, label, fading captions and a final price. No soundtrack requested. | 375 frames. Background changes at 125 and 250. |
| montage | 10.4 + 10.4 + 10 seconds, less two 0.4-second overlaps. A dissolve, a wipe and continuous audio. | 750 frames. Inspect 250 to 259 and 500 to 509. |
| extended | Four 15-second clips, two titles, muted footage and ambient audio. Each input incorporates three five-second shots. | 1,500 frames. Inspect every 125th frame and the fades. |

The simplified minute differs from a twelve-layer project. The footage was cut, cropped, scaled and converted to 25 fps in preparation. Assets can be cached after preflight or previous jobs. The wipe and overlap effects are rendered by each API.

## Observation protocol

1. Submit serially. The operator checked the Zvid worker and active and waiting lists before each request. A snapshot cannot reserve a queue. The other queue and connection reuse are unknown. One Windows client handled submissions and tunneled callback receipts. The network region was unverified.
2. Alternate the first provider by pair. Two early layout pilots were replaced. The live example starts directly with corrected projects, preserving the measured labels for each case. Labels change between primary requests. Keep one ad baseline, an identical replay and a price edit separate. Compare visible prices, input hashes, output hashes, wait and debit. Change is 100 × (baseline minus repeat) / baseline for a nonzero baseline. Identical bytes alone cannot prove caching.
3. Start a monotonic timer immediately before POST. Record acknowledgment after the response body. Buffer callbacks, respond 204 and verify the ID and state through the authenticated API. A random callback path does not authenticate a sender. Missing or ambiguous events have no notification time. Poll if needed, back off and never derive callback latency from polling.
4. Fetch the entire original file twice without client caching. Request connection close, reject redirects and compare hashes. These are endpoint observations from one host. Cache hit status and TLS session reuse are unknown.
5. Exclude the two layout pilots and failed input from primary summaries. Retain slow runs. Match each metric by workload and trial. If a measurement is missing for either service, omit that pair for that metric only. Count missed callbacks in delivery totals. Do not combine project lengths or the replay test into one score.

## Data dictionary

[JSON](data/results.json) includes settings, exclusions, structure, rows and summaries. [CSV](data/results.csv) contains the scalar subset. Each summary includes n, values, median, min and max. Sort numerically and average the middle two for even counts. Round only for display.

| Fields | Definition |
| --- | --- |
| name, trial, pair, kind, first | Workload, label or control, local pair, experiment and first provider |
| utc, status, reads | Client start in UTC, observed outcome and status GET count |
| inputs, hash, reusedId | SHA-256 of minified native inputs by format, original output digest and whether an ID was seen before |
| seconds, spent | Target timeline in seconds and observed credit debit |
| ackMs, notifyMs, observedMs | Elapsed milliseconds until POST response, verified success event and first terminal status |
| providerMs, waitRatio | Provider creation to finish in ms if available, and notification seconds divided by target seconds |
| deliveries | Matching success events observed by extraction. Late events require a continuously available receiver. |
| bytes, mib, averageMbps | File length, bytes / 1,048,576 and bytes × 8 / container seconds / 1,000,000 |
| firstMs, transferMs, mbps | GET to first body bytes, GET to last bytes, bytes × 0.008 / transferMs |
| repeatFirstMs, repeatMs, repeatMbps | Same measurements on the immediate second retrieval |
| pickupMs | POST to first complete download, including status discovery |
| width, height, fps, codec, pixelFormat, audio, audioRate, audioSeconds | Actual stream geometry, average frame rate, format and audio. Audio fields omitted if absent. |
| frames, frameDelta, durationMs, durationErrorMs | Decoded frames, difference from target, container duration and difference from target |
| firstFrameMs, lastFrameMs, minGapMs, maxGapMs, irregularGaps | Presentation timestamps, interval extrema and intervals more than 0.1 ms from 40 ms |
| markers, flashCount, maxSyncErrorMs, driftMs | Target, detected frame, presentation time, duration in frames, click onset and signed offset. Positive means late audio. Drift is last minus first. |
| edgeX, stepPixels, staticSteps, backwardSteps, maxPositionErrorPx | Dark pixel counts across the wipe, adjacent step stats, holds, reversals and largest absolute linear error |
| cuts, cardChanges | Local luma change near each intended cut. A separate right-margin patch detects ad card changes. Peaks alone cannot locate gradual transitions. |
| darkFrames, silentFrames | Near-black and near-silent frames including intentional fades and silent tracks |
| projects | Minified UTF-8 bytes before and after replacing each URL with ASSET, recursive object key count and maximum container depth. Root is level one. Transport envelopes and callbacks are separate. |

## Playback checks

FFprobe enumerates frame timestamps. FFmpeg decodes without adding or dropping frames. Use the mean of an 8 by 8 center patch above gray 190, and a horizontal line at y = 300 with gray below 85. Evaluate 100 steps across frames 75 to 175 against 19.2 pixels per step. Decode mono PCM at 48 kHz, search within 300 ms of each target, then correlate the known 10 ms, 1480 Hz burst with the gated signal. Reject correlation below 0.8. Zero measured offset means agreement at detector resolution.

Review text fit, artifacts, color, scaling and seams manually. Inspect titles at 2 s, the ad at 2, 7 and 12 s, and both overlap windows. Keep any watermark intact. Exclude obscured regions from judgments. A 96 by 54 luma mean under 3 flags possible gaps. A 40 ms audio window peaking below 3 in signed 16-bit PCM flags possible silence. Inspect candidates before attributing a defect. No perceptual or SSIM ranking is calculated.

## Official sources checked 29 December 2026

- [Zvid pricing and limits](https://zvid.io/pricing), [validation](https://docs.zvid.io/docs/endpoints/validate-render-job/), [status](https://docs.zvid.io/docs/endpoints/get-render-job/), [webhooks](https://docs.zvid.io/docs/automation/webhooks/).
- JSON2Video [pricing](https://json2video.com/pricing/), [plans](https://json2video.com/docs/v2/reference/credits/plans), [charges](https://json2video.com/docs/v2/reference/credits/credit-consumption), [terms](https://json2video.com/legal/terms-of-use.html) and [output rights](https://json2video.com/docs/v2/reference/content-ownership).
- JSON2Video [movie](https://json2video.com/docs/v2/reference/json-syntax/movie), [scene](https://json2video.com/docs/v2/reference/json-syntax/scene), [image sizing](https://json2video.com/docs/v2/reference/json-syntax/element/image), [callbacks](https://json2video.com/docs/v2/reference/webhooks), [caching](https://json2video.com/docs/v2/guides/advanced/caching-deep-dive) and [file retention](https://json2video.com/docs/v2/reference/file-retention).

Corrections should identify the release, pair and field. Contact https://zvid.io/contact.
