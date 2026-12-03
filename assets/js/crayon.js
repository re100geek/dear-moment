/* 디어모먼트 — 오일파스텔(크레용) 드로잉 프리미티브
   도형을 채우고, 그 위에 방향이 있는 크레용 획을 덮고, 삐뚤한 크레용 테두리와
   분필 같은 하이라이트를 얹는다. 모든 함수는 순수 문자열을 돌려준다.

   2026-12-03 — TOAST DAY 포스터 레퍼런스로 질감 전면 개편:
   · 실제 크레용칠은 색이 100% 차지 않는다. 획 사이로 흰 종이가 비친다.
     → strokes(): 압력이 달라 중간이 끊기는 획(broken), 끝이 살짝 삐져나오는 획(overshoot)
     → paperGaps(): 획 사이로 남은 종이 틈(흰 슬리버·옅은 얼룩)
     → crayonTooth 필터: 종이 결에 눌린 미세한 흰 점
   · 테두리는 한 붓으로 그린 선이 아니다. 두 번 겹쳐 긋고, 중간이 끊긴다.
   ================================================================ */

let SEQ = 0;
export function uid(prefix = 'cr') {
  SEQ += 1;
  return `${prefix}${SEQ}`;
}

const r = (v) => Math.round(v * 100) / 100;

/* 삐뚤빼뚤 강도 — 2026-12-03 밤 "덜 삐뚤빼뚤하게" 피드백으로 1.2 → 0.72.
   기계적으로 흔들리는 인상(겹획이 크게 어긋나고 테두리가 물결치는 것)을 줄이고,
   대신 아래 KID 값으로 '유치원 크레파스'의 손맛(굵고 끊기는 선, 한 색으로 밀어 칠한 면,
   선 밖으로 삐져나온 자국)을 따로 얹는다. 손맛을 더 세게/약하게 하려면 이 값만 만지면 된다. */
export const WOBBLE = 0.72;

/* 유치원생 그림 레퍼런스에서 뽑은 손맛 파라미터 (docs/kindergarten-art-500.md).
   · 유치원 그림은 명암을 잘 쓰지 않는다 — 한 덩어리에 크레파스 한 색, 많아야 두 색.
   · 테두리는 굵고, 한 번에 이어 긋지 못해 한두 군데가 끊긴다.
   · 칠은 테두리에 딱 맞지 않는다 — 안쪽에 흰 틈이 남고, 바깥으로 살짝 넘친다. */
