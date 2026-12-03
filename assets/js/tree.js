/* 디어모먼트 — 크리스마스 트리 (오일파스텔 · 크레용, pure SVG, deterministic)
   가지마다 방향이 다른 크레용 획, 삐뚤한 테두리, 분필 같은 하이라이트.
   장식은 art.js 의 크레용 장식을 트리 실루엣 위에 매단다. */

import { seeded, hashStr, esc } from './core.js';
import { ornamentArt, ORNAMENT_KINDS, INK } from './art.js';
import { crayonPath, crayonLine, strokes, curve, blob, castShadow, uid } from './crayon.js';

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
        x: CX + f * g.halfW * 0.92 + (rnd() - 0.5) * 12,
        y: hemY - 20 + (rnd() - 0.5) * 14.4,
        scale: 0.98 + (i / N) * 0.22 + rnd() * 0.06,
        rot: (rnd() - 0.5) * 12,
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
  const halfL = g.halfW * (0.94 + rnd() * 0.11);
  const halfR = g.halfW * (0.94 + rnd() * 0.11);
  const cx = CX + (rnd() - 0.5) * 7.4;
  const apexY = yTop + STEP * 0.18 + (rnd() - 0.5) * 4.8;
  const yL = yTop + h * 0.99 + (rnd() - 0.5) * 6;
  const pts = [[cx, apexY]];
  /* 왼쪽 위에서 아래로 — 바늘잎이 살짝 튀어나오게 */
  pts.push([cx - halfL * 0.3, yTop + h * 0.48]);
  pts.push([cx - halfL * 0.62, yTop + h * 0.72]);
  pts.push([cx - halfL * 0.86, yTop + h * 0.86]);
  pts.push([cx - halfL, yL]);
  /* 아래 가장자리 — 둥글게 늘어진 스커트 */
  /* 유치원 그림의 전나무는 가지 끝을 크게 세어 넘긴다 — 스커트 물결을 4~3개로 줄였다 */
  const lobes = idx % 2 === 0 ? 4 : 3;
  for (let k = 0; k < lobes; k++) {
    const t0 = (k + 0.5) / lobes;
    const t1 = (k + 1) / lobes;
    const xm = cx - halfL + t0 * (halfL + halfR);
    const ym = yL + 16 + rnd() * 17;
    pts.push([xm, ym]);
    if (k < lobes - 1) {
      const xu = cx - halfL + t1 * (halfL + halfR);
      pts.push([xu, yL - 4 - rnd() * 8.6]);
    }
  }
  pts.push([cx + halfR, yL]);
  pts.push([cx + halfR * 0.86, yTop + h * 0.86]);
  pts.push([cx + halfR * 0.62, yTop + h * 0.72]);
  pts.push([cx + halfR * 0.3, yTop + h * 0.48]);
  return curve(pts, true);
}

/* 바늘잎 결 — 가지 아래로 짧게 뻗는 획.
   2026-12-03: 줄·개수를 줄이고 길이를 짧게 잡아, 트리 안쪽이 잔획으로 덮이던 것을
   정리했다. 획은 가운데를 피해 바깥으로 살짝 벌어지고, 굵기·진하기도 한 단계 낮췄다.
   획은 가지 속이 아니라 아래 가장자리 쪽에 몰아 둔다 — 잎끝이 삐죽한 결로 읽힌다. */
