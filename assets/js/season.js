/* 디어모먼트 — season mode (christmas / graduation-newyear) */

import { store, query, countdown } from './core.js';

export const SEASONS = {
  christmas: {
    id: 'christmas',
    name: '크리스마스',
    year: 2026,
    eyebrow: '2026 크리스마스 · 3분이면 충분합니다',
    h1: '한 사람을 위한,<br><em>한 그루</em>의<br>크리스마스.',
    lead: '사진 두 장, 세 줄의 기억. 그게 전부입니다. 링크를 받은 사람은 트리에 장식을 하나씩 달고, 12월 25일 0시에 편지가 열립니다.',
    cta1: '무료로 미리 만들어보기',
    cta2: '1,900원에 선물하기',
    pill1: '12월 25일 개봉',
    pill2Name: 'D-day',
    sealTitle: '12월 25일 0시에 열립니다',
    sealCopy: '편지와 사진은 아직 봉인되어 있어요. 그전까지는 누가 어떤 장식을 달았는지만 볼 수 있습니다.',
    opening: '12월 25일',
    openingShort: '12.25',
    openLabel: '12월 25일 개봉',
    sealEyebrow: '12월 25일까지',
    sealH2: '편지는<br>봉인되어 있습니다.',
    sealLead: '본문과 사진은 25일 0시에 열립니다. 그전까지는 누가 어떤 장식을 달았는지만 보여요. 기다림도 선물의 일부니까요.',
    growH2: '장식 하나에<br>기억 하나.'
  },
  graduation: {
    id: 'graduation',
    name: '2027 졸업·새해',
    year: 2027,
    eyebrow: '2027 새해 · 졸업 시즌',
    h1: '한 사람의 새해를<br>여는 <em>복주머니</em><br>한 봉지.',
    lead: '사진 두 장, 세 줄의 기억. 1월 1일 0시에 열리는 편지와 새해 덕담 한 줄. 졸업을 앞둔 친구에게, 새해를 시작하는 가족에게.',
    cta1: '무료로 미리 만들어보기',
    cta2: '1,900원에 보내기',
    pill1: '1월 1일 개봉',
    sealTitle: '1월 1일 0시에 열립니다',
    sealCopy: '편지와 사진은 아직 봉인되어 있어요. 그전까지는 누가 어떤 장식을 달았는지만 볼 수 있습니다.',
    opening: '1월 1일',
    openingShort: '01.01',
    openLabel: '1월 1일 개봉',
    sealEyebrow: '1월 1일까지',
    sealH2: '덕담은<br>봉인되어 있습니다.',
    sealLead: '본문과 사진은 1월 1일 0시에 열립니다. 그전까지는 누가 어떤 장식을 달았는지만 보여요. 새해 첫 문장은 그날 열립니다.',
    growH2: '덕담 하나에<br>기억 하나.'
  }
};

export function kstNow() {
  return new Date(Date.now() + 9 * 3600 * 1000);
}

export function seasonNow() {
  const q = query('season');
  if (q === 'christmas' || q === 'graduation') return q;
  const ov = store.get('seasonOverride', '');
  if (ov === 'christmas' || ov === 'graduation') return ov;
  const k = kstNow();
  const m = k.getUTCMonth(); /* 0-11 */
  const d = k.getUTCDate();
  if (m === 11 && d >= 26) return 'graduation';
  if (m === 0) return 'graduation';
  return 'christmas';
}

export function season() {
  return SEASONS[seasonNow()];
}

/* opening moment for the current season */
export function seasonOpenAt(id = seasonNow()) {
  const k = kstNow();
  const y = k.getUTCFullYear();
  if (id === 'graduation') {
    const year = (k.getUTCMonth() === 0) ? y : y + 1;
    return new Date(year, 0, 1, 0, 0, 0);
  }
  return new Date(y, 11, 25, 0, 0, 0);
}

