/* 디어모먼트 — privacy-light funnel counters + growth dashboard */

import { store, sheet, toast, copyText, esc } from './core.js';
import { promo, STAMP_GOAL } from './promos.js';
import { sendEvent, getStats } from './api.js';

const KEY = 'funnel';

export const EVENTS = [
  { id: 'visit', label: '방문', hint: '사이트에 들어온 횟수' },
  { id: 'create_start', label: '선물 만들기 시작', hint: '3분 만들기 화면을 연 수' },
  { id: 'create_complete', label: '선물 완성', hint: '선물 링크를 만든 수' },
  { id: 'share_click', label: '공유', hint: '링크를 복사·전달한 수' },
  { id: 'recipient_open', label: '받은 사람 열람', hint: '선물 링크가 열린 수' },
  { id: 'reply_create_click', label: '답장 만들기 클릭', hint: '받은 사람이 나도 만들기를 누른 수' },
  { id: 'paid_intent_click', label: '유료 플랜 선택', hint: '유료 요금제를 고른 수' }
];

function blank() {
  const c = {};
  EVENTS.forEach(e => { c[e.id] = 0; });
  return { v: 1, counts: c, stamps: 0, first: null, last: null, days: {} };
}

export function funnel() {
  const f = store.get(KEY, null);
  if (!f || !f.counts) return blank();
  EVENTS.forEach(e => { if (typeof f.counts[e.id] !== 'number') f.counts[e.id] = 0; });
  f.stamps = f.stamps || 0;
  f.days = f.days || {};
  return f;
}

export function track(name, meta) {
  if (!EVENTS.some(e => e.id === name)) return;
  const f = funnel();
  f.counts[name] = (f.counts[name] || 0) + 1;
  const now = new Date();
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  f.days[d] = f.days[d] || {};
  f.days[d][name] = (f.days[d][name] || 0) + 1;
  f.first = f.first || now.toISOString();
  f.last = now.toISOString();
  store.set(KEY, f);
  /* 같은 이벤트를 서버(7일 통계)에도 남긴다. 실패해도 화면은 그대로. */
  sendEvent(name, { giftId: meta && meta.giftId ? String(meta.giftId).slice(0, 16) : null });
}

export function trackStamp() {
  const f = funnel();
  f.stamps = (f.stamps || 0) + 1;
  store.set(KEY, f);
}

export function metrics() {
  const f = funnel();
  const c = f.counts;
  const pct = (a, b) => (b > 0 ? (a / b) * 100 : 0);
  const k = (pct(c.reply_create_click, c.recipient_open) / 100) * (pct(c.share_click, c.create_complete) / 100);
  return {
    counts: c,
    steps: [
      { id: 'create_start', from: 'visit', label: '시작률', value: pct(c.create_start, c.visit) },
      { id: 'create_complete', from: 'create_start', label: '완성률', value: pct(c.create_complete, c.create_start) },
      { id: 'share_click', from: 'create_complete', label: '공유율', value: pct(c.share_click, c.create_complete) },
      { id: 'recipient_open', from: 'share_click', label: '열람률', value: pct(c.recipient_open, c.share_click) },
      { id: 'reply_create_click', from: 'recipient_open', label: '역전환율', value: pct(c.reply_create_click, c.recipient_open) }
    ],
    k,
    stamps: promo().stamps,
    stampsEarned: f.stamps,
    first: f.first,
    last: f.last
  };
}

