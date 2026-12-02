/* 디어모먼트 — 오일파스텔(크레용) 드로잉 프리미티브
   도형을 채우고, 그 위에 방향이 있는 크레용 획을 덮고, 삐뚤한 크레용 테두리와
   분필 같은 하이라이트를 얹는다. 모든 함수는 순수 문자열을 돌려준다. */

let SEQ = 0;
export function uid(prefix = 'cr') {
  SEQ += 1;
  return `${prefix}${SEQ}`;
}

const r = (v) => Math.round(v * 100) / 100;

/* Catmull-Rom → 베지어 (닫힌/열린 곡선) */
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

/* 삐뚤빼뚤 둥근 사각형 */
export function roughRect(x, y, w, h, rnd, { amp = 1.8, rad = 6 } = {}) {
  const j = () => (rnd() - 0.5) * amp;
  const p = (px, py) => [px + j(), py + j()];
  const pts = [
    p(x + rad, y), p(x + w * 0.4, y), p(x + w - rad, y),
    p(x + w, y + rad), p(x + w, y + h * 0.55), p(x + w, y + h - rad),
    p(x + w - rad, y + h), p(x + w * 0.45, y + h), p(x + rad, y + h),
    p(x, y + h - rad), p(x, y + h * 0.4), p(x, y + rad)
  ];
  return curve(pts, true);
}

/* 울퉁불퉁한 원 */
export function blob(cx, cy, rx, ry, rnd, { lobes = 9, amp = 0.08 } = {}) {
  const pts = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const k = 1 + (rnd() - 0.5) * amp * 2;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return curve(pts, true);
}

/* 평행선 획 — 도형 안쪽을 크레용으로 칠한 결.
   width/height 는 클립 영역, angle 은 획의 방향(도). */
export function strokes(box, rnd, {
  angle = -34, gap = 7, colors = ['#2b6a44'], width = [2.4, 5.4],
  opacity = [0.35, 0.8], jitter = 2.4, ragged = 0.12, waviness = 1.6
} = {}) {
  const { x, y, w, h } = box;
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const span = Math.abs(w * dx) + Math.abs(h * dy);
  const diag = Math.ceil(Math.hypot(w, h));
  const count = Math.max(2, Math.floor(span / gap));
  const cx = x + w / 2;
  const cy = y + h / 2;
  let out = '';
  for (let i = 0; i <= count; i++) {
    const t = -diag / 2 + i * gap + (rnd() - 0.5) * gap * 0.5;
    const px = cx + dx * t - dy * (rnd() - 0.5) * jitter;
    const py = cy + dy * t + dx * (rnd() - 0.5) * jitter;
    const len = diag * (1 - ragged * rnd());
    const x1 = px - dx * len * 0.5 + (rnd() - 0.5) * jitter;
    const y1 = py - dy * len * 0.5 + (rnd() - 0.5) * jitter;
    const x2 = px + dx * len * 0.5 + (rnd() - 0.5) * jitter;
    const y2 = py + dy * len * 0.5 + (rnd() - 0.5) * jitter;
    const mx = (x1 + x2) / 2 - dy * (rnd() - 0.5) * gap * waviness * 0.5;
    const my = (y1 + y2) / 2 + dx * (rnd() - 0.5) * gap * waviness * 0.5;
    const c = colors[Math.floor(rnd() * colors.length) % colors.length];
    const sw = width[0] + rnd() * (width[1] - width[0]);
    const op = opacity[0] + rnd() * (opacity[1] - opacity[0]);
    out += `<path d="M${r(x1)},${r(y1)}Q${r(mx)},${r(my)} ${r(x2)},${r(y2)}" stroke="${c}" stroke-width="${r(sw)}" opacity="${r(op)}" stroke-linecap="round" fill="none"/>`;
  }
  return out;
}

/* 크레용으로 칠한 덩어리.
   d: path, fill: 바탕색, shades: 획 색들, outline: 테두리 색 */
export function crayonPath(d, box, rnd, {
  fill = '#2E6B45', shades = ['#25603C', '#3B7A4E', '#4C8F5A'], angle = -34,
  outline = '#1B3F29', outlineW = 3.6, opacity = [0.3, 0.72],
  gap = 6.5, highlight = null, shadow = null, grain = true, grainOp = 0.16
} = {}) {
  const id = uid();
  const clip = `<clipPath id="${id}c"><path d="${d}"/></clipPath>`;
  const st = strokes(box, rnd, { angle, gap, colors: shades, opacity });
  let hi = '';
  if (highlight) {
    hi = `<g clip-path="url(#${id}c)" opacity=".55">${highlight}</g>`;
  }
  let sh = '';
  if (shadow) {
    sh = `<g clip-path="url(#${id}c)" opacity=".5">${shadow}</g>`;
  }
  return `<g class="crayon">
    <defs>${clip}</defs>
    <path d="${d}" fill="${fill}"/>
    <g clip-path="url(#${id}c)">${st}${sh}${hi}</g>
    ${grain ? `<g clip-path="url(#${id}c)"><rect x="${r(box.x)}" y="${r(box.y)}" width="${r(box.w)}" height="${r(box.h)}" filter="url(#crayonGrain)" opacity="${grainOp}" style="mix-blend-mode:multiply"/></g>` : ''}
    <path d="${d}" fill="none" stroke="${outline}" stroke-width="${outlineW}" stroke-linejoin="round" stroke-linecap="round" opacity=".88"/>
    <path d="${d}" fill="none" stroke="${outline}" stroke-width="${r(outlineW * 0.45)}" stroke-linejoin="round" transform="translate(.8,-.8)" opacity=".35"/>
  </g>`;
}

/* 종이에 눌린 크레용 그림자 */
export function castShadow(cx, cy, rx, ry, { color = '#8a6a4a', opacity = 0.22, blur = 'crayonBlur' } = {}) {
  return `<ellipse cx="${r(cx)}" cy="${r(cy)}" rx="${r(rx)}" ry="${r(ry)}" fill="${color}" opacity="${opacity}" filter="url(#${blur})"/>`;
}

/* 공통 defs — 페이지에 한 번만 넣는다 */
export function crayonDefs() {
  return `<defs>
    <filter id="crayonWobble" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency=".028" numOctaves="3" seed="12" result="w"/>
      <feDisplacementMap in="SourceGraphic" in2="w" scale="5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="crayonGrain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="8" result="n"/>
      <feColorMatrix in="n" type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".9" intercept="-.15"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="crayonBlur" x="-30%" y="-60%" width="160%" height="220%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="crayonBlurS" x="-30%" y="-60%" width="160%" height="220%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
    <radialGradient id="crayonGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#FFE7A8" stop-opacity=".95"/>
      <stop offset=".45" stop-color="#FFD37E" stop-opacity=".42"/>
      <stop offset="1" stop-color="#FFC96B" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
}
