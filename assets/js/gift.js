/* 디어모먼트 — gift page
   두 가지 입구를 모두 받는다.
   ① ?id=<8자리>  — 서버(Cloudflare + D1)에서 공개부를 받고, 열쇠 검증도 서버가 한다.
   ② #gift=E...   — 서버 없이 링크 안에서만 복호화하는 기존 방식(하위호환·폴백).
   어느 쪽이든 편지 본문 복호화는 브라우저에서만 일어난다. */

import {
  $, $$, esc, hashGift, decodeGift, countdown, OPEN_AT, parseDate,
  toast, sheet, copyText, shareLink, fileToPhoto, fileToPhotoWithin, confettiBurst, REDUCED,
  fmtDate, relLabel, query, todayISO
} from './core.js';
import { treeSVG, ornamentSVG, ORNAMENT_META, ORNAMENT_TYPES } from './tree.js?v=20261203m';
import { buildLetter, buildQuiz, checkAnswer, addressOf, normalizeLetter, demoGift } from './letter.js';
import { openPlans } from './plans.js';
import { grantReplyCoupon } from './promos.js';
import { musicBox } from './audio.js';
import { track } from './analytics.js?v=20261209a';
import { openSupport } from './support.js';
import { isEnvelope, decodeEnvelope, unseal, patchPublic, publicPart, lockInfo, normalizeSecret } from './lock.js';
import { getGift, unlockGift, addOrnament, getOrnaments } from './api.js';
import { holdToConfirm } from './hold.js';
import { ringCounter } from './ring.js';
import { downloadOpenIcs } from './ics.js';
import { mountLetterBook } from './letterbook.js';
import { initPullCord } from './lights.js';
import { openLightbox } from './lightbox.js';
import { dailyPick, dailyAdded, markDaily, nextMidnight, timeLeft } from './daily.js';
import { snowBurst } from './snow.js';
import { waxSealSVG } from './stationery.js';

const LOCK_MAX_TRIES = 5;
const LOCK_COOLDOWN_MS = 30000;

/* 공개 예시 트리 — 잠금 정답을 아무도 모르는 데모라, 예시 편지로 열어 준다.
   (실사용 선물의 잠금 동작은 그대로 둔다) */
const EXAMPLE_GIFT_ID = 'pbr6rh98';

let gift = null;         /* 공개부 + (해제 후) 비밀부 */
let env = null;          /* 암호 봉투 (해제 후에만 존재) */
let lock = null;         /* {type, question, isPin} */
let opened = false;      /* 날짜상 개봉 여부 */
let unlocked = false;    /* 열쇠 해제 여부 */
let revealSeen = false;
let shortId = '';        /* ?id= 짧은 링크 */
let cooldownUntil = 0;   /* 서버 429 대기 */
let pollTimer = null;
let letterBook = null;
let dailyTimer = null;
let openHold = null;
let lights = null;
let demo = false;        /* 예시 트리 모드 — 잠금 없이 예시 편지로 열린다 */
let opening = false;     /* 개봉 중복 실행 방지 */

/* ---------------- boot ---------------- */
(async function boot() {
  shortId = String(query('id') || '').trim();
  const code = hashGift();

  /* 예시 진입: ?demo=1 · ?open=1225 단독 · 예시 트리 id 인데 코드가 없는 경우 */
  if (String(query('demo') || '') === '1') { await bootDemo(); return; }

  if (shortId) { await bootShort(); return; }

  if (!code) {
    if (query('open') === '1225') { await bootDemo(); return; }
    fail('no-code'); return;
  }
  try {
    if (isEnvelope(code)) {
      env = await decodeEnvelope(code);
      if (!env || (env.v !== 2 && env.v !== 3) || !env.p || !env.k || !env.ct || !env.iv) throw new Error('bad envelope');
      gift = sanitizePublic(env.p);
      lock = lockInfo(env);
      /* 랜딩의 예시 트리(id: demo)는 안내된 열쇠(1225)로 바로 열린다.
         '예시 트리 열어보기'를 눌렀는데 또 비밀번호를 묻던 흐름을 없앤다. */
      if (gift.id === 'demo' && lock && lock.isPin) {
        const g = await unseal(env, '1225');
        if (g) { gift = sanitizeGift(g); unlocked = true; demo = true; }
      }
      const previewKey = safeSession('hangru.preview.' + gift.id);
      if (previewKey) {
        const g = await unseal(env, previewKey);
        if (g) { gift = sanitizeGift(g); unlocked = true; }
      }
    } else {
      gift = sanitizeGift(await decodeGift(code)); /* 구버전(비암호화) 링크 호환 */
    }
    if (!gift || !gift.to) throw new Error('bad gift');
  } catch (e) { fail(e && e.code === 'damaged' ? 'damaged' : 'bad'); return; }

  revealSeen = safeSession('hangru.revealed.' + (gift.id || 'x')) === '1';
  opened = isOpen();

  paintIntro();
  paintTree();
  paintOrnaments();
  finishBoot();
  bind();
  track('visit');
  track('recipient_open', { giftId: shortId || gift.id });
})();

/* 서버 짧은 링크 */
async function bootShort() {
  let data = null;
  try {
    data = await getGift(shortId);
  } catch (e) {
    $('#loading').hidden = true;
    $('#error').hidden = false;
    const h = $('#error .h2');
    if (h && e.status === 404) h.textContent = '선물을 찾을 수 없어요';
    return;
  }
  const orns = Array.isArray(data.ornaments) ? data.ornaments : [];
  gift = sanitizePublic({ ...(data.publicData || {}), ornaments: orns });
  lock = {
    type: data.lockType === 'question' ? 'q' : 'pin',
    question: data.lockHint || '',
    isPin: data.lockType !== 'question',
    iterations: 0
  };

  /* 예시 트리 — 공개 링크인데 잠금 정답이 공개돼 있지 않아 아무도 열 수 없다.
     서버의 공개부(이름·트리·장식)는 그대로 쓰고, 편지 본문만 예시 편지로 채운다. */
  if (shortId === EXAMPLE_GIFT_ID) {
    const d = demoGift();
    const pub = gift;
    gift = sanitizeGift({
      ...d,
      id: shortId,
      title: pub.title || d.title,
      to: pub.to || d.to,
      from: pub.from || d.from,
      rel: pub.rel || d.rel,
      plan: pub.plan || d.plan,
      openAt: pub.openAt || d.openAt,
      created: pub.created || d.created,
      ornaments: orns.length ? mapOrnaments(orns) : d.ornaments
    });
    lock = null;
    demo = true;
    unlocked = true;
    document.body.classList.add('is-demo');
  }
  opened = isOpen();

  /* 보낸 사람이 자기 트리를 미리 열어볼 때 — 세션에 둔 열쇠로 조용히 해제 */
  const pk = safeSession('hangru.previewkey.' + shortId);
  if (pk) {
    const r = await unlockGift(shortId, pk);
    if (r.ok && r.data && r.data.encryptedPayload) {
      const ok = await absorb(r.data, pk);
      if (ok) unlocked = true;
    } else if (r.status === 429 && r.retryAfter) {
      cooldownUntil = Date.now() + r.retryAfter * 1000;
    }
  }

  revealSeen = safeSession('hangru.revealed.' + (gift.id || shortId)) === '1';
  paintIntro();
  paintTree();
  paintOrnaments();
  finishBoot();
  bind();
  startPolling();
  track('visit');
  track('recipient_open', { giftId: shortId });
}

