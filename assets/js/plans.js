/* 디어모먼트 — plan / checkout sheet + stamp widget */

import { sheet, toast, esc, $, store } from './core.js';
import { PLANS, priceOf, calcTotal, won, promo, savePromo, useTicket, ticketReady, STAMP_GOAL, FLOOR, COUPON } from './promos.js';
import { track, trackStamp } from './analytics.js?v=20261209a';

const GIFT_AMOUNTS = [3000, 5000, 10000];

export function planRow(planId, selected) {
  const p = PLANS[planId];
  let priceHTML;
  if (p.id === 'free') {
    priceHTML = `<span class="plan-price">0원</span>`;
  } else {
    const pr = priceOf(p.id);
    priceHTML = `
      <span class="plan-price">
        ${pr.cut ? `<s>${won(p.list)}</s><span class="arrow">→</span>` : ''}
        <b>${won(pr.now)}</b>
        ${p.extra ? '<em class="plus">+α</em>' : ''}
      </span>
      ${pr.cut ? `<span class="plan-cut">12월 특가</span>` : ''}`;
  }
  return `
    <button type="button" class="plan-row${selected ? ' is-on' : ''}" data-plan="${p.id}" role="radio" aria-checked="${selected ? 'true' : 'false'}">
      <span class="plan-dot" aria-hidden="true"></span>
      <span class="plan-main">
        <span class="plan-name">${p.name}${p.original ? `<i class="plan-orig">정가 ${won(p.original)}</i>` : ''}</span>
        <span class="plan-tag">${p.tagline}</span>
      </span>
      <span class="plan-right">${priceHTML}</span>
    </button>`;
}

export function stampHTML(compact = false) {
  const s = promo();
  const ready = s.stamps >= STAMP_GOAL;
  const dots = [0, 1, 2].map(i => `<i class="${i < s.stamps ? 'on' : ''}"></i>`).join('');
  return `
    <div class="stamp${compact ? ' stamp--compact' : ''}">
      <div class="stamp-top">
        <span class="stamp-title">${compact ? '스탬프' : '3+1 스탬프'}</span>
        <span class="stamp-count">${s.stamps}/${STAMP_GOAL}</span>
      </div>
      <div class="stamp-dots">
        ${dots}
        <i class="gift ${ready ? 'on' : ''}" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15"><path d="M3 9h18v3H3zM5 12h14v9H5zM12 9v12M8.5 9C6 9 5 7.6 5.6 6.3 6.4 4.6 9.6 5 12 9c2.4-4 5.6-4.4 6.4-2.7C19 7.6 18 9 15.5 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
        </i>
      </div>
      <p class="stamp-hint">${ready ? '무료 이용권이 준비됐어요' : '유료 선물 3번이면 다음 1번은 0원'}</p>
    </div>`;
}

function groupGuideHTML() {
  const groupNow = won(priceOf('group').now);
  const singleNow = won(priceOf('single').now);
  const withCoupon = won(Math.max(FLOOR, priceOf('single').now - COUPON));
  return `
<section class="grp-guide" aria-labelledby="grpGuideT">
  <p class="grp-guide__k">학급 · 모임</p>
  <h4 id="grpGuideT" class="grp-guide__t">여러 개 만들면 이렇게 할인돼요</h4>
  <ul class="grp-guide__list">
    <li class="grp-guide__row">
      <strong class="grp-guide__title">한 트리에 다 같이</strong>
      <span class="grp-guide__desc">시즌·단체 트리 ${groupNow}. 친구들이 각자 오너먼트를 달아요.</span>
    </li>
    <li class="grp-guide__row">
      <strong class="grp-guide__title">각자 하나씩</strong>
      <span class="grp-guide__desc">한 사람당 ${singleNow}. 앞 선물의 링크를 공유하면 다음 선물에 1,000원 할인권을 써서 ${withCoupon}에 만들 수 있어요.</span>
    </li>
    <li class="grp-guide__row">
      <strong class="grp-guide__title">3개 만들면 다음 1개 0원</strong>
      <span class="grp-guide__desc">3+1 스탬프. 한 사람이 30개를 만들면 7개는 무료 이용권으로 0원이에요.</span>
    </li>
  </ul>
  <p class="grp-guide__foot">할인권은 한 번에 한 장, 스탬프는 이 브라우저에 저장돼요.</p>
</section>`;
}

