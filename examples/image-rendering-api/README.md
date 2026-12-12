# Render a release card from JSON

Build one 1200 × 630 announcement for Northstar, a fictional map app. The default input says “Offline maps are here.” and “RELEASE 4.2”. Compare [PNG](https://cdn.zvid.io/blog/image-rendering-api/4f8450a88d67/northstar.png), [JPG](https://cdn.zvid.io/blog/image-rendering-api/4809bb8314a3/northstar.jpg) and [WebP](https://cdn.zvid.io/blog/image-rendering-api/58ed7de9f3f2/northstar.webp) outputs without spending credits.

Related [Zvid tutorial](https://zvid.io/blog/developer-tutorials/image-rendering-api) (available when published). The instructions below work independently.

## Set up

Use Node.js 22 or 24 and npm in this folder. The example uses built-in Node.js modules. On Windows, substitute `npm.cmd` if PowerShell blocks the npm script.

```sh
npm ci
npm run check
npm test
```

The tests use simulated responses. They require no account, network connection or credits.

Copy `.env.example` to `.env` in the same folder. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS and Linux. Create a key at https://app.zvid.io/api-keys and paste it after `ZVID_API_KEY=`. Keep it private. A key already set in your terminal environment takes precedence.

## Validate the request

```sh
npm start
```

This sends a validation request to https://api.zvid.io and consumes no credits. Check `out/request.json` for the complete request and `out/validation.json` for the response. The script requires a valid result, no warnings and an estimate of exactly one credit.

## Render and download one image

```sh
npm run render
```

**Rendering costs one credit per image.** This command repeats validation, records an attempt in `out/attempt.json`, submits one request, saves the receipt in `out/job.json` and polls for completion. It checks the file signature before saving `out/northstar.png`. Open the file to confirm the copy, dimensions and artwork. A signature check alone cannot verify image quality. Hosted outputs expire, so retain your own copy.

## Resume or change the design

- If polling or downloading stops, run `npm run resume`. It reads the saved ID and format, even if you changed the input. It never creates another job. Polling has a five-minute deadline with 30-second request timeouts. The server can keep rendering after the script stops waiting.
- If submission was interrupted before the ID was saved, check **Renders** at https://app.zvid.io before trying again. A missing response can still mean a job was accepted. For a failed job, inspect the reported reason and correct the input.
- For another intentional render, keep the previous files by renaming the `out` folder. Edit `data/release.json`, run `npm start` and review the estimate before using `npm run render` again.
- Choose `png`, `jpg` or `webp`. The latter two set quality to 90. Each run produces just one file, with the selected extension. The layout is opaque. See [image options](https://docs.zvid.io/docs/rendering-images/) for format rules.
- Use a version like `4.3` and two short lines, each starting with a letter or digit. The card accepts up to 12 ASCII letters, digits, spaces or the punctuation `. ! ? -` per line. These are sample layout rules. Wide words can still wrap, so check your output. Adjust the layout in `src/card.js` for longer or multilingual content before relaxing its checks.
- If the API returns 401, check the environment setting. For a rejected request, inspect `out/validation.json` and the [validation guide](https://docs.zvid.io/docs/validate-and-estimate/). Keep `.env` and `out` private.

Support is available at https://zvid.io/contact.
