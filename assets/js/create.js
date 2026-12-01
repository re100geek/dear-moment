/* 디어모먼트 — create wizard */

import { $, $$, esc, store, toast, fileToPhoto, encodeGift, shareLink, copyText, sheet, todayISO, OPEN_AT, fmtDate, weekday } from './core.js';
import { buildLetter, buildQuiz, buildGeneric, countCliche, deCliche, addressOf, scanText } from './letter.js';
import { RULES, polish } from './humanize.js';
import { openPlans } from './plans.js';
import { priceOf, won, PLANS, grantPairCoupon, grantReplyCoupon } from './promos.js';
import { getKey, setKey, clearKey, getModel, setModel, FREE_MODELS, generateLetter, DEFAULT_MODEL } from './openrouter.js';
import { track } from './analytics.js';
import { seasonNow, seasonOpenAt } from './season.js';
import { seal } from './lock.js';

/* ---------------- state ---------------- */
function blankEp() { return { date: '', text: '', photo: '', place: '' }; }
function fresh(plan = 'free') {
  return {
    v: 1, plan, to: '', from: '', rel: 'friend', nick: { to: '', from: '' },
    tone: 'warm', groupName: '', episodes: [blankEp(), blankEp(), blankEp()],
    letter: '', letterTouched: false, clean: true, nonce: 0, shared: false
  };
}
const params = new URLSearchParams(location.search);
let state = store.get('draft', null);
if (!state || !state.episodes) state = fresh();
const qPlan = params.get('plan');
if (qPlan && PLANS[qPlan]) state.plan = qPlan;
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

$('#planChip').addEventListener('click', openPlanSheet);
$('#upgradeBtn').addEventListener('click', openPlanSheet);