/* ---------------- new-year pouch art ---------------- */
export function pouchSVG() {
  const stars = [
    [96, 132, 1], [520, 108, 0.8], [470, 300, 0.6], [140, 330, 0.7], [330, 66, 0.5],
    [566, 420, 0.7], [80, 470, 0.55], [470, 566, 0.5], [180, 596, 0.6]
  ].map(([x, y, s], i) => `<g class="pouch-star" style="--d:${(i * 0.7).toFixed(1)}s" transform="translate(${x},${y}) scale(${s})">
      <path d="M0,-8 C1.2,-2.4 2.4,-1.2 8,0 C2.4,1.2 1.2,2.4 0,8 C-1.2,2.4 -2.4,1.2 -8,0 C-2.4,-1.2 -1.2,-2.4 0,-8Z" fill="#f0d9a8" opacity=".85"/>
    </g>`).join('');

  return `
  <svg class="pouch-svg" viewBox="0 0 640 800" role="img" aria-label="새해 복주머니">
    <defs>
      <linearGradient id="pSilk" x1=".1" y1="0" x2=".8" y2="1">
        <stop offset="0" stop-color="#c05a44"/><stop offset=".42" stop-color="#a8473a"/><stop offset=".8" stop-color="#8e3833"/><stop offset="1" stop-color="#6f2a28"/>
      </linearGradient>
      <linearGradient id="pGold" x1="0" y1="0" x2=".3" y2="1">
        <stop offset="0" stop-color="#f4dfa8"/><stop offset=".45" stop-color="#dcb96a"/><stop offset="1" stop-color="#b08a3c"/>
      </linearGradient>
      <linearGradient id="pPaper" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffdf5"/><stop offset="1" stop-color="#f1e7d1"/>
      </linearGradient>
      <radialGradient id="pGlow" cx=".5" cy=".42" r=".5">
        <stop offset="0" stop-color="#ffd79a" stop-opacity=".26"/><stop offset=".6" stop-color="#ffd79a" stop-opacity=".05"/><stop offset="1" stop-color="#ffd79a" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="pFloor" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#070a14" stop-opacity=".45"/><stop offset="1" stop-color="#070a14" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="pMouth" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#3b1212"/><stop offset="1" stop-color="#6d2323"/>
      </radialGradient>
      <filter id="pGrain">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" result="n"/>
        <feColorMatrix in="n" type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="linear" slope="0.14"/></feComponentTransfer>
      </filter>
      <filter id="pRough" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="4" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>

    <ellipse cx="320" cy="450" rx="300" ry="300" fill="url(#pGlow)"/>
    <ellipse cx="320" cy="716" rx="185" ry="24" fill="url(#pFloor)"/>
    ${stars}

    <!-- envelope tucked inside -->
    <g transform="rotate(-6 320 300)">
      <rect x="226" y="206" width="188" height="140" rx="7" fill="url(#pPaper)" stroke="#c6b189" stroke-width="1.3"/>
      <path d="M226 214 L320 278 L414 214" fill="none" stroke="#c6b189" stroke-width="1.3"/>
      <path d="M226 340 L290 288 M414 340 L350 288" fill="none" stroke="#dccfae" stroke-width="1.1" opacity=".8"/>
      <path d="M260 304h80M260 322h56" stroke="#c9b88f" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>
    </g>

    <g filter="url(#pRough)">
      <!-- pouch body -->
      <path d="M281 352
               C 214 388 180 464 182 536
               C 184 620 246 690 320 690
               C 394 690 456 620 458 536
               C 460 464 426 388 359 352 Z"
            fill="url(#pSilk)" stroke="#4e1717" stroke-width="2.2"/>

      <!-- gathered folds -->
      <g stroke="#4e1717" opacity=".22" fill="none" stroke-width="2">
        <path d="M296 358 C 268 430 262 540 288 632"/>
        <path d="M320 356 C 318 440 320 550 320 640"/>
        <path d="M344 358 C 372 430 378 540 352 632"/>
      </g>
      <!-- sheen -->
      <path d="M236 470 C 228 528 242 588 274 628" fill="none" stroke="#ffd2c2" stroke-width="12" opacity=".08" stroke-linecap="round"/>
      <path d="M404 500 C 412 548 400 596 376 628" fill="none" stroke="#4a1a18" stroke-width="12" opacity=".14" stroke-linecap="round"/>

      <!-- mouth -->
      <ellipse cx="320" cy="352" rx="44" ry="13" fill="url(#pMouth)" stroke="#431111" stroke-width="1.6"/>

      <!-- gold embroidery -->
      <g opacity=".55">
        <circle cx="320" cy="566" r="48" fill="none" stroke="#f3d9a1" stroke-width="1.6" stroke-dasharray="3 6"/>
        <path d="M320 532 l11 24 26 4 -19 18 5 26 -23 -13 -23 13 5 -26 -19 -18 26 -4 Z"
              fill="none" stroke="#f6e2b4" stroke-width="2" stroke-linejoin="round"/>
      </g>
    </g>

    <!-- drawstring -->
    <path d="M270 346 C 284 372 356 372 370 346" fill="none" stroke="#a9853a" stroke-width="9" stroke-linecap="round" opacity=".55"/>
    <path d="M270 344 C 284 370 356 370 370 344" fill="none" stroke="url(#pGold)" stroke-width="7" stroke-linecap="round"/>
    <circle cx="320" cy="360" r="10" fill="url(#pGold)" stroke="#8a6d24" stroke-width="1.2"/>
    <circle cx="317" cy="357" r="3" fill="#fff6d8" opacity=".65"/>

    <!-- hanging cords + tassels -->
    <path d="M314 368 C 302 412 294 448 290 476" fill="none" stroke="#d9bd80" stroke-width="4" stroke-linecap="round"/>
    <path d="M326 368 C 340 414 348 450 352 474" fill="none" stroke="#d9bd80" stroke-width="4" stroke-linecap="round"/>
    <g stroke="#e6cf9b" stroke-width="3" stroke-linecap="round">
      <path d="M290 476 v20M284 476 v16M296 476 v16M288 496 v10M294 496 v10"/>
      <path d="M352 474 v20M346 474 v16M358 474 v16M350 494 v10M356 494 v10"/>
    </g>
    <rect width="640" height="800" filter="url(#pGrain)" opacity="0.4" style="mix-blend-mode:multiply"/>
  </svg>`;
}
