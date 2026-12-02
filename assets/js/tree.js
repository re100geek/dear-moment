/* 디어모먼트 — tree renderer (오일파스텔 · 크레용 질감, pure SVG, deterministic)
   파스텔 전나무 · 크레용 레터링과 같은 손그림 언어로 그린다.
   오너먼트는 art.js 의 펜선 장식을 그대로 얹어 트리 위에 매단다. */

import { seeded, hashStr, esc } from './core.js';
import { ornamentArt, ORNAMENT_KINDS, INK } from './art.js';

export const ORNAMENT_TYPES = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy', 'pinecone'];

export const ORNAMENT_META = {
  bauble: { name: '방울', tint: '#DE3B22' },
  bell: { name: '종', tint: '#E8B03C' },
  sock: { name: '양말', tint: '#DE3B22' },
  ribbon: { name: '리본', tint: '#DE3B22' },
  star: { name: '별', tint: '#E8B03C' },
  gift: { name: '선물상자', tint: '#E8763A' },
  snow: { name: '눈송이', tint: '#3F6BA8' },
  candy: { name: '캔디', tint: '#DE3B22' },
  pinecone: { name: '솔방울', tint: '#6B3F2A' }
};

/* 파스텔 팔레트 */
const P = {
  green: '#2F7A4E',
  greenDark: '#1E5738',
  greenDeep: '#17452C',
  brown: '#6B3F2A',
  brownDark: '#4F2C1D',
  red: '#DE3B22',
  orange: '#E8763A',
  blue: '#3F6BA8',
  yellow: '#E8B03C',
  paper: '#F7F6F2'
};

const N = 6;
const CX = 320;
const TIP = 108;
const BASE = 726;
const STEP = (BASE - TIP) / N;

const r = (v) => Math.round(v * 100) / 100;

function tierGeom(i) {
  return { yTop: TIP + i * STEP, h: STEP * 1.62, halfW: 62 + i * 37 };
}

/* ---------- slots (ornament hang points) ---------- */
let SLOTS = null;
function buildSlots() {
  if (SLOTS) return SLOTS;
  const rnd = seeded(20261225);
  const out = [];
  for (let i = N - 1; i >= 1; i--) {
    const g = tierGeom(i);
    const hemY = g.yTop + g.h * 0.9;
    const fracs = i >= 4 ? [-0.66, 0, 0.66] : i >= 2 ? [-0.52, 0.52] : [0];
    fracs.forEach((f, k) => {
      out.push({
        x: CX + f * g.halfW * 0.86 + (rnd() - 0.5) * 12,
        y: hemY - 18 + (rnd() - 0.5) * 10,
        scale: 0.96 + (i / N) * 0.26 + rnd() * 0.04,
        rot: (rnd() - 0.5) * 12,
        tier: i,
        key: `${i}-${k}`
      });
    });
  }
  /* 아래에서 위로, 가운데에서 바깥으로 채워지도록 정렬 */
  out.sort((a, b) => (b.tier - a.tier) || (Math.abs(a.x - CX) - Math.abs(b.x - CX)));
  SLOTS = out;
  return out;
}
export function slotCount() { return buildSlots().length; }

/* ---------- one crayon bough ---------- */
function tierPath(g, rnd) {
  const { yTop, h } = g;
  const halfL = g.halfW * (0.94 + rnd() * 0.1);
  const halfR = g.halfW * (0.94 + rnd() * 0.1);
  const cx = CX + (rnd() - 0.5) * 8;
  const apexY = yTop + (rnd() - 0.5) * 6;
  const yL = yTop + h * 0.98 + (rnd() - 0.5) * 8;
  const pts = [[cx, apexY]];
  pts.push([cx - halfL * 0.42, yTop + h * 0.58]);
  pts.push([cx - halfL * 0.76, yTop + h * 0.82]);
  pts.push([cx - halfL, yL]);

  const lobes = 3;
  for (let k = 0; k < lobes; k++) {
    const tDip = (k + 0.5) / lobes;
    const tUp = (k + 1) / lobes;
    pts.push([cx - halfL + tDip * (halfL + halfR), yL + 14 + rnd() * 10]);
    if (k < lobes - 1) pts.push([cx - halfL + tUp * (halfL + halfR), yL - 6 - rnd() * 4]);
  }

  pts.push([cx + halfR, yL]);
  pts.push([cx + halfR * 0.76, yTop + h * 0.82]);
  pts.push([cx + halfR * 0.42, yTop + h * 0.58]);
  return pts;
}

