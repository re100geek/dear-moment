/* 디어모먼트 — 운영자 페이지(/admin.html)
   서버(D1) 7일 이벤트와 전체 누적, 이 브라우저 퍼널을 한 화면에 정리한다.
   · 3단 요약: 방문·만들기 시작 → 무료·편지 생성 → 선물 공유·전환 의향
   · 서버가 응답하지 않으면 이 브라우저의 최근 7일 기록으로 대신 채우고 그 사실을 알린다.
   개인정보와 편지 본문은 어디에도 저장하지 않는다. */

import { esc } from './core.js';
import { getStats } from './api.js';
import { ALL_EVENTS, funnel, metrics, openAdmin } from './analytics.js?v=20261209a';

const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
const DAY = 86400000;

const kstDay = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' });
const kstStamp = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
});

const LABEL = Object.fromEntries(ALL_EVENTS.map((e) => [e.id, e.label]));

const STAGES = [
  {
    no: '01', step: '1단계', title: '방문 · 만들기 시작',
    from: 'visit', out: 'create_start', unit: '번', cap: '만들기 시작', ratioLabel: '시작률',
    hint: '사이트에 들어온 뒤 3분 만들기 화면을 연 비율'
  },
  {
    no: '02', step: '2단계', title: '무료 · 편지 생성',
    from: 'create_start', out: 'create_complete', unit: '통', cap: '편지 완성', ratioLabel: '완성률',
    hint: '무료 요금으로 링크까지 만들어진 편지'
  },
  {
    no: '03', step: '3단계', title: '선물 공유 · 전환 의향',
    from: 'create_complete', out: 'share_click', unit: '회', cap: '공유', ratioLabel: '공유',
    /* 공유는 완성 편지 수보다 많을 수 있어(한 편지를 여러 번 공유) 비율 대신 '한 통당 몇 회'로 적는다 */
    perLetter: true,
    hint: '완성한 선물을 복사하거나 전달한 횟수'
  }
];

const ZERO = () => Object.fromEntries(ALL_EVENTS.map((e) => [e.id, 0]));

function pct(a, b) {
  return b > 0 ? (a / b) * 100 : null;
}

function ratioText(v) {
  if (v === null) return '—';
  if (v > 0 && v < 1) return '1% 미만';
  if (v < 10) return `${(Math.round(v * 10) / 10).toLocaleString('ko-KR')}%`;
  return `${Math.round(v).toLocaleString('ko-KR')}%`;
}

/* 공유처럼 분모가 작은 단계는 '한 통당 몇 회'로 적는다 */
function perText(out, from) {
  if (!from) return '—';
  const v = Math.round((out / from) * 10) / 10;
  return `1통당 ${v.toLocaleString('ko-KR')}회`;
}

/* 이 브라우저 기록 — 최근 7일만 골라 더한다 */
function localWindow(days = 7) {
  const f = funnel();
  const counts = ZERO();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = today.getTime() - (days - 1) * DAY;
  Object.entries(f.days || {}).forEach(([day, map]) => {
    const t = new Date(`${day}T00:00:00`).getTime();
    if (!Number.isFinite(t) || t < start) return;
    Object.entries(map || {}).forEach(([k, v]) => {
      if (typeof counts[k] === 'number') counts[k] += Number(v) || 0;
    });
  });
  return counts;
}

/* 서버 응답 → { counts, totals, events, generatedAt } */
function fromServer(s) {
  const counts = ZERO();
  const events = (s.events || []).filter((e) => e && e.name);
  events.forEach((e) => { counts[e.name] = (counts[e.name] || 0) + (Number(e.n) || 0); });
  return { counts, totals: s.totals || {}, events, generatedAt: s.generatedAt || '' };
}

