# Generate three event cards with the bulk image generation API

Use one SVG and a short schedule to create three 1200 × 630 PNGs. Each card keeps the event ID as its filename, even when jobs finish out of order.

[Read the tutorial](https://zvid.io/blog/developer-tutorials/bulk-image-generation-api) · [Type Play](https://cdn.zvid.io/blog/bulk-image-generation-api/b236f2c16943/type.png) · [Ink Flow](https://cdn.zvid.io/blog/bulk-image-generation-api/0aa9ac5bb394/ink.png) · [Cut Paper](https://cdn.zvid.io/blog/bulk-image-generation-api/a043d7f88192/paper.png)

## Run the offline checks

Use Node.js 22 or newer and npm. Open a terminal in the folder containing this README.

```sh
npm ci
npm run check
npm test
```

These checks use local fixtures. They require no credentials and spend no credits.

## Validate the schedule

1. Make a copy of `.env.example` named `.env` here. In PowerShell use `Copy-Item .env.example .env`. On macOS or Linux use `cp .env.example .env`.
2. Sign in at [API Keys](https://app.zvid.io/api-keys). Select **Create API key**, enter a name and select **Create API Key**. Copy the complete key before closing the dialog.
3. In `.env`, paste the key after `ZVID_API_KEY=`. The scripts load this file through Node's `--env-file`. An existing process variable takes priority. Keep the key private and outside version control.
4. Run `npm start`. It validates each row against the API. Expect three valid rows and an estimate of three credits. This step spends zero credits and creates no images.

Edit `data/events.json` to change the schedule. Each object needs a unique lowercase ID, a short title of up to nine letters, digits or spaces, a date like `06 MAR`, a six-digit hex color and an integer angle from 0 to 360. Keep the first title character alphanumeric. Check the dates and text widths yourself. The date check only verifies the format. The design and the one-to-three-row limit live in `src/design.js`. The API may also apply a lower plan limit.

## Render once

**Rendering costs one credit per accepted image.** The supplied batch needs three credits. Verify your balance, the dates and your plan's batch size before continuing.

```sh
npm run render
```

This command validates again. It stops on warnings or a changed quote, saves `output/attempt.json`, then sends one paid bulk request. The receipt in `output/receipt.json` links each accepted job ID to the original row index. Keep both files private. The script polls the batch and checks each PNG's header, dimensions and end marker before saving. Open `output/type.png`, `output/ink.png` and `output/paper.png` to check the titles, dates and spacing.

## Recover without repeating the batch

- For a timeout or interrupted download with a saved receipt, run `npm run resume`. This reads the original rows and polls the existing batch. It skips saved PNGs that pass the file checks. Move any damaged PNG aside before resuming. Download promptly because output URLs expire.
- If only `attempt.json` exists, the server may already have accepted your request. Check **Bulk renders** in [the dashboard](https://app.zvid.io) for **Open Press March** and inspect the jobs before considering another paid request.
- If one row was rejected, check `errors[].item` in the receipt. Index 1 refers to the second row. Correct only confirmed rejected or failed rows and use a fresh copy of the example with those rows alone. Each new successful output spends a credit.
- For HTTP 401, check the complete key and any existing process variable. For a validation error, inspect the event ID in the message and compare the fields with the original schedule. A successful single-row validation cannot check your account's batch size or available balance.

[Bulk rendering guide](https://docs.zvid.io/docs/automation/bulk-rendering/) · [Validation](https://docs.zvid.io/docs/validate-and-estimate/) · [https://zvid.io/contact](https://zvid.io/contact)
