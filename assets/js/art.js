/* 디어모먼트 — 손그림 일러스트 라이브러리
   펜선 + 수채 번짐. 모든 그림은 좌표를 손으로 잡아 만든 순수 SVG입니다.
   (외부 이미지·AI 생성 없음. 필터로 종이 결·번짐만 얹습니다.) */

import { seeded, hashStr } from './core.js';
import { crayonPath, crayonLine, crayonWaxSeal } from './crayon.js';

export const INK = '#1b211d';
export const INK_SOFT = '#4a5450';

const r = (v) => Math.round(v * 100) / 100;

/* ---------------------------------------------------------------- paths */

/* Catmull-Rom → cubic bezier. 점 사이를 손으로 그은 듯 부드럽게 잇습니다. */
export function curve(pts, close = false) {
  const n = pts.length;
  if (n < 2) return '';
  const get = (i) => pts[((i % n) + n) % n];
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`;
  const last = close ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = close ? get(i - 1) : pts[Math.max(0, i - 1)];
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = close ? get(i + 2) : pts[Math.min(n - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])},${r(c1[1])} ${r(c2[0])},${r(c2[1])} ${r(p2[0])},${r(p2[1])}`;
  }
  return close ? `${d}Z` : d;
}

/* 둥글지 않은 손그림 덩어리 — 수채 번짐, 눈더미, 나뭇가지 덩이 */
export function blob(cx, cy, rx, ry, rnd, { lobes = 7, amp = 0.16, rot = 0 } = {}) {
  const pts = [];
  for (let i = 0; i < lobes; i++) {
    const a = rot + (i / lobes) * Math.PI * 2;
    const k = 1 + (rnd() - 0.5) * amp * 2;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return curve(pts, true);
}

/* 삐뚤빼뚤 사각형 (종이, 창문, 선물상자) */
export function roughRect(x, y, w, h, rnd, amp = 1.6, rad = 3) {
  const j = () => (rnd() - 0.5) * amp;
  const p = (px, py) => [px + j(), py + j()];
  const pts = [
    p(x + rad, y), p(x + w * 0.46, y), p(x + w - rad, y),
    p(x + w, y + rad), p(x + w, y + h * 0.5), p(x + w, y + h - rad),
    p(x + w - rad, y + h), p(x + w * 0.52, y + h), p(x + rad, y + h),
    p(x, y + h - rad), p(x, y + h * 0.42), p(x, y + rad)
  ];
  return curve(pts, true);
}

/* 펜 해칭 — 그림자 결 */
function hatch(x1, y1, x2, y2, n, gap = 6, ang = -0.6) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    s += `<path d="M${r(px)},${r(py)}l${r(Math.cos(ang) * gap * 1.4)},${r(Math.sin(ang) * gap * 1.4)}"/>`;
  }
  return s;
}

/* ---------------------------------------------------------------- defs */

/* 장면마다 한 번만 넣는 필터/그라디언트. prefix 로 id 충돌을 막습니다. */
export function sceneDefs(p = 'a') {
  return `
  <defs>
    <linearGradient id="${p}-wall" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0" stop-color="#f7dcae"/><stop offset="0.48" stop-color="#f2cfa2"/><stop offset="1" stop-color="#e8bd90"/>
    </linearGradient>
    <linearGradient id="${p}-night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#223b34"/><stop offset="0.62" stop-color="#2d4a3d"/><stop offset="1" stop-color="#39604b"/>
    </linearGradient>
    <linearGradient id="${p}-floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c79063"/><stop offset="1" stop-color="#a9754b"/>
    </linearGradient>
    <linearGradient id="${p}-gold" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#f8e2a3"/><stop offset="0.55" stop-color="#e6bd63"/><stop offset="1" stop-color="#c8973c"/>
    </linearGradient>
    <radialGradient id="${p}-glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffd79a" stop-opacity="0.75"/>
      <stop offset="0.55" stop-color="#ffcf8a" stop-opacity="0.26"/>
      <stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${p}-lamplight" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffe0a8" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#ffd190" stop-opacity="0"/>
    </radialGradient>
    <filter id="${p}-wc" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency="0.022 0.03" numOctaves="3" seed="9" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="${p}-wc2" x="-14%" y="-14%" width="128%" height="128%">
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="4" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="${p}-blur"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="${p}-blur2"><feGaussianBlur stdDeviation="2.2"/></filter>
    <filter id="${p}-grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.16"/></feComponentTransfer>
    </filter>
  </defs>`;
}

/* 워시(수채) 한 겹 */
function wash(d, fill, opacity = 0.5, f = 'a-wc') {
  return `<path d="${d}" fill="${fill}" opacity="${opacity}" filter="url(#${f})"/>`;
}
/* 펜선 */
function pen(d, { w = 1.7, color = INK, op = 0.72, fill = 'none', dash = '' } = {}) {
  return `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}

/* ---------------------------------------------------------------- 소품 */

/* 소나무 가지 (장식용) */
export function sprigPath(cx, cy, len, rnd, dir = -1) {
  const pts = [[cx, cy]];
  const n = 7;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    pts.push([cx + dir * len * t * 0.72 + (rnd() - 0.5) * 6, cy - len * t * 0.42 + (rnd() - 0.5) * 4]);
  }
  return curve(pts);
}

/* 홀리 열매 가지 — 섹션 장식 */
export function hollySVG({ w = 74, flip = false } = {}) {
  const rnd = seeded(flip ? 51 : 17);
  let s = '';
  const leaves = [
    [10, 26, -32, 20], [26, 20, -14, 22], [38, 30, 8, 19], [18, 34, 46, 18]
  ];
  leaves.forEach(([x, y, a, l], i) => {
    const d = `<g transform="translate(${x},${y}) rotate(${a})"><path d="M0 0C${l * 0.3} ${-l * 0.5} ${l * 0.8} ${-l * 0.55} ${l} 0C${l * 0.8} ${l * 0.55} ${l * 0.3} ${l * 0.5} 0 0Z" fill="#5d7f52" stroke="${INK}" stroke-width="1.1" opacity="${0.82 - i * 0.04}" stroke-linejoin="round"/><path d="M2 0H${l - 2}" stroke="${INK}" stroke-width="0.7" opacity="0.4"/></g>`;
    s += d;
  });
  s += `<g fill="#b4402f" stroke="${INK}" stroke-width="0.9">${[[22, 40, 4.6], [33, 43, 4], [27, 48, 3.6]]
    .map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}"/>`).join('')}</g>`;
  s += `<path d="M2 24C10 26 20 24 44 36" fill="none" stroke="${INK}" stroke-width="1.1" opacity="0.55"/>`;
  return `<svg class="holly" viewBox="0 0 62 56" width="${w}" height="${r(w * 56 / 62)}" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ''}>${s}</svg>`;
}

/* 마스킹 테이프 조각 */
export function tapeSVG({ w = 96, rot = -3, tone = 'coral' } = {}) {
  const c = {
    coral: ['#e9a58f', '#dd8f78'], butter: ['#f0d9a6', '#e5c98c'],
    sage: ['#b9c8a7', '#a6b895'], cream: ['#f7ecd7', '#eddfc6']
  }[tone] || ['#e9a58f', '#dd8f78'];
  return `<span class="tape" style="--w:${w}px;--rot:${rot}deg;--t1:${c[0]};--t2:${c[1]}" aria-hidden="true"></span>`;
}