/* ---------------- 3단 요약 카드 ---------------- */
function stageCard(stage, counts, empty) {
  const out = counts[stage.out] || 0;
  const from = counts[stage.from] || 0;
  const r = pct(out, from);
  const bar = r === null ? 0 : Math.min(100, Math.max(r > 0 ? 2 : 0, r));
  const value = empty ? '—' : fmt(out);
  const ratio = empty ? '—' : (stage.perLetter ? perText(out, from) : ratioText(r));

  let extra = '';
  if (stage.out === 'share_click') {
    const paid = counts.paid_intent_click || 0;
    const paidR = pct(paid, counts.visit || 0);
    extra = `
      <div class="fstat__extra">
        <div><span>유료 플랜 선택</span><b>${empty ? '—' : fmt(paid)}번</b></div>
        <div><span>방문 대비</span><b>${empty ? '—' : ratioText(paidR)}</b></div>
      </div>`;
  }

  return `
    <article class="fstat${empty ? ' is-empty' : ''}" aria-labelledby="fstat-${stage.no}">
      <p class="fstat__no"><span>${stage.no}</span>${stage.step}</p>
      <h3 class="fstat__title" id="fstat-${stage.no}">${esc(stage.title)}</h3>
      <p class="fstat__from">${esc(LABEL[stage.from] || stage.from)} <b>${empty ? '—' : fmt(from)}</b>${stage.from === 'visit' ? '번 중' : ''}</p>
      <p class="fstat__v">${value}<span>${stage.unit}</span></p>
      <p class="fstat__cap">${esc(stage.cap)}</p>
      <p class="fstat__ratio"><b>${ratio}</b> ${esc(stage.ratioLabel)}</p>
      <div class="fstat__bar" aria-hidden="true"><i style="width:${empty ? 0 : bar}%"></i></div>
      <p class="fstat__hint">${esc(stage.hint)}</p>
      ${extra}
    </article>`;
}

function renderStages(counts) {
  const grid = document.querySelector('#stageGrid');
  if (!grid) return;
  const empty = !ALL_EVENTS.some((e) => (counts[e.id] || 0) > 0);
  grid.classList.remove('is-loading');
  grid.setAttribute('aria-busy', 'false');
  grid.innerHTML = STAGES.map((s) => stageCard(s, counts, empty)).join('');
}

function renderStagesLoading() {
  const grid = document.querySelector('#stageGrid');
  if (!grid) return;
  grid.classList.add('is-loading');
  grid.innerHTML = STAGES.map((s) => `
    <article class="fstat is-loading" aria-hidden="true">
      <p class="fstat__no"><span>${s.no}</span>${s.step}</p>
      <h3 class="fstat__title">${esc(s.title)}</h3>
      <p class="fstat__from">${esc(LABEL[s.from] || s.from)} <b>···</b></p>
      <p class="fstat__v">···<span>${s.unit}</span></p>
      <p class="fstat__cap">${esc(s.cap)}</p>
      <p class="fstat__ratio"><b>···</b> ${esc(s.ratioLabel)}</p>
      <div class="fstat__bar"><i style="width:0%"></i></div>
      <p class="fstat__hint">${esc(s.hint)}</p>
    </article>`).join('');
}

/* ---------------- 서버 전체 누적 ---------------- */
const TOTALS = [
  { key: 'gifts', label: '선물 생성', unit: '건' },
  { key: 'views', label: '선물 열람', unit: '회' },
  { key: 'unlocks', label: '열쇠 해제', unit: '회' },
  { key: 'ornaments', label: '장식', unit: '개' },
  { key: 'support', label: '문의', unit: '건' }
];

function renderTotals(totals) {
  const host = document.querySelector('#totalGrid');
  if (!host) return;
  if (!totals) {
    host.innerHTML = TOTALS.map((t) => `
      <div class="tile is-muted"><span>${esc(t.label)}</span><b>—</b><em>서버 연결 필요</em></div>`).join('');
    return;
  }
  host.innerHTML = TOTALS.map((t) => `
    <div class="tile">
      <span>${esc(t.label)}</span>
      <b>${fmt(totals[t.key] || 0)}<i>${t.unit}</i></b>
    </div>`).join('');
}