/* 공개 예시 트리 — ?demo=1 · ?open=1225 단독 · 랜딩의 '예시 보기' */
async function bootDemo() {
  /* 모듈 뒤쪽의 상수(FORBIDDEN 등)가 초기화된 뒤에 실행되게 한 틱 미룬다 */
  await Promise.resolve();
  shortId = '';
  const d = demoGift();
  gift = sanitizeGift({ ...d });
  lock = null;
  demo = true;
  unlocked = true;
  opened = isOpen();
  document.body.classList.add('is-demo');
  paintIntro();
  paintTree();
  paintOrnaments();
  finishBoot();
  bind();
}

/* 공개부만으로 화면을 그린 뒤 공통 마무리 */
function finishBoot() {
  document.title = `${gift.to}에게 가는 트리 — 디어모먼트`;
  paintCineEnvelope();
  if (gift.plan === 'free') {
    document.body.classList.add('is-free');
    const wm = $('#letterFree');
    if (wm) wm.hidden = false;   /* 무료 체험 표시 — 유료로 다시 봉인하면 사라진다 */
  }
  $('#loading').hidden = true;
  $('#page').hidden = false;

  paintSeals();
  paintCalendar();
  paintDaily();

  if (opened) {
    showOpened({ animate: false });
    if (!revealSeen && !REDUCED) showCine();
  } else {
    $('#sealed').hidden = false;
    startCountdown();
  }
}

function fail(kind) {
  $('#loading').hidden = true;
  $('#error').hidden = false;
  if (kind === 'damaged') {
    const h = $('#error .h2');
    const p = $('#error .lead');
    if (h) h.textContent = '링크가 일부 손상됐어요';
    if (p) p.textContent = '링크가 옮겨지는 과정에서 한 글자가 바뀐 것 같아요. 열쇠 문제가 아니에요. 보낸 사람에게 링크를 다시 받아 주세요.';
  }
}

/* ---------- 방어적 정규화 (프로토타입 오염·과대 입력 차단) ---------- */
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const PHOTO_RE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const isPhoto = v => typeof v === 'string' && v.length < 500000 && PHOTO_RE.test(v) ? v : '';

function clean(v, depth = 0) {
  if (depth > 6) return null;
  const t = typeof v;
  if (t === 'string') return v.slice(0, 200000);
  if (t === 'number') return Number.isFinite(v) ? v : 0;
  if (t === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 60).map(x => clean(x, depth + 1));
  if (t === 'object') {
    const out = Object.create(null);
    Object.keys(v).slice(0, 40).forEach(k => {
      if (FORBIDDEN.has(k)) return;
      out[k] = clean(v[k], depth + 1);
    });
    return out;
  }
  return null;
}

function mapOrnaments(list) {
  return (Array.isArray(list) ? list : []).slice(0, 60).map(o => ({
    type: ORNAMENT_TYPES.includes(o && o.type) ? o.type : 'bauble',
    by: String((o && o.by) || '친구').slice(0, 24),
    note: String((o && o.note) || '').slice(0, 200),
    photo: isPhoto(o && o.photo),
    at: String((o && o.at) || '')
  }));
}

function sanitizePublic(p) {
  const c = clean(p) || {};
  return {
    id: String(c.id || '').slice(0, 24),
    title: String(c.title || '').slice(0, 80),
    to: String(c.to || '').slice(0, 24),
    from: String(c.from || '').slice(0, 24),
    rel: String(c.rel || 'friend').slice(0, 12),
    tone: ['warm', 'playful', 'plain'].includes(c.tone) ? c.tone : 'warm',
    length: ['short', 'medium', 'long'].includes(c.length) ? c.length : 'medium',
    plan: ['free', 'single', 'giftcard', 'group'].includes(c.plan) ? c.plan : 'single',
    groupName: String(c.groupName || '').slice(0, 40),
    openAt: /^\d{4}-\d{2}-\d{2}$/.test(c.openAt || '') ? c.openAt : '',
    created: String(c.created || '').slice(0, 12),
    ep: Number(c.ep) || 0,
    ph: Number(c.ph) || 0,
    ornaments: mapOrnaments(c.ornaments)
  };
}

function sanitizeGift(g) {
  const c = clean(g) || {};
  const base = {
    id: String(c.id || '').slice(0, 24),
    title: String(c.title || '').slice(0, 80),
    to: String(c.to || '').slice(0, 24),
    from: String(c.from || '').slice(0, 24),
    rel: String(c.rel || 'friend').slice(0, 12),
    tone: ['warm', 'playful', 'plain'].includes(c.tone) ? c.tone : 'warm',
    length: ['short', 'medium', 'long'].includes(c.length) ? c.length : 'medium',
    plan: ['free', 'single', 'giftcard', 'group'].includes(c.plan) ? c.plan : 'single',
    groupName: String(c.groupName || '').slice(0, 40),
    openAt: /^\d{4}-\d{2}-\d{2}$/.test(c.openAt || '') ? c.openAt : '',
    created: String(c.created || '').slice(0, 12)
  };
  const episodes = Array.isArray(c.episodes) ? c.episodes.slice(0, 12).map(e => ({
    date: /^\d{4}-\d{2}-\d{2}$/.test((e && e.date) || '') ? e.date : '',
    text: String((e && e.text) || '').slice(0, 400),
    place: String((e && e.place) || '').slice(0, 60),
    photo: isPhoto(e && e.photo),
    heart: String((e && e.heart) || '').slice(0, 60)
  })) : [];
  return {
    ...base,
    letter: String(c.letter || '').slice(0, 6000),
    episodes,
    ornaments: mapOrnaments(c.ornaments)
  };
}

