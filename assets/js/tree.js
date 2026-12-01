/* 디어모먼트 — tree renderer (pure SVG, deterministic) */

import { seeded, hashStr, esc } from './core.js';

export const ORNAMENT_TYPES = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy'];

export const ORNAMENT_META = {
  bauble: { name: '방울', tint: '#9d3b3b' },
  bell: { name: '종', tint: '#c8a24a' },
  sock: { name: '양말', tint: '#a8583f' },
  ribbon: { name: '리본', tint: '#9d3b3b' },
  star: { name: '별', tint: '#c8a24a' },
  gift: { name: '선물상자', tint: '#2f5a45' },
  snow: { name: '눈송이', tint: '#cfe3ea' },
  candy: { name: '캔디', tint: '#b4453f' }
};

const N = 7;
const CENTER = 320;
const TIER_TOP = 112;
const TIER_STEP = 86;
const TIER_H = 104;

function tierGeom(i) {
  return { yTop: TIER_TOP + i * TIER_STEP, h: TIER_H, halfW: 52 + i * 27 };
}

/* deterministic small wave used to break straight edges */
function r(v) { return Math.round(v * 100) / 100; }

function starPath(cx, cy, R, rr, points = 5) {
  const pts = [];
  for (let k = 0; k < points * 2; k++) {
    const rad = k % 2 === 0 ? R : rr;
    const a = -Math.PI / 2 + (Math.PI * k) / points;
    pts.push(`${r(cx + Math.cos(a) * rad)},${r(cy + Math.sin(a) * rad)}`);
  }
  return 'M' + pts.join('L') + 'Z';
}

/* ---------- ornament art (origin at centre, ~44 x 52) ---------- */
function artBauble(tint) {
  return `
    <g class="orn-art">
      <path d="M-3.2,-21.5 h6.4 v4.4 h-6.4z" fill="url(#gGold)" stroke="#7a6320" stroke-width=".5"/>
      <circle cx="0" cy="-15.6" r="2.6" fill="none" stroke="#a98b3f" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="15.5" fill="${tint}"/>
      <circle cx="0" cy="0" r="15.5" fill="url(#gShineSoft)"/>
      <circle cx="-4.8" cy="-5.6" r="3.6" fill="#fff" opacity=".32"/>
      <path d="M-13.8,4.4a15.5,15.5 0 0 0 27.6,0" fill="none" stroke="#f0dcae" stroke-width=".9" opacity=".5"/>
      <path d="M-9.2,11a15.5,15.5 0 0 0 18.4,0" fill="none" stroke="#f0dcae" stroke-width=".7" opacity=".32"/>
      <circle cx="0" cy="0" r="15.5" fill="none" stroke="#000" stroke-opacity=".2" stroke-width=".9"/>
    </g>`;
}

function artBell() {
  return `
    <g class="orn-art">
      <path d="M-2.6,-21h5.2v3.4h-5.2z" fill="url(#gGold)" stroke="#7a6320" stroke-width=".5"/>
      <path d="M0,-17.6c8.8,0 12.8,7.6 13.8,17 .3,2.9 1.7,4.6 3.3,5.8H-17.1c1.6,-1.2 3,-2.9 3.3,-5.8 1,-9.4 5,-17 13.8,-17Z"
            fill="url(#gGold)" stroke="#8a6d24" stroke-width=".7"/>
      <path d="M-10.4,-4.4c1.7,-6.4 5.2,-10.9 10.4,-11.2" fill="none" stroke="#fff6d8" stroke-width="1.7" opacity=".55" stroke-linecap="round"/>
      <rect x="-19" y="5.4" width="38" height="4.8" rx="2.4" fill="url(#gGoldDeep)" stroke="#7a6320" stroke-width=".6"/>
      <circle cx="0" cy="14.2" r="3.8" fill="url(#gGoldDeep)" stroke="#7a6320" stroke-width=".6"/>
    </g>`;
}

function artSock() {
  return `
    <g class="orn-art">
      <path d="M-11,-21 h17.5 v7.6 h-17.5z" fill="#f2e8d6" stroke="#8f8067" stroke-width=".8"/>
      <path d="M-11,-13.4 h17.5M-11,-17.2 h17.5" stroke="#b4553f" stroke-width="1.8" opacity=".85"/>
      <path d="M-10,-13.4h15.6v16.2c0,6 3.5,9.6 8.9,9.6h3.5v7.6h-7.4C-4,19.9 -10,13.6 -10,5Z"
            fill="#a8402f" stroke="#6f2c1e" stroke-width=".9"/>
      <path d="M12.6,12.4h4.9v7.6h-4.9z" fill="#f2e8d6" stroke="#8f8067" stroke-width=".8"/>
      <path d="M-6.9,-9.6c-.4,9.6 1.2,15.4 4.4,19.6" fill="none" stroke="#e5a894" stroke-width="1.1" opacity=".5"/>
      <path d="M-3,-13.4v11.6M3,-13.4v8.2" stroke="#762f21" stroke-width="1" opacity=".45"/>
    </g>`;
}

