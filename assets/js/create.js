/* 디어모먼트 — create wizard */

import { $, $$, esc, store, toast, fileToPhoto, encodeGift, shareLink, copyText, sheet, todayISO, OPEN_AT, fmtDate, weekday } from './core.js';
import { buildLetter, buildQuiz, addressOf, scanText, normalizeLetter } from './letter.js';
import { RULES, polish } from './humanize.js';
import { openPlans } from './plans.js';
import { priceOf, won, PLANS, grantPairCoupon, grantReplyCoupon } from './promos.js';
import { generateLetter } from './ai.js';
import { track } from './analytics.js?v=20261209a';
import { seasonNow, seasonOpenAt } from './season.js';
import { seal, publicPart } from './lock.js';
import { apiAlive, createGift } from './api.js';
import { holdToConfirm } from './hold.js';
import { ringCounter } from './ring.js';
import { downloadOpenIcs } from './ics.js';

/* ---------------- state ---------------- */
function blankEp() { return { date: '', text: '', photo: '', place: '', heart: '' }; }
function fresh(plan = 'free') {
  return {
    v: 1, plan, to: '', from: '', rel: 'friend', nick: { to: '', from: '' },
    tone: 'warm', length: 'medium', groupName: '', episodes: [blankEp(), blankEp(), blankEp()],
    letter: '', letterTouched: false, clean: true, nonce: 0, shared: false
  };
}
const params = new URLSearchParams(location.search);
let state = store.get('draft', null);
if (!state || !state.episodes) state = fresh();
const qPlan = params.get('plan');
if (qPlan && PLANS[qPlan]) state.plan = qPlan;
/* 결제만 하고 만들기 화면을 떠났던 사람 — 저장된 결제 플랜으로 이어서 만든다 */
const paidPlan = store.get('plan', null);
if (!qPlan && paidPlan && PLANS[paidPlan] && state.plan === 'free') state.plan = paidPlan;
if (params.get('coupon') === 'reply') { grantReplyCoupon(); }

const save = debounce(() => store.set('draft', state), 350);
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ---------------- helpers ---------------- */
const photoCount = () => state.episodes.filter(e => e.photo).length;
const filledEps = () => state.episodes.filter(e => e.text && e.text.trim());
const maxPhotos = () => state.plan === 'free' ? 2 : 9;
const maxEps = () => state.plan === 'free' ? 5 : 8;
const isPaid = () => state.plan !== 'free';

let step = 1;

/* ---------------- plan chip ---------------- */
function paintPlan() {
  const p = PLANS[state.plan];
  const pr = priceOf(state.plan);
  $('#planChipName').textContent = p.name;
  $('#planChipPrice').textContent = state.plan === 'free' ? '0원' : won(pr.now) + (p.extra ? '+α' : '');
  $('#groupField').hidden = state.plan !== 'group';
  $('#planNote').textContent = state.plan === 'free'
    ? `무료 체험 · 사진 2장 · 워터마크 · 지금 ${photoCount()}/${maxPhotos()}장`
    : `${p.name} · ${won(pr.now)}${p.extra ? '+α' : ''} · 사진 ${photoCount()}장`;
}
paintPlan();

/* 만들기 화면에 들어왔으면 상단 '바로 만들기' 탭은 더 필요 없다 */
if (state.plan && state.plan !== 'free') store.del('paidPending');

$('#planChip').addEventListener('click', openPlanSheet);
$('#upgradeBtn').addEventListener('click', openPlanSheet);

function openPlanSheet() {
  openPlans({
    selected: state.plan,
    reason: state.plan === 'free' ? '무료 체험은 사진 2장까지예요. 유료로 바꾸면 사진과 기억이 무제한이에요.' : '',
    onConfirm: ({ plan, extra }) => {
      state.plan = plan;
      if (extra) store.set('giftcardExtra', extra);
      store.set('plan', plan);
      paintPlan(); renderEps(); save();
      toast(plan === 'free' ? '무료 체험으로 진행할게요' : '결제 완료 · 계속 만들 수 있어요');
    }
  });
}

/* ---------------- step 1 ---------------- */
$('#to').value = state.to || '';
$('#from').value = state.from || '';
$('#nickTo').value = state.nick.to || '';
$('#nickFrom').value = state.nick.from || '';
$('#groupName').value = state.groupName || '';

[['#to', 'to'], ['#from', 'from'], ['#groupName', 'groupName']].forEach(([sel, key]) => {
  $(sel).addEventListener('input', e => { state[key] = e.target.value.trim(); save(); paintLetterTo(); });
});
[['#nickTo', 'to'], ['#nickFrom', 'from']].forEach(([sel, key]) => {
  $(sel).addEventListener('input', e => { state.nick[key] = e.target.value.trim(); save(); paintLetterTo(); });
});

/* 편지지 머리(누구에게)는 이름을 고칠 때마다 바로 따라간다 */
function paintLetterTo() {
  const el = $('#letterTo');
  if (el) el.textContent = addressOf(state) + '에게';
}

