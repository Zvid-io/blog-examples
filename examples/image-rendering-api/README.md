# Image rendering API

Make a 1200 × 630 product card for Mono Audio. The store, Studio One product name and $149 price are fictional. The [headphone photo](https://cdn.zvid.io/blog/image-rendering-api/2dfd81be8549/studio-headphones-1280.jpg) illustrates the layout. Compare the [PNG](https://cdn.zvid.io/blog/image-rendering-api/33acc980d3fc/product-card.png), [JPG](https://cdn.zvid.io/blog/image-rendering-api/6c862bbe54f1/product-card.jpg) and [WebP](https://cdn.zvid.io/blog/image-rendering-api/ff47986a7ec4/product-card.webp) outputs without spending credits.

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

**Rendering costs one credit per image.** This command repeats validation, records an attempt in `out/attempt.json`, submits one request, saves the receipt in `out/job.json` and polls for completion. It checks the file signature before saving `out/product-card.png`. Open the file to confirm the copy, dimensions and artwork. A signature check alone cannot verify image quality. Hosted outputs expire, so retain your own copy.

## Resume or change the design

- If polling or downloading stops, run `npm run resume`. It reads the saved ID and format, even if you changed the input. It never creates another job. Polling has a five-minute deadline with 30-second request timeouts. The server can keep rendering after the script stops waiting.
- If submission was interrupted before the ID was saved, check **Renders** at https://app.zvid.io before trying again. A missing response can still mean a job was accepted. For a failed job, inspect the reported reason and correct the input.
- For another intentional render, keep the previous files by renaming the `out` folder. Edit `data/product.json`, run `npm start` and review the estimate before using `npm run render` again.
- Choose `png`, `jpg` or `webp`. The latter two set quality to 90. Each run produces just one file, with the selected extension. The layout is opaque. See [image options](https://docs.zvid.io/docs/rendering-images/) for format rules.
- Edit `name`, `price`, `photo` and `format` in `data/product.json`. Try changing 149 to 129. The example accepts a whole-dollar price from 1 to 9999. Omit the dollar sign in JSON. The layout supplies it.
- For a different item, use a short name of up to 11 characters. Start with a letter or digit and use ASCII letters, digits, spaces, periods or hyphens. Adjust the store, product category, finish and typography in `src/card.js`. Check that wide letters still fit.
- Choose a direct public HTTPS photo within your plan's input limits. In `src/card.js`, [cropParams](https://docs.zvid.io/docs/structure/properties/crop-params/) selects a 1120 × 1120 square from the 1280 × 1918 example photo, starting at x = 80 and y = 555. For another photo, choose a square within its bounds or replace `cropParams` with `resize: 'contain'` to show the whole product.
- If the API returns 401, check the environment setting. For a rejected request, inspect `out/validation.json` and the [validation guide](https://docs.zvid.io/docs/validate-and-estimate/). Keep `.env` and `out` private.

Support is available at https://zvid.io/contact.