function artRibbon() {
  return `
    <g class="orn-art">
      <path d="M-3.5,-6.8 -12.4,17.8l6.6,-1.5 4.3,5.4 5.2,-25.1Z" fill="#9d3b3b" stroke="#6f2727" stroke-width=".7"/>
      <path d="M3.5,-6.8 12.4,17.8l-6.6,-1.5 -4.3,5.4 -5.2,-25.1Z" fill="#a84343" stroke="#6f2727" stroke-width=".7"/>
      <path d="M-2.4,-7.6C-10.6,-16 -20.5,-16.8 -21.1,-8.8c-.6,8.6 9.8,10.6 18.7,1.2Z" fill="#b04a4a" stroke="#6f2727" stroke-width=".8"/>
      <path d="M2.4,-7.6C10.6,-16 20.5,-16.8 21.1,-8.8c.6,8.6 -9.8,10.6 -18.7,1.2Z" fill="#b04a4a" stroke="#6f2727" stroke-width=".8"/>
      <path d="M-17,-9.6c-1.5,2 -1.2,4.3.6,5.6M17,-9.6c1.5,2 1.2,4.3-.6,5.6" fill="none" stroke="#e7b7b0" stroke-width="1.2" opacity=".55" stroke-linecap="round"/>
      <ellipse cx="0" cy="-6.8" rx="5.1" ry="5.8" fill="#8f3232" stroke="#6f2727" stroke-width=".8"/>
      <ellipse cx="-1.4" cy="-8.6" rx="1.6" ry="2" fill="#e7b7b0" opacity=".42"/>
    </g>`;
}

function artStar() {
  return `
    <g class="orn-art">
      <path d="${starPath(0, 0, 18.5, 7.6)}" fill="url(#gGold)" stroke="#8a6d24" stroke-width=".8" stroke-linejoin="round"/>
      <path d="${starPath(0, 0, 10.2, 4.1)}" fill="#fff6d8" opacity=".5"/>
      <circle cx="0" cy="0" r="2.3" fill="#fffdf2"/>
    </g>`;
}

function artGift() {
  return `
    <g class="orn-art">
      <rect x="-15.4" y="-6" width="30.8" height="22.6" rx="1.6" fill="#2f5a45" stroke="#183327" stroke-width=".8"/>
      <rect x="-15.4" y="-9.8" width="30.8" height="6.2" rx="1.4" fill="#376a50" stroke="#183327" stroke-width=".8"/>
      <rect x="-3.3" y="-9.8" width="6.6" height="26.4" fill="url(#gGold)"/>
      <path d="M-3.3,-9.8C-9.8,-15.8 -15,-12.6 -12.9,-8.4 -10.8,-4.1 -4.7,-7.6 -3.3,-9.8Z" fill="url(#gGold)" stroke="#8a6d24" stroke-width=".6"/>
      <path d="M3.3,-9.8C9.8,-15.8 15,-12.6 12.9,-8.4 10.8,-4.1 4.7,-7.6 3.3,-9.8Z" fill="url(#gGold)" stroke="#8a6d24" stroke-width=".6"/>
      <path d="M-12.2,10.8h24.4" stroke="#15301f" stroke-width=".8" opacity=".3"/>
    </g>`;
}

function artSnow() {
  return `
    <g class="orn-art" fill="none" stroke="#cfe3ea" stroke-width="2.1" stroke-linecap="round">
      <path d="M0,-19V19M-16.5,-9.5 16.5,9.5M-16.5,9.5 16.5,-9.5"/>
      <path d="M0,-19l-4.6,4.6M0,-19l4.6,4.6M0,19l-4.6-4.6M0,19l4.6-4.6"/>
      <path d="M-16.5,-9.5l-1.2-5.8M-16.5,-9.5l-6-1.6M16.5,9.5l1.2,5.8M16.5,9.5l6,1.6"/>
      <path d="M16.5,-9.5l1.2-5.8M16.5,-9.5l6-1.6M-16.5,9.5l-1.2,5.8M-16.5,9.5l-6,1.6"/>
      <path d="M-4.6,0H4.6M-3.4,-2.6l8.4,5.2M-3.4,2.6l8.4,-5.2" stroke-width="1.4" opacity=".85"/>
    </g>
    <circle cx="0" cy="0" r="2.6" fill="#f4fbfd"/>`;
}