function paintChips(rowSel, attr, value) {
  $$(rowSel + ' .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset[attr] === value)));
}
$('#relRow').addEventListener('click', e => {
  const c = e.target.closest('.chip'); if (!c) return;
  state.rel = c.dataset.rel; paintChips('#relRow', 'rel', state.rel); save();
});
$('#toneRow').addEventListener('click', e => {
  const c = e.target.closest('.chip'); if (!c) return;
  state.tone = c.dataset.tone; paintChips('#toneRow', 'tone', state.tone); save();
  if (state.letterTouched) { state.letterTouched = false; }
});
paintChips('#relRow', 'rel', state.rel);
paintChips('#toneRow', 'tone', state.tone);

$('#fillDemo').addEventListener('click', () => {
  state.to = '지우'; state.from = '민서'; state.rel = 'friend';
  state.nick = { to: '콩이', from: '느티' };
  state.tone = 'warm';
  state.episodes = [
    { date: '2025-03-14', text: '체육관 뒤에서 급식 빵을 반씩 나눠 먹은 날', photo: '', place: '' },
    { date: '2025-11-02', text: '막차 놓쳐서 두 정거장을 걸어오며 수다 떤 날', photo: '', place: '' },
    { date: '2026-06-21', text: '수학여행 방에서 새벽 3시까지 안 자고 떠든 날', photo: '', place: '' }
  ];
  state.letterTouched = false; state.letter = '';
  $('#to').value = state.to; $('#from').value = state.from;
  $('#nickTo').value = state.nick.to; $('#nickFrom').value = state.nick.from;
  paintChips('#relRow', 'rel', state.rel); paintChips('#toneRow', 'tone', state.tone);
  renderEps(); save();
  toast('예시로 채웠어요. 그대로 다음을 눌러보세요.');
});

/* ---------------- step 2 : episodes ---------------- */
const epList = $('#epList');

function epCard(ep, i) {
  const hasPhoto = !!ep.photo && /^data:image\/(jpeg|png);base64,/.test(ep.photo);
  const card = document.createElement('div');
  card.className = 'ep';
  card.dataset.i = String(i);

  const top = document.createElement('div');
  top.className = 'ep__top';
  const no = document.createElement('span');
  no.className = 'ep__no';
  no.textContent = `기억 ${i + 1}${i === 0 ? '' : ' · 선택'}`;
  top.appendChild(no);
  if (i > 0) {
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'ep__del';
    del.dataset.del = String(i);
    del.setAttribute('aria-label', `기억 ${i + 1} 삭제`);
    del.textContent = '삭제';
    top.appendChild(del);
  }

  const grid = document.createElement('div');
  grid.className = 'ep__grid';
  const left = document.createElement('div');

  /* 날짜 — 브라우저 기본 입력은 투명하게 깔고, 보이는 글자는 우리가 쓴다.
     탭하면 그대로 OS 날짜 선택기가 열린다. */
  const dateWrap = document.createElement('div');
  dateWrap.className = 'datefield';
  const date = document.createElement('input');
  date.className = 'datefield__native';
  date.type = 'date';
  date.dataset.f = 'date';
  date.value = ep.date || '';
  date.max = `${OPEN_AT.getFullYear()}-12-25`;
  date.setAttribute('aria-label', `기억 ${i + 1} 날짜`);

  const shown = document.createElement('span');
  shown.className = 'datefield__value' + (ep.date ? '' : ' is-empty');
  shown.dataset.hint = String(i);
  shown.textContent = ep.date ? `${fmtDate(ep.date)} · ${weekday(ep.date)}` : '언제였는지 골라 주세요';

  const cal = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  cal.setAttribute('viewBox', '0 0 24 24');
  cal.setAttribute('width', '17');
  cal.setAttribute('height', '17');
  cal.setAttribute('fill', 'none');
  cal.setAttribute('stroke', 'currentColor');
  cal.setAttribute('stroke-width', '1.6');
  cal.setAttribute('stroke-linecap', 'round');
  cal.setAttribute('aria-hidden', 'true');
  cal.classList.add('datefield__ico');
  cal.innerHTML = '<rect x="4" y="6" width="16" height="14" rx="1.5"/><path d="M4 10.5h16M9 4v3.5M15 4v3.5"/>';

  dateWrap.append(date, shown, cal);

  const ta = document.createElement('textarea');
  ta.className = 'textarea';
  ta.rows = 2;
  ta.maxLength = 90;
  ta.dataset.f = 'text';
  ta.placeholder = '그날 있었던 일을 한 줄로. 예) 체육관 뒤에서 급식 빵을 반씩 나눠 먹은 날';
  ta.setAttribute('aria-label', `기억 ${i + 1} 내용`);
  ta.value = ep.text || '';

  /* 기억마다 그때 느낀 마음을 한 줄 — 선택. 편지에 자연스럽게 녹아 들어간다. */
  const heart = document.createElement('input');
  heart.className = 'input ep__heart';
  heart.type = 'text';
  heart.maxLength = 60;
  heart.dataset.f = 'heart';
  heart.placeholder = '그때 내 마음은? (선택)';
  heart.setAttribute('aria-label', `기억 ${i + 1} 그때 내 마음`);
  heart.value = ep.heart || '';

  left.appendChild(dateWrap); left.appendChild(ta); left.appendChild(heart);

  const photoWrap = document.createElement('div');
  photoWrap.className = 'ep__photo';
  const slot = document.createElement('button');
  slot.type = 'button';
  slot.className = 'photo-slot';
  slot.dataset.photo = String(i);
  slot.setAttribute('aria-label', `기억 ${i + 1} 사진 ${hasPhoto ? '바꾸기' : '추가'}`);
  if (hasPhoto) {
    const img = document.createElement('img');
    img.src = ep.photo;
    img.alt = '';
    const x = document.createElement('span');
    x.className = 'photo-slot__x';
    x.dataset.rmphoto = String(i);
    x.setAttribute('role', 'button');
    x.setAttribute('aria-label', '사진 삭제');
    x.textContent = '✕';
    slot.appendChild(img); slot.appendChild(x);
  } else {
    const plus = document.createElement('span');
    plus.className = 'photo-slot__plus';
    plus.textContent = '+';
    const lb = document.createElement('span');
    lb.className = 'photo-slot__label';
    lb.textContent = '사진';
    slot.appendChild(plus); slot.appendChild(lb);
  }
  if (hasPhoto) slot.classList.add('has-photo');
  photoWrap.appendChild(slot);

  /* 사진은 선택 — 칸 옆에 지금 몇 장인지 작게 적어 둔다 */
  const cap = document.createElement('span');
  cap.className = 'ep__photo-hint';
  cap.textContent = hasPhoto ? `사진 ${photoCount()}/${maxPhotos()}장` : '사진 없이도 돼요';
  photoWrap.appendChild(cap);

  grid.appendChild(left); grid.appendChild(photoWrap);
  card.appendChild(top); card.appendChild(grid);
  return card;
}

function renderEps() {
  epList.innerHTML = '';
  state.episodes.forEach((ep, i) => epList.appendChild(epCard(ep, i)));
  const addBtn = $('#addEp');
  const full = state.episodes.length >= maxEps();
  addBtn.disabled = full;
  addBtn.textContent = full ? `기억은 ${maxEps()}개까지 담을 수 있어요` : '+ 기억 하나 더';
  paintPlan();
  updateQuiz();
}
renderEps();

epList.addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f) return;
  const card = e.target.closest('.ep'); if (!card) return;
  state.episodes[+card.dataset.i][f] = e.target.value;
  if (!state.letterTouched) state.letter = '';
  if (f === 'date') {
    const hint = card.querySelector('[data-hint]');
    if (hint) {
      hint.textContent = e.target.value ? `${fmtDate(e.target.value)} · ${weekday(e.target.value)}` : '언제였는지 골라 주세요';
      hint.classList.toggle('is-empty', !e.target.value);
    }
  }
  save();
  updateQuiz();
});

