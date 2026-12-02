/* 디어모먼트 — DOM에 의존하지 않는 종이·밀납 SVG */
const SVG_NS = 'http://www.w3.org/2000/svg';
const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, char => XML_ENTITIES[char]);
}

function svgId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, char => `_${char.charCodeAt(0).toString(16)}_`);
}

function positiveSize(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function waxSealSVG({ size = 96, id = 'wax', motif = 'tree', tone = 'berry' } = {}) {
  const side = positiveSize(size, 96);
  const prefix = svgId(id);
  const wax = `${prefix}-pigment`;
  const glint = `${prefix}-glint`;
  const berry = ['#C4574A', '#A8322A', '#7E211B', '#6E1B16'];
  const [light, mid, dark, relief] = tone === 'pine'
    ? ['#688C70', '#3F674D', '#244836', '#1C3729'] : berry;
  const tree = 'M60 43 46 57h8L42 69h10L38 82h19v6h6v-6h19L68 69h10L66 57h8Z';
  const star = 'm60 29 1.8 4.6 4.9.3-3.8 3.1 1.3 4.8-4.2-2.6-4.2 2.6 1.3-4.8-3.8-3.1 4.9-.3Z';

  return `<svg xmlns="${SVG_NS}" class="waxseal" viewBox="0 0 120 120" width="${side}" height="${side}" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${wax}" cx="36%" cy="29%" r="73%">
      <stop stop-color="${light}"/><stop offset=".62" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/>
    </radialGradient>
    <linearGradient id="${glint}" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
      <stop stop-color="#FFE6D2"/><stop offset="1" stop-color="#FFE6D2" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M61 8Q68 6 75 13T88 18Q97 17 101 27T108 41Q115 47 112 56T112 71Q115 81 105 87T95 100Q92 109 81 108T66 112Q59 117 49 111T34 108Q24 109 20 98T12 85Q4 80 8 70T9 55Q4 46 13 39T21 26Q23 17 34 17T47 11Q54 6 61 8Z" fill="url(#${wax})"/>
  <path d="M24 88Q36 107 60 108 86 108 99 88 88 103 61 104 39 104 24 88Z" fill="${dark}" opacity=".55"/>
  <ellipse cx="48" cy="24" rx="24" ry="9" transform="rotate(-13 48 24)" fill="url(#${glint})" opacity=".18"/>
  <circle cx="60" cy="60" r="42" fill="none" stroke="#FFE6D2" stroke-opacity=".22" stroke-width="1.4"/>
  <circle cx="60" cy="60" r="39.5" fill="none" stroke="${dark}" stroke-opacity=".35"/>
  ${motif === 'tree' ? `<g>
    <path d="${tree} ${star}" transform="translate(0 1.5)" fill="#FFE6D2" opacity=".22"/>
    <path d="${tree} ${star}" fill="${relief}" opacity=".55"/>
  </g>` : ''}
</svg>`;
}

export function envelopeSVG({ to = '', width = 420, id = 'env' } = {}) {
  const w = positiveSize(width, 420);
  const edge = `${svgId(id)}-paper`;
  const name = escapeXml(to);
  const seal = waxSealSVG({ size: 72, id: `${id}-seal` });

  return `<svg xmlns="${SVG_NS}" viewBox="0 0 420 340" width="${w}" height="${w * 340 / 420}">
  <defs>
    <linearGradient id="${edge}" x2=".84" y2="1">
      <stop stop-color="#FBF3E4"/><stop offset="1" stop-color="#F1E4CC"/>
    </linearGradient>
  </defs>
  <g transform="rotate(-3 210 202)" stroke-linejoin="round" stroke-linecap="round">
    <path d="M43 115 203 43Q209 39 216 43L377 112 380 281 42 284Z" fill="#F1E4CC" stroke="#C9B79A"/>
    <path d="M81 68 333 66 338 215 80 217 78 75Z" fill="#FFFDF8" stroke="#C9B79A" stroke-opacity=".66"/>
    <path d="M94 82 318 80M94 95l39-.6M95 99l22-.4" fill="none" stroke="#C9B79A" stroke-opacity=".42"/>
    <path d="M43 115 208 209 377 112 381 280Q381 288 373 289L49 291Q42 291 42 284Z" fill="url(#${edge})" stroke="#C9B79A"/>
    <path d="m45 285 132-94m69-2 132 94M48 120l157 90q4 2 8-.5l159-94" fill="none" stroke="#C9B79A" stroke-opacity=".75"/>
    <path d="M309 149 350 148 351 187 309 188Z" fill="none" stroke="#C9B79A" stroke-dasharray="2 3"/>
    <path d="M79 225l126-.5M79 243l126-.5M79 261l94-.4" fill="none" stroke="#C9B79A"/>
    ${name ? `<text x="80" y="221" fill="#4A4034" font-family="'Gowun Batang', serif" font-size="14">${name}</text>` : ''}
    <g transform="translate(284 213) rotate(8 36 36)">${seal}</g>
  </g>
</svg>`;
}
