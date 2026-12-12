// A small, static drawing. The same artwork is used for every format.
function map() {
  const rings = Array.from({ length: 25 }, (_, i) => {
    const size = (0.25 + i * 0.065).toFixed(3);
    return `<path transform="translate(300 310) scale(${size})" d="M-112 -70 C-101 -175 27 -248 118 -219 S162 -103 152 -55 C136 22 232 27 165 125 S-25 157 -109 175 S-225 124 -209 64 C-194 -2 -124 25 -112 -70Z" fill="none" stroke="#5db8a7" stroke-width="1.5"/>`;
  }).join('');
  return `<svg width="580" height="630" viewBox="0 0 580 630">
    <rect width="580" height="630" fill="#106660"/>
    ${rings}
    <path d="M55 507 Q72 418 139 428 C334 460 191 221 367 263 Q473 298 463 120"
      stroke="#ff805d" stroke-width="13" fill="none"/>
    <circle cx="55" cy="507" r="23" fill="#fff5db"/>
    <circle cx="55" cy="507" r="11" fill="#102e39"/>
    <circle cx="463" cy="120" r="39" fill="#fff5db"/>
    <path d="M443 139 L465 91 L483 139 L463 130Z" fill="#102e39"/>
  </svg>`;
}

const css = `
  .card { width:1200px; height:630px; display:flex; background:#102e39;
    color:#fff5db; font-family:Inter,sans-serif; text-align:left; }
  .copy { width:620px; box-sizing:border-box; padding:66px 0 65px 64px;
    display:flex; flex-direction:column; justify-content:space-between; }
  .brand { display:flex; align-items:center; gap:14px; font-size:37px;
    letter-spacing:-1px; font-weight:700; line-height:1; }
  .title { font-size:88px; line-height:1; font-weight:700; letter-spacing:-4px; }
  .tag { color:#ff916e; font-size:25px; letter-spacing:3px; font-weight:700; }
`;

export function buildRequest({ version, feature, headline, format }) {
  if (typeof version !== 'string' || !/^\d{1,3}\.\d{1,3}$/.test(version)) {
    throw new Error('Use a release version like "4.2".');
  }
  for (const value of [feature, headline]) {
    if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9 .!?-]{0,11}$/.test(value)) {
      throw new Error('Use 1 to 12 simple characters per line. Check data/release.json.');
    }
  }
  if (!['png', 'jpg', 'webp'].includes(format)) throw new Error('Choose png, jpg or webp.');

  const html = `<div class="card">
    <div class="copy">
      <div class="brand">
        <svg width="46" height="46" viewBox="0 0 46 46">
          <path fill="#ff916e" d="M23 0 L28 17 L46 23 L28 29 L23 46 L18 29 L0 23 L18 17Z"/>
        </svg>
        Northstar
      </div>
      <div class="title">${feature}<br>${headline}</div>
      <div class="tag">RELEASE ${version}</div>
    </div>
    ${map()}
  </div>`;

  const payload = {
    type: 'image', name: 'northstar',
    resolution: 'custom', width: 1200, height: 630,
    outputFormat: format, backgroundColor: '#102e39',
    visuals: [{
      type: 'TEXT', position: 'center-center', width: 1200, height: 630,
      html, style: { color: '#fff5db', fontFamily: 'Inter' }, customCode: { css }
    }]
  };
  if (format !== 'png') payload.quality = 90;
  return { payload };
}