/* ---------------------------------------------------------------- 방 장면 */
/* 히어로 배경: 따뜻한 실내 + 눈 내리는 창 + 러그·선물·고양이 */
export function roomSceneSVG({ p = 'hx' } = {}) {
  const rnd = seeded(20261225);
  const W = 720, H = 840;

  /* 벽지 세로 줄 */
  let stripes = '';
  for (let x = 18; x < W; x += 34) {
    stripes += `<path d="M${x},0V${H}" stroke="#ffffff" stroke-width="2.2" opacity="0.14"/>`;
  }
  /* 벽 수채 얼룩 */
  let mottle = '';
  for (let i = 0; i < 7; i++) {
    mottle += wash(blob(60 + rnd() * 600, 60 + rnd() * 520, 90 + rnd() * 90, 70 + rnd() * 70, rnd, { amp: 0.3 }), '#e8a97d', 0.1 + rnd() * 0.08, `${p}-wc`);
  }

  /* 창밖 마을 */
  const winX = 168, winY = 92, winW = 384, winH = 388;
  const archTop = winY + 96;
  const winD = `M${winX},${winY + winH}V${archTop}A${winW / 2},96 0 0 1 ${winX + winW},${archTop}V${winY + winH}Z`;

  let village = '';
  /* 능선 */
  village += `<path d="M${winX},${winY + winH - 96}C${winX + 60},${winY + winH - 132} ${winX + 120},${winY + winH - 92} ${winX + 190},${winY + winH - 118}S${winX + 330},${winY + winH - 96} ${winX + winW},${winY + winH - 124}V${winY + winH}H${winX}Z" fill="#4b7560" opacity="0.55"/>`;
  /* 먼 지붕 + 연기 */
  for (let i = 0; i < 6; i++) {
    const bx = winX + 12 + i * 64, by = winY + 300 + (i % 2) * 10;
    village += `<path d="M${bx},${by + 30}V${by + 8}l14,-12 14,12v22Z" fill="#38594a" opacity="0.45"/>`;
    village += `<path d="M${bx + 12},${by - 20}c-6,-10 6,-14 0,-24" fill="none" stroke="#f8eedb" stroke-width="2.4" opacity="0.16" stroke-linecap="round"/>`;
  }
  /* 교회 첨탑 */
  village += `<path d="M${winX + 232},${winY + 268}V${winY + 196}l9,-18 9,18v72Z" fill="#33513f" opacity="0.8"/>
    <path d="M${winX + 241},${winY + 178}v-14" stroke="#f3d9a8" stroke-width="2.4"/>
    <path d="M${winX + 236},${winY + 184}h10" stroke="#f3d9a8" stroke-width="2.4"/>`;
  /* 지붕들 */
  const roofs = [[24, 250, 52, 44], [92, 262, 40, 34], [150, 244, 58, 40], [230, 268, 46, 32], [296, 252, 60, 42]];
  roofs.forEach(([dx, dy, w, h], i) => {
    const x = winX + dx, y = winY + dy;
    village += `<path d="M${x},${y + h}V${y + 10}L${x + w / 2},${y}L${x + w},${y + 10}V${y + h}Z" fill="#2b4238" opacity="${0.9 - i * 0.05}" stroke="#1d2f28" stroke-width="1"/>`;
    village += `<path d="M${x},${y + 10}L${x + w / 2},${y}L${x + w},${y + 10}" fill="none" stroke="#f6ecd6" stroke-width="2.6" opacity="0.8"/>`;
    village += `<rect x="${x + w * 0.3}" y="${y + 20}" width="7" height="9" fill="#f5c96b" opacity="0.9"/>`;
    village += `<rect x="${x + w * 0.6}" y="${y + 26}" width="6" height="8" fill="#f5c96b" opacity="0.7"/>`;
  });
  /* 눈 덮인 나무 */
  for (let i = 0; i < 5; i++) {
    const x = winX + 20 + i * 78 + rnd() * 10, y = winY + 300 + rnd() * 26;
    village += `<path d="M${x},${y}l-9,26h18Z" fill="#3c6250"/><path d="M${x},${y - 12}l-7,20h14Z" fill="#4a7460" opacity=".9"/>`;
  }
  /* 달과 별 */
  village += `<circle cx="${winX + 92}" cy="${winY + 74}" r="26" fill="#f7e2b0" opacity="0.85"/>
    <circle cx="${winX + 104}" cy="${winY + 66}" r="24" fill="#2a4438" opacity="0.95"/>`;
  for (let i = 0; i < 14; i++) {
    village += `<circle cx="${r(winX + 20 + rnd() * (winW - 40))}" cy="${r(winY + 18 + rnd() * 120)}" r="${r(0.8 + rnd() * 1.3)}" fill="#fdf6e6" opacity="${r(0.4 + rnd() * 0.5)}"/>`;
  }
  /* 눈 내리는 창 */
  let flakes = '';
  for (let i = 0; i < 42; i++) {
    const fx = winX + 8 + rnd() * (winW - 16), fy = winY + 10 + rnd() * (winH - 20);
    flakes += `<circle cx="${r(fx)}" cy="${r(fy)}" r="${r(0.7 + rnd() * 1.5)}" fill="#fdf6e6" opacity="${r(0.35 + rnd() * 0.5)}"/>`;
  }
  /* 창틀 + 커튼 */
  const frame = `<path d="M${winX - 12},${winY + winH + 12}V${archTop}A${winW / 2 + 12},108 0 0 1 ${winX + winW + 12},${archTop}V${winY + winH + 12}Z" fill="#8a5c3b" opacity="0.95"/>`;
  const curtainL = `<path d="M${winX - 26},${winY - 6}C${winX - 70},${winY + 120} ${winX - 60},${winY + 300} ${winX - 34},${winY + winH + 10}L${winX - 96},${winY + winH + 18}C${winX - 128},${winY + 260} ${winX - 124},${winY + 96} ${winX - 96},${winY - 14}Z" fill="#c0553c"/><path d="M${winX - 50},${winY + 4}C${winX - 78},${winY + 140} ${winX - 74},${winY + 290} ${winX - 52},${winY + winH}" fill="none" stroke="#8e3a26" stroke-width="2" opacity="0.5"/>`;
  const curtainR = `<path d="M${winX + winW + 26},${winY - 6}C${winX + winW + 70},${winY + 120} ${winX + winW + 60},${winY + 300} ${winX + winW + 34},${winY + winH + 10}L${winX + winW + 96},${winY + winH + 18}C${winX + winW + 128},${winY + 260} ${winX + winW + 124},${winY + 96} ${winX + winW + 96},${winY - 14}Z" fill="#b8503a"/><path d="M${winX + winW + 50},${winY + 4}C${winX + winW + 78},${winY + 140} ${winX + winW + 74},${winY + 290} ${winX + winW + 52},${winY + winH}" fill="none" stroke="#8e3a26" stroke-width="2" opacity="0.5"/>`;

  /* 창 위 가랜드 */
  let garland = `<path d="M${winX - 20},${winY - 18}C${winX + 80},${winY + 16} ${winX + 300},${winY + 16} ${winX + winW + 20},${winY - 18}" fill="none" stroke="#4f6b4a" stroke-width="2.6" opacity="0.85"/>`;
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const x = winX - 20 + (winW + 40) * t;
    const y = winY - 18 + Math.sin(t * Math.PI) * 30;
    garland += `<path d="M${r(x)},${r(y)}c-9,-7 -18,-3 -16,4 2,6 12,4 16,-1c5,5 14,6 16,0 2,-7 -8,-10 -16,-3Z" fill="#567d4d" opacity="0.95"/>`;
    if (i % 2) garland += `<circle cx="${r(x + 4)}" cy="${r(y + 6)}" r="3.4" fill="${i % 4 === 1 ? '#b4402f' : '#d9a24b'}"/>`;
  }

  /* 오른쪽 벽 선반 + 촛불 */
  const shelf = `<g>
    <rect x="596" y="470" width="108" height="9" rx="3" fill="#8a5c3b"/>
    <path d="M604,479v14M700,479v14" stroke="#6e4629" stroke-width="4"/>
    <rect x="614" y="440" width="18" height="30" rx="2" fill="#c94f36"/><rect x="614" y="440" width="18" height="7" rx="2" fill="#e2c07a"/>
    <rect x="638" y="432" width="14" height="38" rx="2" fill="#4a7460"/><rect x="638" y="432" width="14" height="6" rx="2" fill="#e2c07a"/>
    <rect x="668" y="436" width="26" height="34" rx="3" fill="#f3e2c2" stroke="#b58f63"/><path d="M674,458c4,-9 12,-10 16,-4 3,5 -3,10 -8,10" fill="none" stroke="#6a523c" stroke-width="1.4"/>
    <path d="M686,430v10" stroke="#6a523c" stroke-width="2"/><path d="M681,424c3,4 8,4 11,0 1,4 -2,7 -5.5,7S680,428 681,424Z" fill="#e9a04b"/>
    <circle cx="686" cy="420" r="12" fill="url(#${p}-glow)" opacity="0.7"/>
  </g>`;

  /* 벽 액자 (작은 겨울 풍경) */
  const artFrame = `<g transform="translate(56,214) rotate(-1.6)">
    <rect x="0" y="0" width="86" height="104" rx="3" fill="#f4e2bf" stroke="#8a5c3b" stroke-width="3"/>
    <rect x="7" y="7" width="72" height="90" fill="#efe2c8"/>
    <path d="M7,72c12,-10 22,-4 34,-10s20,2 38,-6v41H7Z" fill="#cfe0d8" opacity="0.8"/>
    <path d="M20,72l10,-24 10,24Z" fill="#4a7460"/><path d="M44,74l8,-18 8,18Z" fill="#3f6a52"/>
    <circle cx="62" cy="26" r="7" fill="#f6d79a"/>
    <path d="M7,97h72" stroke="#b58f63" stroke-width="1.2" opacity="0.5"/>
  </g>
  <path d="M56,196c26,-14 44,6 44,6" fill="none" stroke="#8a5c3b" stroke-width="1.6" opacity="0.35"/>`;

  /* 벽 가랜드 (오른쪽) */
  let wallGarland = `<path d="M520,404C560,436 620,436 664,404" fill="none" stroke="#4f6b4a" stroke-width="2.2" opacity="0.8"/>`;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const x = 520 + 144 * t;
    const y = 404 + Math.sin(t * Math.PI) * 22;
    wallGarland += `<path d="M${r(x)},${r(y)}c-8,-6 -15,-2 -13,4 2,5 10,3 13,-1c4,4 12,5 13,0 2,-6 -7,-8 -13,-2Z" fill="#567d4d" opacity="0.9"/>`;
    if (i % 2) wallGarland += `<circle cx="${r(x + 3)}" cy="${r(y + 5)}" r="3" fill="#b4402f"/>`;
  }

  /* 바닥 + 걸레받이 */
  const floorY = 618;
  const floor = `<path d="M0,${floorY}H${W}V${H}H0Z" fill="url(#${p}-floor)" opacity="0.95"/>
    <path d="M0,${floorY - 14}H${W}V${floorY}H0Z" fill="#f3e3c6"/>
    <path d="M0,${floorY - 30}H${W}" stroke="#b98a5f" stroke-width="2" opacity="0.5"/>`;
  let planks = '';
  for (let i = 0; i < 7; i++) {
    const y = floorY + 26 + i * 32;
    planks += `<path d="M0,${y}H${W}" stroke="#8d5f3a" stroke-width="1.4" opacity="0.35"/>`;
  }
  for (let i = 0; i < 9; i++) {
    const x = 30 + i * 84;
    planks += `<path d="M${x},${floorY + 30 + (i % 3) * 30}l14,${60 + (i % 4) * 10}" stroke="#8d5f3a" stroke-width="1.2" opacity="0.22"/>`;
  }

  /* 러그 */
  const rug = `<g>
    <ellipse cx="360" cy="742" rx="252" ry="58" fill="#f2e2c6" opacity="0.95"/>
    <ellipse cx="360" cy="742" rx="252" ry="58" fill="none" stroke="#c25a42" stroke-width="3" stroke-dasharray="7 6" opacity="0.65"/>
    <ellipse cx="360" cy="742" rx="222" ry="44" fill="none" stroke="#d8a24d" stroke-width="1.6" opacity="0.5"/>
    ${Array.from({ length: 9 }, (_, i) => `<circle cx="${150 + i * 52}" cy="${742 + ((i % 3) - 1) * 12}" r="3" fill="#c25a42" opacity="0.35"/>`).join('')}
  </g>`;

  /* 고양이 — 러그 위에서 자는 중 */
  const cat = `<g transform="translate(552,722) scale(0.92)">
    ${wash(blob(0, 0, 50, 23, rnd, { amp: 0.1 }), '#c98b52', 0.95, `${p}-wc2`)}
    <path d="M-44,4c-16,2 -26,-8 -22,-18 3,-8 12,-6 14,2" fill="#c98b52" stroke="${INK}" stroke-width="1.3" opacity="0.95"/>
    <path d="M-46,4c-10,6 -8,16 4,16" fill="none" stroke="${INK}" stroke-width="1.2" opacity="0.35"/>
    <path d="M26,-10c14,-4 20,-16 14,-24 -5,-7 -14,-2 -14,6" fill="#c98b52" stroke="${INK}" stroke-width="1.3" opacity="0.95"/>
    <ellipse cx="0" cy="0" rx="50" ry="23" fill="none" stroke="${INK}" stroke-width="1.5" opacity="0.5"/>
    <g transform="translate(38,-6)">
      <circle r="16" fill="#cf9159" stroke="${INK}" stroke-width="1.4" opacity="0.95"/>
      <path d="M-13,-9l-5,-13 13,5M13,-9l5,-13 -13,5" fill="#cf9159" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M-8,-2c2,2 4,2 6,0M2,-2c2,2 4,2 6,0" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M0,4c1.6,1.6 4,1.2 4.6,-.4" fill="none" stroke="${INK}" stroke-width="1.2"/>
      <path d="M-14,2h-12M-14,5h-12M14,2h12M14,5h12" stroke="${INK}" stroke-width="0.9" opacity="0.4"/>
    </g>
    <path d="M-30,-14c6,-3 12,-3 18,0M-30,-6c6,-3 12,-3 18,0M-14,-19c6,-3 12,-3 18,0" stroke="#8a5b39" stroke-width="2.2" opacity="0.45" fill="none" stroke-linecap="round"/>
  </g>`;

  /* 바닥 소품 — 책 더미와 바구니 */
  const props = `<g>
    <g transform="translate(96,700) rotate(-2)">
      <rect x="-30" y="-10" width="62" height="11" rx="2" fill="#8e3138" stroke="${INK}" stroke-width="1.2"/>
      <rect x="-26" y="-21" width="54" height="11" rx="2" fill="#4f7a4a" stroke="${INK}" stroke-width="1.2"/>
      <rect x="-22" y="-32" width="46" height="11" rx="2" fill="#d9a24b" stroke="${INK}" stroke-width="1.2"/>
      <path d="M-14,-32v11M6,-32v11" stroke="#8a5b2c" stroke-width="1.2" opacity="0.5"/>
    </g>
    <g transform="translate(620,714)">
      <path d="M-26,-26h52l-6,30h-40Z" fill="#c9a173" stroke="#8d6c44" stroke-width="1.4"/>
      <path d="M-26,-26h52M-20,-38l6,-12M-6,-40l2,-12M8,-38l-2,-11M20,-30l6,-10" stroke="#8d6c44" stroke-width="1.6" fill="none" opacity="0.7"/>
      <path d="M-18,-26c6,-10 22,-10 30,0" fill="none" stroke="#b58f63" stroke-width="2"/>
    </g>
  </g>`;

  /* 바닥 별가루 */
  let sparkle = '';
  for (let i = 0; i < 16; i++) {
    sparkle += `<circle cx="${r(40 + rnd() * 640)}" cy="${r(636 + rnd() * 180)}" r="${r(1 + rnd() * 2)}" fill="#f8e6b4" opacity="${r(0.3 + rnd() * 0.5)}"/>`;
  }

  return `<svg class="scene scene--room" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    ${sceneDefs(p)}
    <rect width="${W}" height="${H}" fill="url(#${p}-wall)"/>
    ${stripes}${mottle}
    <g clip-path="none">${frame}${curtainL}${curtainR}</g>
    <path d="${winD}" fill="url(#${p}-night)"/>
    <g clip-path="url(#${p}-winclip)"></g>
    <clipPath id="${p}-winclip"><path d="${winD}"/></clipPath>
    <g clip-path="url(#${p}-winclip)">${village}${flakes}</g>
    <path d="${winD}" fill="none" stroke="#5b3a22" stroke-width="7" opacity="0.85"/>
    <path d="M${winX + winW / 2},${archTop - 92}V${winY + winH}M${winX},${archTop + 6}H${winX + winW}" stroke="#5b3a22" stroke-width="5" opacity="0.5"/>
    ${garland}
    ${artFrame}
    ${wallGarland}
    ${shelf}
    ${floor}${planks}
    <ellipse cx="360" cy="700" rx="250" ry="90" fill="url(#${p}-glow)" opacity="0.45"/>
    ${rug}
    ${props}
    ${cat}
    ${sparkle}
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.5" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 광장 장면 */
/* 펜선으로 그린 클래식 유럽 광장 — 눈 덮인 돌바닥, 차양, 마차, 전구 줄 */
export function plazaSceneSVG({ p = 'pz' } = {}) {
  const rnd = seeded(1812);
  const W = 1200, H = 780;
  const groundY = 556;

  /* 창문 격자 */
  const windows = (x, y, cols, rows, w, h, gx, gy, litSeed = 1) => {
    const rs = seeded(litSeed);
    let out = '';
    for (let c = 0; c < cols; c++) {
      for (let rr = 0; rr < rows; rr++) {
        const wx = x + c * gx, wy = y + rr * gy;
        const lit = rs() > 0.4;
        out += `<rect x="${wx}" y="${wy}" width="${w}" height="${h}" fill="${lit ? '#f6c96e' : '#46604f'}" opacity="${lit ? 0.95 : 0.5}" stroke="#6f5136" stroke-width="1.4"/>
          <path d="M${wx + w / 2},${wy}V${wy + h}M${wx},${wy + h / 2}H${wx + w}" stroke="#6f5136" stroke-width="0.9" opacity="0.7"/>
          <path d="M${wx - 4},${wy + h}H${wx + w + 4}" stroke="#f8eedb" stroke-width="4" opacity="0.9"/>`;
      }
    }
    return out;
  };

  /* 멀리 보이는 지붕들 */
  const farRoofs = `<g opacity="0.5">
    ${[[300, 470, 90, 96, '#d9c3a3'], [386, 452, 74, 114, '#cfb897'], [466, 478, 96, 88, '#dcc8a9'],
    [560, 440, 80, 126, '#d3bd9c'], [646, 470, 106, 96, '#e0cdae'], [756, 456, 78, 110, '#d6c0a0'],
    [840, 476, 92, 90, '#dcc8a9']].map(([x, y, w, h, c]) => `
      <path d="M${x},${y + h}V${y + 14}L${x + w / 2},${y}L${x + w},${y + 14}V${y + h}Z" fill="${c}" stroke="#9c7a54" stroke-width="1.4"/>
      <path d="M${x},${y + 14}L${x + w / 2},${y}L${x + w},${y + 14}" fill="none" stroke="#f8eedb" stroke-width="3" opacity="0.8"/>
      <rect x="${x + w * 0.22}" y="${y + 30}" width="11" height="13" fill="#f6c96e" opacity="0.75"/>
      <rect x="${x + w * 0.58}" y="${y + 46}" width="11" height="13" fill="#f6c96e" opacity="0.5"/>`).join('')}
    <path d="M596,440V320l10,-14 10,14V440" fill="#d3bd9c" stroke="#9c7a54" stroke-width="1.4"/>
    <path d="M593,326h26" stroke="#f8eedb" stroke-width="3"/>
  </g>`;

  /* 왼쪽 건물 */
  const leftB = `<g>
    <path d="M-20,104 L304,158 L304,${groundY} L-20,${groundY}Z" fill="#f2dfbc" stroke="#8f6f4a" stroke-width="2.2"/>
    <path d="M-24,78 L308,136 L308,162 L-24,106Z" fill="#a84735" stroke="#6f2f22" stroke-width="2"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${-10 + i * 42},${84 + i * 6}l0,18" stroke="#f6e4cd" stroke-width="5" opacity="0.5"/>`).join('')}
    <path d="M-20,196 L304,244" stroke="#c9a173" stroke-width="3" opacity="0.5"/>
    ${windows(30, 214, 4, 3, 32, 42, 66, 88, 3)}
    <rect x="-20" y="160" width="324" height="8" fill="#f8eedb" opacity="0.75"/>
    <rect x="26" y="470" width="160" height="16" fill="#b4503a" opacity="0.95"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${28 + i * 20},470v16" stroke="#f8ecd2" stroke-width="6" opacity="0.9"/>`).join('')}
    <path d="M26,486h160" stroke="#8f4a37" stroke-width="2"/>
    <path d="M20,486h172v76h-172Z" fill="#f9f0dd" stroke="#8f6f4a" stroke-width="2"/>
    <rect x="44" y="506" width="68" height="56" fill="#f6c96e" opacity="0.85" stroke="#6f5136" stroke-width="1.6"/>
    <path d="M112,506h56v56h-56Z" fill="#46604f" opacity="0.55" stroke="#6f5136" stroke-width="1.6"/>
    <path d="M44,534h68" stroke="#6f5136" stroke-width="1.2" opacity="0.6"/>
    <g transform="translate(150,300)">
      <path d="M0,-34c22,0 38,16 38,36S22,38 0,38 -38,22 -38,2 -22,-34 0,-34Z" fill="#4f7a4a" stroke="#2f4d31" stroke-width="1.6"/>
      ${Array.from({ length: 7 }, (_, i) => `<path d="M${-24 + i * 8},${-18}l6,26" stroke="#395c3a" stroke-width="3" opacity="0.55"/>`).join('')}
      <path d="M-6,34v10M-6,44l-7,7M-6,44l8,7" fill="none" stroke="#b4402f" stroke-width="4"/>
      <circle cx="0" cy="-2" r="6" fill="#c0463a"/>
    </g>
  </g>`;

  /* 오른쪽 건물 */
  const rightB = `<g>
    <path d="M896,150 L1220,104 L1220,${groundY} L896,${groundY}Z" fill="#eed7b6" stroke="#8f6f4a" stroke-width="2.2"/>
    <path d="M896,150 L1220,96 L1220,132 L896,186Z" fill="#46565d" stroke="#2f3f46" stroke-width="2"/>
    <path d="M932,126 L1220,80 L1220,98 L932,146Z" fill="#3b4a51" opacity="0.9"/>
    <path d="M1030,108v40M1120,92v40" stroke="#2f3f46" stroke-width="14" opacity="0.75"/>
    <path d="M1026,104h10v-16l-5,-8 -5,8Z" fill="#2f3f46" opacity="0.8"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M${946 + i * 46},${134 - i * 8}l0,16" stroke="#f8eedb" stroke-width="5" opacity="0.45"/>`).join('')}
    ${windows(930, 208, 4, 3, 32, 42, 66, 88, 8)}
    <rect x="896" y="470" width="320" height="16" fill="#3f6a52" opacity="0.95"/>
    ${Array.from({ length: 14 }, (_, i) => `<path d="M${900 + i * 22},470v16" stroke="#f8ecd2" stroke-width="6" opacity="0.85"/>`).join('')}
    <path d="M934,486h176v74h-176Z" fill="#f9f0dd" stroke="#8f6f4a" stroke-width="2"/>
    <rect x="950" y="506" width="86" height="54" fill="#f6c96e" opacity="0.82" stroke="#6f5136" stroke-width="1.6"/>
    <rect x="1046" y="506" width="52" height="54" fill="#46604f" opacity="0.5" stroke="#6f5136" stroke-width="1.6"/>
  </g>`;

  /* 전구 줄 + 깃발 */
  const s1 = [304, 250], s2 = [896, 236];
  const sag = 118;
  const lightsPts = (t) => {
    const x = s1[0] + (s2[0] - s1[0]) * t;
    const y = s1[1] + (s2[1] - s1[1]) * t + Math.sin(t * Math.PI) * sag;
    return [x, y];
  };
  let lights = '';
  let flags = '';
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const [x, y] = lightsPts(t);
    lights += `<path d="M${r(x)},${r(y)}v7" stroke="#5c4732" stroke-width="1.2" opacity="0.6"/>`;
    lights += `<circle cx="${r(x)}" cy="${r(y + 11)}" r="5.4" fill="#ffd78f" opacity="0.85"/><circle cx="${r(x)}" cy="${r(y + 11)}" r="2.4" fill="#fff3d2"/>`;
  }
  lights += `<path d="M${s1[0]},${s1[1]}Q${(s1[0] + s2[0]) / 2},${(s1[1] + s2[1]) / 2 + sag * 2} ${s2[0]},${s2[1]}" fill="none" stroke="#5c4732" stroke-width="1.6" opacity="0.7"/>`;
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    const [x, y] = lightsPts(t);
    const c = i % 3 === 0 ? '#c0463a' : i % 3 === 1 ? '#e2b45c' : '#4f7a4a';
    flags += `<path d="M${r(x)},${r(y + 16)}l14,4 -14,10Z" fill="${c}" opacity="0.9"/>`;
  }

  /* 바닥 */
  let cobble = '';
  for (let row = 0; row < 9; row++) {
    const y = groundY + row * 25;
    const step = 44 + row * 4;
    for (let x = -20 + (row % 2) * 20; x < W + 40; x += step) {
      cobble += `<path d="M${r(x)},${y + 4}a${r(step * 0.42)},9 0 0 1 ${r(step * 0.84)},0" fill="none" stroke="#8f7355" stroke-width="1.1" opacity="${r(0.14 + rnd() * 0.16)}"/>`;
    }
  }
  const ground = `<path d="M0,${groundY}H${W}V${H}H0Z" fill="#efdfc2"/>
    ${cobble}
    <path d="M0,${groundY}H${W}" stroke="#b39268" stroke-width="2.4" opacity="0.55"/>
    <path d="M0,${groundY + 12}C160,${groundY + 38} 300,${groundY + 6} 470,${groundY + 30}S760,${groundY + 10} 940,${groundY + 34} 1120,${groundY + 12} 1200,${groundY + 26}V${groundY + 70}H0Z" fill="#fdf6e6" opacity="0.7"/>`;

  let drifts = '';
  [[120, 646, 140, 24], [430, 712, 190, 28], [820, 664, 150, 22], [1070, 726, 140, 20], [270, 754, 120, 16]].forEach(([x, y, rx, ry]) => {
    drifts += wash(blob(x, y, rx, ry, rnd, { amp: 0.22 }), '#fffaf0', 0.92, `${p}-wc`);
  });

  const lamp = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">
    <circle cx="0" cy="-98" r="82" fill="url(#${p}-lamp)" opacity="0.85"/>
    <path d="M0,0V-94" stroke="#4a3a2c" stroke-width="5"/>
    <path d="M-15,0c0,10 30,10 30,0" fill="none" stroke="#4a3a2c" stroke-width="5"/>
    <path d="M-14,-94h28l7,-15h-42Z" fill="#3f3226"/>
    <path d="M-10,-108h20l-3,13h-14Z" fill="#ffd98e"/>
    <path d="M0,-109v-9" stroke="#3f3226" stroke-width="3"/>
  </g>`;
  const lamps = lamp(212, 610, 1) + lamp(1004, 620, 1.05) + lamp(612, 706, 0.62);

  /* 눈사람 */
  const snowman = `<g transform="translate(884,636)">
    <ellipse cx="0" cy="52" rx="52" ry="11" fill="#c9a173" opacity="0.2"/>
    <path d="M-19,-54h38l-5,-16h-28Z" fill="#3f3226" stroke="#2a221a" stroke-width="1.2"/>
    <path d="M-22,-52h44" stroke="#b4402f" stroke-width="4"/>
    <circle cx="0" cy="-34" r="16" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.5"/>
    <circle cx="-6" cy="-38" r="2.1" fill="#3b2a1e"/><circle cx="6" cy="-38" r="2.1" fill="#3b2a1e"/>
    <path d="M0,-32l13,3-13,3Z" fill="#d97a2b" stroke="#a8581c" stroke-width="0.8"/>
    <circle cx="0" cy="-14" r="22" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.5"/>
    <path d="M-16,-26c6,4 12,4 18,1" fill="none" stroke="#b4402f" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M10,-28c8,2 10,10 6,16" fill="none" stroke="#b4402f" stroke-width="4" stroke-linecap="round"/>
    <circle cx="0" cy="-12" r="2.4" fill="#3b2a1e"/><circle cx="0" cy="-3" r="2.4" fill="#3b2a1e"/>
    <circle cx="0" cy="18" r="29" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.5"/>
    <path d="M-20,16c10,-4 30,-4 40,0" fill="none" stroke="#8f7355" stroke-width="1" opacity="0.3"/>
    <path d="M-22,-26l-24,-14M22,-26l24,-14" stroke="#4a3a2c" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M-46,-40l-8,-10M46,-40l8,-10" stroke="#4a3a2c" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-6,-54c0,-8 12,-8 12,0" fill="none" stroke="#b4402f" stroke-width="3"/>
  </g>
  ${[[820, 706], [846, 716], [804, 722], [870, 730]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.4" fill="#c9a173" opacity="0.35"/>`).join('')}`;

  const potTree = (x, y, s) => `<g transform="translate(${x},${y}) scale(${s})">
    <path d="M0,0c-4,-26 -28,-46 -19,-70 6,-19 12,-32 19,-56 7,24 13,37 19,56 9,24 -15,44 -19,70Z" fill="#3f6650" stroke="#26412f" stroke-width="1.8"/>
    <path d="M-7,-98l-4,-26M8,-88l9,-22" stroke="#26412f" stroke-width="1.4" opacity="0.6"/>
    <path d="M-15,0h30l-5,22h-20Z" fill="#c9a173" stroke="#8d6c44" stroke-width="1.4"/>
    <path d="M-9,-24h18M-12,-42h24" stroke="#fbf3e2" stroke-width="3.4" opacity="0.65"/>
  </g>`;

  const bench = `<g transform="translate(330,690)">
    <path d="M-46,-18h92v8h-92Z" fill="#a9825c" stroke="#6f5136" stroke-width="1.4"/>
    <path d="M-44,-40h88v6h-88Z" fill="#b58f63" stroke="#6f5136" stroke-width="1.4"/>
    <path d="M-34,-40v34M34,-40v34M-30,-10v14M30,-10v14" stroke="#6f5136" stroke-width="3"/>
    <path d="M-46,-18c-6,0 -6,6 0,6" fill="none" stroke="#6f5136" stroke-width="2"/>
  </g>`;

  return `<svg class="scene scene--plaza" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    ${sceneDefs(p)}
    <defs>
      <linearGradient id="${p}-skygrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fdf6e4"/><stop offset="1" stop-color="#f0d8b6" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${groundY + 10}" fill="#f7e8cd"/>
    <rect width="${W}" height="${groundY + 10}" fill="url(#${p}-skygrad)" opacity="0.6"/>
    <circle cx="600" cy="150" r="180" fill="url(#${p}-glow)" opacity="0.5"/>
    ${farRoofs}
    ${ground}
    <g filter="url(#${p}-wc2)">${leftB}${rightB}</g>
    ${lights}
    ${flags}
    ${drifts}
    ${potTree(88, 690, 0.95)}${potTree(1112, 700, 0.8)}${potTree(722, 712, 0.68)}
    ${bench}
    ${lamps}
    ${snowman}
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.45" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 광장 띠 */
/* 좁은 화면용 압축 광장 — 지붕·전구·눈바닥만 남긴 띠 */
export function plazaBandSVG({ p = 'pb' } = {}) {
  const rnd = seeded(4242);
  const W = 1200, H = 300;
  const groundY = 208;
  let roofs = '';
  const set = [[-30, 96, 120, 112], [96, 76, 104, 132], [206, 104, 118, 104], [330, 84, 96, 124],
    [432, 108, 130, 100], [568, 92, 108, 116], [682, 112, 122, 96], [812, 86, 100, 122],
    [918, 106, 126, 102], [1050, 78, 112, 130], [1170, 100, 90, 108]];
  set.forEach(([x, y, w, h], i) => {
    const c = i % 2 ? '#e9d3b0' : '#f0dcbb';
    roofs += `<path d="M${x},${groundY}V${y + 14}L${x + w / 2},${y}L${x + w},${y + 14}V${groundY}Z" fill="${c}" stroke="#9c7a54" stroke-width="1.5"/>`;
    roofs += `<path d="M${x - 4},${y + 14}L${x + w / 2},${y}L${x + w + 4},${y + 14}" fill="none" stroke="#f8eedb" stroke-width="4" opacity="0.8"/>`;
    for (let k = 0; k < 2; k++) {
      roofs += `<rect x="${x + w * (0.22 + k * 0.34)}" y="${y + 40 + k * 26}" width="16" height="18" fill="#f6c96e" opacity="${0.85 - k * 0.25}" stroke="#6f5136" stroke-width="1"/>`;
    }
  });
  let lights = '';
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const x = 20 + t * (W - 40);
    const y = 54 + Math.sin(t * Math.PI) * 46;
    lights += `<path d="M${r(x)},${r(y)}v7" stroke="#5c4732" stroke-width="1.2" opacity="0.6"/><circle cx="${r(x)}" cy="${r(y + 12)}" r="5" fill="#ffd78f" opacity="0.9"/><circle cx="${r(x)}" cy="${r(y + 12)}" r="2.2" fill="#fff3d2"/>`;
  }
  lights += `<path d="M20,54Q${W / 2},146 ${W - 20},54" fill="none" stroke="#5c4732" stroke-width="1.6" opacity="0.6"/>`;
  let drift = '';
  for (let i = 0; i < 6; i++) {
    drift += wash(blob(80 + i * 210, groundY + 26 + (i % 2) * 12, 130, 26, rnd, { amp: 0.22 }), '#fffaf0', 0.95, `${p}-wc`);
  }
  const pine = (x, s) => `<g transform="translate(${x},${groundY}) scale(${s})"><path d="M0,0c-3,-20 -22,-34 -15,-52 5,-14 9,-24 15,-42 6,18 10,28 15,42 7,18 -12,32 -15,52Z" fill="#3f6650" stroke="#26412f" stroke-width="1.6"/><path d="M-11,0h22l-4,16h-14Z" fill="#c9a173" stroke="#8d6c44" stroke-width="1.2"/></g>`;
  return `<svg class="scene scene--band" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    ${sceneDefs(p)}
    <rect width="${W}" height="${H}" fill="#f7e8cd"/>
    ${roofs}
    ${lights}
    <path d="M0,${groundY}H${W}V${H}H0Z" fill="#efdfc2"/>
    <path d="M0,${groundY}H${W}" stroke="#b39268" stroke-width="2.4" opacity="0.5"/>
    ${drift}
    ${pine(90, 1.1)}${pine(300, 0.8)}${pine(760, 0.9)}${pine(1010, 1.15)}${pine(1160, 0.8)}
    <g transform="translate(560,${groundY - 4}) scale(0.72)">
      <circle cx="0" cy="-34" r="16" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.6"/>
      <circle cx="0" cy="-14" r="22" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.6"/>
      <circle cx="0" cy="18" r="29" fill="#fdf8ec" stroke="#8f7355" stroke-width="1.6"/>
      <path d="M-19,-56h38l-5,-15h-28Z" fill="#3f3226"/><path d="M-22,-53h44" stroke="#b4402f" stroke-width="4"/>
      <path d="M-6,-25c6,4 12,4 18,1" fill="none" stroke="#b4402f" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="-6" cy="-38" r="2" fill="#3b2a1e"/><circle cx="6" cy="-38" r="2" fill="#3b2a1e"/><path d="M0,-32l12,3-12,3Z" fill="#d97a2b"/>
    </g>
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.4" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 밤의 마을 */
/* 마무리 섹션용 — 어둑한 지붕들과 켜진 창, 눈 위의 전나무 */
export function nightSkylineSVG({ p = 'ns' } = {}) {
  const rnd = seeded(2359);
  const W = 1200, H = 560;
  const groundY = 430;

  let stars = '';
  for (let i = 0; i < 90; i++) {
    stars += `<circle cx="${r(rnd() * W)}" cy="${r(rnd() * 330)}" r="${r(0.6 + rnd() * 1.5)}" fill="#f7edd6" opacity="${r(0.25 + rnd() * 0.6)}"/>`;
  }
  const moon = `<g transform="translate(952,104)">
    <circle r="86" fill="url(#${p}-glow)" opacity="0.5"/>
    <circle r="38" fill="#f6e6bb" opacity="0.92"/>
    <circle r="31" cx="13" cy="-7" fill="#233a2e" opacity="0.6"/>
  </g>`;

  const row = (y0, h0, color, seed, win = '#f2c46b') => {
    const rs = seeded(seed);
    let out = '';
    let x = -40;
    while (x < W + 40) {
      const w = 78 + rs() * 60;
      const h = h0 * (0.55 + rs() * 0.5);
      const roof = 26 + rs() * 16;
      const top = y0 - h;
      out += `<path d="M${r(x)},${y0}V${r(top)}H${r(x + w)}V${y0}Z" fill="${color}"/>`;
      out += `<path d="M${r(x - 8)},${r(top)}L${r(x + w / 2)},${r(top - roof)}L${r(x + w + 8)},${r(top)}Z" fill="${color}"/>`;
      out += `<path d="M${r(x - 8)},${r(top)}L${r(x + w / 2)},${r(top - roof)}L${r(x + w + 8)},${r(top)}" fill="none" stroke="#f4ead2" stroke-width="2.2" opacity="0.2"/>`;
      const cols = Math.max(1, Math.floor(w / 30));
      for (let c = 0; c < cols; c++) {
        for (let rr = 0; rr < 2; rr++) {
          if (rs() < 0.4) continue;
          out += `<rect x="${r(x + 12 + c * ((w - 24) / cols))}" y="${r(top + 24 + rr * 34)}" width="11" height="15" fill="${win}" opacity="${r(0.35 + rs() * 0.55)}"/>`;
        }
      }
      if (rs() > 0.62) {
        out += `<path d="M${r(x + w * 0.72)},${r(top - roof + 2)}c-6,-16 9,-20 0,-34" fill="none" stroke="#f4ead2" stroke-width="2.2" opacity="0.13" stroke-linecap="round"/>`;
      }
      x += w + 4 + rs() * 14;
    }
    return out;
  };

  let lights = '';
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const x = 10 + t * (W - 20);
    const y = 152 + Math.sin(t * Math.PI) * 66;
    lights += `<circle cx="${r(x)}" cy="${r(y)}" r="4.2" fill="#ffd88f" opacity="${r(0.5 + rnd() * 0.4)}"/>`;
  }
  lights += `<path d="M10,152Q${W / 2},284 ${W - 10},152" fill="none" stroke="#0e1d16" stroke-width="1.6" opacity="0.55"/>`;

  const pine = (x, s2) => `<g transform="translate(${x},${groundY + 8}) scale(${s2})">
    <path d="M0,0v-30" stroke="#0e1d16" stroke-width="7"/>
    <path d="M0,-26L-32,10H32Z" fill="#16281f"/><path d="M0,-56L-25,-16H25Z" fill="#16281f"/>
    <path d="M0,-84L-18,-46H18Z" fill="#16281f"/>
    <path d="M0,-26L-32,10H32" fill="none" stroke="#f4ead2" stroke-width="2.4" opacity="0.13"/>
  </g>`;

  return `<svg class="scene scene--night" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    ${sceneDefs(p)}
    ${stars}${moon}
    ${row(320, 130, '#1a2f25', 11)}
    ${row(groundY, 190, '#122019', 21)}
    ${lights}
    <path d="M0,${groundY}H${W}V${H}H0Z" fill="#16281f"/>
    <path d="M0,${groundY + 8}C180,${groundY - 8} 320,${groundY + 22} 520,${groundY + 6}s320,${groundY - 2} 680,-14V${H}H0Z" fill="#1d332a"/>
    <path d="M0,${groundY + 8}C180,${groundY - 8} 320,${groundY + 22} 520,${groundY + 6}s320,${groundY - 2} 680,-14" fill="none" stroke="#f4ead2" stroke-width="2" opacity="0.18"/>
    ${pine(120, 1.1)}${pine(1082, 1.2)}${pine(940, 0.8)}
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.5" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 눈 언덕 */
/* 트리 발치에 깔리는 눈더미·작은 전나무·가로등 (좁은 화면용) */
export function snowMoundSVG({ p = 'sm' } = {}) {
  const rnd = seeded(777);
  const W = 660, H = 220;
  let flakes = '';
  for (let i = 0; i < 26; i++) {
    flakes += `<circle cx="${r(20 + rnd() * (W - 40))}" cy="${r(10 + rnd() * 120)}" r="${r(0.8 + rnd() * 1.6)}" fill="#fffaf0" opacity="${r(0.3 + rnd() * 0.4)}"/>`;
  }
  const pine = (x, y, s2) => `<g transform="translate(${x},${y}) scale(${s2})">
    <path d="M0,0c-3,-22 -24,-38 -17,-58 5,-15 10,-26 17,-46 7,20 12,31 17,46 7,20 -14,36 -17,58Z" fill="#3f6650" stroke="#26412f" stroke-width="1.7"/>
    <path d="M-6,-96l-4,-22M7,-86l8,-20" stroke="#26412f" stroke-width="1.4" opacity="0.55"/>
    <path d="M-13,0h26l-4,18h-18Z" fill="#c9a173" stroke="#8d6c44" stroke-width="1.3"/>
    <path d="M-8,-22h16M-11,-40h22M-8,-58h16" stroke="#fbf3e2" stroke-width="3.2" opacity="0.6"/>
  </g>`;
  const lamp = `<g transform="translate(560,150)">
    <circle cx="0" cy="-56" r="48" fill="url(#${p}-lamp)" opacity="0.8"/>
    <path d="M0,0V-52" stroke="#4a3a2c" stroke-width="4"/>
    <path d="M-12,0c0,8 24,8 24,0" fill="none" stroke="#4a3a2c" stroke-width="4"/>
    <path d="M-11,-52h22l6,-12h-34Z" fill="#3f3226"/><path d="M-8,-64h16l-2,10h-12Z" fill="#ffd98e"/>
  </g>`;
  return `<svg class="scene scene--mound" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    ${sceneDefs(p)}
    ${flakes}
    ${lamp}
    ${pine(78, 168, 1)}${pine(596, 176, 0.72)}
    <path d="M0,150C90,128 170,158 260,146s150,10 230,-4 120,8 170,0V${H}H0Z" fill="#fdf7e8"/>
    <path d="M0,150C90,128 170,158 260,146s150,10 230,-4 120,8 170,0" fill="none" stroke="#cbb492" stroke-width="1.4" opacity="0.5"/>
    <path d="M0,178C110,166 200,188 320,180s180,6 340,-2V${H}H0Z" fill="#f6ead4" opacity="0.9"/>
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.35" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 봉투 장면 */
/* 봉인된 편지 — 봉투, 밀랍 인장, 홀리 */
export function envelopeSceneSVG({ p = 'ev' } = {}) {
  const rnd = seeded(1225);
  const W = 560, H = 420;
  return `<svg class="scene scene--envelope" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    ${sceneDefs(p)}
    <g transform="rotate(-3 280 210)">
      ${wash(blob(280, 330, 220, 34, rnd, { amp: 0.18 }), '#c9a173', 0.3, `${p}-wc`)}
      <!-- 뒤로 나온 편지 -->
      <g transform="translate(0,-16) rotate(1.4 280 200)">
        <path d="${roughRect(132, 78, 296, 208, rnd, 2.4, 5)}" fill="#fdf7e8" stroke="#a9825c" stroke-width="1.2"/>
        <path d="M160,116h140M160,142h206M160,168h186M160,194h118" stroke="#6a523c" stroke-width="2.2" opacity="0.16" stroke-linecap="round"/>
        <path d="M160,226c24,-7 38,7 62,1 18,-5 26,3 40,-2" fill="none" stroke="#6a523c" stroke-width="1.6" opacity="0.3"/>
        <g transform="translate(376,96) rotate(6)">
          <rect width="34" height="40" fill="#f3e0c0" stroke="#a9825c" stroke-width="1" stroke-dasharray="2 2"/>
          <path d="M8 30c6,-12 16,-12 18,-2" fill="none" stroke="#4f7a4a" stroke-width="1.4"/>
          <circle cx="20" cy="14" r="4" fill="none" stroke="#9c3833" stroke-width="1.2"/>
        </g>
      </g>
      <!-- 봉투 -->
      <path d="M96,192 L280,162 L464,192 L464,368 L96,368Z" fill="#f4e2bf" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M96,192 C150,232 210,268 280,318 C350,268 410,232 464,192" fill="#f8ead0" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M96,368 C150,334 218,320 280,320M464,368 C410,334 342,320 280,320" fill="none" stroke="${INK}" stroke-width="1.3" opacity="0.4"/>
      <path d="M96,192 L280,162 L464,192" fill="none" stroke="${INK}" stroke-width="1.4" opacity="0.5"/>
      <path d="M110,356c50,-8 90,6 130,-4" fill="none" stroke="#a9825c" stroke-width="1.4" opacity="0.35"/>
      <!-- 밀랍 인장 -->
      <g transform="translate(280,320)">
        <circle r="33" fill="#7a2727" opacity="0.22" filter="url(#${p}-blur2)"/>
        <path d="${blob(0, 0, 28, 27, rnd, { lobes: 9, amp: 0.09 })}" fill="#9c3230" stroke="#6f1f1e" stroke-width="2.2"/>
        <path d="${blob(1, 1, 21, 20, rnd, { lobes: 8, amp: 0.12 })}" fill="none" stroke="#f0cfae" stroke-width="1.2" opacity="0.45" stroke-dasharray="3 3"/>
        <path d="M0,-13l4.2,8.6 9.4,1.3-6.8,6.5 1.7,9.3L0,8.2 -8.5,12.7l1.7,-9.3 -6.8,-6.5 9.4,-1.3Z" fill="#f3dcc0" opacity="0.9" stroke="#6f1f1e" stroke-width="0.8"/>
        <path d="M-26,-6c-7,-9 -4,-18 5,-17" fill="none" stroke="#6f1f1e" stroke-width="1.4" opacity="0.45"/>
      </g>
      <!-- 홀리 -->
      <g transform="translate(404,176) rotate(18) scale(0.95)">
        <path d="M0,0C-8,-12 -26,-14 -30,-4 -33,4 -21,9 -12,4 -18,12 -12,22 -3,19 5,16 6,6 0,0Z" fill="#4f7a4a" stroke="${INK}" stroke-width="1.2"/>
        <path d="M2,-2C10,-14 28,-13 30,-2 32,6 20,10 12,4 18,12 11,21 3,17 -5,13 -4,4 2,-2Z" fill="#5c8a52" stroke="${INK}" stroke-width="1.2"/>
        <circle cx="-4" cy="2" r="4" fill="#b4402f"/><circle cx="9" cy="-1" r="3.4" fill="#b4402f"/>
      </g>
    </g>
    <rect width="${W}" height="${H}" filter="url(#${p}-grain)" opacity="0.32" style="mix-blend-mode:multiply"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 봉투 (크레용)
   봉인된 봉투 — 트리·장식과 같은 크레용 획으로 그린다.
   구도(비스듬한 봉투 · 네 날개 · 가운데 붉은 밀납)는 그대로 두고, 질감만 손그림으로 옮겼다.
   밀납 인장 중심은 캔버스의 50% / 61.5% — 개봉 컷씬의 누르는 버튼 자리와 같은 점이라
   그림과 버튼이 어긋나지 않는다.
   네 날개가 맞닿는 변은 한 번만 흔들어 두고 두 날개가 같이 쓴다 — 선이 두 갈래로
   갈라져 보이지 않으면서, 접힌 자리는 두 번 그어져 조금 두껍다. */
export function crayonEnvelopeSVG({ id = 'env', seal = true, crumbs = true } = {}) {
  const rnd = seeded(hashStr(String(id)) + 1225);
  const W = 1100, H = 827;
  const x0 = 118, x1 = 982, y0 = 214, y1 = 796;
  const cx = 550, cy = 508.6;
  const A = [x0, y0], B = [x1, y0], C = [cx, cy], D = [x0, y1], E = [x1, y1];
  const jit = (a) => (rnd() - 0.5) * a * 2;

  /* 모서리에서 모서리로 곧게 긋지 않는다 — 변마다 조금씩 휘어 내려온다.
     각 변은 컨트롤 점 하나를 가진 이차 곡선이라, 모서리에서 곡선이 되돌아 나오는
     고리(닫힌 곡선 보간의 오버슈트)가 생기지 않는다. */
  const mkEdge = (p, q, amp) => ({
    p, q,
    c: [(p[0] + q[0]) / 2 + jit(amp), (p[1] + q[1]) / 2 + jit(amp)]
  });
  const rev = (e) => ({ p: e.q, q: e.p, c: e.c });
  const pathOf = (edges) => {
    let d = `M${r(edges[0].p[0])},${r(edges[0].p[1])}`;
    edges.forEach((e) => { d += `Q${r(e.c[0])},${r(e.c[1])} ${r(e.q[0])},${r(e.q[1])}`; });
    return `${d}Z`;
  };

  /* 공유하는 변 — 한 번만 휘어 두고 두 날개가 같이 쓴다 */
  const eAB = mkEdge(A, B, 9), eBC = mkEdge(B, C, 7.5), eAC = mkEdge(A, C, 7.5);
  const eCD = mkEdge(C, D, 7.5), eCE = mkEdge(C, E, 7.5);
  const eDA = mkEdge(D, A, 8.5), eEB = mkEdge(E, B, 8.5), eDE = mkEdge(D, E, 9);

  const topFlap = pathOf([eAB, eBC, rev(eAC)]);
  const leftFlap = pathOf([eAC, eCD, rev(eDA)]);
  const rightFlap = pathOf([eBC, eCE, rev(eEB)]);
  const bottomFlap = pathOf([rev(eCD), eCE, eDE]);

  /* 종이 한 장을 크레용으로 칠한 면 — 날개마다 획 방향과 톤이 조금씩 다르다 */
  const paper = (d, bx, by, bw, bh, fill, shades, angle, extra = {}) => crayonPath(
    d, { x: bx, y: by, w: bw, h: bh }, rnd,
    {
      fill, shades, angle, gap: 6.6, strokeW: [4.4, 11], opacity: [0.3, 0.72],
      outline: '#63421F', outlineW: 6.2, gapN: 40, gapOpacity: [0.34, 0.74],
      grain: false, baseOpacity: 0.97, ...extra
    }
  );

  /* 봉투 밑 그림자 — 칠하지 않고 짧은 획만 남긴다 */
  let shade = '';
  for (let i = 0; i < 10; i++) {
    const sx = 196 + i * 78 + jit(24);
    const sy = y1 + 18 + jit(10);
    const sw = 56 + rnd() * 48;
    shade += `<path d="M${r(sx)},${r(sy)}q${r(sw * 0.4)},${r(2 + rnd() * 3)} ${r(sw)},${r(-1 - rnd() * 2)}" fill="none" stroke="#B08A5C" stroke-width="${r(2.6 + rnd() * 2.8)}" opacity="${r(0.12 + rnd() * 0.16)}" stroke-linecap="round"/>`;
  }

  /* 접힌 자리 — 한 번 더 되짚어 그은 선 */
  const crease = [
    [A, C], [B, C], [D, C], [E, C]
  ].map(([a, b]) => crayonLine(
    [a,
      [a[0] + (b[0] - a[0]) * 0.34 + jit(3), a[1] + (b[1] - a[1]) * 0.34 + jit(3)],
      [a[0] + (b[0] - a[0]) * 0.68 + jit(3), a[1] + (b[1] - a[1]) * 0.68 + jit(3)], b],
    rnd, { color: '#9C7A4E', w: 3.2, opacity: 0.42, wobble: 1.2 }
  )).join('');

  /* 크레용 부스러기 — 트리 주변 부스러기와 같은 결 */
  let specks = '';
  if (crumbs) {
    const cols = ['#D8341F', '#2C7047', '#EFB63F', '#E8763A'];
    for (let i = 0; i < 8; i++) {
      const sx = 84 + rnd() * (W - 168);
      const sy = 104 + rnd() * (H - 170);
      if (sx > x0 - 40 && sx < x1 + 40 && sy > y0 - 40 && sy < y1 + 40) continue;
      specks += `<circle cx="${r(sx)}" cy="${r(sy)}" r="${r(2.2 + rnd() * 3.2)}" fill="${cols[Math.floor(rnd() * cols.length)]}" opacity="${r(0.3 + rnd() * 0.32)}"/>`;
    }
  }

  const wax = seal ? crayonWaxSeal(cx, cy, 108, rnd, { tone: 'berry', motif: 'tree' }) : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" class="env-crayon" viewBox="0 0 ${W} ${H}" role="img" aria-label="붉은 밀납으로 봉인된 편지 봉투">
  ${shade}
  ${paper(topFlap, x0 - 10, y0 - 10, x1 - x0 + 20, cy - y0 + 20, '#F0E0C2', ['#D6B98A', '#EBD8B2', '#FFF6E4'], -30)}
  ${paper(leftFlap, x0 - 10, y0 - 10, cx - x0 + 20, y1 - y0 + 20, '#F7EBD3', ['#DEC59B', '#F0DFBD', '#FFFAEC'], -64)}
  ${paper(rightFlap, cx - 10, y0 - 10, x1 - cx + 20, y1 - y0 + 20, '#F8EFDA', ['#E3CBA2', '#F2E3C5', '#FFFBF2'], -48)}
  ${paper(bottomFlap, x0 - 10, cy - 10, x1 - x0 + 20, y1 - cy + 20, '#FEF8E9', ['#E9D6B1', '#F9EDD6', '#FFFDF9'], -36)}
  ${crease}
  ${wax}
  ${specks}
</svg>`;
}

/* ---------------------------------------------------------------- 장식 */
/* 크레용 장식 — 원점이 중심, 약 46x54.
   2026-12-03: TOAST DAY 포스터 레퍼런스로 전면 개편.
   · 색은 100% 채우지 않는다 → 종이 틈(paperGaps)과 겹획이 남는다
   · 테두리는 두 번 그은 크레용 선 (고르지 않은 굵기)
   · 같은 장식은 늘 같은 그림이 나오게 난수를 path 에서 만든다 */
const OL = '#2A2622';
const CREAM = '#FFF9EC';

/* hex 색을 흰색 쪽으로 섞는다 — 크레용의 밝은 결 */
function mix(hex, t = 0.45, to = '#FFFDF6') {
  const h1 = String(hex).replace('#', '');
  const h2 = String(to).replace('#', '');
  const a = [0, 2, 4].map(i => parseInt(h1.slice(i, i + 2), 16));
  const b = [0, 2, 4].map(i => parseInt(h2.slice(i, i + 2), 16));
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

function cfill(d, box, {
  fill, shades, outline = '#3A322A', angle = -38, gap = 3.1, gapN = 18, w = 2,
  opacity = [0.32, 0.78], hi = '', sh = ''
} = {}) {
  const rnd = seeded(hashStr(d.slice(0, 72)) + Math.round(box.w * 7 + box.h));
  /* 유치원 크레파스 장식 — 한 색으로 밀어 칠하고, 테두리만 굵게 남긴다.
     그늘(sh)은 쓰지 않고, 흰 하이라이트도 종이 틈처럼 약하게만 남긴다. */
  return crayonPath(d, box, rnd, {
    fill, shades, outline, outlineW: w * 1.2, angle, gap: gap * 1.15, gapN: Math.round(gapN * 0.85), opacity,
    highlight: hi ? `<g opacity=".5">${hi}</g>` : null, shadow: null,
    grain: false, baseOpacity: 0.9
  });
}

const ORN = {
  bauble(tint = '#D8341F', tint2 = '#8E2114') {
    const light = mix(tint, 0.5);
    const body = 'M0,-16.4c-8.8,0-15.4,6.6-15.4,15.2C-15.4,7.6-8.8,14.4 0,14.4s15.4-6.8,15.4-15.6C15.4,-9.8,8.8,-16.4,0,-16.4Z';
    return `
      <path d="M0,-19.6c-2.6,0-3.4,1.8-3.4,3.2" fill="none" stroke="${OL}" stroke-width="1.5" opacity=".6"/>
      ${cfill(body, { x: -16, y: -17, w: 32, h: 32 }, {
        fill: tint, shades: [tint2, tint, light], angle: -42, gap: 3.6, gapN: 10,
        hi: `<path d="M-10,-9.2C-7.6,-12.8 -3.6,-14.4 0.6,-14.2" fill="none" stroke="#FFFCF2" stroke-width="3.6" stroke-linecap="round" opacity=".85"/><path d="M-6.4,-2.4c1.8,-2.6 4.8,-3.8 7.6,-3.4" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity=".5"/>`,
        sh: `<path d="M12.6,-8c1.8,5.2 -.8,12 -8,17C-3,15.6 -9.4,14.8 -12.6,11 6.6,12.2 13.6,3.4 12.6,-8Z" fill="${tint2}" opacity=".5"/>`
      })}
      <path d="M-3.2,-21.8h6.4v4.6h-6.4z" fill="#C99A4E" stroke="#3A322A" stroke-width="1.2"/>
      <path d="M-2.6,-21.2h5.2" stroke="#F0D8A4" stroke-width="1.1" opacity=".8"/>`;
  },
  bell() {
    const body = 'M0,-18.4c8.6,0 12.4,7 13.6,16.2 .4,3 1.8,4.6 3.4,5.8H-17c1.6,-1.2 3,-2.8 3.4,-5.8 1.2,-9.2 5,-16.2 13.6,-16.2Z';
    const band = 'M-20,3.4c2,-2.2 3.4,-4.4 5,-4.4H15c1.6,0 3,2.2 5,4.4 -2.6,2.4 -5.4,3.4 -8.6,3.4H-11.6c-3.2,0 -6,-1 -8.4,-3.4Z';
    return `
      ${cfill(body, { x: -19, y: -19, w: 38, h: 31 }, {
        fill: '#EFB63F', shades: ['#C98F22', '#EFB63F', '#FFDD8A'], angle: -46, gap: 4.2, gapN: 9,
        hi: `<path d="M-13.6,1.6c1.2,-2.2 2,-4.8 2.4,-8.6 .8,-6.4 3.4,-10 7.4,-11.4" fill="none" stroke="#FFF7DA" stroke-width="3.2" stroke-linecap="round" opacity=".8"/>`,
        sh: `<path d="M9.4,-13.6c3.2,3.6 4.8,8 5.4,12.6 -4.6,2.2 -11,2.6 -15.4,.6 5.4,-2.4 8.6,-7.2 10,-13.2Z" fill="#C98F22" opacity=".45"/>`
      })}
      ${cfill(band, { x: -21, y: -2, w: 42, h: 10 }, {
        fill: '#D89A34', shades: ['#B67A22', '#D89A34', '#F5C777'], angle: -18, gap: 3.2, gapN: 6, w: 2
      })}
      <circle cx="0" cy="9.4" r="4.2" fill="#8A5A2C" stroke="${OL}" stroke-width="1.8"/>
      <ellipse cx="-1.2" cy="8" rx="1.4" ry="1" fill="#C79A6A" opacity=".6"/>
      <path d="M-2.4,-22h4.8v3.4h-4.8z" fill="#C99A4E" stroke="${OL}" stroke-width="1.3"/>`;
  },
  sock() {
    const body = 'M-10.6,-13.2h16.2v15.8c0,6.4 4,10.4 9.6,10.4h3.6v8.4h-7c-12,0-22.4-7.2-22.4-16.8Z';
    return `
      ${cfill(body, { x: -12, y: -14, w: 34, h: 38 }, {
        fill: '#D8341F', shades: ['#A8220F', '#D8341F', '#F0725A'], angle: -54, gap: 4.4, gapN: 10,
        hi: `<path d="M-6.6,-10.6c-.4,9.6 1.6,15.4 5,19.4" fill="none" stroke="#FFD3C4" stroke-width="2.2" stroke-linecap="round" opacity=".65"/>`
      })}
      <path d="M-11.4,-21.6h18.6v8.6h-18.6z" fill="${CREAM}" stroke="${OL}" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M-11.4,-17.2h18.6M-11.4,-13.4h18.6" stroke="#E0C9A4" stroke-width="1.5"/>
      <path d="M13.4,12.4h5.6v8.6h-5.6z" fill="${CREAM}" stroke="${OL}" stroke-width="1.7"/>
      <path d="M-9,-21.6h14" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".6"/>`;
  },
  ribbon() {
    const tailL = 'M-3.2,-5.4 -11.6,18.6l6.2,-1.6 4,5.4 4.6,-24.6Z';
    const tailR = 'M3.2,-5.4 11.6,18.6l-6.2,-1.6 -4,5.4 -4.6,-24.6Z';
    const loopL = 'M-2.6,-7.2C-10.4,-16.4 -20.6,-17 -21,-8.4c-.4,8 9.6,9.8 18.4,1.2Z';
    const loopR = 'M2.6,-7.2C10.4,-16.4 20.6,-17 21,-8.4c.4,8 -9.6,9.8 -18.4,1.2Z';
    const co = { fill: '#D8341F', shades: ['#A8220F', '#D8341F', '#F2745C'], angle: -50, gap: 3.6, gapN: 6, w: 2.1 };
    return `
      ${cfill(tailL, { x: -13, y: -6, w: 14, h: 26 }, { ...co, angle: -66 })}
      ${cfill(tailR, { x: 2, y: -6, w: 14, h: 26 }, { ...co, angle: -18 })}
      ${cfill(loopL, { x: -22, y: -18, w: 22, h: 14 }, { ...co, gapN: 5 })}
      ${cfill(loopR, { x: 0, y: -18, w: 22, h: 14 }, { ...co, gapN: 5 })}
      <path d="M-15,-10.6c-1.2,1.8 -.8,4 .8,5.2M15,-10.6c1.2,1.8 .8,4 -.8,5.2" fill="none" stroke="${CREAM}" stroke-width="2" stroke-linecap="round" opacity=".7"/>
      <ellipse cx="0" cy="-6.6" rx="5" ry="6" fill="#A8220F" stroke="${OL}" stroke-width="2"/>
      <ellipse cx="-1.4" cy="-8.6" rx="1.6" ry="2" fill="${CREAM}" opacity=".45"/>`;
  },
  star() {
    const d = 'M0,-19.4 5.6,-6.6 18.8,-5.2 8.8,3.8 11.8,17 0,10 -11.8,17 -8.8,3.8 -18.8,-5.2 -5.6,-6.6Z';
    return `
      ${cfill(d, { x: -20, y: -20, w: 40, h: 40 }, {
        fill: '#EFB63F', shades: ['#C98F22', '#EFB63F', '#FFE08F'], angle: -40, gap: 3.6, gapN: 9,
        hi: `<path d="M-4.8,-11.4 -2,-3" stroke="#FFFCF0" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".85"/>`,
        sh: `<path d="M6,2 8.6,13.2 0,7.6Z" fill="#C98F22" opacity=".5"/>`
      })}`;
  },
  gift() {
    const box = 'M-15.6,-4.6h31.2v21.4h-31.2z';
    const lid = 'M-16.6,-9.8h33.2v5.6h-33.2z';
    return `
      ${cfill(box, { x: -17, y: -6, w: 34, h: 24 }, {
        fill: '#2C7047', shades: ['#17452C', '#2C7047', '#4E9A69'], angle: -58, gap: 4, gapN: 9,
        hi: `<path d="M-12.4,-2.4 -12.4,14" stroke="#8FD0A4" stroke-width="2.4" stroke-linecap="round" opacity=".45" fill="none"/>`
      })}
      ${cfill(lid, { x: -18, y: -11, w: 36, h: 7 }, {
        fill: '#3B8756', shades: ['#22573A', '#3B8756', '#6BAE80'], angle: -14, gap: 3, gapN: 5, w: 2
      })}
      <path d="M-3.4,-9.8h6.8v26.4h-6.8z" fill="#EFB63F" stroke="${OL}" stroke-width="1.5"/>
      <path d="M-3.4,-9.8c-7.4,-6.8 -13.2,-3.2 -10.8,1.6 2.4,4.6 9,.8 10.8,-1.6Z" fill="#EFB63F" stroke="${OL}" stroke-width="1.5"/>
      <path d="M3.4,-9.8c7.4,-6.8 13.2,-3.2 10.8,1.6 -2.4,4.6 -9,.8 -10.8,-1.6Z" fill="#EFB63F" stroke="${OL}" stroke-width="1.5"/>
      <path d="M-12.2,10.2h9" stroke="${CREAM}" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>`;
  },
  snow() {
    const arms = [[[0, -19], [0, 19]], [[-16.4, -9.5], [16.4, 9.5]], [[-16.4, 9.5], [16.4, -9.5]]];
    let lines = '';
    arms.forEach((pts, i) => {
      lines += crayonLine(pts, seeded(700 + i), { color: '#2E5FA3', w: 3.2, opacity: 0.9, wobble: 0.7 });
    });
    const ticks = [
      [[0, -19], [-4.8, -14.4]], [[0, -19], [4.8, -14.4]],
      [[0, 19], [-4.8, 14.2]], [[0, 19], [4.8, 14.2]],
      [[-16.4, -9.5], [-15.2, -15]], [[-16.4, -9.5], [-10.6, -11.4]],
      [[16.4, 9.5], [15.2, 15]], [[16.4, 9.5], [10.6, 11.4]],
      [[16.4, -9.5], [15.2, -15]], [[16.4, -9.5], [10.6, -11.4]],
      [[-16.4, 9.5], [-15.2, 15]], [[-16.4, 9.5], [-10.6, 11.4]]
    ];
    ticks.forEach((pts, i) => { lines += crayonLine(pts, seeded(800 + i), { color: '#2E5FA3', w: 2.4, opacity: 0.8, wobble: 0.4 }); });
    return `${lines}
      <circle cx="0" cy="0" r="4" fill="#DCEBF7" stroke="#2E5FA3" stroke-width="1.6"/>
      <circle cx="-1" cy="-1" r="1.3" fill="#FFFFFF" opacity=".8"/>`;
  },
  candy() {
    const cane = 'M-2,19V-3c0,-8 5.4,-14 13,-14 7.2,0 12,5 12,11.4 0,5.6 -4,9.6 -9,9.6';
    return `
      <path d="${cane}" fill="none" stroke="${CREAM}" stroke-width="9.8" stroke-linecap="round"/>
      <path d="${cane}" fill="none" stroke="#D8341F" stroke-width="9.8" stroke-linecap="round" stroke-dasharray="4 5.4" opacity=".95"/>
      <path d="${cane}" fill="none" stroke="#F2745C" stroke-width="3.2" stroke-linecap="round" opacity=".55"/>
      <path d="${cane}" fill="none" stroke="${OL}" stroke-width="1.5" opacity=".4"/>
      <path d="M-5,17.4c1.8,1.4 4.6,1.4 6.2,0" fill="none" stroke="${OL}" stroke-width="1.5" opacity=".3"/>
      <path d="M-4.4,6.6c1,-3 1.4,-5.4 1.2,-8.4" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".5"/>`;
  },
  pinecone() {
    const body = 'M0,-19c8.8,0 13,8.4 13,17 0,8.6 -5.4,15.6 -13,15.6S-13,6.6 -13,-2c0,-8.6 4.2,-17 13,-17Z';
    return `
      ${cfill(body, { x: -14, y: -20, w: 28, h: 36 }, {
        fill: '#8A5B39', shades: ['#5E3620', '#8A5B39', '#B9895E'], angle: -64, gap: 4, gapN: 9,
        hi: `<path d="M-7.6,-12.4c2.6,-3 6,-4.6 9,-4.8" fill="none" stroke="#E6C7A6" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>`
      })}
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M${-9.6 + i * 1.4},${-10 + i * 5.4}c4,-3.2 9,-3.2 13.2,0" fill="none" stroke="#4E2C1A" stroke-width="1.5" opacity=".5"/>`).join('')}
      <path d="M0,-19c-2,-5 -1,-8.4 2.4,-10.4" fill="none" stroke="#2C7047" stroke-width="3" stroke-linecap="round"/>`;
  }
};

export const ORNAMENT_KINDS = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy'];

const BAUBLE_TINTS = [
  ['#c0492e', '#8e3138'], ['#5b7fa6', '#3d5c7d'], ['#7c5f9e', '#57407a'],
  ['#d98f3e', '#b06a22'], ['#4a7460', '#2e5042']
];

export function ornamentArt(type, seed = 0) {
  const t = String(type || 'bauble');
  if (t === 'bauble') {
    const tint = BAUBLE_TINTS[Math.abs(seed) % BAUBLE_TINTS.length];
    return ORN.bauble(tint[0], tint[1]);
  }
  return (ORN[t] || ORN.bauble)();
}

/* ---------------------------------------------------------------- 첫 화면 단계 아이콘
   인라인으로 그려 두었던 꺠끗한 도형 대신, 트리·장식과 같은 크레용 엔진으로 그린 아이콘.
   (viewBox 0 0 48 48, 원점은 좌상단) */
export function stepIconSVG(kind = 'person') {
  const rnd = seeded(hashStr('step-' + kind) + 7);
  const ink = '#2A2622';
  const jit = (amp) => (rnd() - 0.5) * amp * 2;
  const fill = (d, box, color, shades, extra = {}) => crayonPath(d, box, rnd, {
    fill: color, shades, angle: -42, gap: 2.1, strokeW: [1.1, 2.3],
    outline: ink, outlineW: 2.1, opacity: [0.28, 0.72], gapN: 4,
    gapOpacity: [0.22, 0.5], grain: false, ...extra
  });
  const line = (pts, color = ink, w = 1.7, op = 0.8) => crayonLine(
    pts.map(([x, y]) => [x + jit(0.5), y + jit(0.5)]), rnd,
    { color, w, opacity: op, wobble: 0.7 }
  );

  if (kind === 'person') {
    const torso = curve([[9.6, 42.6], [11, 34.6], [19, 29.4], [24, 29], [29, 29.4], [37, 34.6], [38.4, 42.6], [24, 43.4]], true);
    const face = blob(24, 17, 8.7, 8.5, rnd, { lobes: 9, amp: 0.05 });
    const hat = curve([[14.4, 12], [16.6, 5.2], [24, 3.2], [31.4, 5.2], [33.6, 12], [24, 10.4]], true);
    return `<g>
      ${fill(torso, { x: 8, y: 28, w: 32, h: 17 }, '#3B8756', ['#27603D', '#3B8756', '#69A96D'])}
      ${fill(face, { x: 14, y: 7.5, w: 20, h: 20 }, '#F6D8B4', ['#E4BF93', '#F6D8B4', '#FFEBD2'])}
      ${fill(hat, { x: 13, y: 2, w: 22, h: 11 }, '#D8341F', ['#A8220F', '#D8341F', '#F2735B'])}
      ${line([[14.6, 12.2], [24, 10.6], [33.4, 12.2]], ink, 1.5, 0.6)}
      <circle cx="24" cy="2.6" r="2.7" fill="#FFF6E2" stroke="${ink}" stroke-width="1.9"/>
      <circle cx="20" cy="17.4" r="1.5" fill="${ink}"/><circle cx="28" cy="17.4" r="1.5" fill="${ink}"/>
      ${line([[21.4, 20.8], [24, 22.2], [26.6, 20.8]], ink, 1.4, 0.75)}
      <circle cx="16.6" cy="19.6" r="2" fill="#EF9A86" opacity=".55"/>
      <circle cx="31.4" cy="19.6" r="2" fill="#EF9A86" opacity=".55"/>
    </g>`;
  }

  if (kind === 'card') {
    const sheet = roughRect(8.4, 9.2, 30.4, 30, rnd, 1.5, 2.4);
    const pencil = curve([[28.8, 39], [35.4, 21], [40.2, 23.6], [33.4, 41.4], [29.4, 42.6]], true);
    return `<g>
      ${fill(sheet, { x: 6, y: 7, w: 35, h: 34 }, '#FFFDF4', ['#E7DEC4', '#FFFDF4', '#FFFFFF'], { angle: -30 })}
      ${line([[13.6, 18.4], [26, 17], [33, 16.2]], '#8A7B66', 2.1, 0.7)}
      ${line([[14, 24.6], [27, 23.4], [32, 22.8]], '#8A7B66', 2.1, 0.62)}
      ${line([[14.4, 30.8], [24, 30]], '#8A7B66', 2, 0.55)}
      ${fill(pencil, { x: 26, y: 19, w: 16, h: 25 }, '#EFB63F', ['#C98F22', '#EFB63F', '#FFE39B'], { angle: -64 })}
      ${line([[29.4, 39.4], [31.4, 42.4], [34.4, 40.4]], ink, 1.6, 0.8)}
    </g>`;
  }

  const env = roughRect(6.4, 13.4, 35, 24.8, rnd, 1.5, 2.2);
  const waxDot = blob(24, 27.4, 6.2, 6, rnd, { lobes: 10, amp: 0.14 });
  return `<g>
    ${fill(env, { x: 4, y: 11, w: 40, h: 30 }, '#F7E7C8', ['#E0C79A', '#F7E7C8', '#FFF8E8'], { angle: -36 })}
    ${line([[7.6, 14.4], [24, 26.6], [40.4, 14.4]], ink, 1.7, 0.72)}
    ${line([[7.6, 37.4], [18.6, 26.6]], '#C7A97B', 1.6, 0.6)}
    ${line([[40.4, 37.4], [29.4, 26.6]], '#C7A97B', 1.6, 0.6)}
    ${fill(waxDot, { x: 17, y: 21, w: 15, h: 13 }, '#B23A2A', ['#7C1E15', '#B23A2A', '#D0715A'], { angle: -50, gapN: 3 })}
    ${line([[22.6, 23.6], [21.4, 28], [23.2, 28], [21.8, 31.2], [25.2, 31.2], [24, 28]], '#FBE6CD', 1.1, 0.85)}
  </g>`;
}

/* ---------------------------------------------------------------- 낙서 */
/* 손글씨 밑줄 (섹션 제목 아래) */
export const scrawlSVG = (color = '#c0492e') => `<svg class="scrawl" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8.4C34 3.6 62 9.6 96 5.6c30-3.6 62 2.8 102-1.2" fill="none" stroke="${color}" stroke-width="3.4" stroke-linecap="round" opacity="0.7"/><path d="M14 11.2c40-2.8 84 1.6 124-1.6" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/></svg>`;

/* 원형 고무도장 */
export function stampSVG(text = 'DEC 25', sub = '2026') {
  return `<svg class="stampmark" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="55" fill="none" stroke="#9c3833" stroke-width="2.4" opacity="0.8"/>
    <circle cx="60" cy="60" r="47" fill="none" stroke="#9c3833" stroke-width="1.2" opacity="0.55" stroke-dasharray="4 4"/>
    <path id="stpath" d="M60,60 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" fill="none"/>
    <text font-family="'Gowun Batang', serif" font-size="15" fill="#9c3833" letter-spacing="2.4">
      <textPath href="#stpath" startOffset="6%">${text}</textPath>
    </text>
    <text x="60" y="58" text-anchor="middle" font-family="'Gowun Batang', serif" font-size="17" fill="#9c3833">${sub}</text>
    <path d="M40,72c8,6 32,6 40,0" fill="none" stroke="#9c3833" stroke-width="1.4" opacity="0.6"/>
  </svg>`;
}

/* 종이 위 눈송이 낙서 */
export function snowDoodleSVG() {
  const rnd = seeded(77);
  let s = '';
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 100, y = rnd() * 100, r0 = 0.4 + rnd() * 0.9;
    s += `<circle cx="${r(x)}%" cy="${r(y)}%" r="${r(r0)}" fill="#fffaf0" opacity="${r(0.3 + rnd() * 0.5)}"/>`;
  }
  return s;
}
