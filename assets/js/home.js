import { $, $$, countdown, REDUCED, encodeGift, store, query, toast } from './core.js';
import { treeSVG } from './tree.js';
import { roomSceneSVG, plazaSceneSVG, plazaBandSVG, snowMoundSVG, nightSkylineSVG, envelopeSceneSVG } from './art.js';
import { demoGift } from './letter.js';
import { openPlans, openStampInfo, stampHTML } from './plans.js';
import { promo } from './promos.js';
import { season, seasonNow, pouchSVG, seasonOpenAt } from './season.js';
import { track, openAdmin } from './analytics.js';
import { openSupport } from './support.js';
import { seal } from './lock.js';

/* ---------- season ---------- */
const S = season();
const isGrad = S.id === 'graduation';
document.body.classList.toggle('season-graduation', isGrad);

function setText(sel, text) { const n = $(sel); if (n) n.textContent = text; }
function setHTML(sel, html) { const n = $(sel); if (n) n.innerHTML = html; }

setText('#sEyebrow', S.eyebrow);
setHTML('#sH1', S.h1);
setText('#sLead', S.lead);
setText('#sCta1', S.cta1);
setText('#sCta2', S.cta2);
setText('#sCta1b', S.cta1);
setText('#sCta2b', S.cta2);
setText('#sNavCta', S.cta2);
setHTML('#sPill1', `<span class="dot-live"></span> ${S.pill1}`);
setText('#sSealCardSub', `${S.opening} 0시에 열립니다`);
setText('#ddayTagLabel', `${S.opening} 개봉까지`);
setText('#sSealEyebrow', S.sealEyebrow);
setHTML('#sSealH2', S.sealH2);
setText('#sSealLead', S.sealLead);
setHTML('#sGrowH2', S.growH2);
setText('#sOpenLabel', S.openLabel);
document.title = isGrad
  ? '디어모먼트 — 2027 졸업·새해 복주머니 편지'
  : '디어모먼트 — 한 사람을 위한 크리스마스 트리';

/* ---------- illustrated scenes ---------- */
function mountScene(sel, svg) {
  const n = $(sel);
  if (n) n.innerHTML = svg;
}
mountScene('#heroScene', roomSceneSVG({ p: 'hx' }));
mountScene('#growScene', plazaSceneSVG({ p: 'gz' }));
mountScene('#growMound', snowMoundSVG({ p: 'gm' }));
mountScene('#sealScene', envelopeSceneSVG({ p: 'ev' }));
mountScene('#closingScene', nightSkylineSVG({ p: 'cz' }));
snow($('#closingSnow'), 28);

/* ---------- paper reveals ---------- */
const reveals = $$('.rise');
if (REDUCED || !('IntersectionObserver' in window)) {
  reveals.forEach((n) => n.classList.add('is-in'));
} else {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
  reveals.forEach((n) => io.observe(n));
}

/* ---------- hero parallax (아주 살짝) ---------- */
(function parallax() {
  if (REDUCED) return;
  const art = $('.hero__art');
  const scene = $('#heroScene');
  const tree = $('#heroTree');
  if (!art || !scene || !tree || !window.matchMedia('(pointer: fine)').matches) return;
  let raf2 = 0;
  art.addEventListener('mousemove', (e) => {
    const r = art.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf2);
    raf2 = requestAnimationFrame(() => {
      scene.style.transform = `translate(${(-dx * 7).toFixed(2)}px, ${(-dy * 5).toFixed(2)}px) scale(1.02)`;
      tree.style.transform = `translateX(-50%) translate(${(dx * 5).toFixed(2)}px, ${(dy * 4).toFixed(2)}px)`;
    });
  });
  art.addEventListener('mouseleave', () => {
    scene.style.transform = '';
    tree.style.transform = '';
  });
})();

