export const leaf = (x, y, a, s = 1, light) =>
  `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0C6-16 26-18 38-6 28 8 10 10 0 0z" fill="${light ? '#5fb06f' : '#4f9d5f'}"/><path d="M0 0C10 10 28 8 38-6 24-4 12-3 0 0z" fill="${light ? '#458c58' : '#37784a'}"/></g>`;
export const fruit = (x, y, r) =>
  `<g transform="translate(${x} ${y}) scale(${r})"><circle r="1" fill="#93603f"/><ellipse cy=".12" rx=".72" ry=".56" fill="#fff4e0"/><circle cx="-.3" cy=".12" r=".16" fill="#2b1a14"/><circle cx=".3" cy=".12" r=".16" fill="#2b1a14"/><path d="M0-.9q.2-.8 1-.6-.2.7-1 .6z" fill="#4f9d5f"/></g>`;

const HUSK = 'M60 30C86 30 103 48 103 74S86 116 60 116 17 100 17 74 34 30 60 30z';
const pen =
  'fill="none" stroke="#2b1a14" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"';
const eyes = `<g class="coco-gaze">${[49, 71].map((x) => `<g class="coco-blink"><ellipse cx="${x}" cy="72" rx="4.2" ry="5.4" fill="#2b1a14"/><circle cx="${x + 1.4}" cy="70.2" r="1.4" fill="#fff"/></g>`).join('')}</g>`;
const smile = `<path d="M55 81q5 6 10 0" ${pen}/>`,
  flat = `<path d="M57 83h6" ${pen}/>`;
const faces = {
  idle: eyes + smile,
  working: eyes + flat,
  'needs-you': eyes + '<ellipse cx="60" cy="84" rx="3.4" ry="4.2" fill="#2b1a14"/>',
  done:
    '<g class="coco-shades"><path d="M38 65h44v3q-1 11-10 11-8 0-10-9h-4q-2 9-10 9-9 0-10-11z" fill="#14201a"/><path d="M43 69l5 6M67 69l5 6" stroke="#7fae96" stroke-width="2" stroke-linecap="round"/></g>' +
    smile,
  asleep: `<path d="M44 72q5 5 10 0M66 72q5 5 10 0" ${pen}/>` + flat
};
const extras = {
  working:
    '<path d="M32 92h56q4 0 4 4l3 21H25l3-21q0-4 4-4z" fill="#dfe6df"/><path d="M92 96l3 21H60V92h28q4 0 4 4z" fill="#c3cec5"/><path d="M57 110V99M57 106q0-3 6-5" stroke="#1d7a50" stroke-width="2.2" fill="none"/><circle cx="64" cy="100" r="2.2" fill="#1d7a50"/>',
  'needs-you': `<g class="coco-pop"><path d="M92 4h20q8 0 8 8v10q0 8-8 8h-9l-9 8v-8h-2q-8 0-8-8V12q0-8 8-8z" fill="#c2410c"/><path d="M98 13q1-4 5-4 5 0 5 4 0 3-5 5v2" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="103" cy="25" r="1.7" fill="#fff"/></g>`,
  done: [
    [12, '#5fb06f'],
    [38, '#e8a33d'],
    [84, '#5fb06f'],
    [108, '#e07a5f']
  ]
    .map(
      ([x, c], i) =>
        `<path class="coco-leaf" style="animation-delay:${i * 0.4}s" d="M${x} 14q6-6 10 0-5 6-10 0z" fill="${c}"/>`
    )
    .join(''),
  asleep: [0, 1, 2]
    .map((i) => `<text class="coco-snore" style="animation-delay:${i}s" x="92" y="40">z</text>`)
    .join('')
};
let clip = 0;
export const coconut = (mood, size, attrs = '') => {
  const id = 'husk' + clip++;
  return `<svg class="coco" data-mood="${mood}" viewBox="0 -2 120 124" width="${size}" height="${size}" aria-hidden="true" ${attrs}>
<ellipse class="coco-shadow" cx="60" cy="117" rx="34" ry="5" fill="#0b1a12" opacity=".2"/><g class="coco-body"><g class="coco-tuft">${[1, -1].map((s) => `<g transform="translate(60 34) scale(${s} 1)">${leaf(0, 0, -14, 0.95)}${leaf(0, 0, -52, 0.9, 1)}</g>`).join('')}</g>
<clipPath id="${id}"><path d="${HUSK}"/></clipPath><path d="${HUSK}" fill="#93603f"/><g clip-path="url(#${id})"><path d="M126 22v110H20q22 4 48-8 40-20 40-72z" fill="#754730"/><ellipse cx="38" cy="46" rx="15" ry="9" transform="rotate(-38 38 46)" fill="#b98459"/><path d="M27 62q3-13 11-20M94 66q-3-13-10-20M30 94q6 9 14 13M90 94q-6 9-14 13" stroke="#5e3725" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>
<ellipse cx="60" cy="77" rx="33" ry="26" fill="#5e3725"/><ellipse cx="60" cy="77" rx="30" ry="23" fill="#fff4e0"/><g fill="#ff7d6b" opacity=".42"><ellipse cx="41" cy="81" rx="4.5" ry="2.8"/><ellipse cx="79" cy="81" rx="4.5" ry="2.8"/></g>${faces[mood]}</g>${extras[mood] || ''}</svg>`;
};