function safeSession(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }
function setSession(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
function delSession(k) { try { sessionStorage.removeItem(k); } catch (e) {} }

function isOpen() {
  if (query('open') === '1225') return true;
  const d = parseDate(gift.openAt) || OPEN_AT;
  return Date.now() >= d.getTime();
}

/* 서버가 준 암호문 봉투를 열어 gift 로 흡수한다 */
async function absorb(data, key) {
  try {
    const e = await decodeEnvelope(String(data.encryptedPayload));
    if (!e || !e.p || !e.k || !e.ct || !e.iv) return false;
    const g = await unseal(e, key);
    if (!g) return false;
    env = e;
    const orns = Array.isArray(data.ornaments) && data.ornaments.length ? mapOrnaments(data.ornaments) : mapOrnaments(g.ornaments);
    gift = sanitizeGift({ ...g, ornaments: orns });
    if (g.__tampered) { const tb = $('#tamperBar'); if (tb) tb.hidden = false; }
    return true;
  } catch (err) { return false; }
}

/* ---------------- paint ---------------- */
function paintIntro() {
  $('#fromLine').textContent = `FROM ${gift.from || '익명'}`;
  $('#giftTitle').textContent = gift.title || `${gift.to}에게 가는 트리`;
  $('#whoPill').textContent = `${gift.to}의 트리`;
  const eps = gift.episodes || [];
  const count = eps.length || gift.ep || 0;
  const photos = eps.filter(e => e.photo).length || gift.ph || 0;
  $('#introLead').textContent = gift.plan === 'group'
    ? `${gift.from || '친구'}와 친구들이 함께 꾸민 트리예요. ${gift.to}에게 가는 선물이에요.`
    : `${gift.from || '친구'}가 3분을 들여 만든 트리예요. ${gift.openAt ? fmtDate(gift.openAt) : '12월 25일'}, 편지가 열려요.`;
  $('#introMeta').innerHTML = '';
  const meta = [relLabel(gift.rel), `기억 ${count}개`, photos ? `사진 ${photos}장` : '', `장식 ${(gift.ornaments || []).length}개`]
    .filter(Boolean);
  meta.forEach((t) => {
    const s = document.createElement('span');
    s.textContent = t;
    $('#introMeta').appendChild(s);
  });
}

function paintTree(newIndex = -1) {
  const host = $('#treeHost');
  host.innerHTML = treeSVG({
    ornaments: gift.ornaments || [],
    open: opened,
    seed: gift.id || gift.to || 'gift',
    animate: true
  });
  if (newIndex >= 0) {
    const nodes = $$('.orn-wrap', host);
    const n = nodes[newIndex] || nodes[nodes.length - 1];
    if (n) {
      n.classList.add('is-new');
      requestAnimationFrame(() => {
        const r = n.getBoundingClientRect();
        confettiBurst(r.x + r.width / 2, r.y + r.height / 2, 12);
      });
    }
  }
  const who = new Set((gift.ornaments || []).map(o => o.by).filter(Boolean));
  const ornCount = (gift.ornaments || []).length;
  $('#treeCap').textContent = ornCount
    ? `장식 ${ornCount}개 · ${who.size}명이 함께`
    : '아직 비어 있는 트리예요 · 첫 장식을 달면 여기서부터 자라요';
  const pill = $('#ddayPill');
  const od = parseDate(gift.openAt) || OPEN_AT;
  /* 개봉일이 지난 뒤에는 D-day 대신 열린 날짜를 보여 준다 */
  if (opened) pill.textContent = `열림 · ${String(od.getMonth() + 1).padStart(2, '0')}.${String(od.getDate()).padStart(2, '0')}`;
  else {
    const c = countdown(od);
    pill.textContent = c.open ? '오늘 개봉' : `D-${c.calendarDays}`;
  }
  $('#stage').classList.toggle('is-open', opened);
}

function paintOrnaments() {
  const list = $('#ornList');
  const orns = gift.ornaments || [];
  list.innerHTML = '';
  orns.forEach(o => {
    const meta = ORNAMENT_META[o.type] || ORNAMENT_META.bauble;
    const li = document.createElement('li');
    li.className = 'orn-card';
    li.dataset.i = String((gift.ornaments || []).indexOf(o));
    const icon = document.createElement('div');
    icon.className = 'orn-card__icon';
    icon.innerHTML = `<svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(o.type)}</svg>`;
    const name = document.createElement('p');
    name.className = 'orn-card__name';
    name.textContent = `${o.by || '친구'} · ${meta.name}`;
    const sub = document.createElement('p');
    let photoEl = null;
    if (unlocked) {
      if (o.photo) {
        photoEl = document.createElement('img');
        photoEl.className = 'orn-card__photo';
        photoEl.src = o.photo;
        photoEl.alt = `${o.by || '친구'}의 추억 사진`;
        photoEl.loading = 'lazy';
      }
      if (o.note) { sub.className = 'orn-card__note'; sub.textContent = o.note; }
    } else {
      sub.className = 'orn-card__lock';
      sub.textContent = opened ? '열쇠로 열려요' : '25일에 열려요';
    }
    li.appendChild(icon); li.appendChild(name);
    if (photoEl) li.appendChild(photoEl);
    if (sub.textContent) li.appendChild(sub);
    list.appendChild(li);
  });
  $('#ornDesc').textContent = !orns.length
    ? '아직 장식이 없어요. 첫 장식을 달면 트리가 자라기 시작해요.'
    : unlocked
      ? `${orns.length}개의 장식이 걸려 있어요.`
      : `${orns.length}개의 장식이 걸려 있어요. 한마디와 사진은 잠겨 있어요.`;
}


/* ---------------- 밀납 봉인 · 종이 소품 ---------------- */
function giftKey() { return shortId || gift.id || 'x'; }

/* 개봉 컷씬 봉투 — 손그림 파스텔 봉투 그림(테두리만 삐뚤빼뚤하게 다듬은 판본).
   그림 속 밀납 인장 자리에 `.env2__seal` 버튼이 포개진다. */
function paintCineEnvelope() {
  const host = $('#cineEnvArt');
  if (host && !host.firstElementChild) {
    host.innerHTML =
      '<img class="env2__img" src="assets/art/envelope-pastel.webp?v=6" width="1100" height="827" alt="" decoding="async">';
  }
}

function sealId(prefix) { return `${prefix}-${shortId || gift.id || 'x'}`.replace(/[^a-zA-Z0-9_-]/g, ''); }

function paintSeals() {
  const sticker = document.querySelector('.sealcard__sticker');
  if (sticker && !sticker.querySelector('svg.waxseal')) {
    sticker.innerHTML = waxSealSVG({ size: 58, id: sealId('card') });
    sticker.style.background = 'none';
    sticker.style.boxShadow = 'none';
  }
  const letterSeal = document.querySelector('#letterSeal');
  if (letterSeal && !letterSeal.querySelector('svg.waxseal')) {
    letterSeal.innerHTML = waxSealSVG({ size: 34, id: sealId('letter') });
  }
  const cineSeal = document.querySelector('.env__seal-wax');
  if (cineSeal && !cineSeal.querySelector('svg.waxseal')) {
    cineSeal.innerHTML = waxSealSVG({ size: 66, id: sealId('cine') });
    cineSeal.style.background = 'none';
    cineSeal.style.boxShadow = 'none';
  }
}


function renderLetter(paras, animate) {
  const body = $('#letterBody');
  if (!body) return;
  if (letterBook) { try { letterBook.destroy(); } catch (e) {} letterBook = null; }
  body.classList.toggle('anim', animate && !REDUCED);
  const lines = window.matchMedia('(max-width: 560px)').matches ? 11 : 12;
  try {
    letterBook = mountLetterBook(body, paras, { id: gift.id || shortId, lines });
  } catch (e) {
    /* 페이지 나누기가 실패해도 편지는 읽을 수 있어야 한다 */
    body.innerHTML = '';
    paras.forEach((p, i) => {
      const node = document.createElement('p');
      node.className = p.cls || '';
      node.style.setProperty('--i', String(i));
      node.textContent = p.text;
      body.appendChild(node);
    });
  }
}

/* ---------------- 개봉일 캘린더 (.ics) ---------------- */
function paintCalendar() {
  const card = $('#calCard');
  const btn = $('#calBtn');
  if (!card || !btn || !gift) return;
  card.hidden = false;
  const id = giftKey();
  let saved = false;
  try { saved = localStorage.getItem('hangru.ics.' + id) === '1'; } catch (e) {}
  if (saved) { btn.textContent = '캘린더에 넣었어요'; btn.disabled = true; }
  btn.addEventListener('click', () => {
    try {
      downloadOpenIcs({ to: gift.to, from: gift.from, id, date: gift.openAt || '2026-12-25' });
      btn.textContent = '캘린더에 넣었어요';
      btn.disabled = true;
      try { localStorage.setItem('hangru.ics.' + id, '1'); } catch (e) {}
      toast('캘린더 파일을 내려받았어요');
    } catch (e) { toast('캘린더 파일을 만들지 못했어요'); }
  }, { once: true });
}

/* ---------------- 오늘의 장식 ---------------- */
function currentDaily() {
  return dailyPick(giftKey(), ORNAMENT_TYPES);
}

function paintDaily() {
  const host = $('#dailyOrn');
  if (!host || !gift) return;
  const gid = giftKey();
  const pick = currentDaily();
  const added = dailyAdded(gid);
  host.hidden = false;
  host.classList.toggle('is-done', added);
  const art = $('#dailyArt');
  if (art) art.innerHTML = `<svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(pick.type, 3)}</svg>`;
  const meta = ORNAMENT_META[pick.type] || ORNAMENT_META.bauble;
  $('#dailyName').textContent = `${meta.name} 하나`;
  const btn = $('#dailyBtn');
  btn.textContent = added ? '오늘은 달았어요' : '오늘의 장식 달기';
  btn.disabled = added;
  const desc = $('#dailyDesc');
  const update = () => {
    const left = nextMidnight().getTime() - Date.now();
    if (left <= 1000) { paintDaily(); return; }
    desc.textContent = added
      ? `다음 장식까지 ${timeLeft(left)}`
      : `자정이 지나면 다음 장식이 열려요 · ${timeLeft(left)}`;
  };
  update();
  clearInterval(dailyTimer);
  dailyTimer = setInterval(update, 30000);
}

function openOrnLightbox(o) {
  if (!o) return;
  const meta = ORNAMENT_META[o.type] || ORNAMENT_META.bauble;
  openLightbox({
    photo: o.photo || '',
    name: o.by || '친구',
    note: o.note || '',
    typeName: meta.name,
    artSVG: `<svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(o.type || 'bauble', 1)}</svg>`
  });
}

/* ---------------- countdown ---------------- */
let cdTimer = null;
function startCountdown() {
  const target = parseDate(gift.openAt) || OPEN_AT;
  const tick = () => {
    const c = countdown(target);
    $('#cdD').textContent = String(c.days).padStart(2, '0');
    $('#cdH').textContent = String(c.hours).padStart(2, '0');
    $('#cdM').textContent = String(c.mins).padStart(2, '0');
    $('#cdS').textContent = String(c.secs).padStart(2, '0');
    if (c.open && !opened) { opened = true; clearInterval(cdTimer); showOpened({ animate: true }); }
  };
  tick();
  cdTimer = setInterval(tick, 1000);
}

/* ---------------- opened view ---------------- */
function showOpened({ animate = true } = {}) {
  opened = true;
  if (!unlocked) {
    $('#sealed').hidden = true;
    $('#opened').hidden = true;
    $('#lockedPanel').hidden = false;
    showLockForm();
    paintTree();
    paintOrnaments();
    return;
  }
  $('#sealed').hidden = true;
  $('#lockedPanel').hidden = true;
  $('#opened').hidden = false;
  paintTree();
  paintOrnaments();

  /* 편지를 비워 둔 채 봉인했으면 기억으로 여기서 쓴다 (buildLetter 는 예외를 던지지 않는다) */
  const letter = normalizeLetter(gift.letter && gift.letter.trim() ? gift.letter : buildLetter(gift), gift.from || '');
  const paras = letter.split(/\n+/).map(p => p.trim()).filter(Boolean).map(p => ({
    text: p,
    cls: /^[—–-]\s/.test(p) ? 'is-sign' : (/^P\.?\s?S\.?/i.test(p) ? 'is-ps' : '')
  }));
  renderLetter(paras, animate);
  $('#letterTo').textContent = addressOf(gift) + '에게';

  const tl = $('#timeline');
  tl.innerHTML = '';
  const eps = (gift.episodes || []).filter(e => e.text);
  if (!eps.length) {
    const li = document.createElement('li');
    li.className = 'tiny';
    li.textContent = '아직 담긴 기억이 없어요.';
    tl.appendChild(li);
  }
  eps.forEach(e => {
    const li = document.createElement('li');
    li.className = 'tl__item';
    const dot = document.createElement('span');
    dot.className = 'tl__dot'; dot.setAttribute('aria-hidden', 'true');
    const date = document.createElement('p');
    date.className = 'tl__date';
    date.textContent = e.date ? fmtDate(e.date) : '어느 날';
    const card = document.createElement('div');
    card.className = 'tl__card';
    if (e.photo) {
      const fig = document.createElement('figure');
      fig.className = 'tl__photo';
      const img = document.createElement('img');
      img.src = e.photo;
      img.alt = '추억 사진';
      img.loading = 'lazy';
      fig.appendChild(img);
      card.appendChild(fig);
    }
    const text = document.createElement('p');
    text.className = 'tl__text';
    text.textContent = e.text;
    card.appendChild(text);
    /* 그 기억에 적어 둔 '그때 내 마음' — 있을 때만 한 줄 */
    const heart = String(e.heart || '').trim();
    if (heart) {
      const h = document.createElement('p');
      h.className = 'tl__heart';
      h.textContent = heart;
      card.appendChild(h);
    }
    li.appendChild(dot); li.appendChild(date); li.appendChild(card);
    tl.appendChild(li);
  });

  if (animate && !REDUCED) snowBurst({ id: giftKey() });
  renderQuiz();
  $('#musicBtn').hidden = false;
  if (gift.plan === 'free') $('#musicBtn').classList.add('is-locked');
}

/* ---------------- quiz (단답형 · 서술형) ---------------- */
let quizState = { qs: [], i: 0, right: 0, answered: false };

const shortTotalOf = (qs) => qs.filter(q => q.kind === 'short').length;

function renderQuiz() {
  const host = $('#quizHost');
  host.innerHTML = '';
  if (gift.plan === 'free') {
    const box = document.createElement('div');
    box.className = 'q-result';
    const t = document.createElement('p');
    t.className = 'q-result__t';
    t.textContent = '퀴즈는 유료 요금제에 있어요';
    const d = document.createElement('p');
    d.className = 'q-result__d';
    d.textContent = '단건 프리미엄으로 바꾸면 이 편지에 맞춘 퀴즈가 열려요.';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn--ink'; b.style.marginTop = '16px';
    b.textContent = '요금제 보기';
    b.addEventListener('click', () => openPlans({ selected: 'single', reason: '추억 퀴즈와 BGM은 유료 요금제에 포함돼요.' }));
    box.append(t, d, b);
    host.appendChild(box);
    $('#quizDesc').textContent = '지금은 잠겨 있어요.';
    return;
  }
  quizState = { qs: buildQuiz(gift), i: 0, right: 0, answered: false };
  $('#quizDesc').textContent = quizState.qs.length
    ? `총 ${quizState.qs.length}문항이에요. 기억나는 대로 적어 주세요.`
    : '기억을 더 쓰면 퀴즈가 만들어져요.';
  paintQ();
}

function paintQ() {
  const host = $('#quizHost');
  host.innerHTML = '';
  const { qs, i } = quizState;

  if (!qs.length) {
    const p = document.createElement('p');
    p.className = 'tiny';
    p.textContent = '기억이 더 있으면 퀴즈가 만들어져요.';
    host.appendChild(p);
    return;
  }

  if (i >= qs.length) {
    const total = shortTotalOf(qs);
    const msg = !total ? '퀴즈는 여기까지예요.'
      : quizState.right >= total ? '단답형은 다 맞혔어요.'
        : quizState.right >= total - 1 ? '거의 다 맞혔어요.'
          : '다음에 다시 봐요.';
    const box = document.createElement('div');
    box.className = 'q-result';
    if (total) {
      const sc = document.createElement('p');
      sc.className = 'q-result__score';
      sc.textContent = String(quizState.right);
      const sp = document.createElement('span');
      sp.textContent = ` / ${total}`;
      sc.appendChild(sp);
      box.appendChild(sc);
    }
    const t = document.createElement('p');
    t.className = 'q-result__t'; t.textContent = msg;
    const d = document.createElement('p');
    d.className = 'q-result__d'; d.textContent = '단답형은 한 단어로, 서술형은 한 줄로 적는 퀴즈예요.';
    const r = document.createElement('button');
    r.type = 'button'; r.className = 'btn btn--paper'; r.style.marginTop = '16px';
    r.textContent = '다시 풀기';
    r.addEventListener('click', () => { quizState.i = 0; quizState.right = 0; quizState.answered = false; paintQ(); });
    box.append(t, d, r);
    host.appendChild(box);
    return;
  }

  const q = qs[i];
  const card = document.createElement('div');
  card.className = 'q-card';

  const num = document.createElement('p');
  num.className = 'q-num';
  num.textContent = `Q${i + 1} / ${qs.length}`;
  const kind = document.createElement('span');
  kind.className = 'q-kind';
  kind.textContent = q.kind === 'short' ? '단답형' : '서술형';
  num.appendChild(kind);

  const qt = document.createElement('p');
  qt.className = 'q-text';
  qt.textContent = q.q;

  const form = document.createElement('div');
  form.className = 'q-form';
  let field;
  if (q.kind === 'short') {
    field = document.createElement('input');
    field.type = 'text';
    field.className = 'q-input';
    field.maxLength = 30;
    field.autocomplete = 'off';
    field.placeholder = '한 단어나 짧은 말로';
  } else {
    field = document.createElement('textarea');
    field.className = 'q-input q-input--long';
    field.rows = 2;
    field.maxLength = 140;
    field.placeholder = '한 줄로 적어 주세요';
  }
  field.setAttribute('aria-label', `${i + 1}번 문제 답`);
  const submit = document.createElement('button');
  submit.type = 'button';
  submit.className = 'btn btn--sm btn--ink q-submit';
  submit.textContent = q.kind === 'short' ? '확인' : '기록하기';
  form.append(field, submit);

  const fb = document.createElement('div');
  fb.className = 'q-fb';
  fb.setAttribute('aria-live', 'polite');

  card.append(num, qt, form);

  if (q.kind === 'short' && q.hint) {
    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'link-btn q-hint-btn';
    hintBtn.textContent = '힌트 보기';
    const hint = document.createElement('p');
    hint.className = 'q-hint';
    hint.hidden = true;
    hint.textContent = q.hint;
    hintBtn.addEventListener('click', () => {
      hint.hidden = !hint.hidden;
      hintBtn.textContent = hint.hidden ? '힌트 보기' : '힌트 닫기';
    });
    card.append(hintBtn, hint);
  }

  card.append(fb);
  host.appendChild(card);
  quizState.answered = false;

  const go = () => submitAnswer(q, field, submit, fb);
  submit.addEventListener('click', go);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && q.kind === 'short') { e.preventDefault(); go(); }
  });
  /* 퀴즈도 자동 포커스 없음 — 사용자가 칸을 탭할 때만 키보드가 올라온다. */
}