/* ---------- snow ---------- */
function snow(host, n = 22) {
  if (!host || REDUCED) return;
  let html = '';
  for (let i = 0; i < n; i++) {
    const dur = 9 + Math.random() * 12;
    const del = -Math.random() * 20;
    const drift = (Math.random() * 60 - 30).toFixed(0);
    const size = Math.random() > 0.82 ? 6 + Math.random() * 4 : 2 + Math.random() * 3;
    html += `<i class="${size > 6 ? 'big' : ''}" style="left:${(Math.random() * 100).toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--del:${del.toFixed(1)}s;--drift:${drift}px;opacity:${(0.25 + Math.random() * 0.55).toFixed(2)}"></i>`;
  }
  host.innerHTML = html;
}

/* ---------- hero art ---------- */
const heroOrnaments = ['bauble', 'sock', 'bell', 'ribbon', 'snow', 'candy', 'star', 'bauble', 'gift']
  .map((t, i) => ({ type: t, by: ['민서', '하늘', '서준', '유나'][i % 4] }));

function mountHero() {
  const host = $('#heroTree');
  if (!host) return;
  if (isGrad) { host.innerHTML = pouchSVG(); return; }
  host.innerHTML = treeSVG({ ornaments: heroOrnaments.slice(0, 7), seed: 'hero-2026' });
}
mountHero();
snow($('#heroSnow'), 24);

/* ---------- countdown ---------- */
const OPEN = seasonOpenAt(S.id);
function tick() {
  const c = countdown(OPEN);
  const label = c.open ? (isGrad ? '오늘 열림' : '오늘 개봉') : `D-${c.days}`;
  ['#heroDday', '#heroDday2'].forEach(sel => { const n = $(sel); if (n) n.textContent = label; });
  const sd = $('#sealDday');
  if (sd) sd.textContent = c.open ? '0' : String(c.days);
}
tick();
setInterval(tick, 30000);

/* ---------- nav ---------- */
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- grow slider ---------- */
const range = $('#growRange');
const growHost = $('#growTree');
snow($('#growSnow'), 16);
const growTypes = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy', 'bauble', 'sock', 'bell', 'ribbon'];
let raf = 0;
function renderGrow() {
  const n = +range.value;
  $('#growCount').textContent = n;
  const list = growTypes.slice(0, n).map(t => ({ type: t, by: '친구' }));
  growHost.innerHTML = treeSVG({ ornaments: list, seed: 'grow', animate: false });
}
range.addEventListener('input', () => {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(renderGrow);
});
renderGrow();

/* ---------- plans ---------- */
$$('[data-open-plans]').forEach(btn => {
  btn.addEventListener('click', () => {
    openPlans({
      selected: btn.dataset.openPlans,
      onConfirm: ({ plan, extra }) => {
        store.set('plan', plan);
        if (extra) store.set('giftcardExtra', extra);
        location.href = `create.html?plan=${plan}`;
      }
    });
  });
});
$$('[data-stamp]').forEach(el => el.addEventListener('click', openStampInfo));

/* ---------- stamp widget ---------- */
const stampHost = $('#homeStamp');
if (stampHost) stampHost.innerHTML = stampHTML(true);
const s = promo();
const mini = $('.stamp-mini');
if (mini) mini.textContent = `${s.stamps}/3`;

/* ---------- footer actions ---------- */
const sb = $('#supportBtn');
if (sb) sb.addEventListener('click', openSupport);

/* ---------- demo links ---------- */
(async function demo() {
  const g = demoGift();
  let code;
  try {
    code = await seal(g, { type: 'pin', pin: '1225' });   /* 예시 트리도 실제로 암호화한다 */
  } catch (e) {
    code = await encodeGift(g);
  }
  const link = `gift.html#gift=${code}`;
  const a = $('#demoLink');
  if (a) a.href = link;
  const b = $('#demoOpenLink');
  if (b) b.href = `gift.html?open=1225#gift=${code}`;
})();

/* ---------- analytics ---------- */
track('visit');
if (query('admin') === '1') {
  const s2 = seasonNow();
  setTimeout(() => openAdmin(), 400);
  console.info('[디어모먼트] admin panel · season =', s2);
}