function openPlanSheet() {
  openPlans({
    selected: state.plan,
    reason: state.plan === 'free' ? '무료 체험은 사진 2장까지예요. 유료로 바꾸면 사진과 기억이 무제한이 됩니다.' : '',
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
  $(sel).addEventListener('input', e => { state[key] = e.target.value.trim(); save(); });
});
[['#nickTo', 'to'], ['#nickFrom', 'from']].forEach(([sel, key]) => {
  $(sel).addEventListener('input', e => { state.nick[key] = e.target.value.trim(); save(); });
});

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

  const date = document.createElement('input');
  date.className = 'input input--date';
  date.type = 'date';
  date.dataset.f = 'date';
  date.value = ep.date || '';
  date.max = `${OPEN_AT.getFullYear()}-12-25`;
  date.setAttribute('aria-label', `기억 ${i + 1} 날짜`);

  const hint = document.createElement('span');
  hint.className = 'ep__date-hint';
  hint.dataset.hint = String(i);
  hint.textContent = ep.date ? `${fmtDate(ep.date)} · ${weekday(ep.date)}` : '날짜를 고르면 편지에 그대로 들어가요';

  const ta = document.createElement('textarea');
  ta.className = 'textarea';
  ta.rows = 2;
  ta.maxLength = 90;
  ta.dataset.f = 'text';
  ta.placeholder = '그날 있었던 일을 한 줄로. 예) 체육관 뒤에서 급식 빵을 반씩 나눠 먹은 날';
  ta.setAttribute('aria-label', `기억 ${i + 1} 내용`);
  ta.value = ep.text || '';

  left.appendChild(date); left.appendChild(hint); left.appendChild(ta);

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
    lb.textContent = '사진';
    slot.appendChild(plus); slot.appendChild(lb);
  }
  photoWrap.appendChild(slot);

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
    if (hint) hint.textContent = e.target.value ? `${fmtDate(e.target.value)} · ${weekday(e.target.value)}` : '날짜를 고르면 편지에 그대로 들어가요';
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
        reason: `무료 체험은 사진 ${maxPhotos()}장까지예요. 단건 프리미엄으로 바꾸면 사진이 무제한입니다.`,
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
      const p = await fileToPhoto(file, 460, 0.66);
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
  $('#wizBar').style.width = (n === 1 ? 33 : n === 2 ? 66 : 100) + '%';
  if (n === 3) { ensureLetter(); renderQuiz(); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('[data-next]').forEach(b => b.addEventListener('click', () => go(+b.dataset.next)));
$$('[data-prev]').forEach(b => b.addEventListener('click', () => go(+b.dataset.prev)));

/* ---------------- step 3 : letter ---------------- */
const ta = $('#letterText');

function autosize() {
  ta.style.height = 'auto';
  ta.style.height = Math.max(340, ta.scrollHeight + 8) + 'px';
}
function paintLetterMeta() {
  const sc = scanText(ta.value);
  const badge = $('#clicheBadge');
  if (sc.total) {
    badge.textContent = `AI 티 ${sc.total}곳 · 눌러서 보기`;
    badge.classList.add('is-warn');
  } else {
    badge.textContent = 'AI 티 0곳 · 37패턴 통과';
    badge.classList.remove('is-warn');
  }
  $('#letterCount').textContent = `${ta.value.replace(/\s/g, '').length}자`;
  $('#letterTo').textContent = addressOf(state) + '에게';
}

function ensureLetter(force = false) {
  if (!force && state.letterTouched && state.letter) {
    /* the writer edited it — keep their words */
  } else {
    state.letter = state.clean ? buildLetter(state, { nonce: state.nonce }) : buildGeneric(state);
    state.letterTouched = false;
  }
  ta.value = state.letter;
  autosize(); paintLetterMeta();
}
$('#regen').addEventListener('click', () => {
  state.nonce = (state.nonce || 0) + 1;
  ensureLetter(true);
  toast('다시 썼어요');
});
ta.addEventListener('input', () => {
  state.letter = ta.value;
  state.letterTouched = true;
  autosize(); paintLetterMeta(); save();
});
$('#restoreLetter').addEventListener('click', () => {
  state.letterTouched = false;
  ensureLetter(true);
});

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
    title: '한국어 AI 티 필터',
    body: `
      <p class="tiny" style="margin-bottom:12px">IsaacEryn/humanizer-ko 의 37패턴 중 편지에 실제로 나타나는 ${RULES.length}가지를 검사합니다. 걸린 표현은 문장을 지우지 않고 담백한 말로 바꿉니다.</p>
      <div class="pat-sum ${sc.total ? 'is-warn' : ''}">
        <b>${sc.total}</b><span>곳 · ${sc.total ? '지금 편지에서 찾았어요' : '지금 편지는 통과했어요'}</span>
      </div>
      <ul class="pat-list">${rows}</ul>
      <p class="tiny" style="margin-top:12px">사실은 건드리지 않습니다. 별명·날짜·사건 단어는 그대로 둡니다.</p>`,
    foot: sc.total ? `<button type="button" class="btn btn--ink btn--block" id="patFix">한 번에 다듬기</button>` : ''
  }).el.querySelectorAll && null;
  const w = document.querySelector('.sheet-wrap:last-of-type');
  const fix = w && w.querySelector('#patFix');
  if (fix) fix.addEventListener('click', () => {
    const r = polish(ta.value);
    ta.value = r.text;
    state.letter = r.text;
    state.letterTouched = true;
    autosize(); paintLetterMeta(); save();
    toast(`AI 티 ${r.before}곳을 ${r.after}곳으로 줄였어요`);
    w.querySelector('.sheet-x').click();
  });
});

