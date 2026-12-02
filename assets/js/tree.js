/* 디어모먼트 — 크리스마스 트리 (오일파스텔 · 크레용, pure SVG, deterministic)
   가지마다 방향이 다른 크레용 획, 삐뚤한 테두리, 분필 같은 하이라이트.
   장식은 art.js 의 크레용 장식을 트리 실루엣 위에 매단다. */

import { seeded, hashStr, esc } from './core.js';
import { ornamentArt, ORNAMENT_KINDS, INK } from './art.js';
import { crayonPath, strokes, curve, blob, castShadow, uid } from './crayon.js';

export const ORNAMENT_TYPES = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy', 'pinecone'];

export const ORNAMENT_META = {
  bauble: { name: '방울', tint: '#D8341F' },
  bell: { name: '종', tint: '#EFB63F' },
  sock: { name: '양말', tint: '#D8341F' },
  ribbon: { name: '리본', tint: '#D8341F' },
  star: { name: '별', tint: '#EFB63F' },
  gift: { name: '선물상자', tint: '#E8763A' },
  snow: { name: '눈송이', tint: '#2E5FA3' },
  candy: { name: '캔디', tint: '#D8341F' },
  pinecone: { name: '솔방울', tint: '#7A4A2C' }
};

/* 파스텔 팔레트 */
const P = {
  green: '#2C7047',
  greenMid: '#3B8756',
  greenLight: '#69A96D',
  greenDark: '#1E4E33',
  greenDeep: '#143A26',
  brown: '#7A4A2C',
  brownDark: '#4E2C1A',
  red: '#D8341F',
  redDark: '#A8220F',
  orange: '#E8763A',
  blue: '#2E5FA3',
  yellow: '#EFB63F',
  cream: '#FBF3DE',
  paper: '#FBF7EE'
};

const N = 6;
const CX = 320;
const TIP = 96;
const BASE = 726;
const STEP = (BASE - TIP) / N;

const r = (v) => Math.round(v * 100) / 100;
const lerp = (a, b, t) => a + (b - a) * t;

function tierGeom(i) {
  return { yTop: TIP + i * STEP, h: STEP * 1.42, halfW: 58 + i * 40.5 };
}

/* ---------- 장식을 매다는 자리 ---------- */
let SLOTS = null;
function buildSlots() {
  if (SLOTS) return SLOTS;
  const rnd = seeded(20261225);
  const out = [];
  for (let i = N - 1; i >= 1; i--) {
    const g = tierGeom(i);
    const hemY = g.yTop + g.h * 0.82;
    const fracs = i >= 4 ? [-0.62, 0.02, 0.62] : i >= 2 ? [-0.46, 0.5] : [-0.16];
    fracs.forEach((f, k) => {
      out.push({
        x: CX + f * g.halfW * 0.92 + (rnd() - 0.5) * 10,
        y: hemY - 20 + (rnd() - 0.5) * 12,
        scale: 0.98 + (i / N) * 0.22 + rnd() * 0.05,
        rot: (rnd() - 0.5) * 10,
        tier: i,
        key: `${i}-${k}`
      });
    });
  }
  out.sort((a, b) => (b.tier - a.tier) || (Math.abs(a.x - CX) - Math.abs(b.x - CX)));
  SLOTS = out;
  return out;
}
export function slotCount() { return buildSlots().length; }