export const KID = {
  outlineScale: 1.16,   // 테두리 굵기 배수
  shadeCount: 2,        // 한 덩어리에 쓰는 크레파스 색 수
  gapScale: 1.18,       // 획 사이 간격
  breakChance: 0.2,     // 획이 중간에 끊길 확률 (덧그리기를 많이 해서 낮다)
  echo: 0.16,           // 되짚어 그은 겹획 확률
  spillScale: 1.25,     // 선 밖으로 삐져나온 자국
  edgeGap: [6, 13]      // 테두리가 끊기는 구간 길이(px)
};
const wob = (v) => v * WOBBLE;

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
export function roughRect(x, y, w, h, rnd, { amp = wob(1.8), rad = 6 } = {}) {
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
export function blob(cx, cy, rx, ry, rnd, { lobes = 9, amp = wob(0.08) } = {}) {
  const pts = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const k = 1 + (rnd() - 0.5) * amp * 2;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return curve(pts, true);
}

/* 평행선 획 — 도형 안쪽을 크레용으로 칠한 결.
   width/height 는 클립 영역, angle 은 획의 방향(도).
   크레용은 한 번에 쓱 긋지 않는다 — 압력이 달라지며 끊기고, 끝이 삐져나온다. */
export function strokes(box, rnd, {
  angle = -34, gap = 7, colors = ['#2b6a44'], width = [2.4, 5.4],
  opacity = [0.35, 0.8], jitter = wob(2.4), ragged = wob(0.18), waviness = wob(1.8),
  breakChance = 0.32, overshoot = wob(0.08), echo = wob(0.28)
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
    const t = -diag / 2 + i * gap + (rnd() - 0.5) * gap * 0.45 * WOBBLE;
    const off = (rnd() - 0.5) * jitter;
    const px = cx + dx * t - dy * off;
    const py = cy + dy * t + dx * off;
    const len = diag * (1 + overshoot) * (1 - ragged * rnd());
    const c = colors[Math.floor(rnd() * colors.length) % colors.length];
    const sw = width[0] + rnd() * (width[1] - width[0]);
    const op = opacity[0] + rnd() * (opacity[1] - opacity[0]);
    const segs = rnd() < breakChance ? (rnd() < 0.55 ? 2 : 3) : 1;
    for (let s = 0; s < segs; s++) {
      const a0 = -len / 2 + (len / segs) * s + (s ? rnd() * gap * 0.55 : 0);
      const a1 = a0 + (len / segs) * (0.6 + rnd() * 0.38);
      const x1 = px + dx * a0 + (rnd() - 0.5) * jitter;
      const y1 = py + dy * a0 + (rnd() - 0.5) * jitter;
      const x2 = px + dx * a1 + (rnd() - 0.5) * jitter;
      const y2 = py + dy * a1 + (rnd() - 0.5) * jitter;
      const mx = (x1 + x2) / 2 - dy * (rnd() - 0.5) * gap * waviness * 0.5;
      const my = (y1 + y2) / 2 + dx * (rnd() - 0.5) * gap * waviness * 0.5;
      out += `<path d="M${r(x1)},${r(y1)}Q${r(mx)},${r(my)} ${r(x2)},${r(y2)}" stroke="${c}" stroke-width="${r(sw)}" opacity="${r(op)}" stroke-linecap="round" fill="none"/>`;
      /* 가는 겹획 — 크레용을 되짚어 그은 자국. 되짚은 선은 삐뚤어서 조금 비껴 나간다. */
      if (rnd() < echo) {
        out += `<path d="M${r(x1 + dx * 2 * WOBBLE + (rnd() - 0.5) * 1.6)},${r(y1 + dy * 2 * WOBBLE + (rnd() - 0.5) * 1.6)}Q${r(mx + (rnd() - 0.5) * 1.4)},${r(my + 0.8)} ${r(x2 + (rnd() - 0.5) * 1.2)},${r(y2)}" stroke="${c}" stroke-width="${r(sw * 0.42)}" opacity="${r(op * 0.55)}" stroke-linecap="round" fill="none"/>`;
      }
    }
  }
  return out;
}

/* 칠하지 않고 남은 종이 — 획 사이로 비치는 흰 틈.
   길쭉한 슬리버를 획 방향으로 눕혀야 '크레용 칠'로 보인다(가로 선은 긁힌 자국처럼 보인다). */
export function paperGaps(box, rnd, {
  n = 22, angle = -34, color = '#FFFFFF', opacity = [0.16, 0.5], patches = 2
} = {}) {
  const { x, y, w, h } = box;
  let out = '';
  for (let i = 0; i < n; i++) {
    const cx = x + rnd() * w;
    const cy = y + rnd() * h;
    const rx = 1.2 + rnd() * Math.min(w, h) * 0.042;
    const ry = 0.45 + rnd() * 0.95;
    const rot = angle + (rnd() - 0.5) * 26 * WOBBLE;
    out += `<ellipse cx="${r(cx)}" cy="${r(cy)}" rx="${r(rx)}" ry="${r(ry)}" fill="${color}" opacity="${r(opacity[0] + rnd() * (opacity[1] - opacity[0]))}" transform="rotate(${r(rot)} ${r(cx)} ${r(cy)})"/>`;
  }
  for (let i = 0; i < patches; i++) {
    const cx = x + rnd() * w;
    const cy = y + rnd() * h;
    const rx = Math.min(w, h) * (0.03 + rnd() * 0.04);
    const ry = rx * (0.3 + rnd() * 0.4);
    out += `<ellipse cx="${r(cx)}" cy="${r(cy)}" rx="${r(rx)}" ry="${r(ry)}" fill="${color}" opacity="${r(0.06 + rnd() * 0.07)}" transform="rotate(${r(angle + 12)} ${r(cx)} ${r(cy)})"/>`;
  }
  return out;
}

/* 크레용으로 칠한 덩어리.
   d: path, fill: 바탕색, shades: 획 색들, outline: 테두리 색 */
export function crayonPath(d, box, rnd, {
  fill = '#2E6B45', shades = ['#25603C', '#3B7A4E', '#4C8F5A'], angle = -34,
  outline = '#1B3F29', outlineW = 3.6, opacity = [0.3, 0.72],
  gap = 6.5, highlight = null, shadow = null, grain = true, grainOp = 0.16,
  cross = null, gapN = 0, gapOpacity = [0.28, 0.68], baseOpacity = 0.95, strokeW = [2.4, 5.4]
} = {}) {
  const id = uid();
  const clip = `<clipPath id="${id}c"><path d="${d}"/></clipPath>`;
  const kidShades = shades.length > KID.shadeCount
    ? [shades[0], shades[Math.min(shades.length - 1, 2)]]
    : shades;
  const st = strokes(box, rnd, {
    angle, gap: gap * KID.gapScale, colors: kidShades, opacity, width: strokeW,
    breakChance: Math.min(0.32, KID.breakChance + 0.06), echo: KID.echo
  });
  /* 두 번째 방향 — 사선을 교차시키면 덩어리가 훨씬 손으로 칠한 것처럼 보인다 */
  const crossSt = cross == null ? '' : strokes(box, rnd, {
    angle: cross, gap: gap * 2.6, colors: kidShades, opacity: [opacity[0] * 0.25, opacity[1] * 0.4],
    width: [1.4, 3.2], breakChance: 0.4, waviness: 2.4, echo: 0.1
  });
  const holes = gapN > 0 ? paperGaps(box, rnd, { n: gapN, angle, opacity: gapOpacity }) : '';
  let hi = '';
  if (highlight) hi = `<g clip-path="url(#${id}c)" opacity=".55">${highlight}</g>`;
  let sh = '';
  if (shadow) sh = `<g clip-path="url(#${id}c)" opacity=".34">${shadow}</g>`;
  /* 테두리 — 두 번 겹쳐 긋고, 사이에 종이 틈을 남긴다 */
  const outline2 = `<path d="${d}" fill="none" stroke="${outline}" stroke-width="${r(outlineW * 0.42)}" stroke-linejoin="round" transform="translate(${r((0.9 + rnd()) * WOBBLE)},${r(-(0.8 + rnd()) * WOBBLE)})" opacity=".32" stroke-dasharray="${r((6 + rnd() * 10) * WOBBLE)} ${r((3 + rnd() * 7) * WOBBLE)}"/>`;
  /* 테두리가 끊긴 자리 — 유치원 그림은 선을 한 번에 이어 긋지 못한다.
     한 줄로 이어진 선에 dashoffset 을 무작위로 주면 한두 군데만 벌어진다. */
  const gapA = KID.edgeGap[0] + rnd() * (KID.edgeGap[1] - KID.edgeGap[0]);
  const gapB = KID.edgeGap[0] + rnd() * (KID.edgeGap[1] - KID.edgeGap[0]);
  const broken = `<path d="${d}" fill="none" stroke="${outline}" stroke-width="${r(outlineW * KID.outlineScale)}" stroke-linejoin="round" stroke-linecap="round"
    stroke-dasharray="${r(600 + rnd() * 240)} ${r(gapA)} ${r(520 + rnd() * 380)} ${r(gapB)} ${r(900)}"
    stroke-dashoffset="${r(rnd() * 400)}" opacity=".92"/>`;
  /* 선 밖으로 삐져나온 크레용 자국 — 포스터에서 가장 결정적인 질감 단서 */
  const spill = `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${r(outlineW * 2.4)}" opacity=".17" stroke-dasharray="${r((10 + rnd() * 8) * WOBBLE)} ${r((18 + rnd() * 16) * WOBBLE)}" stroke-linecap="round" transform="rotate(${r((rnd() - 0.5) * 1.6 * WOBBLE)} ${r(box.x + box.w / 2)} ${r(box.y + box.h / 2)})"/>`;
  return `<g class="crayon">
    <defs>${clip}</defs>
    <path d="${d}" fill="${fill}" opacity="${baseOpacity}"/>
    <g clip-path="url(#${id}c)">${st}${crossSt}${holes}${sh}${hi}</g>
    ${grain ? `<g clip-path="url(#${id}c)"><rect x="${r(box.x)}" y="${r(box.y)}" width="${r(box.w)}" height="${r(box.h)}" fill="#FFFFFF" filter="url(#crayonTooth)" opacity="${grainOp}"/></g>` : ''}
    <path d="${d}" fill="none" stroke="${outline}" stroke-width="${r(outlineW * 0.62)}" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>
    ${broken}
    ${outline2}
    ${spill}
  </g>`;
}

/* 밀납 인장 — 크레용으로 그린 봉인.
   사진 레퍼런스의 구도(불규칙한 밀납 덩어리 · 가운데 전나무 각인)만 남기고
   질감은 트리·장식과 같은 크레용 획으로 옮겼다. 광택 그라디언트·유리질 하이라이트는 쓰지 않는다.
   (cx, cy) 인장 중심, rad 반지름. 그림은 원점 기준으로 그려 .wax-crayon 그룹에 담는다. */
export function crayonWaxSeal(cx, cy, rad, rnd, { tone = 'berry', motif = 'tree' } = {}) {
  const pal = tone === 'pine'
    ? { fill: '#4E7459', dark: '#2C4A37', light: '#86A98D', hi: '#E6F3E4' }
    : { fill: '#B23A2A', dark: '#7C1E15', light: '#D0715A', hi: '#FBE6CD' };
  const body = blob(cx, cy, rad, rad * 0.965, rnd, { lobes: 13, amp: 0.075 });
  /* 밀납이 눌려 옆으로 삐져나온 자국 */
  const drip = blob(cx + rad * 0.66, cy + rad * 0.5, rad * 0.24, rad * 0.18, rnd, { lobes: 8, amp: 0.24 });
  const box = { x: cx - rad * 1.12, y: cy - rad * 1.12, w: rad * 2.24, h: rad * 2.24 };
  /* 각인 — 크레용으로 그은 선이라 위아래 굵기가 다르다.
     전나무는 아래 변까지 그어야 삼각형으로 읽힌다(V 자만 그으면 화살표가 된다). */
  const line = (pts, w = 0.062, op = 0.85) => crayonLine(
    pts.map(([x, y]) => [cx + x * rad, cy + y * rad]),
    rnd, { color: pal.hi, w: rad * w, opacity: op }
  );
  const tri = (halfW, topY, baseY) => line([
    [halfW, baseY], [0, topY], [-halfW, baseY], [halfW, baseY]
  ]);
  const motifS = motif === 'tree'
    ? [
      tri(0.24, -0.6, -0.22),
      tri(0.36, -0.34, 0.1),
      tri(0.48, -0.08, 0.4),
      line([[-0.11, 0.4], [-0.11, 0.56], [0.11, 0.56], [0.11, 0.4]], 0.045, 0.66)
    ].join('')
    : '';
  const dark = blob(cx + rad * 0.08, cy + rad * 0.11, rad * 1.0, rad * 0.95, rnd, { lobes: 12, amp: 0.07 });
  return `<g class="wax-crayon">
    <path d="${dark}" fill="${pal.dark}" opacity=".3"/>
    ${crayonPath(body, box, rnd, {
    fill: pal.fill, shades: [pal.dark, pal.fill, pal.light], angle: -46, gap: rad * 0.17,
    outline: pal.dark, outlineW: Math.max(1.6, rad * 0.085), opacity: [0.34, 0.76],
    gapN: Math.round(rad * 0.22), gapOpacity: [0.2, 0.5], grain: false
  })}
    ${crayonPath(drip, { x: cx + rad * 0.2, y: cy + rad * 0.3, w: rad * 0.8, h: rad * 0.62 }, rnd, {
    fill: pal.fill, shades: [pal.dark, pal.fill, pal.light], angle: -20, gap: rad * 0.13,
    outline: pal.dark, outlineW: Math.max(1.2, rad * 0.05), opacity: [0.34, 0.68], gapN: 2, grain: false
  })}
    ${motifS}
  </g>`;
}

/* 손으로 그은 선 — 획이 한 번에 이어지지 않게 두 토막으로 나눠 긋는다 */
export function crayonLine(pts, rnd, { color = '#2A2622', w = 3, opacity = 0.85, wobble = wob(1.2) } = {}) {
  if (!pts || pts.length < 2) return '';
  let out = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const mx = (x1 + x2) / 2 + (rnd() - 0.5) * wobble * 3;
    const my = (y1 + y2) / 2 + (rnd() - 0.5) * wobble * 3;
    out += `<path d="M${r(x1)},${r(y1)}Q${r(mx)},${r(my)} ${r(x2)},${r(y2)}" fill="none" stroke="${color}" stroke-width="${r(w * (0.86 + rnd() * 0.3))}" opacity="${r(opacity * (0.85 + rnd() * 0.15))}" stroke-linecap="round"/>`;
  }
  return out;
}