export function exportJSON() {
  const data = { exportedAt: new Date().toISOString(), funnel: funnel(), derived: metrics() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hangru-funnel-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}

export function resetFunnel() {
  store.del(KEY);
}

/* ---------------- dashboard ---------------- */
export function openAdmin() {
  const m = metrics();
  const max = Math.max(1, ...EVENTS.map(e => m.counts[e.id]));
  const rows = EVENTS.map((e, i) => {
    const v = m.counts[e.id];
    const step = m.steps.find(s => s.id === e.id);
    return `
      <div class="funnel-row">
        <div class="funnel-row__l">
          <span class="funnel-row__i">${String(i + 1).padStart(2, '0')}</span>
          <div>
            <p class="funnel-row__n">${e.label}</p>
            <p class="funnel-row__h">${e.hint}</p>
          </div>
        </div>
        <div class="funnel-row__r">
          <b class="funnel-row__v">${v}</b>
          ${step ? `<span class="funnel-row__p">${step.label} ${step.value.toFixed(0)}%</span>` : ''}
        </div>
        <div class="funnel-bar"><i style="width:${Math.max(2, (v / max) * 100)}%"></i></div>
      </div>`;
  }).join('');

  const kHTML = `
    <div class="kcard">
      <p class="kcard__t">추정 K-팩터</p>
      <p class="kcard__v">${m.k.toFixed(2)}</p>
      <p class="kcard__f">공유율 ${(m.steps[2].value).toFixed(0)}% × 역전환율 ${(m.steps[4].value).toFixed(0)}% = ${m.k.toFixed(2)}<br>
      <span class="tiny">받은 사람이 다시 선물을 만들면 1명이 몇 명을 데려오는지. 1.00이면 자연 성장.</span></p>
    </div>`;

  const body = `
    <div class="admin-top">
      <div class="admin-stat"><span>방문</span><b>${m.counts.visit}</b></div>
      <div class="admin-stat"><span>완성</span><b>${m.counts.create_complete}</b></div>
      <div class="admin-stat"><span>스탬프</span><b>${m.stampsEarned}</b></div>
    </div>
    ${kHTML}
    <div class="admin-server" id="admServer">
      <p class="admin-server__t">서버 · D1 누적 + 최근 7일 이벤트</p>
      <p class="tiny" id="admServerBody">불러오는 중…</p>
    </div>
    <div class="funnel">${rows}</div>
    <div class="stamp-mini-card">
      <div class="stamp-mini-card__l">
        <p class="stamp-mini-card__t">3+1 스탬프 현황</p>
        <p class="tiny">이 브라우저 기준 ${m.stamps}/${STAMP_GOAL} · 누적 적립 ${m.stampsEarned}개</p>
      </div>
      <div class="stamp-mini-card__d">
        ${[0, 1, 2].map(i => `<i class="${i < m.stamps ? 'on' : ''}"></i>`).join('')}
        <i class="gift ${m.stamps >= STAMP_GOAL ? 'on' : ''}"></i>
      </div>
    </div>
    <div class="admin-note">
      개인정보와 편지 본문은 저장하지 않아요. 브라우저 localStorage에 <b>클릭 횟수만</b> 기록돼요.
      ${m.first ? `<br>첫 기록 ${esc(new Date(m.first).toLocaleString('ko-KR'))}` : ''}
    </div>
    <div class="admin-actions">
      <button type="button" class="btn btn--paper btn--sm" id="admExport">JSON 내보내기</button>
      <button type="button" class="btn btn--ghost btn--sm" id="admCopy">JSON 복사</button>
      <button type="button" class="btn btn--ghost btn--sm" id="admReset">초기화</button>
    </div>
    <div class="admin-season">
      <p class="block-title">시즌 모드 (미리보기)</p>
      <div class="chip-row">
        <button type="button" class="chip" data-season="christmas" aria-pressed="${!document.body.classList.contains('season-graduation')}">크리스마스</button>
        <button type="button" class="chip" data-season="graduation" aria-pressed="${document.body.classList.contains('season-graduation')}">2027 졸업·새해</button>
        <button type="button" class="chip" data-season="auto" aria-pressed="false">자동</button>
      </div>
      <p class="tiny">12월 26일 00:00(KST)부터 자동으로 졸업·새해 모드로 바뀌어요.</p>
    </div>`;

  const s = sheet({
    title: '성장 대시보드',
    body,
    cls: 'sheet--admin',
    foot: `<button type="button" class="btn btn--ink btn--block" data-close>닫기</button>`,
    onMount(wrap) {
      wrap.classList.add('is-centered');
      loadServerStats(wrap);
      wrap.querySelector('#admExport').addEventListener('click', () => { exportJSON(); toast('JSON을 내보냈어요'); });
      wrap.querySelector('#admCopy').addEventListener('click', async () => {
        await copyText(JSON.stringify({ funnel: funnel(), derived: metrics() }, null, 2));
        toast('JSON을 복사했어요');
      });
      wrap.querySelector('#admReset').addEventListener('click', () => {
        resetFunnel();
        toast('카운터를 초기화했어요');
        s.close();
      });
      wrap.querySelectorAll('[data-season]').forEach(b => {
        b.addEventListener('click', () => {
          const v = b.dataset.season;
          store.set('seasonOverride', v === 'auto' ? '' : v);
          location.reload();
        });
      });
    }
  });
  return s;
}

/* 서버(D1) 누적 수치와 최근 7일 이벤트 — 이벤트 이름은 화면 라벨로 바꿔 적는다 */
async function loadServerStats(wrap) {
  const host = wrap.querySelector('#admServerBody');
  if (!host) return;
  const s = await getStats();
  if (!s) {
    host.innerHTML = '서버에 연결하지 못했어요. (오프라인이거나 API 응답 없음)';
    return;
  }
  const t = s.totals || {};
  const events = (s.events || []).slice(0, 8);
  const label = (name) => (EVENTS.find((e) => e.id === name) || {}).label || name;
  host.innerHTML = `
    <div class="admin-server__row"><span>선물 생성</span><b>${t.gifts || 0}</b></div>
    <div class="admin-server__row"><span>열람</span><b>${t.views || 0}</b></div>
    <div class="admin-server__row"><span>열쇠 해제</span><b>${t.unlocks || 0}</b></div>
    <div class="admin-server__row"><span>장식</span><b>${t.ornaments || 0}</b></div>
    <div class="admin-server__row"><span>문의</span><b>${t.support || 0}</b></div>
    <div class="admin-server__row" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px">
      <span>7일 이벤트</span>
      <b>${events.length ? events.map((e) => `${esc(label(e.name))} ${e.n}`).join(' · ') : '없음'}</b>
    </div>`;
}
