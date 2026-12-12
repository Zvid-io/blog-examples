# Turn an HTML and CSS animation into an MP4 with Node.js

Build a six-second delivery update for the fictional shop Field & Finch. A CSS parcel moves from **Packed** to **In transit** to **Delivered** on a 1280 × 720 card. Every video shows all three stages. This is a motion graphic without live order tracking.

[Watch the MP4](https://cdn.zvid.io/blog/html-css-video-generation/dd1ea8c4542f/order-status.mp4) · [View the poster](https://cdn.zvid.io/blog/html-css-video-generation/8d8f3aadcaa2/order-status.png)

Companion article URL upon publication is https://zvid.io/blog/developer-tutorials/html-css-video-generation.

## Build the request offline

Install Node.js 22.9 or later with npm. Open a terminal in the folder with this README and package.json.

```sh
npm ci
npm run check
npm test
npm run build
```

These commands use no API key or render credits. Open `out/request.json` to inspect the exact request. In `payload.visuals[0]` look for the HTML for order 1842 and the CSS in `customCode.css`. The project duration, layer end and `customCode.animationDuration` are all six seconds.

## Change the order

Edit `data/order.json` and run `npm run build` again.

```json
{
  "shop": "Maple & Oak",
  "order": "0027"
}
```

Keep the order number in quotes to preserve leading zeroes. The example accepts one to six digits. The shop name accepts 1 to 18 characters from A-Z, a-z, digits, spaces, dots, apostrophes, hyphens and ampersands. The code escapes ampersands for HTML. Use fictional data for testing.

In `src/project.js`, the template supplies trusted markup for a single TEXT layer. In `src/card.css`, the parcel and line follow matching keyframes. The parcel reaches the midpoint after two seconds and the end after four. To retime it, coordinate the CSS animations and checkmark delays with the layer and capture length. See the [HTML and CSS options](https://docs.zvid.io/docs/structure/text-elements/).

## Validate with Zvid

1. Sign in to [API Keys](https://app.zvid.io/api-keys). Select **Create API key**, enter a name, confirm and copy the key before closing the dialog.
2. Make a copy of `.env.example` called `.env`. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS and Linux.
3. Paste the key after `ZVID_API_KEY=` in the local `.env` file. Leave `MAX_RENDER_CREDITS=6`. Keep the file private. The API commands load `.env` automatically. Existing environment variables take precedence.
4. Run `npm start`. This rebuilds the request and sends it to [Zvid validation](https://docs.zvid.io/docs/validate-and-estimate/) without spending render credits.

Look for `Estimated credits: 6` and `No render submitted.` Review the current estimate and any warnings in `out/validation.json`. Fix input errors or warnings before rendering. A 401 means you should check the key and active environment variables.

## Render once and save the MP4

**Running the next command spends render credits.** The original six-second sample is expected to cost 6 credits. The client validates again and stops on warnings or an estimate above your limit.

```sh
npm run render
```

The script records the attempted request, submits once, saves the job ID to `out/job-id.json` and polls up to 120 times. On completion it downloads `out/order-status.mp4`. Watch for three green checks at the end.

- If polling or downloading stops, use `npm run resume` with the same key and output folder. This checks the existing job without submitting another render. Save the file before the result expires.
- If you see an attempt record but no job ID, check **Renders** in the [dashboard](https://app.zvid.io) before doing anything else. The server may have accepted the request even if the connection failed.
- If a job failed, read the reported reason. After you have accounted for any previous submission, move the whole `out` folder to a new name before intentionally rendering again. The example blocks a second submission while `out/attempt.json` exists.
- Keep `out` private. It can contain your data, job IDs and validation details.

Contact Zvid at https://zvid.io/contact.