function submitAnswer(q, field, submit, fb) {
  if (quizState.answered) return;
  const val = field.value.trim();
  if (!val) {
    fb.textContent = q.kind === 'short' ? '답을 적어 주세요.' : '한 줄만 적어 주세요.';
    return;
  }
  quizState.answered = true;
  field.disabled = true;
  submit.disabled = true;

  let verdict = 'long';
  if (q.kind === 'short') {
    verdict = checkAnswer(q, val);
    if (verdict === 'right' || verdict === 'close') quizState.right++;
  }

  const strong = document.createElement('b');
  strong.textContent = q.kind === 'long' ? '적어 두었어요. '
    : verdict === 'right' ? '맞았어요. '
      : verdict === 'close' ? '거의 맞았어요. '
        : '아쉬워요. ';
  fb.appendChild(strong);
  fb.appendChild(document.createTextNode(q.ok || ''));

  if (q.kind === 'short' && (verdict === 'wrong' || verdict === 'close')) {
    const ans = document.createElement('p');
    ans.className = 'q-ans';
    ans.textContent = `정답은 ‘${(q.accept && q.accept[0]) || ''}’이에요.`;
    fb.appendChild(ans);
  }
  if (q.kind === 'long') {
    const mine = document.createElement('p');
    mine.className = 'q-mine';
    mine.textContent = `적어 주신 답 — ${val}`;
    fb.appendChild(mine);
  }
  if (q.memory) {
    const mem = document.createElement('p');
    mem.className = 'q-memory';
    mem.textContent = `그날 적힌 기억 — ${q.memory}`;
    fb.appendChild(mem);
  }

  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'btn btn--sm btn--ink q-next';
  next.textContent = quizState.i + 1 >= quizState.qs.length ? '결과 보기' : '다음 문제';
  next.addEventListener('click', () => { quizState.i++; paintQ(); });
  fb.appendChild(next);
  next.focus({ preventScroll: true });
}