/* 종이에 눌린 크레용 그림자 */
export function castShadow(cx, cy, rx, ry, { color = '#8a6a4a', opacity = 0.22, blur = 'crayonBlur' } = {}) {
  return `<ellipse cx="${r(cx)}" cy="${r(cy)}" rx="${r(rx)}" ry="${r(ry)}" fill="${color}" opacity="${opacity}" filter="url(#${blur})"/>`;
}

/* 종이 결에 눌린 흰 점 — 칠한 면이 100% 불투명해지지 않게 한다.
   feTurbulence 의 밝은 부분만 알파로 뽑아 SourceGraphic 을 'out' 시킨다. */
export function crayonToothFilter(id = 'crayonTooth', { seed = 17, freq = 0.62, amount = 1.15, bias = 0.58 } = {}) {
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="t"/>
      <feColorMatrix in="t" type="saturate" values="0" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${amount} 0 0 0 -${bias}" result="a"/>
      <feComposite in="SourceGraphic" in2="a" operator="out"/>
    </filter>`;
}

/* 공통 defs — 페이지에 한 번만 넣는다 */
export function crayonDefs() {
  return `<defs>
    <filter id="crayonWobble" x="-12%" y="-12%" width="124%" height="124%">
      <feTurbulence type="fractalNoise" baseFrequency=".028" numOctaves="3" seed="12" result="w"/>
      <feDisplacementMap in="SourceGraphic" in2="w" scale="${r(5 * WOBBLE)}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    ${crayonToothFilter('crayonTooth', { seed: 17, freq: 0.62, amount: 1.15, bias: 0.58 })}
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
      <stop offset="0" stop-color="#FFF6DF" stop-opacity=".9"/>
      <stop offset=".45" stop-color="#FFEFC6" stop-opacity=".32"/>
      <stop offset="1" stop-color="#FFEFC6" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
}
