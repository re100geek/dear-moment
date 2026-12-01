/* 디어모먼트 — gift page (encrypted envelope + unlock) */

import {
  $, $$, esc, hashGift, decodeGift, countdown, OPEN_AT, parseDate,
  toast, sheet, copyText, shareLink, fileToPhoto, confettiBurst, REDUCED,
  fmtDate, relLabel, query, todayISO
} from './core.js';
import { treeSVG, ornamentSVG, ORNAMENT_META, ORNAMENT_TYPES } from './tree.js';
import { buildLetter, buildQuiz, addressOf } from './letter.js';
import { openPlans } from './plans.js';
import { grantReplyCoupon } from './promos.js';
import { musicBox } from './audio.js';
import { track } from './analytics.js';
import { openSupport } from './support.js';
import { isEnvelope, decodeEnvelope, unseal, patchPublic, publicPart, lockInfo, normalizeSecret } from './lock.js';

const LOCK_MAX_TRIES = 5;
const LOCK_COOLDOWN_MS = 30000;

let gift = null;         /* 공개부 + (해제 후) 비밀부 */
let env = null;          /* 암호 봉투 */
let lock = null;         /* {type, question} */
let opened = false;      /* 날짜상 개봉 여부 */
let unlocked = false;    /* 열쇠 해제 여부 */
let revealSeen = false;

/* ---------------- boot ---------------- */
(async function boot() {
  const code = hashGift();
  if (!code) { fail('no-code'); return; }
  try {
    if (isEnvelope(code)) {
      env = await decodeEnvelope(code);
      if (!env || (env.v !== 2 && env.v !== 3) || !env.p || !env.k || !env.ct || !env.iv) throw new Error('bad envelope');
      gift = sanitizePublic(env.p);
      lock = lockInfo(env);
      const previewKey = safeSession('hangru.preview.' + gift.id);
      if (previewKey) {
        const g = await unseal(env, previewKey);
        if (g) { gift = sanitizeGift(g); unlocked = true; }
      }
    } else {
      gift = sanitizeGift(await decodeGift(code)); /* 구버전(비암호화) 링크 호환 */
    }
    if (!gift || !gift.to) throw new Error('bad gift');
  } catch (e) { fail('bad'); return; }

  revealSeen = safeSession('hangru.revealed.' + (gift.id || 'x')) === '1';
  opened = isOpen();

  document.title = `${gift.to}에게 가는 트리 — 디어모먼트`;
  if (gift.plan === 'free') document.body.classList.add('is-free');

  paintIntro();
  paintTree();
  paintOrnaments();
  $('#loading').hidden = true;
  $('#page').hidden = false;

  if (opened) {
    showOpened({ animate: false });
    if (!revealSeen && !REDUCED && !unlocked) openReveal();
    else if (!revealSeen && !REDUCED && unlocked) openReveal();
    else $('#reveal').hidden = true;
  } else {
    $('#sealed').hidden = false;
    startCountdown();
  }
  bind();
  track('visit');
  track('recipient_open');
})();