/* ---------------- 개봉 컷씬 + 잠금 ----------------
   봉인 스티커가 풀리고 → 봉투 플랩이 열리고 → 편지지가 올라오는 1.6초.
   prefers-reduced-motion 이면 애니메이션 없이 바로 연다. */
const CINE = { pop: 260, break: 70, open: 430, up: 850, fade: 1340, end: 1620 };
let cineBound = false;

function showCine() {
  const c = $('#cine');
  if (!c) { revealSeen = true; return; }
  c.hidden = false;
  c.classList.remove('is-play', 'is-break', 'is-open', 'is-up', 'is-done', 'is-pop');
  const intro = $('#cineIntro');
  if (intro) intro.hidden = false;
  if (openHold) {
    openHold.reset();
    const ring = $('.cine__seal-ring');
    if (ring) ring.style.opacity = '';
  }
}

function hideCine() {
  const c = $('#cine');
  if (!c) return;
  c.classList.remove('is-break', 'is-open', 'is-up', 'is-done', 'is-pop');
  c.classList.add('is-play');
  c.hidden = true;
}

function startOpen() {
  if (opening) return;
  if (!unlocked && !demo) {
    opening = true;
    hideCine();
    showLockForm();
    scrollToLock();
    opening = false;
    toast('열쇠를 넣으면 편지가 열려요');
    return;
  }
  opening = true;
  playCutscene(() => {
    showOpened({ animate: true });
    scrollToLetter();
    opening = false;
  });
}

function playCutscene(then) {
  const c = $('#cine');
  revealSeen = true;
  setSession('hangru.revealed.' + (gift.id || shortId || 'x'), '1');
  if (!c || REDUCED) { if (c) { c.hidden = true; c.classList.remove('is-play'); } then && then(); return; }

  c.hidden = false;
  c.classList.add('is-pop');
  setTimeout(() => {
    c.classList.add('is-play');
    setTimeout(() => c.classList.add('is-break'), CINE.break);
    setTimeout(() => c.classList.add('is-open'), CINE.open);
    setTimeout(() => c.classList.add('is-up'), CINE.up);
    setTimeout(() => c.classList.add('is-done'), CINE.fade);
    setTimeout(() => {
      c.classList.remove('is-play', 'is-break', 'is-open', 'is-up', 'is-done', 'is-pop');
      c.hidden = true;
      then && then();
      snowBurst({ id: giftKey() });
    }, CINE.end);
  }, CINE.pop);
}

function scrollToLetter() {
  const el = $('#letterCard');
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - 70;
  window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
}
function scrollToLock() {
  const el = $('#lockedPanel');
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - 80;
  window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
}

function showLockForm() {
  const isPin = lock ? lock.type === 'pin' : true;
  const panel = $('#lockedPanel');
  if (panel) panel.hidden = false;
  $('#lockTitle').textContent = isPin ? '편지가 잠겨 있어요' : '둘만 아는 질문';
  const hint = $('#lockCardHint');
  if (hint) {
    hint.textContent = isPin
      ? '보낸 사람이 정한 4자리 숫자를 넣으면 열려요.'
      : (lock && lock.question) ? `“${lock.question}”` : '보낸 사람이 정한 정답을 넣어 주세요.';
  }
  $('#lockPinInput').hidden = !isPin;
  $('#lockAnsInput').hidden = isPin;
  $('#lockPinInput').value = '';
  $('#lockAnsInput').value = '';
  if (!cooldownUntil) $('#lockErr').textContent = '';
  /* 자동 포커스 없음 — 모바일에서 편지를 열기도 전에 키패드가 올라오지 않게.
     받는 사람이 입력칸을 직접 탭할 때만 키보드가 뜬다. */
  updateCooldown();
}

