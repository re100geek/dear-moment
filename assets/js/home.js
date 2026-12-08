import { $, $$, countdown, REDUCED, encodeGift, store, query, toast } from './core.js';
import { treeSVG } from './tree.js?v=20261203m';
import { stepIconSVG } from './art.js';
import { demoGift } from './letter.js';
import { openPlans, openStampInfo, stampHTML } from './plans.js';
import { promo } from './promos.js';
import { season, seasonNow, pouchSVG, seasonOpenAt } from './season.js';
import { track, openAdmin } from './analytics.js?v=20261209a';
import { openSupport } from './support.js';
import { seal } from './lock.js';

/* ---------- season ---------- */
const S = season();
const isGrad = S.id === 'graduation';
document.body.classList.toggle('season-graduation', isGrad);

function setText(sel, text) { const n = $(sel); if (n) n.textContent = text; }
function setHTML(sel, html) { const n = $(sel); if (n) n.innerHTML = html; }

setText('#sEyebrow', S.eyebrow);
setHTML('#sTagline', S.h1);
setText('#sLead', S.lead);
setText('#sCta1', S.cta1);
setText('#sCta2', S.cta2);
setText('#sCta1b', S.cta1);
setText('#sCta2b', S.cta2);
setHTML('#sPill1', `<span class="dot-live"></span> ${S.pill1}`);
setText('#sSealCardSub', `${S.opening} 0시에 열려요`);
setText('#sBarOpen', `${S.opening} 0시 개봉`);
setText('#ddayTagLabel', `${S.opening} 개봉까지`);
setText('#sSealEyebrow', S.sealEyebrow);
setHTML('#sSealH2', S.sealH2);
setText('#sSealLead', S.sealLead);
setHTML('#sGrowH2', S.growH2);
setText('#sOpenLabel', S.openLabel);
document.title = isGrad
  ? '디어모먼트 (DearMoment) — 새해·졸업 디지털 선물 복주머니 · 편지'
  : '디어모먼트 (DearMoment) — 크리스마스 디지털 선물 트리 · 편지';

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
  /* 안전장치: 스크롤 이벤트가 없는 환경(일부 인앱 브라우저·스크린샷)에서도 내용이 보이도록 */
  setTimeout(() => reveals.forEach((n) => n.classList.add('is-in')), 3200);
}