$('#cleanToggle').addEventListener('change', e => {
  state.clean = e.target.checked;
  state.letterTouched = false;
  ensureLetter(true);
  save();
  toast(state.clean ? '뻔한 표현을 걷어냈어요' : '비교용으로 뻔한 표현을 넣어봤어요');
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
        <div class="qp__opts">${q.options.map((o, k) => `<span class="qp__opt${k === q.answer ? ' is-ans' : ''}">${esc(o)}</span>`).join('')}</div>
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

/* ---------------- OpenRouter ---------------- */
function openOrSheet(runNow = false) {
  const key = getKey();
  const model = getModel();
  const s = sheet({
    title: 'OpenRouter로 다듬기',
    body: `
      <p class="tiny" style="margin-bottom:14px">키를 넣으면 무료 모델로 편지를 다시 씁니다. 키는 이 브라우저에만 저장되고 OpenRouter로만 전송돼요. 비워두면 아래 기본 편지를 그대로 씁니다.</p>
      <label class="label" for="orKey">API 키 <span class="hint">이 탭에만 보관 · 화면에 다시 표시하지 않아요</span></label>
      <input class="input" id="orKey" type="password" placeholder="${key ? '저장된 키 사용 중 · 바꾸려면 새로 입력' : 'sk-or-v1-...'}" value="" autocomplete="off">
      ${key ? '<button type="button" class="link-btn" id="orClear" style="margin-top:6px">저장된 키 지우기</button>' : ''}
      <label class="label" style="margin-top:14px" for="orModel">모델</label>
      <select class="select" id="orModel">
        ${FREE_MODELS.map(m => `<option value="${m.id}"${m.id === model ? ' selected' : ''}>${m.label}</option>`).join('')}
        <option value="__custom"${FREE_MODELS.some(m => m.id === model) ? '' : ' selected'}>직접 입력</option>
      </select>
      <input class="input" id="orModelCustom" type="text" placeholder="예) google/gemma-4-31b-it:free" style="margin-top:8px" value="${FREE_MODELS.some(m => m.id === model) ? '' : esc(model)}" hidden>
      <p class="tiny" style="margin-top:12px">키가 없으면 <b>기본 편지</b>를 그대로 쓸 수 있어요. 기본 편지도 충분히 좋습니다.</p>`,
    foot: `<button type="button" class="btn btn--ink btn--block" id="orRun">키 저장하고 다듬기</button>`
  });
  const sel = s.el.querySelector('#orModel');
  const custom = s.el.querySelector('#orModelCustom');
  sel.addEventListener('change', () => { custom.hidden = sel.value !== '__custom'; });
  const clearBtn = s.el.querySelector('#orClear');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    clearKey();
    s.el.querySelector('#orKey').placeholder = 'sk-or-v1-...';
    clearBtn.remove();
    toast('저장된 키를 지웠어요');
  });
  s.el.querySelector('#orRun').addEventListener('click', async () => {
    const typed = s.el.querySelector('#orKey').value.trim();
    const k = typed || getKey();
    const m = sel.value === '__custom' ? custom.value.trim() : sel.value;
    if (!k) { toast('API 키를 넣어주세요'); return; }
    if (typed) setKey(typed);
    setModel(m || DEFAULT_MODEL);
    s.close();
    await runAI();
  });
  if (runNow && key) { s.close(); runAI(); }
}

async function runAI() {
  const key = getKey();
  if (!key) { openOrSheet(); return; }
  if (!state.to) { toast('받는 사람 이름을 먼저 적어주세요'); go(1); return; }
  const btn = $('#orBtn');
  const old = btn.textContent;
  btn.textContent = '쓰는 중…'; btn.disabled = true;
  ta.value = '';
  let acc = '';
  const res = await generateLetter({
    key, model: getModel(), gift: state,
    onDelta(d) {
      acc += d;
      ta.value = acc;
      autosize();
      ta.scrollTop = ta.scrollHeight;
    }
  });
  btn.textContent = old; btn.disabled = false;
  if (!res.ok) {
    toast(res.error || '생성하지 못했어요');
    ta.value = state.letter || buildLetter(state);
    autosize(); paintLetterMeta();
    return;
  }
  let text = res.text.trim();
  /* drop duplicate salutation line, the paper header already shows it */
  const first = text.split('\n')[0].trim();
  if (/^.{1,14}에게$/.test(first)) text = text.split('\n').slice(1).join('\n').trim();
  const before = countCliche(text);
  const tidy = deCliche(text);
  ta.value = tidy.text;
  state.letter = tidy.text;
  state.letterTouched = true;
  autosize(); paintLetterMeta(); save();
  toast(before ? `AI 초안의 AI 티 ${before}곳을 걷어냈어요` : 'AI로 다듬었어요');
}
$('#orBtn').addEventListener('click', () => { if (getKey()) runAI(); else openOrSheet(); });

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
    plan: state.plan,
    groupName: state.groupName || '',
    episodes: eps,
    letter: state.letter || ta.value,
    openAt: isoOf(seasonOpenAt(seasonNow())),
    ornaments: [{ type: 'bauble', by: state.from || '나', note: '', at: todayISO() }],
    created: todayISO()
  };
}