/* 오답 잠금 — 짧은 링크는 서버가 판정하고, 로컬 카운터는 보조 표시로만 쓴다 */
function failState() {
  try {
    const raw = localStorage.getItem('hangru.lockfail.' + (gift.id || 'x'));
    const v = raw ? JSON.parse(raw) : { n: 0, until: 0 };
    return { n: Number(v.n) || 0, until: Number(v.until) || 0 };
  } catch (e) { return { n: 0, until: 0 }; }
}
function setFailState(v) { try { localStorage.setItem('hangru.lockfail.' + (gift.id || 'x'), JSON.stringify({ n: v.n | 0, until: v.until | 0 })); } catch (e) {} }

let cdTick = null;
function updateCooldown() {
  const st = failState();
  const until = Math.max(st.until, cooldownUntil);
  const btn = $('#lockSubmit');
  const err = $('#lockErr');
  const remain = Math.ceil((until - Date.now()) / 1000);
  clearInterval(cdTick);
  if (remain > 0) {
    btn.disabled = true;
    err.textContent = `너무 많이 틀렸어요. ${remain}초 뒤에 다시 시도할 수 있어요.`;
    cdTick = setInterval(() => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(cdTick);
        btn.disabled = false;
        cooldownUntil = 0;
        setFailState({ n: 0, until: 0 });
        err.textContent = '';
      } else err.textContent = `너무 많이 틀렸어요. ${left}초 뒤에 다시 시도할 수 있어요.`;
    }, 500);
  } else {
    btn.disabled = false;
  }
}

async function attemptUnlock() {
  const isPin = lock ? lock.type === 'pin' : true;
  const raw = isPin ? $('#lockPinInput').value : $('#lockAnsInput').value;
  if (!normalizeSecret(raw)) {
    $('#lockErr').textContent = isPin ? '4자리 숫자를 넣어주세요.' : '정답을 넣어주세요.';
    return;
  }
  if (isPin && !/^\d{4}$/.test(raw)) {
    $('#lockErr').textContent = '숫자 4자리를 넣어주세요.';
    return;
  }
  if (shortId) return attemptUnlockServer(raw, isPin);
  if (!env) {
    /* 봉투 없이 잠금 화면만 뜬 경우 — 조용히 넘기지 않고 이유를 말한다 */
    $('#lockErr').textContent = '링크를 읽지 못했어요. 보낸 사람에게 링크를 다시 받아 주세요.';
    return;
  }
  return attemptUnlockLocal(raw, isPin);
}

/* 서버 검증 (짧은 링크) */
async function attemptUnlockServer(raw, isPin) {
  const box = $('#lockedPanel .lockcard') || $('#lockedPanel');
  const btn = $('#lockSubmit');
  if (box) box.classList.add('is-busy');
  btn.textContent = '확인 중…';
  const r = await unlockGift(shortId, raw);
  if (box) box.classList.remove('is-busy');
  btn.textContent = '열기';
  clearFields();

  if (r.ok && r.data && r.data.encryptedPayload) {
    const ok = await absorb(r.data, raw);
    if (ok) {
      unlocked = true;
      cooldownUntil = 0;
      setFailState({ n: 0, until: 0 });
      $('#lockedPanel').hidden = true;
      playCutscene(() => { showOpened({ animate: true }); scrollToLetter(); });
      toast('열렸어요');
      track('unlock_ok', { giftId: shortId });
      return;
    }
  }

  if (r.status === 401) {
    $('#lockErr').textContent = `열쇠가 맞지 않아요. ${typeof r.attemptsLeft === 'number' ? r.attemptsLeft : 0}번 남았어요.`;
  } else if (r.status === 429) {
    const wait = r.retryAfter || 30;
    cooldownUntil = Date.now() + wait * 1000;
    $('#lockErr').textContent = `너무 많이 틀렸어요. ${wait}초 뒤에 다시 시도해 주세요.`;
    updateCooldown();
  } else if (r.status === 404) {
    $('#lockErr').textContent = '이 선물을 찾을 수 없어요.';
  } else {
    $('#lockErr').textContent = '서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
  }
  if (box) shake(box);
}

/* 브라우저 안에서만 검증 (기존 #gift= 링크) */
async function attemptUnlockLocal(raw, isPin) {
  const box = $('#lockedPanel .lockcard') || $('#lockedPanel');
  const btn = $('#lockSubmit');
  if (box) box.classList.add('is-busy');
  btn.textContent = '확인 중…';
  const g = await unseal(env, raw);
  if (box) box.classList.remove('is-busy');
  btn.textContent = '열기';

  if (g) {
    gift = sanitizeGift(g);
    unlocked = true;
    setFailState({ n: 0, until: 0 });
    if (g.__tampered) { const tb = $('#tamperBar'); if (tb) tb.hidden = false; }
    $('#lockedPanel').hidden = true;
    playCutscene(() => { showOpened({ animate: true }); scrollToLetter(); });
    toast('열렸어요');
    return;
  }

  const st = failState();
  st.n += 1;
  console.info('[디어모먼트] unseal 실패', { type: lock ? lock.type : 'pin', it: env.k && env.k.it, ctLen: env.ct ? env.ct.length : 0 });
  if (st.n >= LOCK_MAX_TRIES) { st.until = Date.now() + LOCK_COOLDOWN_MS; st.n = 0; }
  setFailState(st);
  clearFields();
  $('#lockErr').textContent = st.until
    ? '5번 틀렸어요. 30초 뒤에 다시 시도할 수 있어요.'
    : `열쇠가 맞지 않아요. ${LOCK_MAX_TRIES - st.n}번 더 틀리면 잠시 잠겨요.`;
  if (box) shake(box);
  updateCooldown();
}

function clearFields() {
  $('#lockPinInput').value = '';
  $('#lockAnsInput').value = '';
}
function shake(box) {
  box.classList.remove('is-shake');
  void box.offsetWidth;
  box.classList.add('is-shake');
}

function burstCenter() {
  if (REDUCED) return;
  const host = document.createElement('div');
  host.className = 'burst';
  host.style.left = '50%';
  host.style.top = '42%';
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i');
    const a = (Math.PI * 2 * i) / 26 + Math.random() * 0.3;
    const d = 90 + Math.random() * 150;
    s.style.setProperty('--x', Math.cos(a) * d + 'px');
    s.style.setProperty('--y', Math.sin(a) * d + 'px');
    s.style.setProperty('--d', (Math.random() * 0.2).toFixed(2) + 's');
    if (i % 3 === 0) s.classList.add('gold');
    if (i % 5 === 0) s.classList.add('berry');
    host.appendChild(s);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 1600);
}

/* ---------------- snow ---------------- */
(function snow() {
  const host = $('#gSnow');
  if (!host || REDUCED) return;
  let html = '';
  for (let i = 0; i < 26; i++) {
    const dur = 10 + Math.random() * 14;
    const del = -Math.random() * 22;
    const size = Math.random() > 0.82 ? 6 + Math.random() * 4 : 2 + Math.random() * 3;
    html += `<i class="${size > 6 ? 'big' : ''}" style="left:${(Math.random() * 100).toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--dur:${dur.toFixed(1)}s;--del:${del.toFixed(1)}s;--drift:${(Math.random() * 50 - 25).toFixed(0)}px;opacity:${(0.25 + Math.random() * 0.5).toFixed(2)}"></i>`;
  }
  host.innerHTML = html;
})();

