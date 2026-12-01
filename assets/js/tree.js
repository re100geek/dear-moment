/* 디어모먼트 — tree renderer (손그림 펜선 + 수채, pure SVG, deterministic) */

import { seeded, hashStr, esc } from './core.js';
import { ornamentArt, ORNAMENT_KINDS, INK } from './art.js';

export const ORNAMENT_TYPES = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy', 'pinecone'];

export const ORNAMENT_META = {
  bauble: { name: '방울', tint: '#c0492e' },
  bell: { name: '종', tint: '#e2b45c' },
  sock: { name: '양말', tint: '#b4483b' },
  ribbon: { name: '리본', tint: '#b4483b' },
  star: { name: '별', tint: '#e6b95e' },
  gift: { name: '선물상자', tint: '#4a7460' },
  snow: { name: '눈송이', tint: '#9dc3d4' },
  candy: { name: '캔디', tint: '#b4402f' },
  pinecone: { name: '솔방울', tint: '#8a5b39' }
};

const N = 9;
const CX = 320;
const TIP = 92;
const BASE = 704;
const STEP = (BASE - TIP) / N;   /* tier top spacing */
const CENTER = CX;

function r(v) { return Math.round(v * 100) / 100; }

function tierGeom(i) {
  const yTop = TIP + i * STEP;
  const h = STEP * 1.82;
  const halfW = 42 + i * 27.5;
  return { yTop, h, halfW };
}

function widthAt(y) {
  let best = 18;
  for (let i = 0; i < N; i++) {
    const g = tierGeom(i);
    const yb = g.yTop + g.h;
    if (y >= g.yTop - 10 && y <= yb + 16) {
      const t = Math.max(0, Math.min(1, (y - (g.yTop - 10)) / (g.h + 22)));
      best = Math.max(best, g.halfW * (0.12 + 0.92 * t));
    }
  }
  return best;
}

/* ---------- slots (ornament hang points) ---------- */
let SLOTS = null;
function buildSlots() {
  if (SLOTS) return SLOTS;
  const rnd = seeded(20261225);
  const order = [1, 3, 5, 7, 8, 6, 4, 2, 0];
  const out = [];
  order.forEach((ti) => {
    const g = tierGeom(ti);
    const y = g.yTop + g.h - 34;
    const spread = g.halfW * 0.62;
    const fracs = ti === 0 ? [0] : ti < 3 ? [0.6, -0.6] : [0.72, -0.72, 0.16];
    fracs.forEach((f) => {
      const yy = y + (rnd() - 0.5) * 8;
      const lim = Math.max(26, widthAt(yy) * 0.66);
      const xx = CENTER + Math.max(-lim, Math.min(lim, f * spread + (rnd() - 0.5) * 8));
      out.push({
        x: xx,
        y: yy,
        scale: 0.8 + (ti / 8) * 0.26 + rnd() * 0.04,
        rot: (rnd() - 0.5) * 10,
        tier: ti
      });
    });
  });
  SLOTS = out;
  return out;
}
export function slotCount() { return buildSlots().length; }

/* ---------- one bough tier ---------- */
function tierPath(g, rnd) {
  const { yTop, h } = g;
  const halfL = g.halfW * (0.9 + rnd() * 0.18);
  const halfR = g.halfW * (0.9 + rnd() * 0.18);
  const cx = CENTER + (rnd() - 0.5) * 10;
  const apexY = yTop - 14 - rnd() * 6;
  const hemY = yTop + h + (rnd() - 0.5) * 6;
  const lobes = 5 + (Math.round(rnd() * 3));
  const pts = [];
  pts.push([cx + (rnd() - 0.5) * 9, apexY]);
  pts.push([cx - halfL * 0.3, yTop + h * (0.22 + rnd() * 0.05)]);
  pts.push([cx - halfL * 0.66, yTop + h * (0.5 + rnd() * 0.06)]);
  pts.push([cx - halfL * 0.9, yTop + h * 0.78]);
  pts.push([cx - halfL, hemY - 6 - rnd() * 8]);
  for (let k = 1; k <= lobes; k++) {
    const t = k / lobes;
    const x = cx - halfL + t * (halfL + halfR);
    const dip = hemY + (k % 2 ? 18 + rnd() * 8 : 9 + rnd() * 5);
    pts.push([x - (halfL + halfR) / lobes * 0.45, dip]);
    pts.push([x, hemY - 5 + (rnd() - 0.5) * 7]);
  }
  pts.push([cx + halfR, hemY - 6 - rnd() * 8]);
  pts.push([cx + halfR * 0.9, yTop + h * 0.78]);
  pts.push([cx + halfR * 0.66, yTop + h * (0.5 + rnd() * 0.06)]);
  pts.push([cx + halfR * 0.3, yTop + h * (0.22 + rnd() * 0.05)]);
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

/* needle簇 — 가지 끝에 달린 잎 다발 */
function needles(cx, cy, spread, len, rnd, op = 0.5) {
  let s = '';
  const n = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    const x0 = cx + t * spread * 0.5;
    const ang = (Math.PI / 2) + t * 0.85;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = cy + Math.sin(ang) * len;
    s += `<path d="M${r(x0)},${r(cy)}Q${r((x0 + x1) / 2 + t * 3)},${r((cy + y1) / 2)} ${r(x1)},${r(y1)}" stroke="#1d3a2b" stroke-width="1.15" fill="none" opacity="${r(op)}" stroke-linecap="round"/>`;
  }
  return s;
}