$('#makeLink').addEventListener('click', async () => {
  if (!state.to || !state.from) { toast('이름을 먼저 적어주세요'); go(1); return; }
  if (!filledEps().length) { toast('기억을 한 줄은 적어주세요'); go(2); return; }
  if (!validateLock()) return;
  state.letter = ta.value;
  const gift = collect();

  const btn = $('#makeLink');
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = '암호화하는 중…';
  let code;
  try {
    code = await seal(gift, {
      type: lockCfg.type,
      pin: $('#pin1').value,
      question: $('#qText').value.trim(),
      answer: $('#qAnswer').value.trim()
    });
  } catch (e) {
    btn.disabled = false; btn.textContent = old;
    toast('암호화에 실패했어요. 다시 시도해 주세요.');
    return;
  }
  btn.disabled = false; btn.textContent = old;

  const base = location.href.replace(/create\.html.*$/, '').replace(/index\.html.*$/, '');
  const url = base + 'gift.html#gift=' + code;
  /* 보낸 사람 미리보기용 열쇠는 세션에만 둔다 (URL·localStorage 에 남기지 않음) */
  try { sessionStorage.setItem('hangru.preview.' + gift.id, lockSecret()); } catch (e) {}
  track('create_complete');
  openShare(url, gift);
});

function openShare(url, gift) {
  const kb = Math.round(url.length / 1024);
  const weight = kb < 8 ? '가벼움' : kb < 40 ? '보통' : '무거움';
  const s = sheet({
    title: '선물 링크',
    body: `
      <div class="share-sheet__lead">
        <p class="share-sheet__t">${esc(gift.to)}에게 가는 트리가 완성됐어요</p>
        <p class="tiny">링크를 복사해서 카톡·문자로 보내면 됩니다.</p>
      </div>
      <div class="share-url" id="shareUrl">${esc(url)}</div>
      <div class="share-meta"><span>링크 무게 · ${weight} (${kb}KB)</span><span>사진 ${photoCount()}장</span></div>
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
      <p class="share-note">링크를 공유하면 <b>1,000원 할인권</b>이 적립돼요. 받은 사람이 <b>나도 선물 만들기</b>를 누르면 그쪽에도 1,000원이 적용됩니다.</p>
      ${kb >= 40 ? '<p class="tiny" style="margin-top:10px">사진이 많아 링크가 깁니다. 일부 메신저는 긴 링크를 자를 수 있어요.</p>' : ''}
    `,
    foot: `<a class="btn btn--ink btn--block" id="openMine" href="gift.html?open=1225#gift=${encodeURIComponent(url.split('#gift=')[1])}">내 트리 미리 열어보기</a>`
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
    try { await copyText(url); toast('링크를 복사했어요'); }
    catch (e) { toast('링크가 길어 자동 복사가 안 됐어요. 길게 눌러 복사해 주세요.'); }
  });
  s.el.querySelector('#nativeShare').addEventListener('click', async () => {
    const r = await shareLink(url, `${gift.to}에게 가는 트리`, '12월 25일에 열리는 선물이야.');
    if (r === 'copied') toast('링크를 복사했어요');
    grant();
  });
  const keyBtn = s.el.querySelector('#copyKey');
  if (keyBtn) keyBtn.addEventListener('click', async () => {
    const label = lockCfg.type === 'pin'
      ? `디어모먼트 열쇠: ${$('#pin1').value}`
      : `디어모먼트 열쇠 — 질문: ${$('#qText').value.trim()} / 정답: ${$('#qAnswer').value.trim()}`;
    try { await copyText(label); toast('열쇠를 복사했어요'); } catch (e) { toast('복사하지 못했어요'); }
  });
  s.el.querySelector('#previewOpen').addEventListener('click', () => {
    s.close();
    location.href = 'gift.html?open=1225#gift=' + url.split('#gift=')[1];
  });
}

track('visit');
track('create_start');

/* restore step-specific UI on load */
if (state.letter) { ta.value = state.letter; }
paintLetterMeta();