/* ---------------- interactions ---------------- */
function bind() {
  $('#shareBtn').addEventListener('click', shareGift);

  /* 개봉 — 꾹 눌러서 확인(1,200ms). 손을 떼면 원복
     2026-12-03: 모바일에서 '탭했는데 아무 일도 안 일어난다'는 제보로
     짧은 탭도 바로 열리게 했다. (탭 = 즉시, 꾹 = 진행률 애니메이션) */
  const sealBtn = $('#openGift');
  openHold = holdToConfirm(sealBtn, {
    duration: 1200,
    wrap: false,
    labels: { success: '열었어요' },
    onComplete: async () => {
      openHold.success('열었어요');
      await new Promise(r => setTimeout(r, 220));
      startOpen();
    }
  });

  /* 손가락이 닿은 순간을 재서 450ms 안에 떼면 탭으로 본다 */
  let tapAt = 0;
  sealBtn.addEventListener('pointerdown', () => { tapAt = performance.now(); }, true);
  sealBtn.addEventListener('pointerup', () => {
    const dt = performance.now() - tapAt;
    if (dt > 0 && dt < 450) {
      try { openHold.reset(); } catch (e) { /* noop */ }
      startOpen();
    }
  }, true);

  /* 인장을 정확히 못 짚어도 봉투(무대) 아무 데나 탭하면 열린다 */
  const cineStage = $('#cine');
  if (cineStage) {
    cineStage.addEventListener('click', (e) => {
      if (e.target.closest('#openGift')) return;
      startOpen();
    });
  }

  /* 예시 모드 — 잠금 대신 예시 편지 안내 */
  if (demo) {
    const pv = $('#previewBtn');
    if (pv) pv.textContent = '예시 편지 열어보기';
    const kicker = $('#fromLine');
    if (kicker && !document.querySelector('.demo-chip')) {
      const chip = document.createElement('span');
      chip.className = 'demo-chip';
      chip.textContent = '예시 트리';
      kicker.appendChild(chip);
    }
  }

  /* 조명 줄 — 당기면 트리 전구가 꺼지고 켜진다 */
  const cord = $('#pullCord');
  if (cord) {
    lights = initPullCord({
      cord,
      stage: $('#stage'),
      storageKey: 'hangru.lights.' + giftKey()
    });

    /* 처음 한 번만 뜨는 손글씨 힌트 — 한 번 당기거나 불이 이미 꺼져 있으면 감춘다 */
    const hint = $('#cordHint');
    if (hint) {
      let seen = false;
      try { seen = localStorage.getItem('hangru.cordhint') === '1'; } catch { /* 저장 실패 무시 */ }
      if (seen || lights.isOff()) hint.classList.add('is-off');
      cord.addEventListener('pointerdown', () => {
        hint.classList.add('is-off');
        try { localStorage.setItem('hangru.cordhint', '1'); } catch { /* 저장 실패 무시 */ }
      }, { once: true });
      /* 스크롤하면 힌트는 물러난다 — 줄은 위에 붙어 있어도 글씨가 나무를 가리지 않게 */
      const hideOnScroll = () => {
        if (window.scrollY > 40) { hint.classList.add('is-off'); window.removeEventListener('scroll', hideOnScroll); }
      };
      window.addEventListener('scroll', hideOnScroll, { passive: true });
    }
  }

  /* 트리에 달린 사진 장식 — 열쇠로 연 뒤에만 확대 */
  const treeHost = $('#treeHost');
  if (treeHost) treeHost.addEventListener('click', (e) => {
    if (!unlocked) return;
    const wrap = e.target.closest('.orn-wrap');
    if (!wrap) return;
    const o = (gift.ornaments || [])[+wrap.dataset.orn];
    if (o && o.photo) openOrnLightbox(o);
  });
  const ornListEl = $('#ornList');
  if (ornListEl) ornListEl.addEventListener('click', (e) => {
    const img = e.target.closest('.orn-card__photo');
    if (!img) return;
    const li = img.closest('.orn-card');
    const o = (gift.ornaments || [])[+(li && li.dataset.i)];
    if (o) openOrnLightbox(o);
  });

  /* 오늘의 장식 — 하루 1개 해금 */
  const dailyBtn = $('#dailyBtn');
  if (dailyBtn) dailyBtn.addEventListener('click', () => openOrnSheet({ daily: currentDaily() }));
  $('#previewBtn').addEventListener('click', () => {
    delSession('hangru.revealed.' + (gift.id || shortId || 'x'));
    if (shortId) {
      location.href = location.pathname + '?open=1225&id=' + encodeURIComponent(shortId);
    } else {
      location.href = location.pathname + '?open=1225' + location.hash;
    }
  });
  $('#addOrn').addEventListener('click', openOrnSheet);
  const replay = $('#replayBtn');
  if (replay) replay.addEventListener('click', () => playCutscene(() => { showOpened({ animate: true }); scrollToLetter(); }));
  const lockEl = $('#lockForm');
  if (lockEl) lockEl.addEventListener('submit', (e) => { e.preventDefault(); attemptUnlock(); });
  $('#replyBtn').addEventListener('click', () => {
    track('reply_create_click', { giftId: shortId || gift.id });
    grantReplyCoupon();
    location.href = 'create.html?coupon=reply';
  });
  $('#musicBtn').addEventListener('click', () => {
    if (gift.plan === 'free') {
      openPlans({ selected: 'single', reason: '뮤직박스 BGM은 유료 요금제에 포함돼요.' });
      return;
    }
    const on = musicBox.toggle();
    const b = $('#musicBtn');
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? '음악 끄기' : '음악 켜기');
    toast(on ? '뮤직박스를 켰어요' : '음악을 껐어요');
  });
  const sb = $('#supportBtn');
  if (sb) sb.addEventListener('click', () => openSupport({ giftId: shortId || gift.id }));
}

/* 짧은 링크는 늘 같은 주소 — 링크를 다시 만들 필요가 없다 */
async function currentUrl() {
  const base = location.href.split('#')[0].split('?')[0];
  if (shortId) return base + '?id=' + encodeURIComponent(shortId);
  if (env) {
    const code = await patchPublic(env, { ornaments: publicPart({ ornaments: gift.ornaments }).ornaments });
    return base + '#gift=' + code;
  }
  const { encodeGift } = await import('./core.js');
  const code = await encodeGift(gift);
  return base + '#gift=' + code;
}

async function shareGift() {
  const url = await currentUrl();
  if (navigator.share) {
    const r = await shareLink(url, `${gift.to}에게 가는 트리`, '12월 25일에 열리는 선물이야.');
    if (r === 'copied') toast('링크를 복사했어요');
    return;
  }
  const s = sheet({
    title: '선물 링크',
    body: `<p class="tiny" style="margin-bottom:12px">이 링크를 그대로 보내면 돼요. 열쇠는 따로 알려주세요.</p>
      <div class="share-url" id="shareUrlBox"></div>`,
    foot: `<button type="button" class="btn btn--ink btn--block" id="cp">링크 복사</button>`
  });
  s.el.querySelector('#shareUrlBox').textContent = url;
  s.el.querySelector('#cp').addEventListener('click', async () => {
    await copyText(url);
    toast('링크를 복사했어요');
  });
}

