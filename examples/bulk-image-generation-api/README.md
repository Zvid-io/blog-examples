# Bulk image generation API

Use one template and three product records to create three 1200 × 630 PNGs. The sample store, SKUs and prices are fictional. Each output is named after the product SKU, even if the jobs finish in reverse order.

Planned article URL upon publication: `https://zvid.io/blog/developer-tutorials/bulk-image-generation-api`

[Daily Face Cream](https://cdn.zvid.io/blog/bulk-image-generation-api/d792b14683b8/CR-101.png) · [Gentle Cleanser](https://cdn.zvid.io/blog/bulk-image-generation-api/e08d229cf8cb/CL-102.png) · [Body Lotion](https://cdn.zvid.io/blog/bulk-image-generation-api/76979d50aed7/BL-103.png)

## Run the offline checks

Use Node.js 22 or newer and npm. Open a terminal in the folder containing this README.

```sh
npm ci
npm run check
npm test
```

All ten tests should pass. These checks use local fixtures, require no credentials and consume no credits.

## Validate the catalog

1. Make a copy of `.env.example` named `.env` here. In PowerShell use `Copy-Item .env.example .env`. On macOS or Linux use `cp .env.example .env`.
2. Sign in at [API Keys](https://app.zvid.io/api-keys). Select **Create API key**, enter a name and select **Create API Key**. Copy the complete key before closing the dialog.
3. Paste the key after `ZVID_API_KEY=` in `.env`. Node loads this file through `--env-file`. An existing environment variable takes priority. Keep the key private and outside version control.
4. Run `npm start`. Expect three valid rows and an estimate of three credits. API validation consumes no credits and creates no images.

The template in `src/design.js` uses an SVG for the backdrop, brand and text. A separate image layer places each transparent PNG on the right. The last word of the product name uses italic type. The three source photo URLs are included in `data/products.json`.

## Render once

**Rendering costs one credit per accepted image.** Check your balance and your plan's batch size before submitting the three sample rows.

```sh
npm run render
```

The command validates again and stops on warnings or a changed estimate. It records the rows in `output/attempt.json`, then sends one paid request. The receipt in `output/receipt.json` links each accepted job ID to its original row index. Keep both files private. The script checks each PNG's header, dimensions and end marker before saving it.

| File | Product | Price | Size |
| --- | --- | --- | --- |
| `CR-101.png` | Daily Face Cream | $24 | 50 ml |
| `CL-102.png` | Gentle Cleanser | $18 | 150 ml |
| `BL-103.png` | Body Lotion | $28 | 250 ml |

Open each file in `output` and compare the price, photo and SKU with the corresponding row. Download the files promptly because the links expire.

## Change the products

Use a fresh copy for a new paid batch. Supply one to three records in `data/products.json`. The example limits the input to suit this layout.

- `sku` must be unique and contain two uppercase letters, a hyphen and three digits.
- `name` takes two or three words using English letters. Use single spaces. The final word goes on its own line. Keep the first line within ten characters and the second within nine. Check wide letters visually.
- `price` takes a dollar sign and a whole number from 1 to 999. Use `size` values like `50 ml`, from 1 to 999 ml.
- `color` uses a six-digit hex value with a leading `#`.
- `photo` must be an accessible HTTPS URL ending in `.png`, without credentials, a query or a fragment. Use a square photo with a transparent background and consistent padding. This example supplies public URLs for all three products.

## Recover without repeating the batch

- After a timeout or an interrupted download with a saved receipt, run `npm run resume`. This checks existing jobs, reads the original SKU order and skips PNGs that pass the file checks. Move any damaged PNG aside before resuming.
- If only `attempt.json` exists, the server may have accepted the request. Open **Bulk renders** in [the dashboard](https://app.zvid.io) and check **Lune Botanics catalog** before considering another paid submission.
- For a rejected row, inspect `errors[].item` in the receipt. Index 1 means the second input row. Correct only confirmed rejected or failed rows and use a fresh copy of the example with those rows alone. Each new successful output costs one credit.
- For HTTP 401, check the complete key and any existing process variable. For a validation error, compare the identified SKU with the sample. Single-row validation cannot check account balance or plan limits on batch size.

[Bulk rendering guide](https://docs.zvid.io/docs/automation/bulk-rendering/) · [Validation](https://docs.zvid.io/docs/validate-and-estimate/) · [https://zvid.io/contact](https://zvid.io/contact)