function needles(g, rnd) {
  const { yTop, h } = g;
  let out = '';
  const rows = [
    { t: 0.76, half: 0.72, n: 4 },
    { t: 0.9, half: 0.86, n: 6 },
    { t: 1.02, half: 0.94, n: 9 }
  ];
  rows.forEach((row) => {
    const y = yTop + h * row.t;
    const half = g.halfW * row.half;
    const gap = (half * 2) / Math.max(1, row.n - 1);
    for (let i = 0; i < row.n; i++) {
      const x = CX - half + i * gap + (rnd() - 0.5) * gap * 0.5;
      if (Math.abs(x - CX) < 14) continue;          /* 가운데 뭉침 방지 */
      const out2 = (x - CX) / Math.max(1, half);     /* -1..1 */
      const len = 6 + rnd() * 5;
      const dx = out2 * (2 + rnd() * 3) + (rnd() - 0.5) * 2;
      const dy = len + (rnd() - 0.5) * 2;
      out += `<path d="M${r(x)},${r(y)}l${r(dx)},${r(dy)}" stroke="${rnd() > 0.55 ? P.greenDark : P.greenMid}" stroke-width="${r(1.7 + rnd() * 1.4)}" opacity="${r(0.22 + rnd() * 0.2)}" stroke-linecap="round"/>`;
    }
  });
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
    const tilt = (rnd() - 0.5) * 1.5;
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
        fill: tone, shades, angle: -50 + i * 5, gap: 11, outline: '#1B4630',
        outlineW: 4.0, highlight: hi, shadow: sh, grainOp: 0.14,
        opacity: [0.34, 0.72], cross: 34 + i * 4, gapN: 20, strokeW: [6, 12]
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
      /* 줄도 한 붓으로 긋지 않는다 — 몇 토막으로 끊어 긋고 중간이 처진다 */
      const wire = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const x = x0 + (x1 - x0) * t;
        const y = row.y + Math.sin(Math.PI * t) * row.sag * 1.2;
        wire.push([x, y]);
      }
      out += crayonLine(wire, rnd, { color: '#A9713B', w: 2.6, opacity: 0.6, wobble: 0.8 });
      for (let i = 0; i < row.n; i++) {
        const t = (i + 0.5) / row.n;
        const x = x0 + (x1 - x0) * t;
        const y = row.y + Math.sin(Math.PI * t) * row.sag * 1.2;
        const ld = ((i * 7 + ri * 11) % 23) / 10;
        const rr = row.r * (0.9 + ((i * 5 + ri) % 3) * 0.08);
        out += `<g class="xmas-light bulb" style="--ld:${ld}s">
          <circle cx="${r(x)}" cy="${r(y + 7)}" r="${r(rr * 2.3)}" fill="url(#crayonGlow)" class="halo" opacity=".55"/>
          <path d="M${r(x)},${r(y - 4)}v4" stroke="#B98A4A" stroke-width="1.8" opacity=".75"/>
          <path d="${blob(x, y + 6, rr, rr * 1.16, rnd, { lobes: 8, amp: 0.12 })}" fill="${i % 3 === 1 ? '#FFF1CE' : '#FFE2A8'}" stroke="#D89A34" stroke-width="1.6"/>
          <path d="M${r(x - rr * 0.45)},${r(y + 2.4)} q${r(rr * 0.5)},${r(-rr * 0.45)} ${r(rr * 0.95)},${r(-rr * 0.1)}" fill="none" stroke="#FFFDF2" stroke-width="2" opacity=".95" stroke-linecap="round"/>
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

  /* 꼭대기 별 — 크레용으로 칠한 별 (꼭대기가 잘리지 않게 y 를 조금 넓혔다) */
  const starD = (() => {
    const R = 44, r2 = 17.6, cx = 0, cy = 0, rot = -Math.PI / 2;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r2 : R;
      const a = rot + (i * Math.PI) / 5 + (rnd() - 0.5) * 0.042;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    return curve(pts, true);
  })();
  const star = `<g class="star-topper" transform="translate(${CX},${TIP - 34}) rotate(-7)">
    <circle cx="0" cy="0" r="46" fill="url(#crayonGlow)" opacity=".5"/>
    ${crayonPath(starD, { x: -46, y: -46, w: 92, h: 92 }, rnd, {
      fill: P.yellow, shades: ['#D99B23', P.yellow, '#FFE49B'], angle: -38, gap: 4.6,
      outline: '#B8811C', outlineW: 3.4, opacity: [0.4, 0.82], gapN: 10, grain: false,
      highlight: `<path d="M-16,-4 L-6,-16" fill="none" stroke="#FFF8E2" stroke-width="6" stroke-linecap="round" opacity=".8"/>`
    })}
    <path d="M0,-46 v-9" stroke="#C08A22" stroke-width="4" stroke-linecap="round" opacity=".75"/>
    <g stroke="#E9AE37" stroke-width="3.2" stroke-linecap="round" opacity=".8">
      <path d="M-52,-16 l-9,-6"/><path d="M52,-16 l9,-6"/>
      <path d="M-56,12 l-10,3"/><path d="M56,12 l10,3"/>
    </g>
  </g>`;

  /* 달아 둔 방울 — 가지 끝에 자연스럽게.
     2026-12-03: 밋밋한 원 대신 크레용으로 칠한 유리구 — 종이 틈·겹획·고리까지 */
  const baubleCols = [
    [P.red, P.redDark, '#F2735B'],
    [P.blue, '#1E4173', '#7FA3D6'],
    [P.yellow, '#C08A22', '#FFE39B']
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
        edge: baubleCols[(k + j + tier) % baubleCols.length][1],
        light: baubleCols[(k + j + tier) % baubleCols.length][2]
      });
    });
  });
  const baubles = baubleSpots.slice(0, 6).map((b, i) => {
    const d = blob(b.x, b.y, b.rr, b.rr * 1.02, rnd, { lobes: 11, amp: 0.055 });
    const box = { x: b.x - b.rr - 5, y: b.y - b.rr - 5, w: b.rr * 2 + 10, h: b.rr * 2 + 10 };
    const hi = `<path d="M${r(b.x - b.rr * 0.5)},${r(b.y - b.rr * 0.16)}a${r(b.rr * 0.42)},${r(b.rr * 0.5)} 0 0 1 ${r(b.rr * 0.3)},${r(-b.rr * 0.46)}" fill="none" stroke="#FFFDF6" stroke-width="${r(b.rr * 0.22)}" stroke-linecap="round" opacity=".85"/>`;
    const sh = `<path d="M${r(b.x + b.rr * 0.4)},${r(b.y - b.rr * 0.7)}a${r(b.rr * 0.9)},${r(b.rr * 0.95)} 0 0 1 0,${r(b.rr * 1.35)}" fill="none" stroke="${b.edge}" stroke-width="${r(b.rr * 0.5)}" stroke-linecap="round" opacity=".45"/>`;
    return `
    <g class="bulb" style="--d:${r(i * 0.6)}s">
      <path d="M${r(b.x)},${r(b.y - b.rr - 18)} q-2,10 0,18" stroke="#A9713B" stroke-width="2" fill="none" opacity=".8"/>
      ${crayonPath(d, box, rnd, {
        fill: b.c, shades: [b.edge, b.c, b.light], angle: -42, gap: 4.2,
        outline: b.edge, outlineW: 2.3, opacity: [0.4, 0.8],
        highlight: hi, shadow: sh, gapN: 9, grain: false
      })}
      <rect x="${r(b.x - 3.8)}" y="${r(b.y - b.rr - 6.4)}" width="7.6" height="5.6" rx="1.9" fill="#C99A4E" stroke="#8A6329" stroke-width="1.3"/>
    </g>`;
  }).join('');

  /* 밑동 선물 — 상자는 크레용으로 칠하고 리본만 또렷하게 */
  const giftBox = (cx, cy, w, h, rot, fill, shades, edge, ribbon, ribbonW) => {
    const d = curve([[-w, -h], [w * 0.2, -h * 1.12], [w, -h], [w * 1.06, h], [0, h * 1.1], [-w * 0.94, h]], true);
    const box = { x: cx - w - 10, y: cy - h - 10, w: w * 2 + 20, h: h * 2 + 20 };
    return `<g transform="translate(${cx},${cy}) rotate(${rot})">
      ${crayonPath(d, box, rnd, {
        fill, shades, angle: -52, gap: 5.4, outline: edge, outlineW: 3.2,
        opacity: [0.42, 0.82], gapN: 12, grain: false,
        highlight: `<path d="M${-w * 0.8},${-h * 0.6} L${w * 0.5},${-h * 0.86}" stroke="#FFFFFF" stroke-width="3" opacity=".35" stroke-linecap="round" fill="none"/>`
      })}
      <path d="M${-6},${-h - 4}v${h * 2 + 8}" stroke="${ribbon}" stroke-width="${ribbonW}" stroke-linecap="round"/>
      <path d="M${-w * 0.96},${h * 0.12}h${w * 1.94}" stroke="${ribbon}" stroke-width="${ribbonW * 0.9}" stroke-linecap="round"/>
    </g>`;
  };
  const gifts = `<g class="base-gifts">
    <g transform="translate(${CX - 202},${BASE + 20}) rotate(-4)">
      ${giftBox(0, 0, 36, 28, 0, P.red, [P.redDark, P.red, '#EF6A4A'], P.brownDark, P.cream, 7)}
      <path d="M-5,-30c-14,-16 -24,-4 -12,4 8,6 14,0 17,-4" fill="${P.cream}" stroke="${P.brownDark}" stroke-width="2.4"/>
      <path d="M-5,-30c14,-16 24,-4 12,4 -8,6 -14,0 -17,-4" fill="${P.cream}" stroke="${P.brownDark}" stroke-width="2.4"/>
    </g>
    <g transform="translate(${CX + 6},${BASE + 32}) scale(.92)">
      ${giftBox(0, 0, 28, 24, 0, P.brown, ['#5E3620', P.brown, '#9A6440'], P.brownDark, P.cream, 5.4)}
    </g>
    <g transform="translate(${CX + 168},${BASE + 10}) rotate(2)">
      ${giftBox(0, 0, 46, 35, 0, P.orange, ['#C9561F', P.orange, '#F49C63'], P.brownDark, P.cream, 8)}
      <path d="M0,-38c-16,-20 -30,-8 -20,5" fill="none" stroke="${P.red}" stroke-width="6" stroke-linecap="round"/>
      <path d="M0,-38c16,-20 30,-8 20,5" fill="none" stroke="${P.red}" stroke-width="6" stroke-linecap="round"/>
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
  <svg class="tree-svg ${open ? 'is-open' : ''}" viewBox="0 -46 640 912" role="img" aria-label="크리스마스 트리">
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

/* 가지 위 결 — 크림색 긴 획은 긁힌 자국처럼 보여서 짧은 옅은 결로 바꿨다 */
function snowOnTier(g, rnd) {
  let s = '';
  const n = 4;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = CX - g.halfW * 0.5 + t * g.halfW * 1.0 + (rnd() - 0.5) * 14.4;
    const y = g.yTop + g.h * (0.46 + Math.abs(t - 0.5) * 0.8) + (rnd() - 0.5) * 9.6;
    s += `<path d="M${r(x)},${r(y)}q${r(3 + rnd() * 3)},${r(-1.4 - rnd())} ${r(6 + rnd() * 4)},${r(-0.8 - rnd())}" fill="none" stroke="#8FC49A" stroke-width="${r(1.6 + rnd() * 1.4)}" opacity="${r(0.18 + rnd() * 0.18)}" stroke-linecap="round"/>`;
  }
  return `<g class="snow-dust">${s}</g>`;
}