function artCandy() {
  return `
    <g class="orn-art">
      <path d="M-1,19.4V-2.4c0,-7.6 5.2,-13.2 12.4,-13.2 6.6,0 11.3,4.8 11.3,11 0,5.4 -3.7,9.1 -8.5,9.1" fill="none" stroke="#f7f0de" stroke-width="7.6" stroke-linecap="round"/>
      <path d="M-1,19.4V-2.4c0,-7.6 5.2,-13.2 12.4,-13.2 6.6,0 11.3,4.8 11.3,11 0,5.4 -3.7,9.1 -8.5,9.1"
            fill="none" stroke="#b4443e" stroke-width="7.6" stroke-linecap="round" stroke-dasharray="3.5 5.1" stroke-dashoffset="1"/>
      <path d="M-1,19.4V-2.4c0,-7.6 5.2,-13.2 12.4,-13.2" fill="none" stroke="#fff" stroke-width="1.5" opacity=".4" stroke-linecap="round"/>
    </g>`;
}

const ART = { bauble: artBauble, bell: artBell, sock: artSock, ribbon: artRibbon, star: artStar, gift: artGift, snow: artSnow, candy: artCandy };

export function ornamentSVG(type, extraClass = '', size = 1) {
  const fn = ART[type] || artBauble;
  const body = type === 'bauble' ? fn('#9d3b3b') : fn();
  return `<g class="orn ${extraClass}" transform="scale(${size})">${body}</g>`;
}

/* ---------- slots ---------- */
let SLOTS = null;
function buildSlots() {
  if (SLOTS) return SLOTS;
  const rnd = seeded(20251225);
  const order = [3, 5, 1, 6, 2, 4, 0];
  const out = [];
  order.forEach((ti) => {
    const g = tierGeom(ti);
    const y = g.yTop + g.h - 24;
    const spread = g.halfW * 0.6;
    const fracs = ti === 0 ? [0] : ti < 2 ? [0.66, -0.66] : [0.7, -0.7, 0.14];
    fracs.forEach((f) => {
      out.push({
        x: CENTER + f * spread + (rnd() - 0.5) * 10,
        y: y + (rnd() - 0.5) * 9,
        scale: 0.94 + (ti / 6) * 0.2 + rnd() * 0.05,
        rot: (rnd() - 0.5) * 10,
        tier: ti
      });
    });
  });
  SLOTS = out;
  return out;
}
export function slotCount() { return buildSlots().length; }

function widthAt(y) {
  let best = 30;
  for (let i = 0; i < N; i++) {
    const g = tierGeom(i);
    const yb = g.yTop + g.h;
    if (y >= g.yTop - 16 && y <= yb + 14) {
      const t = Math.max(0, Math.min(1, (y - (g.yTop - 16)) / (g.h + 16)));
      best = Math.max(best, g.halfW * (0.18 + 0.82 * t));
    }
  }
  return best;
}

