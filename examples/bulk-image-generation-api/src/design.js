// One SVG is shared by every item. Keep the placeholders for Zvid to resolve.
const petals = Array.from({ length: 12 }, (_, i) =>
  `<ellipse rx="244" ry="78" transform="rotate(${15 * i})"/>`
).join('\n');

export const payload = {
  type: 'image',
  name: 'Open Press workshops',
  width: 1200,
  height: 630,
  resolution: 'custom',
  outputFormat: 'png',
  variables: { title: 'Type Play', date: '06 MAR', color: '#FA765D', angle: 15 },
  visuals: [{
    type: 'SVG',
    position: 'center-center',
    width: 1200,
    height: 630,
    track: 0,
    svg: `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="630" fill="#FFF9EC"/>
      <g fill="#1A2D2B" font-family="Inter, sans-serif">
        <circle cx="85" cy="83" r="22"/>
        <circle cx="108" cy="83" r="22" fill="{{color}}"/>
        <text x="150" y="96" font-size="36" font-weight="700" letter-spacing="1">Open Press</text>
        <text x="65" y="250" font-size="24" font-weight="700" letter-spacing="6">WORKSHOP SERIES</text>
        <text x="58" y="369" font-size="111" font-weight="700" letter-spacing="-5">{{title}}</text>
        <line x1="65" y1="457" x2="570" y2="457" stroke="#1A2D2B" stroke-width="3"/>
        <text x="65" y="539" font-size="43" font-weight="700">{{date}}</text>
        <circle cx="281" cy="523" r="9" fill="{{color}}"/>
        <text x="325" y="539" font-size="43">Studio 4</text>
      </g>
      <g transform="translate(884 315) rotate({{angle}})">
        <circle r="261" fill="{{color}}"/>
        <g stroke="#1A2D2B" stroke-width="6" fill="none">${petals}</g>
        <circle r="78" fill="#1A2D2B"/>
        <path fill="#FFF9EC" d="M0 -52 Q4 -4 52 0 Q4 4 0 52 Q-4 4 -52 0 Q-4 -4 0 -52Z"/>
        <circle cx="213" cy="-150" r="40" fill="#FFF9EC" stroke="#1A2D2B" stroke-width="5"/>
        <circle cx="213" cy="-150" r="12" fill="#1A2D2B"/>
      </g>
    </svg>`
  }]
};

// Restrict the fictional schedule to text that fits this layout and is safe in SVG.
export function buildBatch(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 3) {
    throw Error('Use one to three events per run.');
  }
  const ids = new Set();
  const items = rows.map(({ id, title, date, color, angle }, index) => {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,23}$/.test(id) || ids.has(id)) {
      throw Error(`Row ${index}: use a unique lowercase event ID.`);
    }
    ids.add(id);
    if (typeof title !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ]{0,8}$/.test(title) ||
        typeof date !== 'string' || !/^\d{2} [A-Z]{3}$/.test(date) ||
        typeof color !== 'string' || !/^#[A-Fa-f0-9]{6}$/.test(color) ||
        !Number.isInteger(angle) || angle < 0 || angle > 360) {
      throw Error(`Review ${id}: check title, date, color and angle against data/events.json.`);
    }
    return { name: id, variables: { title, date, color, angle } };
  });
  return { name: 'Open Press March', payload, items };
}