/* ---------- hero parallax (아주 살짝) ---------- */
(function parallax() {
  if (REDUCED) return;
  const art = $('.hero__art');
  const tree = $('#heroTree');
  if (!art || !tree || !window.matchMedia('(pointer: fine)').matches) return;
  let raf2 = 0;
  art.addEventListener('mousemove', (e) => {
    const r = art.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf2);
    raf2 = requestAnimationFrame(() => {
      tree.style.transform = `translateX(-50%) translate(${(dx * 6).toFixed(2)}px, ${(dy * 5).toFixed(2)}px)`;
    });
  });
  art.addEventListener('mouseleave', () => {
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

/* ---------- 워드마크: 한 글자씩 손으로 눌러 쓴 자리 ----------
   같은 서체라도 자리·기울기·크기가 조금씩 어긋나야 크레용으로 쓴 글씨가 된다.
   (난수는 쓰지 않는다 — 새로고침해도 같은 그림이 나와야 한다.) */
function handLetter() {
  const rows = $$('.wordmark__row');
  rows.forEach((row, ri) => {
    const t = row.getAttribute('data-t') || (row.textContent || '').trim();
    if (!t) return;
    row.innerHTML = t.split('').map((ch, k) => {
      const rot = ((((k * 37 + ri * 11) % 7) + 7) % 7 - 3) * 0.66;
      const dy = ((((k * 53 + ri * 7) % 5) + 5) % 5 - 2) * 0.012;
      const sc = 0.962 + (((k * 29 + ri * 5) % 6) + 6) % 6 * 0.013;
      const sk = ((((k * 23 + ri * 13) % 5) + 5) % 5 - 2) * 1.5;
      return `<span class="wm-l" data-c="${ch}" style="--r:${rot.toFixed(2)}deg;--y:${dy.toFixed(3)}em;--s:${sc.toFixed(3)};--k:${sk.toFixed(1)}deg">${ch}</span>`;
    }).join('');
  });
}

/* ---------- 단계 아이콘도 같은 크레용으로 ---------- */
function mountStepIcons() {
  const hosts = $$('.step__ico');
  const kinds = ['person', 'card', 'mail'];
  hosts.forEach((host, i) => {
    const kind = kinds[i % kinds.length];
    const fig = host.querySelector('svg');
    const id = (fig && fig.dataset.icon) || kind;
    host.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true" data-icon="${id}">${stepIconSVG(id)}</svg>`;
  });
}

function mountHero() {
  const host = $('#heroTree');
  if (!host) return;
  if (isGrad) { host.innerHTML = pouchSVG(); return; }
  host.innerHTML = treeSVG({ ornaments: heroOrnaments.slice(0, 7), seed: 'hero-2026' });
}
mountHero();
handLetter();
mountStepIcons();
snow($('#heroSnow'), 24);
snow($('#closingSnow'), 26);

/* ---------- countdown ---------- */
const OPEN = seasonOpenAt(S.id);
function tick() {
  const c = countdown(OPEN);
  const label = c.open ? (isGrad ? '오늘 열림' : '오늘 개봉') : `D-${c.calendarDays}`;
  ['#heroDday', '#heroDday2'].forEach(sel => { const n = $(sel); if (n) n.textContent = label; });
  const sd = $('#sealDday');
  if (sd) sd.textContent = c.open ? '0' : String(c.calendarDays);
}
tick();
setInterval(tick, 30000);

/* ---------- nav ---------- */
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- grow slider (랜딩 다이어트로 제거됨 · 남아 있으면 동작) ---------- */
const range = $('#growRange');
const growHost = $('#growTree');
if (range && growHost) {
  snow($('#growSnow'), 16);
  const growTypes = ['bauble', 'bell', 'sock', 'ribbon', 'star', 'gift', 'snow', 'candy', 'bauble', 'sock', 'bell', 'ribbon'];
  let raf = 0;
  const renderGrow = () => {
    const n = +range.value;
    const countEl = $('#growCount');
    if (countEl) countEl.textContent = n;
    range.style.setProperty('--p', (n / (+range.max || 12)) * 100 + '%');
    const list = growTypes.slice(0, n).map(t => ({ type: t, by: '친구' }));
    growHost.innerHTML = treeSVG({ ornaments: list, seed: 'grow', animate: false });
  };
  range.addEventListener('input', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(renderGrow);
  });
  renderGrow();
}

/* ---------- 봉인 봉투 일러스트 ----------
   손으로 그린 파스텔 봉투 그림(assets/art/envelope-pastel.webp)을 그대로 쓴다.
   2026-12-06부터는 숏폼 B-roll 의 분홍 꽃 봉투(br-01) 판본이다. */
const envHost = $('#sealEnvelope');
if (envHost) envHost.innerHTML =
  '<img class="env-pastel" src="assets/art/envelope-pastel.webp?v=6" width="1100" height="827" alt="분홍 꽃 봉투에 붉은 밀납으로 봉인된 편지" loading="lazy" decoding="async">';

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

/* ---------- demo links ----------
   예시 트리 봉투는 1,100자쯤 되는 긴 링크다. seal() 은 비동기(PBKDF2 310k)라서 그 사이에
   링크를 누르면 봉투 없는 gift.html 로 떨어져 '링크를 열 수 없어요'가 뗬다. 그래서
   ① 한 세션에서는 한 번 만든 봉투를 sessionStorage 에 두고 바로 씩우고,
   ② 아직 준비되기 전에 누르면 막아 두었다가 봉투가 나오는 즉시 그 주소로 보낸다. */
const DEMO_ENV_KEY = 'hangru.demo.env.v3';
const demoLinks = [$('#demoLink'), $('#demoOpenLink')].filter(Boolean);
let demoReady = false;
let demoClickedEarly = false;

demoLinks.forEach((el) => {
  el.setAttribute('aria-busy', 'true');
  el.addEventListener('click', (e) => {
    if (demoReady) return;
    e.preventDefault();
    demoClickedEarly = true;
  });
});

function demoSessionGet() {
  try { return sessionStorage.getItem(DEMO_ENV_KEY) || ''; } catch (e) { return ''; }
}
function demoSessionSet(v) {
  try { sessionStorage.setItem(DEMO_ENV_KEY, v); } catch (e) { /* 저장 못 해도 동작에는 지장 없음 */ }
}

(async function demo() {
  const g = demoGift();
  let code = demoSessionGet();
  if (!code) {
    try {
      code = await seal(g, { type: 'pin', pin: '1225' });   /* 예시 트리도 실제로 암호화한다 */
    } catch (e) {
      code = await encodeGift(g);
    }
    if (code && code[0] === 'E') demoSessionSet(code);
  }
  const link = `gift.html#gift=${code}`;
  const a = $('#demoLink');
  if (a) a.href = link;
  const b = $('#demoOpenLink');
  if (b) b.href = `gift.html?open=1225#gift=${code}`;
  demoReady = true;
  demoLinks.forEach((el) => el.removeAttribute('aria-busy'));
  if (demoClickedEarly && a) location.href = a.href;
})();

/* ---------- analytics ---------- */
track('visit');