function fail() {
  $('#loading').hidden = true;
  $('#error').hidden = false;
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

function sanitizePublic(p) {
  const c = clean(p) || {};
  const ornaments = Array.isArray(c.ornaments) ? c.ornaments.slice(0, 60).map(o => ({
    type: ORNAMENT_TYPES.includes(o && o.type) ? o.type : 'bauble',
    by: String((o && o.by) || '친구').slice(0, 24),
    note: String((o && o.note) || '').slice(0, 200),
    photo: isPhoto(o && o.photo),
    at: String((o && o.at) || '')
  })) : [];
  return {
    id: String(c.id || '').slice(0, 24),
    title: String(c.title || '').slice(0, 80),
    to: String(c.to || '').slice(0, 24),
    from: String(c.from || '').slice(0, 24),
    rel: String(c.rel || 'friend').slice(0, 12),
    plan: ['free', 'single', 'giftcard', 'group'].includes(c.plan) ? c.plan : 'single',
    groupName: String(c.groupName || '').slice(0, 40),
    openAt: /^\d{4}-\d{2}-\d{2}$/.test(c.openAt || '') ? c.openAt : '',
    created: String(c.created || '').slice(0, 12),
    ep: Number(c.ep) || 0,
    ph: Number(c.ph) || 0,
    ornaments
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
    plan: ['free', 'single', 'giftcard', 'group'].includes(c.plan) ? c.plan : 'single',
    groupName: String(c.groupName || '').slice(0, 40),
    openAt: /^\d{4}-\d{2}-\d{2}$/.test(c.openAt || '') ? c.openAt : '',
    created: String(c.created || '').slice(0, 12)
  };
  const episodes = Array.isArray(c.episodes) ? c.episodes.slice(0, 12).map(e => ({
    date: /^\d{4}-\d{2}-\d{2}$/.test((e && e.date) || '') ? e.date : '',
    text: String((e && e.text) || '').slice(0, 400),
    place: String((e && e.place) || '').slice(0, 60),
    photo: isPhoto(e && e.photo)
  })) : [];
  const orns = Array.isArray(c.ornaments) ? c.ornaments.slice(0, 60) : [];
  return {
    ...base,
    letter: String(c.letter || '').slice(0, 6000),
    episodes,
    ornaments: orns.map(o => ({
      type: ORNAMENT_TYPES.includes(o && o.type) ? o.type : 'bauble',
      by: String((o && o.by) || '친구').slice(0, 24),
      note: String((o && o.note) || '').slice(0, 200),
      photo: isPhoto(o && o.photo),
      at: String((o && o.at) || '')
    }))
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

/* ---------------- paint ---------------- */
function paintIntro() {
  $('#fromLine').textContent = `FROM ${gift.from || '익명'}`;
  $('#giftTitle').textContent = gift.title || `${gift.to}에게 가는 트리`;
  $('#whoPill').textContent = `${gift.to}의 트리`;
  const eps = gift.episodes || [];
  const count = eps.length || gift.ep || 0;
  const photos = eps.filter(e => e.photo).length || gift.ph || 0;
  $('#introLead').textContent = gift.plan === 'group'
    ? `${gift.from || '친구'}와 친구들이 함께 꾸민 트리입니다. ${gift.to}에게 가는 선물이에요.`
    : `${gift.from || '친구'}가 3분을 들여 만든 트리입니다. ${gift.openAt ? fmtDate(gift.openAt) : '12월 25일'}, 편지가 열립니다.`;
  $('#introMeta').innerHTML = '';
  const meta = [relLabel(gift.rel), `기억 ${count}개`, photos ? `사진 ${photos}장` : '', `장식 ${(gift.ornaments || []).length}개`]
    .filter(Boolean);
  meta.forEach((t, i) => {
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
  $('#treeCap').textContent = `장식 ${(gift.ornaments || []).length}개 · ${who.size}명이 함께`;
  const pill = $('#ddayPill');
  const od = parseDate(gift.openAt) || OPEN_AT;
  if (opened) pill.textContent = `열림 · ${String(od.getMonth() + 1).padStart(2, '0')}.${String(od.getDate()).padStart(2, '0')}`;
  else {
    const c = countdown(od);
    pill.textContent = c.open ? '오늘 개봉' : `D-${c.days}`;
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
    const icon = document.createElement('div');
    icon.className = 'orn-card__icon';
    icon.innerHTML = `<svg viewBox="-24 -30 48 60" aria-hidden="true">${ornamentSVG(o.type)}</svg>`;
    const name = document.createElement('p');
    name.className = 'orn-card__name';
    name.textContent = `${o.by || '친구'} · ${meta.name}`;
    const sub = document.createElement('p');
    if (unlocked) {
      if (o.note) { sub.className = 'orn-card__note'; sub.textContent = o.note; }
    } else {
      sub.className = 'orn-card__lock';
      sub.textContent = opened ? '열쇠를 넣으면 보여요' : '25일에';
    }
    li.appendChild(icon); li.appendChild(name);
    if (sub.textContent) li.appendChild(sub);
    list.appendChild(li);
  });
  $('#ornDesc').textContent = unlocked
    ? `${orns.length}개의 장식이 걸려 있어요.`
    : `${orns.length}개의 장식이 걸려 있어요. 한마디와 사진은 잠겨 있습니다.`;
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
    paintTree();
    paintOrnaments();
    return;
  }
  $('#sealed').hidden = true;
  $('#lockedPanel').hidden = true;
  $('#opened').hidden = false;
  paintTree();
  paintOrnaments();

  const letter = gift.letter && gift.letter.trim() ? gift.letter : buildLetter(gift);
  const paras = letter.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const body = $('#letterBody');
  body.classList.toggle('anim', animate && !REDUCED);
  body.innerHTML = '';
  paras.forEach((p, i) => {
    const node = document.createElement('p');
    node.style.setProperty('--i', String(i));
    if (/^[—–-]\s/.test(p)) node.className = 'is-sign';
    else if (/^P\.?\s?S\.?/i.test(p)) node.className = 'is-ps';
    node.textContent = p;
    body.appendChild(node);
  });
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
    li.appendChild(dot); li.appendChild(date); li.appendChild(card);
    tl.appendChild(li);
  });

  renderQuiz();
  $('#musicBtn').hidden = false;
  if (gift.plan === 'free') $('#musicBtn').classList.add('is-locked');
}

/* ---------------- quiz ---------------- */
let quizState = { qs: [], i: 0, score: 0, answered: false };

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
    d.textContent = '단건 프리미엄으로 바꾸면 이 편지에 맞춘 퀴즈가 열립니다.';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn--ink'; b.style.marginTop = '16px';
    b.textContent = '요금제 보기';
    b.addEventListener('click', () => openPlans({ selected: 'single', reason: '추억 퀴즈와 BGM은 유료 요금제에 포함돼요.' }));
    box.append(t, d, b);
    host.appendChild(box);
    $('#quizDesc').textContent = '지금은 잠겨 있어요.';
    return;
  }
  quizState = { qs: buildQuiz(gift), i: 0, score: 0, answered: false };
  $('#quizDesc').textContent = `총 ${quizState.qs.length}문항. 다 맞히면 정답이에요.`;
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
    const total = qs.length;
    const msg = quizState.score === total ? '완벽해. 하나도 안 틀렸어.'
      : quizState.score >= total - 1 ? '거의 다 맞혔어. 이 정도면 충분히 기억하고 있네.'
        : '이 정도면… 25일에 다시 봐야겠다.';
    const box = document.createElement('div');
    box.className = 'q-result';
    const sc = document.createElement('p');
    sc.className = 'q-result__score';
    sc.textContent = String(quizState.score);
    const sp = document.createElement('span');
    sp.textContent = ` / ${total}`;
    sc.appendChild(sp);
    const t = document.createElement('p');
    t.className = 'q-result__t'; t.textContent = msg;
    const d = document.createElement('p');
    d.className = 'q-result__d'; d.textContent = '퀴즈는 여기까지예요.';
    const r = document.createElement('button');
    r.type = 'button'; r.className = 'btn btn--paper'; r.style.marginTop = '16px';
    r.textContent = '다시 풀기';
    r.addEventListener('click', () => { quizState.i = 0; quizState.score = 0; quizState.answered = false; paintQ(); });
    box.append(sc, t, d, r);
    host.appendChild(box);
    return;
  }
  const q = qs[i];
  const card = document.createElement('div');
  card.className = 'q-card';
  const num = document.createElement('p');
  num.className = 'q-num'; num.textContent = `Q${i + 1} / ${qs.length}`;
  const qt = document.createElement('p');
  qt.className = 'q-text'; qt.textContent = q.q;
  const opts = document.createElement('div');
  opts.className = 'q-opts';
  q.options.forEach((o, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'q-opt'; b.dataset.k = String(k);
    b.textContent = o;
    b.addEventListener('click', () => answerQ(k));
    opts.appendChild(b);
  });
  const fb = document.createElement('div');
  fb.className = 'q-fb';
  fb.setAttribute('aria-live', 'polite');
  card.append(num, qt, opts, fb);
  host.appendChild(card);
  quizState.answered = false;
}

