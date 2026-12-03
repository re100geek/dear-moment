/* 디어모먼트 — DOM에 의존하지 않는 종이·밀납 SVG
   봉투는 사진 레퍼런스(뒷면 · 가운데 붉은 밀납 인장)의 구도를 그대로 살리고,
   질감만 크레용 그림체로 옮겼다. */
import { curve, blob, strokes, uid, crayonWaxSeal } from './crayon.js';
import { seeded, hashStr } from './core.js';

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

const r = (v) => Math.round(v * 100) / 100;

/* ---------- 밀납 인장 (전나무 각인) ----------
   2026-12-03 그림체 통일: 광택 그라디언트를 버리고 트리·장식과 같은 크레용 획으로 다시 그렸다. */
export function waxSealSVG({ size = 96, id = 'wax', motif = 'tree', tone = 'berry' } = {}) {
  const side = positiveSize(size, 96);
  const rnd = seeded(hashStr('wax-' + String(id)) + 12);
  return `<svg xmlns="${SVG_NS}" class="waxseal" viewBox="0 0 120 120" width="${side}" height="${side}" aria-hidden="true" focusable="false">
  ${crayonWaxSeal(60, 60, 46, rnd, { tone, motif })}
</svg>`;
}

/* ---------- 봉투 뒷면 (봉인된 채) ----------
   구도: 각진 봉투를 살짝 기울여 내려다본 사진. 네 장의 날개가 가운데에서 만나고
   그 교차점에 밀납 인장이 붙는다. */