export const branches = (count, trunk, spread) =>
  Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      inner = i % 4 > 1,
      low = trunk * 0.24,
      high = count > 6 ? trunk - 24 : trunk * 0.8;
    const from = low + (count > 1 ? (i * (high - low)) / (count - 1) : 0);
    return {
      from,
      x: side * spread * (1 - (0.6 * i) / Math.max(count, 5)) * (inner ? 0.62 : 1),
      y: from + 40
    };
  });
export const tree = ({ x, y, height, spread, count, size, wood = '#1c3a2d', interactive }) => {
  const s = `fill="none" stroke="${wood}" stroke-linecap="round" pathLength="1" class="grown"`;
  return `<g transform="translate(${x} ${y})"><path d="M0 0V${-height}" stroke-width="7" ${s}/>${branches(
    count,
    height,
    spread
  )
    .map(
      (b) =>
        `<path d="M0 ${-b.from}C0 ${-b.from - 34} ${b.x} ${-b.from - 6} ${b.x} ${-b.y}" stroke-width="4.5" ${s}/>${leaf(b.x, -b.y, b.x > 0 ? -60 : -150, 0.62)}<g class="${interactive ? 'fruit' : 'pop'}" style="--drop:${b.y - size * 2}px">${fruit(b.x, -b.y + size, size)}</g>`
    )
    .join('')}${leaf(0, -height, -40, 0.9, 1)}${leaf(0, -height, -150, 0.9, 1)}</g>`;
};

export const say = (x, y, width, words) =>
  `<g transform="translate(${x} ${y})"><g class="say"><rect width="${width}" height="40" rx="12"/><circle cx="22" cy="20" r="10"/><text class="q" x="22" y="25.5" text-anchor="middle">?</text><text x="41" y="26">${words}</text></g></g>`;

const STAR = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI) / 5 - Math.PI / 2,
    reach = i % 2 ? 0.48 : 1;
  return `${(Math.cos(angle) * reach).toFixed(3)} ${(Math.sin(angle) * reach).toFixed(3)}`;
}).join('L');

export const star = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path class="star" d="M${STAR}Z" fill="#f2c94c" stroke="#f2c94c" stroke-width=".22" stroke-linejoin="round"/></g>`;

export const dayCard = (finished) =>
  `<svg class="day" viewBox="0 0 1200 660" role="img" aria-label="${finished} tasks finished today"><rect width="1200" height="660" fill="#a9bcab"/><circle cx="1090" cy="120" r="66" fill="#f3e3a8"/><path d="M0 500Q300 400 640 480T1200 430V660H0z" fill="#7d9f85"/><path d="M0 575Q420 500 1200 570V660H0z" fill="#2f5641"/>${tree({ x: 850, y: 566, height: 430, spread: 224, count: finished, size: 27 })}<g font-family="Gabarito,sans-serif" font-weight="700" fill="#14251c"><text x="76" y="218" font-size="180">${finished}</text><text x="78" y="286" font-size="46">tasks finished</text><text x="78" y="338" font-size="46">today</text><text x="78" y="617" font-size="30" fill="#fff">Grown in VibeTree</text></g><svg x="425" y="445" width="180" height="180" viewBox="0 -2 120 124" overflow="visible">${coconut('done', 120)}</svg></svg>`;