function crayonTreeDefs() {
  return `<defs>
    <filter id="treeWobble" x="-6%" y="-6%" width="112%" height="112%">
      <feTurbulence type="fractalNoise" baseFrequency=".02 .028" numOctaves="3" seed="7" result="w"/>
      <feDisplacementMap in="SourceGraphic" in2="w" scale="5.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="crayonGrain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="8" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".85" intercept="-.1"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <!-- 종이 결에 눌린 흰 점 — 크레용칠이 100% 차지 않게 한다 -->
    <filter id="crayonTooth" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="2" seed="17" result="t"/>
      <feColorMatrix in="t" type="saturate" values="0" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.15 0 0 0 -0.58" result="a"/>
      <feComposite in="SourceGraphic" in2="a" operator="out"/>
    </filter>
    <filter id="crayonBlur" x="-30%" y="-60%" width="160%" height="220%">
      <feGaussianBlur stdDeviation="8"/>
    </filter>
    <radialGradient id="crayonGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#FFF6DF" stop-opacity=".85"/>
      <stop offset=".45" stop-color="#FFEFC6" stop-opacity=".3"/>
      <stop offset="1" stop-color="#FFEFC6" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
}

export function mountTree(node, opts) {
  node.innerHTML = treeSVG(opts);
  return node;
}

export { ornamentArt as ornamentSVG };
export { ORNAMENT_KINDS };