epList.addEventListener('click', e => {
  const rm = e.target.closest('[data-rmphoto]');
  if (rm) {
    e.preventDefault(); e.stopPropagation();
    state.episodes[+rm.dataset.rmphoto].photo = '';
    renderEps(); save(); return;
  }
  const slot = e.target.closest('[data-photo]');
  if (slot) pickPhoto(+slot.dataset.photo);
});

function pickPhoto(i) {
  if (photoCount() >= maxPhotos()) {
    if (!state.episodes[i].photo) {
      openPlans({
        selected: 'single',
        reason: `무료 체험은 사진 ${maxPhotos()}장까지예요. 단건 프리미엄으로 바꾸면 사진이 무제한이에요.`,
        onConfirm: ({ plan }) => { state.plan = plan; paintPlan(); renderEps(); save(); }
      });
      return;
    }
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.className = 'file-input';
  inp.setAttribute('aria-hidden', 'true');
  inp.style.display = 'none';
  document.body.appendChild(inp);
  inp.addEventListener('change', async () => {
    const file = inp.files && inp.files[0];
    if (!file) return;
    try {
      toast('사진을 줄이는 중…', 900);
      const p = await fileToPhoto(file, 420, 0.6);
      state.episodes[i].photo = p.src;
      renderEps(); save();
      toast('사진을 담았어요');
    } catch (err) {
      toast('사진을 읽지 못했어요. 다른 파일로 해보세요.');
    } finally {
      inp.remove();
    }
  });
  inp.click();
}

$('#addEp').addEventListener('click', () => {
  if (state.episodes.length >= maxEps()) return;
  state.episodes.push(blankEp());
  renderEps(); save();
  const cards = $$('.ep');
  const last = cards[cards.length - 1];
  if (last) { last.querySelector('textarea').focus(); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
});

/* ---------------- step nav ---------------- */
function go(n) {
  if (n > step) {
    if (step === 1) {
      if (!state.to) { toast('받는 사람 이름을 적어주세요'); $('#to').focus(); return; }
      if (!state.from) { toast('보내는 사람 이름을 적어주세요'); $('#from').focus(); return; }
    }
    if (step === 2 && !filledEps().length) { toast('기억을 한 줄은 적어주세요'); epList.querySelector('textarea').focus(); return; }
  }
  step = n;
  $$('.panel').forEach(p => { p.hidden = +p.dataset.step !== n; });
  $$('.wizsteps li').forEach(li => {
    const k = +li.dataset.ws;
    li.classList.toggle('is-on', k === n);
    li.classList.toggle('is-done', k < n);
  });
  $('#wizBar').style.transform = 'scaleX(' + (n === 1 ? .33 : n === 2 ? .66 : 1) + ')';
  moveStepPill();
  if (n === 3) {
    try {
      if (!sessionStorage.getItem('hangru.hold.demo')) {
        sessionStorage.setItem('hangru.hold.demo', '1');
        setTimeout(() => makeHold.demo(), 700);
      }
    } catch (e) {}
    if (state.letter) { ta.value = state.letter; autosize(); }
    else if (genStatus) { genStatus.textContent = '받는 사람 · 관계 · 말투 · 기억 세 줄로 편지를 써요.'; }
    paintLetterMeta();
    renderQuiz();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('[data-next]').forEach(b => b.addEventListener('click', () => go(+b.dataset.next)));
$$('[data-prev]').forEach(b => b.addEventListener('click', () => go(+b.dataset.prev)));

/* ---------------- step 3 : letter ---------------- */
const ta = $('#letterText');
const letterRing = ringCounter($('#letterRing'), { max: 3000, warn: 0.9, size: 26, srLabel: '편지' });

function autosize() {
  ta.style.height = 'auto';
  ta.style.height = Math.max(340, ta.scrollHeight + 8) + 'px';
}
function paintLetterMeta() {
  const sc = scanText(ta.value);
  const badge = $('#clicheBadge');
  if (sc.total) {
    badge.textContent = `문장 다듬기 · ${sc.total}곳`;
    badge.classList.add('is-warn');
  } else {
    badge.textContent = '문장 다듬기 · 깨끗해요';
    badge.classList.remove('is-warn');
  }
  $('#letterCount').textContent = `${ta.value.replace(/\s/g, '').length}자`;
  if (letterRing) letterRing.set(ta.value.length);
  paintLetterTo();

  /* 적어 주신 기억만 썼다는 신뢰 문구 — 편지가 있을 때만 보인다 */
  const trust = $('.letter-trust');
  if (trust) trust.hidden = !ta.value.trim();
}

$('#regen').addEventListener('click', () => {
  runGenerate({ regenerate: true });
});
ta.addEventListener('input', () => {
  state.letter = ta.value;
  state.letterTouched = true;
  autosize(); paintLetterMeta(); save();
});
$('#restoreLetter').addEventListener('click', () => {
  runGenerate({ regenerate: true });
});

/* quiz preview */
function updateQuiz() {
  const qs = buildQuiz(state);
  const n = $('#quizCount');
  if (n) n.textContent = qs.length;
  const body = $('#quizBody');
  if (body) {
    body.innerHTML = qs.map((q, i) => `
      <div class="qp">
        <p class="qp__q">${i + 1}. ${esc(q.q)}</p>
        <p class="qp__a"><span class="qp__k">${q.kind === 'short' ? '단답형' : '서술형'}</span>${
          q.kind === 'short'
            ? `정답 · ${esc((q.accept && q.accept[0]) || '')}`
            : '받는 사람이 한 줄로 적어요'
        }</p>
      </div>`).join('') || '<p class="tiny">기억을 더 쓰면 퀴즈가 만들어져요.</p>';
  }
}
function renderQuiz() { updateQuiz(); }
$('#quizToggle').addEventListener('click', e => {
  const btn = e.currentTarget;
  const open = btn.getAttribute('aria-expanded') === 'true';
  btn.setAttribute('aria-expanded', String(!open));
  $('#quizBody').hidden = open;
});

/* ---------------- 분량 슬라이딩 필 ---------------- */
const LEN_ORDER = ['short', 'medium', 'long'];
const lenRow = $('#lenRow');
function paintLen() {
  if (!lenRow) return;
  const cur = LEN_ORDER.includes(state.length) ? state.length : 'medium';
  lenRow.style.setProperty('--i', String(LEN_ORDER.indexOf(cur)));
  lenRow.querySelectorAll('[data-len]').forEach((b) => {
    const on = b.dataset.len === cur;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
}
paintLen();
if (lenRow) {
  lenRow.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-len]');
    if (!b) return;
    const next = b.dataset.len;
    if (next === (state.length || 'medium')) return;
    state.length = next;
    paintLen();
    save();
    track('letter_length', { length: next });
    /* 미리보기를 그 분량으로 바로 다시 쓴다 */
    if (filledEps().length) await runGenerate({ regenerate: true });
  });
}

/* ---------------- 편지 생성 — 버튼 한 번 ---------------- */
const genBtn = $('#generateBtn');
const genStatus = $('#genStatus');
let generating = false;

function typeIn(text) {
  return new Promise((resolve) => {
    const s = String(text || '');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || s.length < 60) { ta.value = s; autosize(); resolve(); return; }
    const step = Math.max(2, Math.ceil(s.length / 70));
    let i = 0;
    const timer = setInterval(() => {
      i = Math.min(s.length, i + step);
      ta.value = s.slice(0, i);
      autosize();
      if (i >= s.length) { clearInterval(timer); resolve(); }
    }, 16);
  });
}

async function runGenerate({ regenerate = false } = {}) {
  if (generating) return;
  /* 편지가 이미 있으면 같은 버튼을 다시 눌렀을 때 새 문장으로 다시 쓴다 */
  if (!regenerate && ta.value.trim().length > 40) regenerate = true;
  if (!state.to) { toast('받는 사람 이름을 먼저 적어주세요'); go(1); return; }
  if (!filledEps().length) { toast('기억을 한 줄은 적어주세요'); go(2); return; }

  generating = true;
  state.letterTouched = false;
  if (regenerate) state.nonce = (state.nonce || 0) + 1;

  const label = genBtn.textContent;
  genBtn.disabled = true;
  genBtn.textContent = regenerate ? '다시 쓰는 중…' : '편지를 쓰는 중…';
  genStatus.classList.add('is-busy');
  genStatus.textContent = '적어주신 기억을 읽고 있어요…';
  ta.value = '';
  autosize();
  const trustEl = $('.letter-trust');
  if (trustEl) trustEl.hidden = true;

  let res = { ok: false };
  try {
    res = await generateLetter({
      gift: { ...state, nonce: state.nonce || 0 },
      onDelta(text) { if (text && text.length > 60) { ta.value = text; autosize(); } }
    });
  } catch (e) {
    res = { ok: false };
  }

  /* 어떤 경우에도 버튼이 '쓰는 중…'에 멈추지 않게 한다 */
  try {
    const text = normalizeLetter(
      res.ok && res.text ? res.text : buildLetter(state, { nonce: state.nonce, clean: state.clean }),
      state.from
    );
    ta.value = '';
    await typeIn(text);
    state.letter = ta.value;
    state.letterTouched = true;
    autosize(); paintLetterMeta(); save();
  } catch (e) {
    console.error('[create] letter failed', e);
    res = { ok: false, failed: true };
  }

  generating = false;
  genBtn.disabled = false;
  genBtn.textContent = label;
  genStatus.classList.remove('is-busy');
  genStatus.textContent = res.failed
    ? '편지를 쓰지 못했어요. 한 번 더 눌러 주세요.'
    : res.ok && res.source === 'server'
      ? '적어주신 기억으로 썼어요.'
      : '기억 세 줄로 썼어요.';
  updateQuiz();
}

if (genBtn) genBtn.addEventListener('click', () => runGenerate());

/* 문장 점검 시트 */
$('#clicheBadge').addEventListener('click', () => {
  const sc = scanText(ta.value);
  const rows = RULES.map(r => {
    const hit = sc.hits.find(h => h.id === r.id);
    return `<li class="${hit ? 'is-hit' : ''}">
      <span class="pat-no">${String(r.id).padStart(2, '0')}</span>
      <span class="pat-name">${r.name}</span>
      <span class="pat-hint">${r.hint}</span>
      <b class="pat-count">${hit ? hit.count + '곳' : '—'}</b>
    </li>`;
  }).join('');
  sheet({
    title: '뻔한 표현 점검',
    body: `
      <p class="tiny" style="margin-bottom:12px">편지에 자주 나오는 뻔한 표현을 찾아내요. 걸린 문장은 지우지 않고 담백한 말로 바꿔요.</p>
      <div class="pat-sum ${sc.total ? 'is-warn' : ''}">
        <b>${sc.total}</b><span>곳 · ${sc.total ? '지금 편지에서 찾았어요' : '지금 편지는 깨끗해요'}</span>
      </div>
      <ul class="pat-list">${rows}</ul>
      <p class="tiny" style="margin-top:12px">사실은 건드리지 않아요. 별명이나 날짜, 사건 단어는 그대로 둬요.</p>`,
    foot: sc.total ? `<button type="button" class="btn btn--ink btn--block" id="patFix">한 번에 다듬기</button>` : ''
  });
  const w = document.querySelector('.sheet-wrap:last-of-type');
  const fix = w && w.querySelector('#patFix');
  if (fix) fix.addEventListener('click', () => {
    const r = polish(ta.value);
    ta.value = r.text;
    state.letter = r.text;
    state.letterTouched = true;
    autosize(); paintLetterMeta(); save();
    toast(`표현 ${r.before}곳을 ${r.after}곳으로 줄였어요`);
    w.querySelector('.sheet-x').click();
  });
});

$('#cleanToggle').addEventListener('change', e => {
  state.clean = e.target.checked;
  const cur = ta.value.trim();
  if (!cur) { save(); return; }
  if (state.clean) {
    const r = polish(cur);
    ta.value = r.text;
    state.letter = r.text;
    autosize(); paintLetterMeta();
    toast('뻔한 표현을 걷어냈어요');
  } else {
    toast('다듬기를 껐어요. 지금 문장 그대로 둘게요');
  }
  save();
});

/* ---------------- 둘만 보는 잠금 ---------------- */
const lockCfg = { type: 'pin' };

$('#lockType').addEventListener('click', e => {
  const b = e.target.closest('[data-lock]'); if (!b) return;
  lockCfg.type = b.dataset.lock;
  $$('#lockType .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.lock === lockCfg.type)));
  $('#lockPin').hidden = lockCfg.type !== 'pin';
  $('#lockQ').hidden = lockCfg.type !== 'q';
  if (lockCfg.type === 'q') setTimeout(() => $('#qText').focus({ preventScroll: true }), 120);
});
$('#pin1').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
$('#pin2').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });

function lockSecret() {
  return lockCfg.type === 'pin' ? $('#pin1').value : $('#qAnswer').value;
}
function validateLock() {
  if (lockCfg.type === 'pin') {
    const a = $('#pin1').value, b = $('#pin2').value;
    if (!/^\d{4}$/.test(a)) { toast('열쇠는 숫자 4자리로 정해주세요'); $('#pin1').focus(); return false; }
    if (a !== b) { toast('두 번 입력한 숫자가 달라요'); $('#pin2').focus(); return false; }
    if (/^(\d)\1{3}$/.test(a) || a === '1234' || a === '0000') {
      toast('쉽게 맞힐 수 있는 숫자예요. 다른 숫자로 바꿔보세요');
      $('#pin1').focus(); return false;
    }
    return true;
  }
  if (!$('#qText').value.trim()) { toast('질문을 적어주세요'); $('#qText').focus(); return false; }
  if (!$('#qAnswer').value.trim()) { toast('정답을 적어주세요'); $('#qAnswer').focus(); return false; }
  return true;
}

/* ---------------- publish ---------------- */
function uid() { return Math.random().toString(36).slice(2, 8); }
function isoOf(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function collect() {
  const eps = state.episodes.filter(e => e.text && e.text.trim());
  return {
    v: 1,
    id: uid(),
    title: state.groupName && state.plan === 'group' ? state.groupName : `${state.to}에게 가는 트리`,
    to: state.to,
    from: state.from,
    rel: state.rel,
    nick: state.nick,
    tone: state.tone,
    length: state.length || 'medium',
    plan: state.plan,
    groupName: state.groupName || '',
    episodes: eps,
    letter: state.letter || ta.value,
    openAt: isoOf(seasonOpenAt(seasonNow())),
    ornaments: [{ type: 'bauble', by: state.from || '나', note: '', at: todayISO() }],
    created: todayISO()
  };
}

/* 봉인 — 꾹 눌러서 확인(900ms) → 스피너 → 초록 체크 → 링크 시트 */
function canPublish() {
  if (!state.to || !state.from) { toast('이름을 먼저 적어주세요'); go(1); return false; }
  if (!filledEps().length) { toast('기억을 한 줄은 적어주세요'); go(2); return false; }
  if (!validateLock()) return false;
  return true;
}

const makeHold = holdToConfirm($('#makeLink'), {
  duration: 900,
  beforeStart: canPublish,
  onComplete: () => publishGift(makeHold)
});

async function publishGift(hold, { upgraded = false } = {}) {
  state.letter = ta.value;
  const gift = collect();

  hold.setBusy('암호화하는 중…');
  let code;
  try {
    code = await seal(gift, {
      type: lockCfg.type,
      pin: $('#pin1').value,
      question: $('#qText').value.trim(),
      answer: $('#qAnswer').value.trim()
    });
  } catch (e) {
    hold.fail('다시 시도');
    toast('암호화에 실패했어요. 다시 시도해 주세요.');
    setTimeout(() => hold.reset(), 1000);
    return;
  }

  /* ① 서버에 암호문을 맡기고 8자리 짧은 링크를 받는다. 실패하면 ② 기존 #gift= 링크로 폴백 */
  let published = null;
  let publishErr = '';
  try {
    if (await apiAlive()) {
      hold.setBusy('서버에 올리는 중…');
      published = await createGift({
        publicData: publicPart(gift),
        encryptedPayload: code,
        auth: {
          type: lockCfg.type === 'q' ? 'question' : 'pin',
          key: lockSecret(),
          hint: lockCfg.type === 'q' ? $('#qText').value.trim() : 'PIN 4자리'
        },
        openAt: gift.openAt
      });
    }
  } catch (e) {
    published = null;
    publishErr = (e && (e.status === 413 || e.code === 'payload_too_large')) ? 'too-large' : 'error';
  }

  const base = location.href.replace(/create\.html.*$/, '').replace(/index\.html.*$/, '');
  const shortId = published && published.id ? String(published.id) : '';
  const url = shortId ? base + 'gift.html?id=' + shortId : base + 'gift.html#gift=' + code;

  /* 보낸 사람 미리보기용 열쇠는 세션에만 둔다 (URL·localStorage 에 남기지 않음) */
  try {
    sessionStorage.setItem('hangru.preview.' + gift.id, lockSecret());
    if (shortId) {
      sessionStorage.setItem('hangru.previewkey.' + shortId, lockSecret());
      if (published.manageToken) store.set('manage.' + shortId, published.manageToken);
    }
  } catch (e) {}
  track('create_complete', { giftId: shortId || gift.id });

  hold.success('봉인했어요');
  await new Promise(r => setTimeout(r, 460));
  hold.reset();
  openShare(url, gift, { shortId, reason: shortId ? '' : publishErr, upgraded });
}

function openShare(url, gift, meta = {}) {
  const short = !!meta.shortId;
  const kb = Math.round(url.length / 1024);
  const weight = kb < 8 ? '가벼움' : kb < 40 ? '보통' : '무거움';

  /* 무료/유료 차이 한 줄 — 요금제에 적힌 조건과 같은 말로 적는다 */
  const paidPrice = won(priceOf('single').now);
  /* 무료로 먼저 만들어 보고, 마음에 들면 같은 열쇠로 워터마크 없이 다시 봉인한다 */
  const planLine = gift.plan === 'free'
    ? `
      <div class="share-up">
        <p class="share-up__t"><b>무료 체험으로 만들었어요</b><span>받는 편지 아래에 '무료 체험으로 만든 편지'라고 작게 남아요.</span></p>
        <button type="button" class="btn btn--paper btn--block" id="upgradeSend">${esc(paidPrice)}에 워터마크 없이 보내기</button>
        <p class="share-up__d">같은 편지·같은 열쇠로 다시 봉인해서 새 링크를 드려요. 사진·기억 무제한, 퀴즈·BGM도 열려요.</p>
      </div>`
    : `
      <p class="share-plan">
        <b>${esc(PLANS[gift.plan] ? PLANS[gift.plan].name : gift.plan)}</b>
        <span>사진·기억 무제한 · 추억 퀴즈·BGM 포함</span>
      </p>`;

  const s = sheet({
    title: short ? '선물 링크 · 짧은 주소' : '선물 링크',
    body: `
      <div class="share-sheet__lead">
        <p class="share-sheet__t">${esc(gift.to)}에게 가는 트리가 완성됐어요</p>
        <p class="tiny">링크를 복사해서 카톡·문자로 보내면 돼요.${short ? ' 8자리 주소라 어디서나 잘리지 않아요.' : ''}</p>
      </div>
      <div class="share-url" id="shareUrl">${esc(url)}</div>
      <div class="share-meta"><span>${short ? '짧은 링크 · 서버 저장됨' : `링크 무게 · ${weight} (${kb}KB)`}</span><span>사진 ${photoCount()}장</span></div>
      ${planLine}
      ${meta.upgraded ? '<p class="share-up__d share-up__d--swap">워터마크 없는 새 링크예요. 앞서 무료 링크를 보냈다면 이 링크를 다시 보내 주세요.</p>' : ''}
      <div class="calcard" id="calCard">
        <span class="calcard__ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/><path d="M9 14.2l2 2 4-4"/></svg>
        </span>
        <div class="calcard__t">
          <b>12월 25일 0시 개봉 알림을 캘린더에 넣어 둘까요?</b>
          <span>받는 분과 나, 둘 다 잊지 않게요.</span>
        </div>
        <button type="button" class="btn btn--sm btn--paper" id="calBtn">캘린더에 넣기</button>
      </div>
      <div class="share-actions">
        <button type="button" class="btn btn--ink" id="copyLink">링크 복사</button>
        <button type="button" class="btn btn--paper" id="nativeShare">공유하기</button>
      </div>
      <button type="button" class="btn btn--ghost btn--block" id="previewOpen">받는 사람 화면 미리보기 (25일 열림)</button>
      <div class="share-lock">
        <div class="share-lock__l">
          <b>둘만 보는 잠금</b>
          <span>${lockCfg.type === 'pin' ? '숫자 4자리' : '질문 · ' + esc($('#qText').value.trim())}</span>
        </div>
        <button type="button" class="btn btn--sm btn--paper" id="copyKey">열쇠 복사</button>
      </div>
      <p class="share-note">링크를 공유하면 <b>1,000원 할인권</b>이 적립돼요. 받은 사람이 <b>나도 선물 만들기</b>를 누르면 그쪽에도 1,000원이 적용돼요.</p>
      ${!short ? `<p class="tiny" style="margin-top:10px">${meta.reason === 'too-large'
        ? '사진이 많아 이번 선물은 긴 링크로 만들었어요. 사진 수를 줄이면 8자리 짧은 링크로 만들 수 있어요.'
        : '서버에 연결하지 못해 사진·편지가 링크 안에 담겼어요. 일부 메신저는 긴 링크를 자를 수 있어요.'}</p>` : ''}
    `,
    foot: `<a class="btn btn--ink btn--block" id="openMine" href="${short ? `gift.html?open=1225&id=${encodeURIComponent(meta.shortId)}` : `gift.html?open=1225#gift=${encodeURIComponent(url.split('#gift=')[1])}`}">내 트리 미리 열어보기</a>`
  });
  const grant = () => {
    if (state.shared) return;
    state.shared = true;
    grantPairCoupon();
    track('share_click');
    save();
  };
  s.el.querySelector('#copyLink').addEventListener('click', async () => {
    grant();
    const btn = s.el.querySelector('#copyLink');
    const originalHTML = btn.innerHTML;
    let restoreTimer = null;
    const restore = () => { btn.innerHTML = originalHTML; btn.classList.remove('is-copied'); };
    try {
      await copyText(url);
      if (restoreTimer) clearTimeout(restoreTimer);
      btn.classList.add('is-copied');
      btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:5px"><polyline points="20 6 9 17 4 12"></polyline></svg>복사했어요';
      restoreTimer = setTimeout(restore, 1600);
    } catch (e) { toast('링크가 길어 자동 복사가 안 됐어요. 길게 눌러 복사해 주세요.'); }
  });
  s.el.querySelector('#nativeShare').addEventListener('click', async () => {
    const r = await shareLink(url, `${gift.to}에게 가는 트리`, '12월 25일에 열리는 선물이야.');
    if (r === 'copied') toast('링크를 복사했어요');
    grant();
  });
  const upBtn = s.el.querySelector('#upgradeSend');
  if (upBtn) upBtn.addEventListener('click', () => {
    track('upgrade_click', { from: 'share', giftId: meta.shortId || gift.id });
    openPlans({
      selected: 'single',
      reason: '워터마크 없이 보내고, 사진·기억도 무제한으로 쓸 수 있어요.',
      onConfirm: async ({ plan, extra }) => {
        if (!plan || plan === 'free') return;
        state.plan = plan;
        if (extra) store.set('giftcardExtra', extra);
        store.set('plan', plan);
        store.del('paidPending');   /* 바로 다시 봉인하므로 '바로 만들기' 탭은 필요 없다 */
        paintPlan(); renderEps(); save();
        s.close();
        toast('워터마크 없이 다시 봉인할게요');
        await publishGift(makeHold, { upgraded: true });
      }
    });
  });
  const keyBtn = s.el.querySelector('#copyKey');
  if (keyBtn) keyBtn.addEventListener('click', async () => {
    const label = lockCfg.type === 'pin'
      ? `디어모먼트 열쇠: ${$('#pin1').value}`
      : `디어모먼트 열쇠 — 질문: ${$('#qText').value.trim()} / 정답: ${$('#qAnswer').value.trim()}`;
    try { await copyText(label); toast('열쇠를 복사했어요'); } catch (e) { toast('복사하지 못했어요'); }
  });
  const calBtn = s.el.querySelector('#calBtn');
  if (calBtn) calBtn.addEventListener('click', () => {
    try {
      downloadOpenIcs({ to: gift.to, from: gift.from, id: gift.id, date: gift.openAt });
      calBtn.textContent = '캘린더에 넣었어요';
      calBtn.disabled = true;
      toast('캘린더 파일을 내려받았어요');
    } catch (e) { toast('캘린더 파일을 만들지 못했어요'); }
  });
  s.el.querySelector('#previewOpen').addEventListener('click', () => {
    s.close();
    location.href = meta.shortId
      ? 'gift.html?open=1225&id=' + encodeURIComponent(meta.shortId)
      : 'gift.html?open=1225#gift=' + url.split('#gift=')[1];
  });
}

track('visit');
track('create_start');

/* sliding step indicator */
function moveStepPill() {
  const ol = $('.wizsteps');
  if (!ol) return;
  const pill = ol.querySelector('.wizsteps__pill');
  const active = ol.querySelector('li.is-on');
  if (!pill || !active) return;
  const place = () => {
    const w = active.offsetWidth;
    if (!w) return false;
    pill.style.width = w + 'px';
    pill.style.height = active.offsetHeight + 'px';
    pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    return true;
  };
  if (!place()) requestAnimationFrame(place);
}
(function initStepPill() {
  const ol = $('.wizsteps');
  if (!ol || ol.querySelector('.wizsteps__pill')) return;
  const pill = document.createElement('i');
  pill.className = 'wizsteps__pill';
  pill.setAttribute('aria-hidden', 'true');
  const active = ol.querySelector('li.is-on');
  if (active && active.offsetWidth) {
    pill.style.width = active.offsetWidth + 'px';
    pill.style.height = active.offsetHeight + 'px';
    pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
  }
  ol.prepend(pill);
  ol.classList.add('has-pill');
  moveStepPill();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveStepPill);
})();
let pillResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(pillResizeTimer);
  pillResizeTimer = setTimeout(moveStepPill, 60);
});

/* restore step-specific UI on load */
if (state.letter) { ta.value = state.letter; }
paintLetterMeta();