function answerQ(k) {
  if (quizState.answered) return;
  quizState.answered = true;
  const q = quizState.qs[quizState.i];
  const opts = $$('.q-opt', $('#quizHost'));
  const right = k === q.answer;
  if (right) quizState.score++;
  opts.forEach((b, idx) => {
    b.disabled = true;
    if (idx === q.answer) b.classList.add('is-right');
    else if (idx === k) b.classList.add('is-wrong');
    else b.classList.add('is-dim');
  });
  const fb = $('.q-fb', $('#quizHost'));
  const strong = document.createElement('b');
  strong.textContent = right ? '맞았어. ' : '아쉽다. ';
  fb.appendChild(strong);
  fb.appendChild(document.createTextNode(right ? q.ok : q.no));
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'btn btn--sm btn--ink q-next';
  next.textContent = quizState.i + 1 >= quizState.qs.length ? '결과 보기' : '다음 문제';
  next.addEventListener('click', () => { quizState.i++; paintQ(); });
  fb.appendChild(document.createElement('br'));
  fb.appendChild(next);
}

/* ---------------- reveal + lock ---------------- */
function openReveal() {
  const r = $('#reveal');
  r.hidden = false;
  r.classList.remove('is-out');
  $('#revealIntro').hidden = false;
  $('#revealLock').hidden = true;
  const btn = $('#openGift');
  const go = () => {
    if (unlocked) { finishReveal(); return; }
    showLockForm();
  };
  btn.addEventListener('click', go);
  r.addEventListener('click', (e) => { if (e.target === r) { if (unlocked) finishReveal(); } });
  const lb = $('#lockBack');
  lb.addEventListener('click', () => { $('#revealLock').hidden = true; $('#revealIntro').hidden = false; });
  $('#lockForm').addEventListener('submit', (e) => { e.preventDefault(); attemptUnlock(); });
}