/* ---------------- ornament sheet ---------------- */
function openOrnSheet(opts = {}) {
  const daily = opts.daily || null;
  let type = daily ? daily.type : ORNAMENT_TYPES[Math.floor(Math.random() * ORNAMENT_TYPES.length)];
  let photo = '';
  const s = sheet({
    title: daily ? '오늘의 장식 달기' : '내 추억 오너먼트 달기',
    body: `
      <p class="tiny" style="margin-bottom:14px">${daily ? '오늘 열린 장식이에요. 달면 내일 자정에 또 하나 열려요.' : '트리에 장식 하나가 늘어나요. 사진과 한마디는 열쇠를 가진 사람만 볼 수 있어요.'}</p>
      <div class="field">
        <label class="label" for="ornBy">이름 <span class="hint">트리에 이 이름으로 걸려요</span></label>
        <input class="input" id="ornBy" type="text" maxlength="12" placeholder="예) 하늘" autocomplete="off">
      </div>
      <div class="field">
        <label class="label" for="ornNote">한마디 <span class="hint">선택 · 40자 · 개봉 후 공개</span></label>
        <div class="note-wrap">
          <textarea class="textarea" id="ornNote" maxlength="40" placeholder="지우야, 그날 빵 반쪽은 진짜 컸다." style="min-height:78px"></textarea>
          <span class="ringcount" id="ornNoteRing" role="img" aria-label="한마디 글자수"></span>
        </div>
      </div>
      <div class="field">
        <span class="label">장식 고르기</span>
        <div class="orn-pick" id="ornPick">
          ${ORNAMENT_TYPES.map(t => `<button type="button" class="orn-pick__btn" data-t="${t}" aria-pressed="${t === type}"><svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(t)}</svg><span>${ORNAMENT_META[t].name}</span></button>`).join('')}
        </div>
      </div>
      <div class="field">
        <span class="label">사진 <span class="hint">선택</span></span>
        <button type="button" class="photo-slot" id="ornPhoto" aria-label="사진 추가" style="width:100%;aspect-ratio:auto;height:96px;flex-direction:row;gap:10px">+ 사진</button>
      </div>
      <p class="tiny">${shortId ? '장식은 서버에 바로 쌓여요. 같은 링크를 연 사람 모두가 같은 트리를 봐요.' : '이 장식은 새 링크에 담겨요. 달고 나서 <b>새 링크</b>를 다시 공유하면 트리가 계속 자라요.'}</p>
    `,
    foot: `<button type="button" class="btn btn--ink btn--block" id="ornSave">트리에 달기</button>`
  });

  const noteEl = s.el.querySelector('#ornNote');
  const noteRingEl = s.el.querySelector('#ornNoteRing');
  if (noteEl && noteRingEl) {
    const noteRing = ringCounter(noteRingEl, { max: 40, warn: 0.9, size: 22, srLabel: '한마디' });
    noteRing.set(noteEl.value.length);
    noteEl.addEventListener('input', () => noteRing.set(noteEl.value.length));
  }
  s.el.querySelector('#ornPick').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    type = b.dataset.t;
    $$('[data-t]', s.el).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.t === type)));
  });
  s.el.querySelector('#ornPhoto').addEventListener('click', () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.className = 'file-input';
    inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      try {
        toast('사진을 줄이는 중…', 1200);
        /* 서버는 오너먼트 사진을 12,000자까지만 보관한다 — 넘치면 사진이 사라지고 장식만 남는다 */
        const src = await fileToPhotoWithin(f, 11500, '');
        if (!src) { toast('사진이 너무 커서 담지 못했어요'); return; }
        photo = src;
        const slot = s.el.querySelector('#ornPhoto');
        slot.innerHTML = '';
        const img = document.createElement('img');
        img.src = photo; img.alt = '';
        img.style.cssText = 'position:static;width:84px;height:84px;object-fit:cover;border-radius:0';
        slot.appendChild(img);
        slot.appendChild(document.createTextNode(' 담김'));
      } catch (e) { toast('사진을 읽지 못했어요'); }
      finally { inp.remove(); }
    });
    inp.click();
  });
  s.el.querySelector('#ornSave').addEventListener('click', async () => {
    const by = s.el.querySelector('#ornBy').value.trim() || gift.to || '친구';
    const note = s.el.querySelector('#ornNote').value.trim();
    const saveBtn = s.el.querySelector('#ornSave');

    if (shortId) {
      saveBtn.disabled = true;
      saveBtn.textContent = '다는 중…';
      try {
        const d = await addOrnament(shortId, { type, by, note, at: todayISO(), photo });
        gift.ornaments = mapOrnaments(d.ornaments);
        s.close();
        paintTree(gift.ornaments.length - 1);
        paintOrnaments();
        if (daily) { markDaily(giftKey()); paintDaily(); }
        $('#ornaments').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
        toast(`${ORNAMENT_META[type].name}을 달았어요 · 함께 ${d.count}개`);
        track('ornament_add', { giftId: shortId });
        return;
      } catch (err) {
        saveBtn.disabled = false;
        saveBtn.textContent = '트리에 달기';
        toast(err.status === 409 ? '이 트리에는 더 이상 장식을 달 수 없어요' : '장식을 달지 못했어요. 잠시 뒤 다시 시도해 주세요.');
        return;
      }
    }

    gift.ornaments = gift.ornaments || [];
    gift.ornaments.push({ type, by, note, photo, at: todayISO() });
    s.close();
    paintTree(gift.ornaments.length - 1);
    paintOrnaments();
    if (daily) { markDaily(giftKey()); paintDaily(); }
    $('#ornaments').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
    toast(`${ORNAMENT_META[type].name}을 달았어요`);
    const url = await currentUrl();
    history.replaceState(null, '', '#gift=' + url.split('#gift=')[1]);
    setTimeout(() => showOrnDone(url, type), 700);
  });
}

function showOrnDone(url, type) {
  const s = sheet({
    title: '장식이 달렸어요',
    body: `
      <p class="tiny" style="margin-bottom:12px">트리에 <b>${ORNAMENT_META[type].name}</b>이 하나 늘었어요. 이 링크에 담겼어요.</p>
      <div class="share-url--short" id="ornUrlShort"></div>
      <p class="share-note" style="margin-top:14px">서버에 연결하지 못해 장식이 <b>새 링크</b>로 만들어졌어요. 이 링크를 다시 공유하면 모두의 트리가 돼요. 편지 본문은 암호화된 채로 그대로 잠겨 있어요.</p>`,
    foot: `<button type="button" class="btn btn--ink btn--block" id="ornCopy">새 링크 복사</button>`
  });
  const box = s.el.querySelector('#ornUrlShort');
  box.textContent = url.slice(0, 58) + '…';
  const len = document.createElement('span');
  len.className = 'tiny';
  len.textContent = ` 전체 링크 ${Math.round(url.length / 1024)}KB`;
  box.appendChild(document.createElement('br'));
  box.appendChild(len);
  s.el.querySelector('#ornCopy').addEventListener('click', async () => {
    await copyText(url);
    toast('새 링크를 복사했어요');
  });
}

/* ---------------- 실시간 장식 동기화 (짧은 링크) ----------------
   폴링은 45초에 한 번, 화면이 보일 때만. */
function startPolling() {
  if (!shortId) return;
  const tick = async () => {
    if (document.visibilityState !== 'visible') return;
    const list = await getOrnaments(shortId);
    if (!list) return;
    const next = mapOrnaments(list);
    const cur = gift.ornaments || [];
    const sig = a => a.map(o => o.type + '|' + o.by + '|' + o.at).join(',');
    if (sig(next) !== sig(cur)) {
      gift.ornaments = next;
      paintTree();
      paintOrnaments();
    }
  };
  clearInterval(pollTimer);
  pollTimer = setInterval(tick, 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
}