/* ---------- 한 겹의 가지 ---------- */
function tierPath(g, rnd, idx) {
  const { yTop, h } = g;
  const halfL = g.halfW * (0.95 + rnd() * 0.09);
  const halfR = g.halfW * (0.95 + rnd() * 0.09);
  const cx = CX + (rnd() - 0.5) * 6;
  const apexY = yTop + STEP * 0.18 + (rnd() - 0.5) * 4;
  const yL = yTop + h * 0.99 + (rnd() - 0.5) * 5;
  const pts = [[cx, apexY]];
  /* 왼쪽 위에서 아래로 — 바늘잎이 살짝 튀어나오게 */
  pts.push([cx - halfL * 0.3, yTop + h * 0.48]);
  pts.push([cx - halfL * 0.62, yTop + h * 0.72]);
  pts.push([cx - halfL * 0.86, yTop + h * 0.86]);
  pts.push([cx - halfL, yL]);
  /* 아래 가장자리 — 둥글게 늘어진 스커트 */
  const lobes = idx % 2 === 0 ? 5 : 4;
  for (let k = 0; k < lobes; k++) {
    const t0 = (k + 0.5) / lobes;
    const t1 = (k + 1) / lobes;
    const xm = cx - halfL + t0 * (halfL + halfR);
    const ym = yL + 16 + rnd() * 14;
    pts.push([xm, ym]);
    if (k < lobes - 1) {
      const xu = cx - halfL + t1 * (halfL + halfR);
      pts.push([xu, yL - 4 - rnd() * 7]);
    }
  }
  pts.push([cx + halfR, yL]);
  pts.push([cx + halfR * 0.86, yTop + h * 0.86]);
  pts.push([cx + halfR * 0.62, yTop + h * 0.72]);
  pts.push([cx + halfR * 0.3, yTop + h * 0.48]);
  return curve(pts, true);
}

/* 바늘잎 결 — 가지 아래로 짧게 뻗는 획 */
function needles(g, rnd) {
  const { yTop, h } = g;
  let out = '';
  const rows = 4;
  for (let row = 0; row < rows; row++) {
    const t = 0.55 + row * 0.13;
    const y = yTop + h * t;
    const half = g.halfW * (0.35 + row * 0.2);
    const n = 7 + row * 3;
    for (let i = 0; i < n; i++) {
      const x = CX - half + (i / (n - 1)) * half * 2 + (rnd() - 0.5) * 8;
      const len = 9 + rnd() * 11;
      const dx = (rnd() - 0.5) * 6;
      out += `<path d="M${r(x)},${r(y)}l${r(dx)},${r(len)}" stroke="${rnd() > 0.5 ? P.greenDark : P.greenMid}" stroke-width="${r(1.6 + rnd() * 1.4)}" opacity="${r(0.3 + rnd() * 0.3)}" stroke-linecap="round"/>`;
    }
  }
  return out;
}