/* ---------------- 7일 이벤트 ---------------- */
function renderEvents(events) {
  const host = document.querySelector('#eventList');
  if (!host) return;
  if (!events || !events.length) {
    host.innerHTML = `<p class="admin-empty">최근 7일 기록이 아직 없어요. 선물 링크가 열리면 여기에 쌓입니다.</p>`;
    return;
  }
  const max = Math.max(1, ...events.map((e) => Number(e.n) || 0));
  host.innerHTML = events.map((e) => {
    const n = Number(e.n) || 0;
    const name = LABEL[e.name] || e.name;
    return `
      <div class="erow">
        <span class="erow__n">${esc(name)}</span>
        <b class="erow__v">${fmt(n)}</b>
        <span class="erow__bar" aria-hidden="true"><i style="width:${Math.max(2, (n / max) * 100)}%"></i></span>
      </div>`;
  }).join('');
}

/* ---------------- 이 브라우저 기록 ---------------- */
function renderLocal(counts) {
  const host = document.querySelector('#localGrid');
  if (!host) return;
  const keep = ['visit', 'create_start', 'create_complete', 'share_click', 'paid_intent_click'];
  host.innerHTML = keep.map((id) => `
    <div class="tile">
      <span>${esc(LABEL[id] || id)}</span>
      <b>${fmt(counts[id] || 0)}</b>
    </div>`).join('');
  const note = document.querySelector('#localNote');
  if (note) {
    const m = metrics();
    note.textContent = m.first
      ? `이 브라우저에만 저장돼요. 첫 기록 ${new Date(m.first).toLocaleString('ko-KR')}`
      : '이 브라우저에 아직 기록이 없어요.';
  }
}

/* ---------------- 상태 안내 ---------------- */
function showNotice(html, kind = 'info') {
  const host = document.querySelector('#adminNotice');
  if (!host) return;
  if (!html) { host.hidden = true; host.innerHTML = ''; return; }
  host.hidden = false;
  host.className = `admin-notice admin-notice--${kind}`;
  host.innerHTML = html;
}

function setMeta(text) {
  const el = document.querySelector('#funnelMeta');
  if (el) el.textContent = text;
}

/* ---------------- 불러오기 ---------------- */
let loading = false;

async function load() {
  if (loading) return;
  loading = true;
  const retry = document.querySelector('#adminRetry');
  if (retry) retry.disabled = true;
  showNotice('');
  setMeta('최근 7일 · 서버 기록 불러오는 중…');
  renderStagesLoading();
  renderTotals(null);
  renderEvents(null);

  const local = localWindow(7);
  const localAny = Object.values(local).some((n) => n > 0);
  const stats = await getStats();
  const server = stats ? fromServer(stats) : null;

  renderLocal(local);

  if (server) {
    renderStages(server.counts);
    renderTotals(server.totals);
    renderEvents(server.events);
    const range = `${kstDay.format(new Date(Date.now() - 7 * DAY))} – ${kstDay.format(new Date())}`;
    setMeta(`최근 7일 · 서버 집계 · ${range}${server.generatedAt ? ` · ${kstStamp.format(new Date(server.generatedAt))} 기준` : ''}`);
    const anyServer = Object.values(server.counts).some((n) => n > 0);
    if (!anyServer) showNotice('서버는 연결됐지만 최근 7일 기록이 비어 있어요. 선물 링크가 열리면 3단 카드에 숫자가 채워집니다.', 'info');
  } else {
    renderStages(local);
    renderTotals(null);
    renderEvents(null);
    setMeta('최근 7일 · 이 브라우저 기록');
    showNotice(
      `서버 기록을 불러오지 못했어요. ${localAny
        ? '3단 카드는 <b>이 브라우저 기록</b>으로 채웠어요.'
        : '이 브라우저에도 최근 7일 기록이 없어 숫자는 비워 뒀어요.'}
       <button type="button" class="admin-notice__btn" data-retry>다시 시도</button>`,
      'error'
    );
  }

  if (retry) retry.disabled = false;
  loading = false;
}

/* ---------------- 시작 ---------------- */
function initAdminPage() {
  const sheetBtn = document.querySelector('#openSheetBtn');
  if (sheetBtn) sheetBtn.addEventListener('click', openAdmin);

  const retry = document.querySelector('#adminRetry');
  if (retry) retry.addEventListener('click', load);

  const notice = document.querySelector('#adminNotice');
  if (notice) {
    notice.addEventListener('click', (e) => {
      if (e.target.closest('[data-retry]')) load();
    });
  }

  load();
}

initAdminPage();