function finishReveal() {
  const r = $('#reveal');
  const btn = $('#openGift');
  btn.classList.add('is-pop');
  burstCenter();
  setTimeout(() => {
    r.classList.add('is-out');
    setSession('hangru.revealed.' + (gift.id || 'x'), '1');
    setTimeout(() => { r.hidden = true; }, 650);
    showOpened({ animate: true });
    setTimeout(() => {
      const y = $('#letterCard').getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
    }, 500);
  }, 620);
}

function showLockForm() {
  const r = $('#reveal');
  r.hidden = false;
  $('#revealIntro').hidden = true;
  $('#revealLock').hidden = false;
  const isPin = lock ? lock.type === 'pin' : true;
  $('#lockTitle').textContent = isPin ? '열쇠가 필요해요' : '둘만 아는 질문';
  $('#lockHint').textContent = isPin
    ? '보낸 사람이 정한 4자리 숫자를 넣어주세요.'
    : (lock && lock.question) ? `“${lock.question}”` : '보낸 사람이 정한 정답을 넣어주세요.';
  $('#lockPinInput').hidden = !isPin;
  $('#lockAnsInput').hidden = isPin;
  $('#lockPinInput').value = '';
  $('#lockAnsInput').value = '';
  $('#lockErr').textContent = '';
  setTimeout(() => { (isPin ? $('#lockPinInput') : $('#lockAnsInput')).focus({ preventScroll: true }); }, 250);
  updateCooldown();
}

/* 오답 잠금 (5회 → 30초) */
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
  const btn = $('#lockSubmit');
  const err = $('#lockErr');
  const remain = Math.ceil((st.until - Date.now()) / 1000);
  clearInterval(cdTick);
  if (remain > 0) {
    btn.disabled = true;
    err.textContent = `너무 많이 틀렸어요. ${remain}초 뒤에 다시 시도할 수 있어요.`;
    cdTick = setInterval(() => {
      const left = Math.ceil((st.until - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(cdTick);
        btn.disabled = false;
        err.textContent = '';
        setFailState({ n: 0, until: 0 });
      } else err.textContent = `너무 많이 틀렸어요. ${left}초 뒤에 다시 시도할 수 있어요.`;
    }, 500);
  } else {
    btn.disabled = false;
  }
}