/* ---------- the tree ---------- */
export function treeSVG({ ornaments = [], open = false, seed = 'han', animate = true } = {}) {
  const rnd = seeded(hashStr(seed));
  const slots = buildSlots();

  /* tiers bottom→top so upper boughs overlap lower ones */
  let tiers = '';
  const fills = ['#33604a', '#2b5440', '#3b6a52'];
  const shade = ['#1e3f31', '#173528', '#224636'];
  const light = ['#7fae8e', '#74a586', '#89b999'];
  for (let i = N - 1; i >= 0; i--) {
    const g = tierGeom(i);
    const d = curvePath(tierPath(g, rnd));
    const tone = i % 3;
    /* 가지 결 — 위에서 아래로 부챗살 */
    let ribs = '';
    const nRibs = 4 + (i % 3);
    for (let k = 0; k < nRibs; k++) {
      const t = (k / (nRibs - 1)) * 2 - 1;
      const x1 = CX + t * g.halfW * 0.2;
      const y1 = g.yTop + 6;
      const x2 = CX + t * g.halfW * 0.88;
      const y2 = g.yTop + g.h * 0.9;
      ribs += `<path d="M${r(x1)},${r(y1)}Q${r((x1 + x2) / 2 + t * 8)},${r((y1 + y2) / 2)} ${r(x2)},${r(y2)}" fill="none" stroke="#1b3729" stroke-width="1" opacity="0.16"/>`;
    }
    tiers += `<g class="tier-g tier-g--${tone}">
      <path d="${d}" fill="${shade[tone]}" stroke="${shade[tone]}" stroke-width="4.5" opacity="0.34" filter="url(#bleed)"/>
      <path d="${d}" fill="${shade[tone]}" opacity="0.45" transform="translate(4,8)"/>
      <path class="tier" d="${d}" fill="${fills[tone]}"/>
      <path d="${d}" fill="${light[tone]}" opacity="0.13" filter="url(#soft)" transform="translate(-2,-5) scale(0.995)"/>
      <path d="${d}" fill="url(#gWash)" opacity="${(0.42 + (N - i) * 0.02).toFixed(2)}"/>
      ${ribs}
      <path class="tier-rim" d="${d}" fill="none" stroke="#1c392a" stroke-width="1.6" opacity="0.45"/>
      <path d="${d}" fill="none" stroke="#a9cfb4" stroke-width="1" opacity="0.18" transform="translate(-2,-3)"/>
      ${needles(CX, g.yTop + g.h - 4, g.halfW * 1.66, 15 + i * 1.5, rnd, 0.4)}
      ${needles(CX - g.halfW * 0.52, g.yTop + g.h * 0.6, g.halfW * 0.66, 10, rnd, 0.24)}
      ${needles(CX + g.halfW * 0.52, g.yTop + g.h * 0.6, g.halfW * 0.66, 10, rnd, 0.24)}
    </g>`;
  }

  /* snow clumps sitting on the hem */
  let snow = '';
  for (let i = 0; i < N; i += 1) {
    const g = tierGeom(i);
    const n = 4 + (i % 3);
    for (let k = 0; k < n; k++) {
      const t = (k / (n - 1)) * 2 - 1;
      const x = CX + t * g.halfW * 0.78 + (rnd() - 0.5) * 8;
      const y = g.yTop + g.h - 6 + (rnd() - 0.5) * 6;
      snow += `<path d="M${r(x - 8 - rnd() * 5)},${r(y + 2)}q${r(4 + rnd() * 3)},${r(-6 - rnd() * 3)} ${r(9 + rnd() * 4)},${r(-1)}q${r(4 + rnd() * 4)},${r(-3)} ${r(7 + rnd() * 3)},${r(1)}q${r(2)},${r(4)} ${r(-16 - rnd() * 2)},${r(2)}Z" fill="#fbf4e2" opacity="${r(0.55 + rnd() * 0.3)}"/>`;
    }
  }

  /* gold bead garland — three swags following the silhouette */
  let garland = '';
  const strands = [
    { t0: 0.02, t1: 0.36, ph: 0.6, amp: 1.0 },
    { t0: 0.28, t1: 0.64, ph: 2.4, amp: 1.02 },
    { t0: 0.58, t1: 0.95, ph: 4.3, amp: 1.04 }
  ];
  strands.forEach((s, si) => {
    const pts = [];
    const steps = 26;
    for (let k = 0; k <= steps; k++) {
      const t = s.t0 + ((s.t1 - s.t0) * k) / steps;
      const y = TIP + 40 + t * (BASE - TIP - 40);
      const hw = widthAt(y) * 0.84 * s.amp;
      const x = CX + Math.sin(t * Math.PI * 3.4 + s.ph) * hw;
      pts.push([x, y]);
    }
    const line = pts.map((p) => r(p[0]) + ',' + r(p[1])).join(' ');
    garland += `<polyline points="${line}" fill="none" stroke="#a9822f" stroke-width="5" opacity="0.28"/>
      <polyline points="${line}" fill="none" stroke="#f0d190" stroke-width="3.4" stroke-dasharray="0.1 5.6" stroke-linecap="round" opacity="0.95"/>`;
    /* 동그란 구슬 — 스왑 밑에 모이게 */
    pts.forEach((p, k) => {
      if (k % 3) return;
      const rr = 2.4 + (k % 4 === 0 ? 0.8 : 0);
      garland += `<circle cx="${r(p[0])}" cy="${r(p[1] + 2)}" r="${rr}" fill="#e9c46a" stroke="#9c7a2c" stroke-width="0.7"/>`;
    });
    if (si === 1) {
      /* 리본 한 줄 */
      garland += `<polyline points="${line}" fill="none" stroke="#a83f31" stroke-width="7" opacity="0.5" stroke-linecap="round"/>`;
    }
  });

  /* warm bulbs scattered */
  let bulbs = '';
  for (let i = 0; i < 26; i++) {
    const y = TIP + 60 + rnd() * (BASE - TIP - 90);
    const w = widthAt(y);
    const x = CX + (rnd() * 2 - 1) * w * 0.82;
    bulbs += `<g class="bulb" style="--d:${r(rnd() * 3.4)}s"><circle cx="${r(x)}" cy="${r(y)}" r="7" fill="url(#gGlow)" opacity="0.55"/><circle cx="${r(x)}" cy="${r(y)}" r="2.2" fill="#ffe6b8"/></g>`;
  }

  /* ornaments */
  const list = ornaments.slice(0, 48);
  let ornMarkup = '';
  list.forEach((o, idx) => {
    const s = slots[idx % slots.length];
    const ring = Math.floor(idx / slots.length);
    const x = s.x + ring * 10 * (idx % 2 ? 1 : -1);
    const y = s.y + ring * 11;
    const delay = animate ? (idx < 16 ? idx * 0.07 : 0) : 0;
    ornMarkup += `<g class="orn-wrap" data-orn="${idx}" style="--delay:${delay.toFixed(2)}s" transform="translate(${r(x)},${r(y)}) rotate(${r(s.rot)}) scale(${r(s.scale)})">
        <title>${esc((o.by || '친구') + ' · ' + (ORNAMENT_META[o.type] || ORNAMENT_META.bauble).name)}</title>
        <path d="M0,-26V-9" stroke="#a9822f" stroke-width="1" opacity="0.6"/>
        <g class="orn">${ornamentArt(o.type, idx)}</g>
      </g>`;
  });

  /* gifts + skirt */
  const skirt = `<g class="skirt">
    <ellipse cx="${CX}" cy="${BASE + 42}" rx="196" ry="34" fill="#9c3833" opacity="0.92"/>
    <path d="M124,${BASE + 42}c0,14 88,26 196,26s196,-12 196,-26" fill="none" stroke="#7a2727" stroke-width="2" opacity="0.5"/>
    ${Array.from({ length: 11 }, (_, i) => `<circle cx="${130 + i * 38}" cy="${BASE + 58 + (i % 2) * 4}" r="5" fill="#c85a45" opacity="0.85"/>`).join('')}
  </g>`;

  const gifts = `<g class="base-gifts">
    <g transform="translate(196,${BASE + 22}) rotate(-3)">
      <path d="M-38,-30h76v56h-76Z" fill="#c0492e" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M-38,-30h76v9h-76Z" fill="#ce5a3d" stroke="${INK}" stroke-width="1.4"/>
      <path d="M-7,-39h14v65h-14Z" fill="#e6bd63"/>
      <path d="M-7,-39c-13,-12 -25,-4 -20,3 5,6 15,1 20,-3ZM7,-39c13,-12 25,-4 20,3 -5,6 -15,1 -20,-3Z" fill="#e6bd63" stroke="#a9822f" stroke-width="1"/>
    </g>
    <g transform="translate(272,${BASE + 34}) scale(.82) rotate(2)">
      <path d="M-34,-26h68v50h-68Z" fill="#f3e2c2" stroke="${INK}" stroke-width="1.6"/>
      <path d="M-34,-26h68v8h-68Z" fill="#f8eed7" stroke="${INK}" stroke-width="1.4"/>
      <path d="M-6,-34h12v58h-12Z" fill="#b4483b" opacity="0.85"/>
    </g>
    <g transform="translate(440,${BASE + 26}) scale(.94) rotate(-2)">
      <path d="M-36,-28h72v54h-72Z" fill="#3f6a52" stroke="${INK}" stroke-width="1.6"/>
      <path d="M-36,-28h72v9h-72Z" fill="#4a7460" stroke="${INK}" stroke-width="1.4"/>
      <path d="M-7,-37h14v63h-14Z" fill="#e6bd63"/>
      <path d="M0,-37v-8" stroke="#e6bd63" stroke-width="3.4"/>
    </g>
  </g>`;

  return `
  <svg class="tree-svg ${open ? 'is-open' : ''}" viewBox="0 0 640 820" role="img" aria-label="크리스마스 트리">
    <defs>
      <linearGradient id="gWash" x1=".1" y1="0" x2=".85" y2="1">
        <stop offset="0" stop-color="#8ec39c" stop-opacity=".22"/>
        <stop offset=".55" stop-color="#4d8a68" stop-opacity=".05"/>
        <stop offset="1" stop-color="#0d2a1d" stop-opacity=".34"/>
      </linearGradient>
      <linearGradient id="gGold" x1="0" y1="0" x2=".3" y2="1">
        <stop offset="0" stop-color="#f8e2a3"/><stop offset=".45" stop-color="#e0b658"/><stop offset="1" stop-color="#b8862f"/>
      </linearGradient>
      <radialGradient id="gGlow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffd08a" stop-opacity=".95"/><stop offset="1" stop-color="#ffcf87" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gHalo" cx=".5" cy=".42" r=".5">
        <stop offset="0" stop-color="#ffdb9e" stop-opacity=".3"/><stop offset=".6" stop-color="#ffd79a" stop-opacity=".08"/><stop offset="1" stop-color="#ffd79a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="gTrunk" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#6a4429"/><stop offset=".45" stop-color="#8a5c3b"/><stop offset="1" stop-color="#553320"/>
      </linearGradient>
      <filter id="rough" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="11" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="6.4" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="bleed" x="-14%" y="-14%" width="128%" height="128%"><feGaussianBlur stdDeviation="2.6"/></filter>
      <filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
    </defs>

    <ellipse cx="${CX}" cy="470" rx="290" ry="300" fill="url(#gHalo)"/>
    ${skirt}

    <g class="trunk">
      <path d="M306,${BASE - 58} L334,${BASE - 58} L340,${BASE + 30} Q320,${BASE + 40} 300,${BASE + 30}Z" fill="url(#gTrunk)" stroke="${INK}" stroke-width="1.4"/>
      <path d="M312,${BASE - 40}c2,26 1,48 -2,62M330,${BASE - 42}c2,22 2,42 0,60" stroke="${INK}" stroke-width="1.1" opacity="0.3" fill="none"/>
    </g>

    <g class="foliage" filter="url(#rough)">${tiers}</g>
    <g class="snow-dust">${snow}</g>
    <g class="garland">${garland}</g>
    <g class="bulbs">${bulbs}</g>

    <g class="star-topper" transform="translate(${CX},${TIP - 22})">
      <circle r="52" fill="url(#gGlow)" opacity=".6" class="star-halo"/>
      <path d="M0,-27l6.4,13.8 15,1.7-11.2,10.4 3,14.8L0,7.8 -13.2,14.3l3,-14.8L-21.4,-11.5l15,-1.7Z" fill="url(#gGold)" stroke="#a9822f" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M0,-14l3.4,7.4 8,.9-6,5.6 1.6,7.9L0,-4.2 -7,11.6l1.6,-7.9-6,-5.6 8,-.9Z" fill="#fff8e2" opacity="0.6"/>
      <path d="M0,-27v-10" stroke="#a9822f" stroke-width="2" opacity="0.7"/>
    </g>

    <g class="ornaments">${ornMarkup}</g>
    ${gifts}
  </svg>`;
}

export function mountTree(node, opts) {
  node.innerHTML = treeSVG(opts);
  return node;
}

export { ornamentArt as ornamentSVG };
export { ORNAMENT_KINDS };