export function envelopeSVG({ to = '', width = 420, id = 'env', seal = true, tone = 'cream' } = {}) {
  const w = positiveSize(width, 420);
  const rnd = seeded(421 + String(id).length);
  const eid = svgId(id);
  const name = escapeXml(to);
  const wax = waxSealSVG({ size: 58, id: `${id}-seal` });

  /* 봉투 몸통 좌표 */
  const X0 = 62, Y0 = 74, X1 = 358, Y1 = 286, CXP = 210, CYM = 190;
  const body = curve([
    [X0 + 4, Y0 - 2], [CXP, Y0 - 7], [X1 - 4, Y0 + 1], [X1 + 2, Y0 + 22],
    [X1 - 1, Y1 - 20], [X1 - 5, Y1 + 3], [CXP, Y1 + 7], [X0 + 6, Y1 + 2],
    [X0 - 2, Y1 - 24], [X0 + 1, Y0 + 24]
  ], true);
  const topFlap = curve([[X0 + 3, Y0 + 1], [CXP, Y0 - 5], [X1 - 3, Y0 + 2], [CXP + 2, CYM - 2]], true);
  const leftFlap = curve([[X0 + 1, Y0 + 3], [CXP + 1, CYM - 1], [X0 + 2, Y1 - 1], [X0 - 3, Y1 - 30], [X0 - 2, Y0 + 30]], true);
  const rightFlap = curve([[X1 - 2, Y0 + 4], [CXP - 1, CYM], [X1 - 1, Y1 - 2], [X1 + 3, Y1 - 30], [X1 + 2, Y0 + 30]], true);
  const bottomFlap = curve([[X0 + 2, Y1 - 1], [CXP, Y1 + 6], [X1 - 2, Y1], [CXP - 1, CYM + 1]], true);

  const grain = (box) => `<g clip-path="url(#${eid}-clip)"><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" filter="url(#${eid}-grain)" opacity=".2" style="mix-blend-mode:multiply"/></g>`;

  return `<svg xmlns="${SVG_NS}" class="env-svg" viewBox="0 0 420 372" width="${w}" height="${w * 372 / 420}" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${eid}-paper" x1="0" y1="0" x2=".65" y2="1">
      <stop stop-color="#FDF7EA"/><stop offset=".55" stop-color="#F7EDD9"/><stop offset="1" stop-color="#EFE2C8"/>
    </linearGradient>
    <linearGradient id="${eid}-flapTop" x1="0" y1="0" x2=".3" y2="1">
      <stop stop-color="#F8EEDB"/><stop offset="1" stop-color="#EFDFC1"/>
    </linearGradient>
    <linearGradient id="${eid}-flapSide" x1="0" y1="0" x2="1" y2=".4">
      <stop stop-color="#F3E6CD"/><stop offset="1" stop-color="#E7D5B4"/>
    </linearGradient>
    <linearGradient id="${eid}-sun" x1="1" y1="0" x2=".1" y2="1">
      <stop stop-color="#FFE4B4" stop-opacity=".55"/><stop offset=".55" stop-color="#FFE9C6" stop-opacity=".12"/><stop offset="1" stop-color="#FFE9C6" stop-opacity="0"/>
    </linearGradient>
    <filter id="${eid}-wob" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="9" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/>
    </filter>
    <filter id="${eid}-grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".7" intercept="-.1"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="${eid}-shadow" x="-30%" y="-30%" width="170%" height="180%">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
    <clipPath id="${eid}-clip"><path d="${body}"/></clipPath>
  </defs>

  <g transform="rotate(-3.4 210 186)">
    <!-- 테이블 위 그림자 -->
    <ellipse cx="196" cy="308" rx="168" ry="30" fill="#8A6746" opacity=".26" filter="url(#${eid}-shadow)"/>
    <ellipse cx="252" cy="300" rx="118" ry="18" fill="#6F4E33" opacity=".18" filter="url(#${eid}-shadow)"/>

    <g filter="url(#${eid}-wob)" stroke-linecap="round" stroke-linejoin="round">
      <!-- 종이 바탕 -->
      <path d="${body}" fill="url(#${eid}-paper)" stroke="#C7AE86" stroke-width="1.8"/>
      ${grain([X0 - 6, Y0 - 10, X1 - X0 + 12, Y1 - Y0 + 24])}

      <!-- 위 날개 -->
      <path d="${topFlap}" fill="url(#${eid}-flapTop)" stroke="#C7AE86" stroke-width="1.5"/>
      <!-- 옆 날개 -->
      <path d="${leftFlap}" fill="url(#${eid}-flapSide)" stroke="#C7AE86" stroke-width="1.4"/>
      <path d="${rightFlap}" fill="url(#${eid}-flapSide)" stroke="#C7AE86" stroke-width="1.4"/>

      <!-- 접힌 자리 그늘 -->
      <path d="M${X0 + 4},${Y0 + 6} L${CXP},${CYM} L${X0 + 4},${Y1 - 4}" fill="none" stroke="#B99B71" stroke-width="1.5" opacity=".5"/>
      <path d="M${X1 - 4},${Y0 + 8} L${CXP},${CYM} L${X1 - 4},${Y1 - 4}" fill="none" stroke="#B99B71" stroke-width="1.5" opacity=".5"/>
      <path d="M${X0 + 8},${Y0 + 4} L${CXP},${Y0 + 2} L${X1 - 8},${Y0 + 4}" fill="none" stroke="#DCC8A6" stroke-width="2" opacity=".7"/>

      <!-- 아래 날개 (가장 위) -->
      <path d="${bottomFlap}" fill="#FCF4E3" stroke="#BFA47C" stroke-width="1.7"/>
      <path d="${bottomFlap}" fill="none" stroke="#8E6F4C" stroke-width="5" opacity=".13" transform="translate(0,-2)"/>
      <path d="M${X0 + 6},${Y1 - 4} L${CXP - 4},${CYM + 6} L${X1 - 8},${Y1 - 6}" fill="none" stroke="#C9AF86" stroke-width="1.6" opacity=".55"/>
      <path d="M${X0 + 12},${Y1 - 12} L${CXP - 8},${CYM + 14}" fill="none" stroke="#FFFDF6" stroke-width="2.4" opacity=".5"/>

      <!-- 종이 섬유 -->
      <g clip-path="url(#${eid}-clip)" opacity=".55">
        ${strokes({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0 }, rnd, {
    angle: 2, gap: 9, colors: ['#D3BB97', '#E6D3B2'], width: [0.8, 1.8], opacity: [0.16, 0.42], ragged: 0.5
  })}
      </g>
      <path d="${body}" fill="none" stroke="#B99B71" stroke-width="10" opacity=".10"/>

      <!-- 햇빛 -->
      <path d="${body}" fill="url(#${eid}-sun)"/>
      <path d="M${X1 - 20},${Y0 + 4} L${CXP + 40},${Y1 - 10}" stroke="#FFD79A" stroke-width="26" opacity=".16"/>

      ${seal ? `<g transform="translate(${CXP + 1} ${CYM + 1})">
        <ellipse cx="3" cy="4" rx="20" ry="18" fill="#7A3A28" opacity=".38" filter="url(#${eid}-shadow)"/>
        ${wax}
      </g>` : ''}
    </g>

    ${name ? `<text x="${X0 + 26}" y="${Y1 - 30}" fill="#8A6A45" font-family="'KyoboHand', 'Gowun Batang', serif" font-size="17" letter-spacing="0" transform="rotate(-1 ${X0 + 26} ${Y1 - 30})">${name}</text>` : ''}
  </g>
</svg>`;
}