async function attemptUnlock() {
  if (!env) return;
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
  const box = $('#revealLock');
  const btn = $('#lockSubmit');
  box.classList.add('is-busy');
  btn.textContent = '확인 중…';
  const g = await unseal(env, raw);
  box.classList.remove('is-busy');
  btn.textContent = '열기';

  if (g) {
    gift = sanitizeGift(g);
    unlocked = true;
    setFailState({ n: 0, until: 0 });
    if (g.__tampered) { const tb = $('#tamperBar'); if (tb) tb.hidden = false; }
    $('#lockedPanel').hidden = true;
    finishReveal();
    toast('열렸어요');
    return;
  }

  const st = failState();
  st.n += 1;
  if (st.n >= LOCK_MAX_TRIES) { st.until = Date.now() + LOCK_COOLDOWN_MS; st.n = 0; }
  setFailState(st);
  box.classList.remove('is-shake');
  void box.offsetWidth;
  box.classList.add('is-shake');
  $('#lockErr').textContent = st.until
    ? '5번 틀렸어요. 30초 뒤에 다시 시도할 수 있어요.'
    : `열쇠가 맞지 않아요. ${LOCK_MAX_TRIES - st.n}번 더 틀리면 잠시 잠깁니다.`;
  $('#lockPinInput').value = '';
  $('#lockAnsInput').value = '';
  updateCooldown();
}

function burstCenter() {
  if (REDUCED) return;
  const host = document.createElement('div');
  host.className = 'reveal__burst';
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
  $('#previewBtn').addEventListener('click', () => {
    delSession('hangru.revealed.' + (gift.id || 'x'));
    location.href = location.pathname + '?open=1225' + location.hash;
  });
  $('#addOrn').addEventListener('click', openOrnSheet);
  $('#unlockBtn').addEventListener('click', showLockForm);
  $('#replyBtn').addEventListener('click', () => {
    track('reply_create_click');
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
  if (sb) sb.addEventListener('click', openSupport);
}

async function currentUrl() {
  const base = location.href.split('#')[0].split('?')[0];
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
function openOrnSheet() {
  let type = ORNAMENT_TYPES[Math.floor(Math.random() * ORNAMENT_TYPES.length)];
  let photo = '';
  const s = sheet({
    title: '내 추억 오너먼트 달기',
    body: `
      <p class="tiny" style="margin-bottom:14px">트리에 장식 하나가 늘어나요. 사진과 한마디는 열쇠를 가진 사람만 볼 수 있습니다.</p>
      <div class="field">
        <label class="label" for="ornBy">이름 <span class="hint">트리에 이 이름으로 걸려요</span></label>
        <input class="input" id="ornBy" type="text" maxlength="12" placeholder="예) 하늘" autocomplete="off">
      </div>
      <div class="field">
        <label class="label" for="ornNote">한마디 <span class="hint">선택 · 개봉 후 공개</span></label>
        <textarea class="textarea" id="ornNote" maxlength="80" placeholder="지우야, 그날 빵 반쪽은 진짜 컸다." style="min-height:78px"></textarea>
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
      <p class="tiny">친구가 단 장식은 이 링크에 담깁니다. 달고 나서 <b>새 링크</b>를 단체방에 다시 공유하면 트리가 계속 자라요.</p>
    `,
    foot: `<button type="button" class="btn btn--ink btn--block" id="ornSave">트리에 달기</button>`
  });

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
        const p = await fileToPhoto(f, 380, 0.6);
        photo = p.src;
        const slot = s.el.querySelector('#ornPhoto');
        slot.innerHTML = '';
        const img = document.createElement('img');
        img.src = photo; img.alt = '';
        img.style.cssText = 'position:static;width:84px;height:84px;object-fit:cover;border-radius:8px';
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
    gift.ornaments = gift.ornaments || [];
    gift.ornaments.push({ type, by, note, photo, at: todayISO() });
    s.close();
    paintTree(gift.ornaments.length - 1);
    paintOrnaments();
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
      <p class="tiny" style="margin-bottom:12px">트리에 <b>${ORNAMENT_META[type].name}</b>이 하나 늘었어요. 이 링크에 담겼습니다.</p>
      <div class="share-url--short" id="ornUrlShort"></div>
      <p class="share-note" style="margin-top:14px">서버가 없는 MVP라서, 친구가 단 장식은 <b>새 링크</b>로 만들어져요. 이 링크를 단체방에 다시 공유하면 모두의 트리가 됩니다. 편지 본문은 암호화되어 그대로 잠겨 있습니다.</p>`,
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