function curvePath(pts) {
  const n = pts.length;
  const get = (i) => pts[((i % n) + n) % n];
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])},${r(c1[1])} ${r(c2[0])},${r(c2[1])} ${r(p2[0])},${r(p2[1])}`;
  }
  return `${d}Z`;
}

/* ---------- the tree ---------- */
export function treeSVG({ ornaments = [], open = false, seed = 'han', animate = true } = {}) {
  const rnd = seeded(hashStr(seed));
  const slots = buildSlots();

  /* tiers bottom→top so upper boughs overlap lower ones */
  let tiers = '';
  for (let i = N - 1; i >= 0; i--) {
    const g = tierGeom(i);
    const d = curvePath(tierPath(g, rnd));
    const tilt = (rnd() - 0.5) * 1.6;
    const tone = i % 2 === 0 ? P.green : '#337F52';
    const rimPaths = [
      `M${r(CX - g.halfW * 0.66)},${r(g.yTop + g.h * 0.72)}Q${r(CX - g.halfW * 0.2)},${r(g.yTop + g.h * 0.86)} ${r(CX + g.halfW * 0.16)},${r(g.yTop + g.h * 0.8)}`,
      `M${r(CX - g.halfW * 0.3)},${r(g.yTop + g.h * 0.4)}Q${r(CX + g.halfW * 0.1)},${r(g.yTop + g.h * 0.55)} ${r(CX + g.halfW * 0.52)},${r(g.yTop + g.h * 0.5)}`
    ];
    tiers += `<g class="tier-g" transform="rotate(${r(tilt)} ${CX} ${r(g.yTop + g.h * 0.6)})">
      <path class="tier" d="${d}" fill="${tone}" stroke="${P.greenDark}" stroke-width="3" stroke-linejoin="round"/>
      <path d="${d}" fill="url(#treeHatch)" opacity=".9"/>
      <path d="${d}" fill="none" stroke="${P.greenDark}" stroke-width="1.6" opacity=".55"/>
      ${rimPaths.map(p => `<path d="${p}" fill="none" stroke="${P.greenDeep}" stroke-width="1.6" opacity=".28" stroke-linecap="round"/>`).join('')}
    </g>`;
  }

  /* 전구 줄 — tier 경계를 따라 은은한 전구가 걸린다 (조명 줄 당기기와 연결) */
  const lightStrings = (() => {
    let out = '';
    const rows = [
      { y: TIP + STEP * 2.15, half: 178, n: 13, sag: 10 },
      { y: TIP + STEP * 3.35, half: 238, n: 15, sag: 12 },
      { y: TIP + STEP * 4.55, half: 296, n: 17, sag: 14 }
    ];
    rows.forEach((row, ri) => {
      const x0 = CX - row.half, x1 = CX + row.half;
      let d = `M${r(x0)},${r(row.y)}`;
      d += ` Q${r(CX)},${r(row.y + row.sag * 2.2)} ${r(x1)},${r(row.y)}`;
      out += `<path d="${d}" fill="none" stroke="#B08A3E" stroke-width="1.1" opacity=".28"/>`;
      for (let i = 0; i < row.n; i++) {
        const t = (i + 0.5) / row.n;
        const x = x0 + (x1 - x0) * t;
        const y = row.y + Math.sin(Math.PI * t) * row.sag * 1.05;
        const ld = ((i * 7 + ri * 11) % 23) / 10;
        out += `<circle class="xmas-light halo" cx="${r(x)}" cy="${r(y)}" r="6.4" style="--ld:${ld}s"/>`;
        out += `<circle class="xmas-light" cx="${r(x)}" cy="${r(y)}" r="2.4" style="--ld:${ld}s"/>`;
      }
    });
    return `<g class="lights" aria-hidden="true">${out}</g>`;
  })();

  /* trunk */
  const trunk = `<g class="trunk">
    <path d="M${CX - 22},${BASE - 46} L${CX + 22},${BASE - 46} L${CX + 27},${BASE + 30} L${CX - 27},${BASE + 30} Z" fill="${P.brown}" stroke="${P.brownDark}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M${CX - 9},${BASE - 30}c2,20 1,38 -2,52M${CX + 9},${BASE - 32}c2,18 2,34 0,50" fill="none" stroke="${P.brownDark}" stroke-width="1.6" opacity=".45"/>
  </g>`;

  /* ground — 두 줄의 크레용 밑줄 */
  const ground = `<g class="ground">
    <path d="M18,${BASE + 58} C96,${BASE + 44} 168,${BASE + 66} 244,${BASE + 52} C304,${BASE + 42} 352,${BASE + 62} 386,${BASE + 56} C470,${BASE + 44} 546,${BASE + 66} 622,${BASE + 56}"
      fill="none" stroke="${P.brown}" stroke-width="5.5" stroke-linecap="round" opacity=".82"/>
    <path d="M34,${BASE + 76} C110,${BASE + 66} 182,${BASE + 86} 258,${BASE + 72} C318,${BASE + 62} 366,${BASE + 80} 400,${BASE + 74} C482,${BASE + 64} 556,${BASE + 84} 606,${BASE + 74}"
      fill="none" stroke="${P.brown}" stroke-width="2.6" stroke-linecap="round" opacity=".42"/>
  </g>`;

  /* gold star */
  const star = `<g class="star-topper" transform="translate(${CX},${TIP - 46}) rotate(-6)">
    <path d="M0,-40 L12.6,-12.4 43,-8.4 20.6,11.6 26.4,41 0,26 -26.4,41 -20.6,11.6 -43,-8.4 -12.6,-12.4 Z"
      fill="${P.yellow}" stroke="#C08A22" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M0,-26 L7.6,-7.6 26,-4.6 12.2,7.4 15.6,25.4 0,16 -15.6,25.4 -12.2,7.4 -26,-4.6 -7.6,-7.6 Z"
      fill="#F2C766" opacity=".55"/>
    <path d="M0,-40 v-10" stroke="#C08A22" stroke-width="3" stroke-linecap="round" opacity=".7"/>
  </g>`;

  /* hanging baubles */
  const baubleSpots = [
    { x: CX - 118, y: 372, rr: 13, c: P.red },
    { x: CX + 96, y: 430, rr: 12, c: P.blue },
    { x: CX - 156, y: 486, rr: 11, c: P.yellow },
    { x: CX + 168, y: 556, rr: 12, c: P.red },
    { x: CX - 84, y: 596, rr: 12, c: P.blue },
    { x: CX + 62, y: 640, rr: 11, c: P.yellow }
  ];
  const baubles = baubleSpots.map((b, i) => `
    <g class="bulb" style="--d:${r(i * 0.6)}s">
      <path d="M${b.x},${b.y - b.rr - 14} v10" stroke="#B08A3E" stroke-width="1.4" opacity=".6"/>
      <circle cx="${b.x}" cy="${b.y}" r="${b.rr}" fill="${b.c}" stroke="${b.c === P.yellow ? '#C08A22' : '#B32C17'}" stroke-width="1.8"/>
      <circle cx="${b.x - b.rr * 0.32}" cy="${b.y - b.rr * 0.34}" r="${r(b.rr * 0.3)}" fill="#fff" opacity=".55"/>
    </g>`).join('');

  /* gifts at the base */
  const gifts = `<g class="base-gifts">
    <g transform="translate(${CX - 196},${BASE + 26}) rotate(-3)">
      <path d="M-34,-26h68v52h-68Z" fill="${P.red}" stroke="${P.brownDark}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M-4,-26h8v52h-8Z" fill="${P.paper}"/>
      <path d="M-34,0h68" stroke="${P.paper}" stroke-width="7"/>
    </g>
    <g transform="translate(${CX + 6},${BASE + 34}) scale(.9)">
      <path d="M-26,-22h52v44h-52Z" fill="${P.brown}" stroke="${P.brownDark}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M-26,-10h52" stroke="${P.paper}" stroke-width="5" opacity=".9"/>
    </g>
    <g transform="translate(${CX + 158},${BASE + 14}) rotate(2)">
      <path d="M-44,-34h88v62h-88Z" fill="${P.orange}" stroke="${P.brownDark}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M-44,-22h88" stroke="#D9622A" stroke-width="9"/>
      <path d="M0,-34v62" stroke="${P.paper}" stroke-width="8"/>
      <path d="M0,-34c-14,-19-27,-8-18,4" fill="none" stroke="${P.red}" stroke-width="4" stroke-linecap="round"/>
      <path d="M0,-34c14,-19 27,-8 18,4" fill="none" stroke="${P.red}" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>`;

  /* crayon crumbs — 눈과 스파클 대신 파스텔 부스러기 */
  const crumbs = (() => {
    let s = '';
    const cols = [P.blue, P.blue, P.red, P.yellow];
    for (let i = 0; i < 16; i++) {
      const x = 40 + rnd() * 560;
      const y = 150 + rnd() * 590;
      const c = cols[Math.floor(rnd() * cols.length)];
      s += `<circle cx="${r(x)}" cy="${r(y)}" r="${r(1.8 + rnd() * 1.8)}" fill="${c}" opacity="${r(0.45 + rnd() * 0.3)}"/>`;
    }
    return `<g class="crumbs">${s}</g>`;
  })();

  /* empty-state — 장식이 없을 때 점선 자리 3개 */
  const emptyHints = (() => {
    if (ornaments.length) return '';
    let out = '';
    const picks = slots.filter((s0) => s0.tier >= 2 && s0.tier <= 4).slice(0, 3);
    picks.forEach((s0) => {
      out += `<g class="orn-hint-wrap" transform="translate(${r(s0.x)},${r(s0.y - 6)}) rotate(${r(s0.rot)})" aria-hidden="true">
        <circle class="orn-hint" cx="0" cy="0" r="20"/>
        <path class="orn-hint-mark" d="M0,-8V8M-8,0H8" stroke-linecap="round"/>
      </g>`;
    });
    return `<g class="orn-hints">${out}</g>`;
  })();

  /* ornaments */
  const list = ornaments.slice(0, 40);
  let ornMarkup = '';
  list.forEach((o, idx) => {
    const s = slots[idx % slots.length];
    const ring = Math.floor(idx / slots.length);
    const x = s.x + ring * 12 * (idx % 2 ? 1 : -1);
    const y = s.y + ring * 10;
    const delay = animate ? (idx < 16 ? idx * 0.07 : 0) : 0;
    ornMarkup += `<g class="orn-wrap${o.photo ? ' has-photo' : ''}" data-orn="${idx}" style="--delay:${delay.toFixed(2)}s" transform="translate(${r(x)},${r(y)}) rotate(${r(s.rot)}) scale(${r(s.scale * 0.92)})">
        <title>${esc((o.by || '친구') + ' · ' + (ORNAMENT_META[o.type] || ORNAMENT_META.bauble).name)}</title>
        <path d="M0,-24V-8" stroke="#B08A3E" stroke-width="1.4" opacity=".65"/>
        <g class="orn">${ornamentArt(o.type, idx)}</g>
      </g>`;
  });

  return `
  <svg class="tree-svg ${open ? 'is-open' : ''}" viewBox="0 0 640 860" role="img" aria-label="크리스마스 트리">
    <defs>
      <filter id="crayonTree" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="7" result="w"/>
        <feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="d"/>
        <feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="2" seed="3" result="f"/>
        <feDisplacementMap in="d" in2="f" scale="1.4" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <pattern id="treeHatch" width="9" height="9" patternTransform="rotate(-38)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="9" stroke="#ffffff" stroke-width="2.6" opacity=".2"/>
      </pattern>
    </defs>

    <g filter="url(#crayonTree)">
      ${ground}
      ${trunk}
      <g class="foliage">${tiers}</g>
      ${star}
      ${lightStrings}
      ${baubles}
      ${crumbs}
      ${gifts}
      <g class="ornaments">${ornMarkup}${emptyHints}</g>
    </g>
  </svg>`;
}

export function mountTree(node, opts) {
  node.innerHTML = treeSVG(opts);
  return node;
}

export { ornamentArt as ornamentSVG };
export { ORNAMENT_KINDS };
