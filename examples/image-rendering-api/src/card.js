// Keep the store identity and styling in the layout. Product data comes from JSON.
const css = `
  .card { width:570px; height:630px; display:flex; flex-direction:column;
    justify-content:space-between; box-sizing:border-box; padding:58px 54px 58px 58px;
    color:#191919; font-family:Inter,sans-serif; text-align:left; line-height:1; }
  .brand { display:flex; align-items:center; gap:12px; font-size:34px;
    font-weight:700; letter-spacing:-1.5px; }
  .title { font-weight:700; font-size:88px; letter-spacing:-5px; line-height:1.1; }
  .category { font-weight:400; font-size:32px; color:#56534d;
    letter-spacing:-1px; margin-top:15px; }
  .buy { border-top:2px solid #dad5c9; padding-top:28px; display:flex;
    align-items:center; justify-content:space-between; }
  .price { font-weight:700; font-size:64px; letter-spacing:-3px; }
  .finish { font-size:22px; display:flex; gap:10px; align-items:center; font-weight:500; }
  .dot { width:18px; height:18px; border-radius:50%; background:#191919; }
`;

export function buildRequest({ name, price, photo, format }) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 .-]{0,10}$/.test(name)) {
    throw new Error('Use a product name of up to 11 simple characters.');
  }
  if (!Number.isInteger(price) || price < 1 || price > 9999) {
    throw new Error('Use a whole-dollar price from 1 to 9999.');
  }
  const url = typeof photo === 'string' && URL.canParse(photo) && new URL(photo);
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Use a public HTTPS photo URL without credentials.');
  }
  if (!['png', 'jpg', 'webp'].includes(format)) throw new Error('Choose png, jpg or webp.');

  const html = `<div class="card">
    <div class="brand">
      <svg width="48" height="48" viewBox="0 0 48 48">
        <path stroke="#ff5a22" stroke-linecap="round" stroke-width="6"
          d="M5 20V28 M14 11V37 M23 4V44 M32 14V34 M41 19V29"/>
      </svg>
      Mono Audio
    </div>
    <div>
      <div class="title">${name}</div>
      <div class="category">Over-ear headphones</div>
    </div>
    <div class="buy">
      <div class="price">$${price}</div>
      <div class="finish"><span class="dot"></span>Matte black</div>
    </div>
  </div>`;

  const payload = {
    type: 'image', name: 'product-card',
    resolution: 'custom', width: 1200, height: 630,
    outputFormat: format, backgroundColor: '#faf6ed',
    visuals: [
      {
        type: 'TEXT', position: 'center-left', width: 570, height: 630,
        html, style: { color: '#191919', fontFamily: 'Inter' }, customCode: { css }
      },
      {
        type: 'IMAGE', position: 'center-right', width: 630, height: 630, src: photo,
        // These source pixels frame the bundled portrait. Revisit them for another photo.
        cropParams: { x: 80, y: 555, width: 1120, height: 1120 }
      }
    ]
  };
  if (format !== 'png') payload.quality = 90;
  return { payload };
}