/* ---------- the tree ---------- */
export function treeSVG({ ornaments = [], open = false, seed = 'han', animate = true } = {}) {
  const rnd = seeded(hashStr(seed));
  const slots = buildSlots();

  /* foliage — drawn bottom-up so each narrower tier's hem sits over the one below */
  let tiers = '';
  for (let i = N - 1; i >= 0; i--) {
    const g = tierGeom(i);
    const hw = g.halfW;
    const ty = g.yTop;
    const yb = g.yTop + g.h;
    const wob = (rnd() - 0.5) * 9;
    const apexY = ty - 16 - rnd() * 5;
    const lobes = 3 + (i % 2);

    let d = `M ${r(CENTER + wob * 0.3)} ${r(apexY)} `;
    d += `C ${r(CENTER - hw * 0.26)} ${r(ty + g.h * 0.26)} ${r(CENTER - hw * 0.7)} ${r(ty + g.h * 0.6)} ${r(CENTER - hw + wob)} ${r(yb - 6)} `;
    let lx = CENTER - hw + wob;
    for (let k = 1; k <= lobes; k++) {
      const nx = CENTER - hw + wob + ((2 * hw - wob * 2) * k) / lobes;
      const dip = yb + (k % 2 ? 16 : 7) + rnd() * 5;
      d += `Q ${r((lx + nx) / 2)} ${r(dip)} ${r(nx)} ${r(yb - 3 + (rnd() - 0.5) * 6)} `;
      lx = nx;
    }
    d += `C ${r(CENTER + hw * 0.7)} ${r(ty + g.h * 0.6)} ${r(CENTER + hw * 0.26)} ${r(ty + g.h * 0.26)} ${r(CENTER + wob * 0.3)} ${r(apexY)} Z`;

    const fill = i % 2 === 0 ? 'url(#gPine)' : 'url(#gPine2)';
    tiers += `
      <g class="tier-g">
        <path d="${d}" fill="#07160f" opacity=".38" transform="translate(0,7)"/>
        <path class="tier" d="${d}" fill="${fill}" stroke="#0d2118" stroke-opacity=".5" stroke-width="1.3" stroke-linejoin="round"/>
        <path class="tier-shade" d="${d}" fill="url(#gShade)" opacity="${(0.34 + i * 0.02).toFixed(2)}"/>
        <path class="tier-rim" d="${d}" fill="none" stroke="#7fae8e" stroke-opacity="${(0.13 + i * 0.012).toFixed(2)}" stroke-width="1.6"/>
      </g>`;
  }

  /* garland + bulbs */
  let garland = '';
  const strands = [
    { t0: 0.04, t1: 0.40, ph: 0.4, amp: 1.0 },
    { t0: 0.30, t1: 0.66, ph: 2.3, amp: 1.02 },
    { t0: 0.56, t1: 0.93, ph: 4.1, amp: 1.06 }
  ];
  strands.forEach((s) => {
    const pts = [];
    const steps = 30;
    for (let k = 0; k <= steps; k++) {
      const t = s.t0 + ((s.t1 - s.t0) * k) / steps;
      const y = 120 + t * 580;
      const hw = widthAt(y) * 0.8 * s.amp;
      const x = CENTER + Math.sin(t * Math.PI * 3.6 + s.ph) * hw;
      pts.push([x, y]);
    }
    garland += `<polyline class="garland" points="${pts.map(p => r(p[0]) + ',' + r(p[1])).join(' ')}" fill="none" stroke="url(#gThread)" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>`;
    for (let k = 2; k < pts.length - 1; k += 3) {
      const [x, y] = pts[k];
      const d = (rnd() * 2.6).toFixed(2);
      garland += `<g class="bulb" style="--d:${d}s">
        <circle cx="${r(x)}" cy="${r(y + 5)}" r="9" fill="url(#gGlow)" opacity=".55"/>
        <circle cx="${r(x)}" cy="${r(y + 5)}" r="3.3" fill="#ffe3b4" stroke="#c9a24a" stroke-width=".5"/>
      </g>`;
    }
  });

  /* ornaments */
  const list = ornaments.slice(0, 48);
  let ornMarkup = '';
  list.forEach((o, idx) => {
    const s = slots[idx % slots.length];
    const ring = Math.floor(idx / slots.length);
    const x = s.x + ring * 9 * (idx % 2 ? 1 : -1);
    const y = s.y + ring * 10;
    const delay = animate ? ((idx < 14 ? idx : 0) * 0.085).toFixed(2) : 0;
    ornMarkup += `<g class="orn-wrap" data-orn="${idx}" transform="translate(${r(x)},${r(y)}) rotate(${r(s.rot)}) scale(${r(s.scale)})">
        <title>${esc((o.by || '친구') + ' · ' + (ORNAMENT_META[o.type] || ORNAMENT_META.bauble).name)}</title>
        <line x1="0" y1="-27" x2="0" y2="-14" stroke="#c9a24a" stroke-width="1" opacity=".65"/>
        ${ornamentSVG(o.type)}
      </g>`;
  });

  /* gifts at the base */
  const gifts = `
    <g class="base-gifts">
      <g transform="translate(186,730)">
        <rect x="-36" y="-27" width="72" height="55" rx="2" fill="#9d3b3b" stroke="#68211f" stroke-width="1.2"/>
        <rect x="-36" y="-31" width="72" height="9.5" rx="1.6" fill="#b04a4a" stroke="#68211f" stroke-width="1.2"/>
        <rect x="-6.8" y="-31" width="13.6" height="59" fill="url(#gGold)"/>
        <path d="M-6.8,-31c-13.6,-11.6 -26,-4.2 -21,3.2 4.2,6.2 15.6,1 21,-3.2Z" fill="url(#gGold)" stroke="#8a6d24" stroke-width=".8"/>
        <path d="M6.8,-31c13.6,-11.6 26,-4.2 21,3.2 -4.2,6.2 -15.6,1 -21,-3.2Z" fill="url(#gGold)" stroke="#8a6d24" stroke-width=".8"/>
      </g>
      <g transform="translate(262,752) scale(.8)">
        <rect x="-31" y="-22" width="62" height="45" rx="2" fill="#f2e8d2" stroke="#a8946d" stroke-width="1.2"/>
        <rect x="-31" y="-26" width="62" height="8" rx="1.6" fill="#f7efdd" stroke="#a8946d" stroke-width="1.2"/>
        <rect x="-5.2" y="-26" width="10.4" height="49" fill="#9d3b3b" opacity=".85"/>
      </g>
      <g transform="translate(432,734) scale(.92)">
        <rect x="-34" y="-26" width="68" height="52" rx="2" fill="#28503c" stroke="#132a1f" stroke-width="1.2"/>
        <rect x="-34" y="-30" width="68" height="9" rx="1.6" fill="#33604a" stroke="#132a1f" stroke-width="1.2"/>
        <rect x="-6.2" y="-30" width="12.4" height="56" fill="#e0c079"/>
        <path d="M0,-30v-8" stroke="#e0c079" stroke-width="3"/>
      </g>
    </g>`;

  return `
  <svg class="tree-svg ${open ? 'is-open' : ''}" viewBox="0 0 640 800" role="img" aria-label="크리스마스 트리">
    <defs>
      <linearGradient id="gPine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3f7058"/><stop offset=".5" stop-color="#2c5744"/><stop offset="1" stop-color="#1d3f30"/>
      </linearGradient>
      <linearGradient id="gPine2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#4b7b62"/><stop offset=".5" stop-color="#356249"/><stop offset="1" stop-color="#234a38"/>
      </linearGradient>
      <linearGradient id="gShade" x1=".15" y1="0" x2=".8" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#04150e" stop-opacity=".5"/>
      </linearGradient>
      <linearGradient id="gGold" x1="0" y1="0" x2=".3" y2="1">
        <stop offset="0" stop-color="#f6e2aa"/><stop offset=".45" stop-color="#d7b566"/><stop offset="1" stop-color="#a9853a"/>
      </linearGradient>
      <linearGradient id="gGoldDeep" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e2c179"/><stop offset="1" stop-color="#93712c"/>
      </linearGradient>
      <linearGradient id="gThread" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#e8d29b"/><stop offset=".5" stop-color="#b38f48"/><stop offset="1" stop-color="#e2cb95"/>
      </linearGradient>
      <radialGradient id="gGlow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#ffd08a" stop-opacity=".95"/><stop offset=".45" stop-color="#ffcf87" stop-opacity=".45"/><stop offset="1" stop-color="#ffcf87" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gShineSoft" cx=".32" cy=".26" r=".75">
        <stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/>
      </radialGradient>
      <linearGradient id="gTrunk" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#5b3f2c"/><stop offset=".42" stop-color="#7d5a3e"/><stop offset="1" stop-color="#48311f"/>
      </linearGradient>
      <radialGradient id="gFloor" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#1a1509" stop-opacity=".3"/><stop offset="1" stop-color="#1a1509" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="gHalo" cx=".5" cy=".4" r=".5">
        <stop offset="0" stop-color="#ffd79a" stop-opacity=".26"/><stop offset=".55" stop-color="#ffd79a" stop-opacity=".07"/><stop offset="1" stop-color="#ffd79a" stop-opacity="0"/>
      </radialGradient>
      <filter id="rough" x="-6%" y="-6%" width="112%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="7" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>

    <ellipse cx="320" cy="520" rx="300" ry="260" fill="url(#gHalo)"/>
    <ellipse cx="320" cy="760" rx="215" ry="24" fill="url(#gFloor)"/>

    <g class="trunk">
      <path d="M308,656 L332,656 L337,750 Q320,757 303,750 Z" fill="url(#gTrunk)" stroke="#3a2718" stroke-width="1.2"/>
      <path d="M313,676c2,26 1,50 -3,70M327,678c2,22 2,44 0,64" stroke="#3a2718" stroke-width="1" opacity=".4" fill="none"/>
    </g>

    <g class="foliage" filter="url(#rough)">${tiers}</g>

    <g class="garland">${garland}</g>

    <g class="star-topper" transform="translate(320,80)">
      <circle r="46" fill="url(#gGlow)" opacity=".5" class="star-halo"/>
      <path d="${starPath(0, 0, 27, 11.4)}" fill="url(#gGold)" stroke="#8a6d24" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="${starPath(0, 0, 14, 5.8)}" fill="#fff8e2" opacity=".68"/>
      <circle r="3" fill="#fffdf4"/>
    </g>

    <g class="ornaments">${ornMarkup}</g>
    ${gifts}
  </svg>`;
}

export function mountTree(node, opts) {
  node.innerHTML = treeSVG(opts);
  return node;
}