export function openPlans({ selected = 'single', onConfirm, reason = '' } = {}) {
  const state = {
    plan: selected,
    extra: 5000,
    usePair: false,
    useReply: false,
    useFree: false,
    done: false
  };
  const st = promo();
  if (st.pair) state.usePair = true;
  if (st.reply) state.useReply = true;

  const body = `
    ${reason ? `<p class="sheet-note">${esc(reason)}</p>` : ''}
    <div class="pv-banner">
      <span class="pv-banner__tag">12월 한정</span>
      <span>모든 유료 요금제 <b>1,000원 즉시 할인</b></span>
    </div>

    <div class="plan-list" role="radiogroup" aria-label="요금제 선택">
      ${['free', 'single', 'giftcard', 'group'].map(id => planRow(id, id === state.plan)).join('')}
    </div>

    <div class="gift-amount" hidden>
      <p class="label">기프티콘 금액 <span class="hint">+α로 더해져요</span></p>
      <div class="chip-row">
        ${GIFT_AMOUNTS.map(a => `<button type="button" class="chip" data-amount="${a}" aria-pressed="${a === state.extra}">${won(a)}</button>`).join('')}
      </div>
    </div>

    <div class="disc-block">
      <p class="block-title">쌍방 1,000원 할인권</p>
      <label class="check${st.pair ? '' : ' is-off'}">
        <input type="checkbox" data-coupon="pair" ${st.pair ? '' : 'disabled'} ${state.usePair ? 'checked' : ''}>
        <span class="check-box" aria-hidden="true"></span>
        <span class="check-label">보낸 사람 할인권 <em>선물 링크를 공유하면 적립</em></span>
        <b class="check-amt">-1,000원</b>
      </label>
      <label class="check${st.reply ? '' : ' is-off'}">
        <input type="checkbox" data-coupon="reply" ${st.reply ? '' : 'disabled'} ${state.useReply ? 'checked' : ''}>
        <span class="check-box" aria-hidden="true"></span>
        <span class="check-label">받은 사람 할인권 <em>선물을 받은 사람이 '나도 선물 만들기'를 누르면 적용</em></span>
        <b class="check-amt">-1,000원</b>
      </label>
      <p class="tiny disc-note">두 장을 함께 쓰면 최저 ${won(FLOOR)}까지 내려가요.</p>
    </div>

    ${stampHTML()}
    ${groupGuideHTML()}
    <label class="check check--free" hidden>
      <input type="checkbox" data-ticket>
      <span class="check-box" aria-hidden="true"></span>
      <span class="check-label">무료 이용권 사용 <em>스탬프 3개 완성</em></span>
      <b class="check-amt">0원</b>
    </label>

    <div class="sum" aria-live="polite"></div>
    <p class="demo-note">MVP 데모예요. 실제 결제는 이루어지지 않아요. 결제 화면과 금액 계산을 확인하는 용도예요.</p>
  `;

  const sh = sheet({
    title: '요금제와 결제',
    body,
    foot: `<button type="button" class="btn btn--ink btn--block" data-pay>결제하고 시작</button>`,
    cls: 'sheet--plans',
    onMount(wrap, close) {
      const q = s => wrap.querySelector(s);
      const qa = s => Array.from(wrap.querySelectorAll(s));

      function render() {
        qa('.plan-row').forEach(r => {
          const on = r.dataset.plan === state.plan;
          r.classList.toggle('is-on', on);
          r.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        q('.gift-amount').hidden = state.plan !== 'giftcard';
        qa('[data-amount]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.amount === state.extra)));

        const paid = state.plan !== 'free';
        const total = calcTotal({ plan: state.plan, extra: state.extra, usePair: state.usePair, useReply: state.useReply, useTicket: state.useFree });
        const ready = ticketReady();
        const freeBox = q('.check--free');
        freeBox.hidden = !(paid && ready);
        if (!(paid && ready)) state.useFree = false;
        q('[data-ticket]').checked = state.useFree;

        const sum = q('.sum');
        if (!paid) {
          sum.innerHTML = `<div class="sum-row"><span>무료 체험</span><b>0원</b></div>
            <div class="sum-total"><span>결제 금액</span><b>0원</b></div>`;
        } else {
          const pr = priceOf(state.plan, { extra: state.extra });
          sum.innerHTML = `
            <div class="sum-row"><span>${PLANS[state.plan].name}</span><b>${won(pr.list + pr.extra)}</b></div>
            ${pr.cut ? `<div class="sum-row sum-row--cut"><span>12월 특가</span><b>-${won(pr.cut)}</b></div>` : ''}
            ${total.coupons ? `<div class="sum-row sum-row--cut"><span>할인권</span><b>-${won(total.coupons)}</b></div>` : ''}
            ${total.floor ? `<div class="sum-row"><span>최저 결제가 적용</span><b>${won(FLOOR)}</b></div>` : ''}
            <div class="sum-total"><span>결제 금액</span><b>${won(total.total)}</b></div>`;
        }
        q('[data-pay]').textContent = !paid ? '무료로 시작하기' : (total.free ? '무료 이용권으로 시작' : `${won(total.total)} 결제하고 시작`);
      }

      wrap.addEventListener('click', (e) => {
        const row = e.target.closest('[data-plan]');
        if (row) {
          state.plan = row.dataset.plan;
          if (state.plan !== 'free') track('paid_intent_click');
          render(); return;
        }
        const amt = e.target.closest('[data-amount]');
        if (amt) { state.extra = +amt.dataset.amount; render(); }
      });
      wrap.addEventListener('change', (e) => {
        const t = e.target;
        if (t.dataset.coupon === 'pair') state.usePair = t.checked;
        if (t.dataset.coupon === 'reply') state.useReply = t.checked;
        if (t.hasAttribute('data-ticket')) state.useFree = t.checked;
        render();
      });

      q('[data-pay]').addEventListener('click', () => {
        const paid = state.plan !== 'free';
        if (paid) track('paid_intent_click');
        const total = calcTotal({ plan: state.plan, extra: state.extra, usePair: state.usePair, useReply: state.useReply, useTicket: state.useFree });
        if (!paid) { close(); onConfirm && onConfirm({ plan: 'free', total: 0, paid: false }); return; }

        const btn = q('[data-pay]');
        btn.disabled = true;
        btn.textContent = '결제 중…';
        setTimeout(() => {
          /* settle: consume coupons or the free ticket, then stamp */
          if (state.useFree) {
            useTicket();
          } else {
            const s = promo();
            if (state.usePair) s.pair = 0;
            if (state.useReply) s.reply = 0;
            s.stamps = Math.min(STAMP_GOAL, s.stamps + 1);
            savePromo(s);
            trackStamp();
          }

          /* 결제는 끝났는데 '계속 만들기'를 누르지 않고 화면을 떠나도 이어서 만들 수 있게 표시해 둔다 */
          store.set('paidPending', { at: Date.now(), plan: state.plan, total: total.total });
          /* 무엇을 샀는지도 바로 남긴다 — '계속 만들기'를 누르지 않고 화면을 떠나도 이어서 만들 수 있게 */
          store.set('plan', state.plan);
          if (state.extra) store.set('giftcardExtra', state.extra);
          const draft = store.get('draft', null);
          if (draft) { draft.plan = state.plan; store.set('draft', draft); }

          const html = `
            <div class="pay-done">
              <div class="pay-done__mark" aria-hidden="true">
                <svg viewBox="0 0 48 48" width="34" height="34"><path d="M11 25.5l8.4 8.4L37 16" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
              </div>
              <h3 class="pay-done__title">선물 준비 완료</h3>
              <p class="pay-done__price">${PLANS[state.plan].name} · <b>${total.free ? '0원' : won(total.total)}</b></p>
              <p class="tiny">MVP 데모예요. 실제 결제는 이루어지지 않았어요.</p>
              <div class="pay-done__stamp">${stampHTML(true)}</div>
              <button type="button" class="btn btn--ink btn--block" data-go>계속 만들기</button>
            </div>`;
          q('.sheet-body').innerHTML = html;
          q('.sheet-foot').innerHTML = '';
          q('[data-go]').addEventListener('click', () => {
            close();
            onConfirm && onConfirm({ plan: state.plan, total: total.total, paid: true, extra: state.extra, usedTicket: state.useFree });
          });
        }, 850);
      });

      render();
    }
  });
  return sh;
}

export function openStampInfo() {
  sheet({
    title: '3+1 스탬프',
    body: `${stampHTML()}
      <ul class="info-list">
        <li>유료 선물을 만들 때마다 스탬프가 하나씩 찍혀요.</li>
        <li>3개를 채우면 다음 선물 1회가 <b>0원</b>이에요.</li>
        <li>스탬프는 이 브라우저에만 저장돼요 (localStorage).</li>
      </ul>`,
    foot: `<button class="btn btn--ink btn--block" data-close>확인</button>`
  });
}