/* ---------- 트리 ---------- */
export function treeSVG({ ornaments = [], open = false, seed = 'han', animate = true } = {}) {
  const rnd = seeded(hashStr(seed));
  const slots = buildSlots();

  /* 받침 그림자 */
  const shadow = castShadow(CX + 8, BASE + 64, 250, 30, { opacity: 0.24 });

  /* 가지 — 아래에서 위로 */
  let tiers = '';
  for (let i = N - 1; i >= 0; i--) {
    const g = tierGeom(i);
    const d = tierPath(g, rnd, i);
    const tilt = (rnd() - 0.5) * 1.2;
    const box = { x: CX - g.halfW - 10, y: g.yTop, w: g.halfW * 2 + 20, h: g.h * 1.1 };
    const tone = [P.green, P.greenMid][i % 2];
    const shades = i % 2
      ? [P.greenDark, P.green, P.greenMid, P.greenLight, P.greenLight]
      : [P.greenDeep, P.greenDark, P.greenMid, P.green];
    /* 왼쪽 위에서 들어오는 빛 — 크림색 분필 획 */
    const hi = `<path d="M${r(CX - g.halfW * 0.74)},${r(g.yTop + g.h * 0.55)}Q${r(CX - g.halfW * 0.42)},${r(g.yTop + g.h * 0.82)} ${r(CX - g.halfW * 0.2)},${r(g.yTop + g.h * 0.9)}"
        fill="none" stroke="${P.cream}" stroke-width="7" opacity=".5" stroke-linecap="round"/>
      <path d="M${r(CX - g.halfW * 0.5)},${r(g.yTop + g.h * 0.34)}Q${r(CX - g.halfW * 0.26)},${r(g.yTop + g.h * 0.55)} ${r(CX - g.halfW * 0.06)},${r(g.yTop + g.h * 0.62)}"
        fill="none" stroke="${P.cream}" stroke-width="4.5" opacity=".35" stroke-linecap="round"/>`;
    /* 오른쪽 아래 그늘 */
    const sh = `<path d="M${r(CX + g.halfW * 0.3)},${r(g.yTop + g.h * 0.6)}Q${r(CX + g.halfW * 0.6)},${r(g.yTop + g.h * 0.82)} ${r(CX + g.halfW * 0.92)},${r(g.yTop + g.h * 0.9)}"
        fill="none" stroke="${P.greenDeep}" stroke-width="9" opacity=".4" stroke-linecap="round"/>`;

    tiers += `<g class="tier-g" transform="rotate(${r(tilt)} ${CX} ${r(g.yTop + g.h * 0.6)})">
      ${crayonPath(d, box, rnd, {
        fill: tone, shades, angle: -50 + i * 5, gap: 7.6, outline: P.greenDeep,
        outlineW: 4.4, highlight: hi, shadow: sh, grainOp: 0.22,
        opacity: [0.45, 0.85]
      })}
      <g class="needles">${needles(g, rnd)}</g>
      ${snowOnTier(g, rnd)}
    </g>`;
  }

  /* 전구 줄 — 처진 줄에 큰 전구가 성기게 */
  const lightStrings = (() => {
    let out = '';
    const rows = [
      { y: TIP + STEP * 1.98, half: 118, n: 6, sag: 12, r: 6.2 },
      { y: TIP + STEP * 3.2, half: 178, n: 7, sag: 14, r: 6.8 },
      { y: TIP + STEP * 4.4, half: 246, n: 8, sag: 16, r: 7.4 }
    ];
    rows.forEach((row, ri) => {
      const x0 = CX - row.half, x1 = CX + row.half;
      out += `<path d="M${r(x0)},${r(row.y)} Q${r(CX)},${r(row.y + row.sag * 2.4)} ${r(x1)},${r(row.y)}"
        fill="none" stroke="#A9713B" stroke-width="2.4" opacity=".55" stroke-linecap="round"/>`;
      for (let i = 0; i < row.n; i++) {
        const t = (i + 0.5) / row.n;
        const x = x0 + (x1 - x0) * t;
        const y = row.y + Math.sin(Math.PI * t) * row.sag * 1.2;
        const ld = ((i * 7 + ri * 11) % 23) / 10;
        const rr = row.r * (0.9 + ((i * 5 + ri) % 3) * 0.08);
        out += `<g class="xmas-light bulb" style="--ld:${ld}s">
          <circle cx="${r(x)}" cy="${r(y + 7)}" r="${r(rr * 3.2)}" fill="url(#crayonGlow)" class="halo"/>
          <path d="M${r(x)},${r(y - 4)}v4" stroke="#B98A4A" stroke-width="1.8" opacity=".75"/>
          <path d="${blob(x, y + 6, rr, rr * 1.16, rnd, { lobes: 8, amp: 0.1 })}" fill="${i % 3 === 1 ? '#FFE9B2' : '#FFD07A'}" stroke="#D89A34" stroke-width="1.6"/>
          <path d="M${r(x - rr * 0.45)},${r(y + 2.4)} q${r(rr * 0.5)},${r(-rr * 0.45)} ${r(rr * 0.95)},${r(-rr * 0.1)}" fill="none" stroke="#FFF8E2" stroke-width="2" opacity=".95" stroke-linecap="round"/>
          <circle cx="${r(x + rr * 0.2)}" cy="${r(y + rr * 1.28)}" r="${r(rr * 0.24)}" fill="#FFB44A" opacity=".85"/>
        </g>`;
      }
    });
    return `<g class="lights" aria-hidden="true">${out}</g>`;
  })();

  /* 줄기 */
  const trunk = `<g class="trunk">
    <path d="M${CX - 26},${BASE - 54} Q${CX},${BASE - 60} ${CX + 26},${BASE - 54} L${CX + 31},${BASE + 30} Q${CX},${BASE + 38} ${CX - 31},${BASE + 30} Z"
      fill="${P.brown}" stroke="${P.brownDark}" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M${CX - 12},${BASE - 40}c2,22 1,40 -2,56M${CX + 10},${BASE - 42}c2,20 2,36 0,54" fill="none" stroke="${P.brownDark}" stroke-width="2" opacity=".45" stroke-linecap="round"/>
  </g>`;

  /* 바닥 — 크레용 낙서 */
  const ground = `<g class="ground">
    <path d="M14,${BASE + 52} C92,${BASE + 38} 168,${BASE + 60} 246,${BASE + 46} C306,${BASE + 36} 352,${BASE + 56} 388,${BASE + 50} C472,${BASE + 38} 548,${BASE + 60} 626,${BASE + 50}"
      fill="none" stroke="${P.brown}" stroke-width="6" stroke-linecap="round" opacity=".8"/>
    <path d="M30,${BASE + 70} C108,${BASE + 60} 184,${BASE + 80} 260,${BASE + 66} C318,${BASE + 56} 366,${BASE + 74} 402,${BASE + 68} C484,${BASE + 58} 558,${BASE + 78} 610,${BASE + 68}"
      fill="none" stroke="${P.brown}" stroke-width="2.8" stroke-linecap="round" opacity=".4"/>
  </g>`;

  /* 꼭대기 별 */
  const star = `<g class="star-topper" transform="translate(${CX},${TIP - 40}) rotate(-7)">
    <circle cx="0" cy="0" r="52" fill="url(#crayonGlow)" opacity=".7"/>
    <path d="M0,-42 L12.4,-13.4 43,-9.6 20.4,11.8 26.6,42 0,27.2 -26.6,42 -20.4,11.8 -43,-9.6 -12.4,-13.4 Z"
      fill="${P.yellow}" stroke="#C08A22" stroke-width="4" stroke-linejoin="round"/>
    <path d="M0,-30 L8,-9.6 27,-6.8 12.8,6.6 16.4,27 0,17.4 -16.4,27 -12.8,6.6 -27,-6.8 -8,-9.6 Z"
      fill="#F7D06A" opacity=".75"/>
    <path d="M-6,-24 L-2,-12" stroke="#FFF6D8" stroke-width="4" opacity=".7" stroke-linecap="round"/>
    <path d="M0,-42 v-12" stroke="#C08A22" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    <g stroke="#EFB63F" stroke-width="3.4" stroke-linecap="round" opacity=".85">
      <path d="M-52,-18 l-11,-6"/><path d="M52,-18 l11,-6"/>
      <path d="M-58,12 l-13,2"/><path d="M58,12 l13,2"/>
    </g>
  </g>`;

  /* 달아 둔 방울 — 가지 끝에 자연스럽게 */
  const baubleCols = [
    [P.red, P.redDark], [P.blue, '#1E4173'], [P.yellow, '#C08A22']
  ];
  const baubleSpots = [];
  [1, 2, 3, 4].forEach((tier, k) => {
    const g = tierGeom(tier);
    const hem = g.yTop + g.h * 0.99;
    const sides = k % 2 ? [-0.58, 0.62] : [0.55, -0.6];
    sides.forEach((f, j) => {
      baubleSpots.push({
        x: CX + f * g.halfW * 0.9,
        y: hem - 16 - ((k + j) % 3) * 9,
        rr: 14 + ((k + j) % 3) * 1.6,
        c: baubleCols[(k + j + tier) % baubleCols.length][0],
        edge: baubleCols[(k + j + tier) % baubleCols.length][1]
      });
    });
  });
  const baubles = baubleSpots.slice(0, 6).map((b, i) => `
    <g class="bulb" style="--d:${r(i * 0.6)}s">
      <path d="M${r(b.x)},${r(b.y - b.rr - 18)} q-2,10 0,18" stroke="#A9713B" stroke-width="2" fill="none" opacity=".8"/>
      <circle cx="${r(b.x)}" cy="${r(b.y)}" r="${b.rr}" fill="${b.c}" stroke="${b.edge}" stroke-width="3.2"/>
      <path d="M${r(b.x - b.rr * 0.6)},${r(b.y + b.rr * 0.24)} a${r(b.rr * 0.74)},${r(b.rr * 0.74)} 0 0 0 ${r(b.rr * 0.92)},${r(b.rr * 0.48)}" fill="none" stroke="${b.edge}" stroke-width="3" opacity=".5"/>
      <ellipse cx="${r(b.x - b.rr * 0.34)}" cy="${r(b.y - b.rr * 0.38)}" rx="${r(b.rr * 0.31)}" ry="${r(b.rr * 0.25)}" fill="#FFF8E8" opacity=".85" transform="rotate(-28 ${r(b.x - b.rr * 0.34)} ${r(b.y - b.rr * 0.38)})"/>
      <rect x="${r(b.x - 3.6)}" y="${r(b.y - b.rr - 6)}" width="7.2" height="5.4" rx="1.8" fill="#C99A4E" stroke="#8A6329" stroke-width="1.3"/>
    </g>`).join('');

  /* 밑동 선물 */
  const gifts = `<g class="base-gifts">
    <g transform="translate(${CX - 202},${BASE + 18}) rotate(-4)">
      <path d="${curve([[ -36, -28 ], [ 6, -32 ], [ 36, -27 ], [ 38, 26 ], [ 0, 30 ], [ -34, 26 ]], true)}" fill="${P.red}" stroke="${P.brownDark}" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M-5,-30v58" stroke="${P.cream}" stroke-width="7"/>
      <path d="M-36,0h74" stroke="${P.cream}" stroke-width="7"/>
      <path d="M-5,-30c-14,-16 -24,-4 -12,4 8,6 14,0 17,-4" fill="${P.cream}" stroke="${P.brownDark}" stroke-width="2.4"/>
      <path d="M-5,-30c14,-16 24,-4 12,4 -8,6 -14,0 -17,-4" fill="${P.cream}" stroke="${P.brownDark}" stroke-width="2.4"/>
      <path d="M-30,10 l60,0" stroke="${P.redDark}" stroke-width="3" opacity=".4"/>
    </g>
    <g transform="translate(${CX + 6},${BASE + 30}) scale(.92)">
      <path d="${curve([[ -28, -24 ], [ 4, -27 ], [ 28, -24 ], [ 30, 22 ], [ 0, 25 ], [ -28, 22 ]], true)}" fill="${P.brown}" stroke="${P.brownDark}" stroke-width="3.2"/>
      <path d="M-28,-8h58" stroke="${P.cream}" stroke-width="5.4" opacity=".9"/>
      <path d="M-6,-26v48" stroke="${P.orange}" stroke-width="5.4" opacity=".85"/>
    </g>
    <g transform="translate(${CX + 168},${BASE + 8}) rotate(2)">
      <path d="${curve([[ -46, -36 ], [ 8, -41 ], [ 46, -35 ], [ 48, 30 ], [ 0, 34 ], [ -45, 30 ]], true)}" fill="${P.orange}" stroke="${P.brownDark}" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M-46,-24h94" stroke="#C9561F" stroke-width="9"/>
      <path d="M0,-38v72" stroke="${P.cream}" stroke-width="8"/>
      <path d="M0,-38c-16,-20 -30,-8 -20,5" fill="none" stroke="${P.red}" stroke-width="6" stroke-linecap="round"/>
      <path d="M0,-38c16,-20 30,-8 20,5" fill="none" stroke="${P.red}" stroke-width="6" stroke-linecap="round"/>
      <path d="M-14,8 h28" stroke="#FFD9B8" stroke-width="3" opacity=".5" stroke-linecap="round"/>
    </g>
  </g>`;

  /* 크레용 부스러기 */
  const crumbs = (() => {
    let s = '';
    const cols = [P.blue, P.red, P.yellow, P.greenLight, P.orange];
    for (let i = 0; i < 18; i++) {
      const x = 46 + rnd() * 548;
      const y = 140 + rnd() * 590;
      const c = cols[Math.floor(rnd() * cols.length)];
      s += `<circle cx="${r(x)}" cy="${r(y)}" r="${r(1.6 + rnd() * 2.2)}" fill="${c}" opacity="${r(0.4 + rnd() * 0.35)}"/>`;
    }
    return `<g class="crumbs">${s}</g>`;
  })();

  /* 빈 자리 안내 */
  const emptyHints = (() => {
    if (ornaments.length) return '';
    let out = '';
    const picks = slots.filter((s0) => s0.tier >= 2 && s0.tier <= 4).slice(0, 3);
    picks.forEach((s0) => {
      out += `<g class="orn-hint-wrap" transform="translate(${r(s0.x)},${r(s0.y - 6)}) rotate(${r(s0.rot)})" aria-hidden="true">
        <circle class="orn-hint" cx="0" cy="0" r="19"/>
        <path class="orn-hint-mark" d="M0,-7V7M-7,0H7" stroke-linecap="round"/>
      </g>`;
    });
    return `<g class="orn-hints">${out}</g>`;
  })();

  /* 장식 */
  const list = ornaments.slice(0, 40);
  let ornMarkup = '';
  list.forEach((o, idx) => {
    const s = slots[idx % slots.length];
    const ring = Math.floor(idx / slots.length);
    const x = s.x + ring * 12 * (idx % 2 ? 1 : -1);
    const y = s.y + ring * 10;
    const delay = animate ? (idx < 16 ? idx * 0.07 : 0) : 0;
    ornMarkup += `<g class="orn-wrap${o.photo ? ' has-photo' : ''}" data-orn="${idx}" style="--delay:${delay.toFixed(2)}s" transform="translate(${r(x)},${r(y)}) rotate(${r(s.rot)}) scale(${r(s.scale * 0.94)})">
        <title>${esc((o.by || '친구') + ' · ' + (ORNAMENT_META[o.type] || ORNAMENT_META.bauble).name)}</title>
        <path d="M0,-24V-8" stroke="#A9713B" stroke-width="1.8" opacity=".7"/>
        <g class="orn">${ornamentArt(o.type, idx)}</g>
      </g>`;
  });

  return `
  <svg class="tree-svg ${open ? 'is-open' : ''}" viewBox="0 0 640 860" role="img" aria-label="크리스마스 트리">
    ${crayonTreeDefs()}
    <g class="tree-art" filter="url(#treeWobble)">
      ${shadow}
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

/* 가지 위 눈 — 위쪽 표면에만 짧게 */
function snowOnTier(g, rnd) {
  let s = '';
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = CX - g.halfW * 0.55 + t * g.halfW * 1.1 + (rnd() - 0.5) * 14;
    const y = g.yTop + g.h * (0.42 + Math.abs(t - 0.5) * 0.9) + (rnd() - 0.5) * 6;
    s += `<path d="M${r(x)},${r(y)}q${r(4 + rnd() * 5)},${r(-2 - rnd() * 2)} ${r(11 + rnd() * 8)},${r(-1 - rnd() * 2)}" fill="none" stroke="${P.cream}" stroke-width="${r(2.6 + rnd() * 2.4)}" opacity="${r(0.28 + rnd() * 0.22)}" stroke-linecap="round"/>`;
  }
  return `<g class="snow-dust">${s}</g>`;
}

function crayonTreeDefs() {
  return `<defs>
    <filter id="treeWobble" x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency=".02 .028" numOctaves="3" seed="7" result="w"/>
      <feDisplacementMap in="SourceGraphic" in2="w" scale="4.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="crayonGrain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="8" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".85" intercept="-.1"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="crayonBlur" x="-30%" y="-60%" width="160%" height="220%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <radialGradient id="crayonGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#FFE7A8" stop-opacity=".95"/>
      <stop offset=".45" stop-color="#FFD37E" stop-opacity=".4"/>
      <stop offset="1" stop-color="#FFC96B" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
}

export function mountTree(node, opts) {
  node.innerHTML = treeSVG(opts);
  return node;
}

export { ornamentArt as ornamentSVG };
export { ORNAMENT_KINDS };
