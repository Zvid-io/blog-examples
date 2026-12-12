// One design for every SKU. The transparent photo is a separate image layer.
export const payload = {
  type: 'image',
  name: 'Skin care collection',
  width: 1200,
  height: 630,
  resolution: 'custom',
  outputFormat: 'png',
  variables: {
    sku: 'CR-101', firstLine: 'Daily Face', lastLine: 'Cream', price: '$24',
    size: '50 ml', color: '#EBD9BB',
    photo: 'https://cdn.zvid.io/blog/csv-product-videos/41825cfba914/cream-jar.png'
  },
  visuals: [{
    type: 'SVG',
    position: 'center-center',
    width: 1200,
    height: 630,
    track: 0,
    svg: `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="wash" x1="0%" y1="0%" x2="95%" y2="85%">
          <stop offset="0%" stop-color="#FFFEF9"/>
          <stop offset="100%" stop-color="{{color}}"/>
        </linearGradient>
        <radialGradient id="shade">
          <stop offset="0%" stop-color="#392D1F" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#392D1F" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#wash)"/>
      <circle cx="876" cy="315" r="268" fill="{{color}}"/>
      <circle cx="876" cy="315" r="281" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="2"/>
      <ellipse cx="884" cy="566" rx="212" ry="24" fill="url(#shade)"/>
      <g fill="#263A30" font-family="Inter, sans-serif">
        <g transform="translate(106 94)" fill="none" stroke="#263A30" stroke-width="2.2">
          <path d="M0 20 Q-26 -6 0 -32 Q26 -6 0 20Z"/>
          <path d="M0 20 Q-32 20 -32 -13 Q0 -9 0 20Z M0 20 Q32 20 32 -13 Q0 -9 0 20Z"/>
        </g>
        <text x="160" y="102" font-size="27" font-weight="600" letter-spacing="5">LUNE BOTANICS</text>
        <g font-family="Georgia, serif" font-size="105" letter-spacing="-4">
          <text x="70" y="282">{{firstLine}}</text>
          <text x="70" y="385" font-style="italic">{{lastLine}}</text>
        </g>
        <line x1="78" y1="447" x2="506" y2="447" stroke="#263A30" stroke-opacity="0.45" stroke-width="1.6"/>
        <text x="77" y="534" font-size="61" font-weight="500" letter-spacing="-2">{{price}}</text>
        <text x="246" y="526" font-size="23">{{size}}</text>
        <text x="506" y="526" text-anchor="end" font-size="22" letter-spacing="2">{{sku}}</text>
      </g>
    </svg>`
  }, {
    type: 'IMAGE',
    src: '{{photo}}',
    position: 'custom',
    anchor: 'top-left',
    x: 613,
    y: 45,
    width: 530,
    height: 530,
    resize: 'contain',
    track: 1
  }]
};

function checkPhoto(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      !url.search && !url.hash && url.pathname.toLowerCase().endsWith('.png');
  } catch {
    return false;
  }
}

export function buildBatch(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 3) {
    throw Error('Use one to three products per run.');
  }
  const skus = new Set();
  const items = rows.map(({ sku, name, price, size, color, photo }, index) => {
    if (typeof sku !== 'string' || !/^[A-Z]{2}-[0-9]{3}$/.test(sku) || skus.has(sku)) {
      throw Error(`Row ${index}: use a unique SKU like CR-101.`);
    }
    skus.add(sku);
    if (typeof name !== 'string' || !/^[A-Za-z]+(?: [A-Za-z]+){1,2}$/.test(name) ||
        typeof price !== 'string' || !/^\$[1-9][0-9]{0,2}$/.test(price) ||
        typeof size !== 'string' || !/^[1-9][0-9]{0,2} ml$/.test(size) ||
        typeof color !== 'string' || !/^#[A-Fa-f0-9]{6}$/.test(color) ||
        !checkPhoto(photo)) {
      throw Error(`Review ${sku}: check the name, price, size, color and PNG URL in data/products.json.`);
    }
    const split = name.lastIndexOf(' ');
    const firstLine = name.slice(0, split);
    const lastLine = name.slice(split + 1);
    if (firstLine.length > 10 || lastLine.length > 9) {
      throw Error(`${sku}: use up to 10 characters on the first line and 9 on the last.`);
    }
    return { name: sku, variables: { sku, firstLine, lastLine, price, size, color, photo } };
  });
  return { name: 'Lune Botanics catalog', payload, items };
}
