/* 디어모먼트 — 1-click support / error / refund intake (static, no server) */

import { sheet, toast, copyText, esc, store } from './core.js';
import { sendSupport } from './api.js';

const TYPES = [
  {
    id: 'billing', name: '결제·할인권',
    hint: '금액이 이상해요, 할인권이 안 보여요',
    guide: '지금은 MVP 데모라 실제 결제가 일어나지 않습니다. 할인권과 스탬프는 이 브라우저(localStorage)에만 저장돼요. 초기화가 필요하면 아래 내용을 복사해 보관해 주세요.'
  },
  {
    id: 'link', name: '링크 오류',
    hint: '링크가 안 열려요, 잘려요',
    guide: '긴 링크는 일부 메신저에서 잘릴 수 있어요. 보낸 사람에게 "링크 전체 복사"를 다시 요청하거나, 사진 수를 줄여 링크를 가볍게 만들어 보세요.'
  },
  {
    id: 'refund', name: '환불 요청',
    hint: '결제를 취소하고 싶어요',
    guide: '데모 기간에는 실제 결제가 없어 환불 대상 금액이 없습니다. 정식 오픈 후에는 이 접수 ID로 처리돼요.'
  },
  {
    id: 'etc', name: '기타',
    hint: '그 밖에 불편한 점',
    guide: '접수됐어요. 아래 내용을 복사해 두면 나중에 그대로 이어서 이야기할 수 있어요.'
  }
];

function ticketId() {
  const now = new Date();
  const k = new Date(now.getTime() + 9 * 3600 * 1000);
  const d = `${String(k.getUTCMonth() + 1).padStart(2, '0')}${String(k.getUTCDate()).padStart(2, '0')}`;
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HG-${d}-${rnd}`;
}

export function openSupport(opts = {}) {
  const giftId = opts.giftId || '';
  let type = TYPES[0].id;
  const s = sheet({
    title: '문의 · 도움말',
    body: `
      <p class="tiny" style="margin-bottom:14px">30초면 접수됩니다. 접수 ID를 바로 알려드려요. (편지 본문은 보내지 않습니다)</p>
      <div class="field">
        <span class="label">유형</span>
        <div class="chip-row" id="spTypes">
          ${TYPES.map((t, i) => `<button type="button" class="chip" data-t="${t.id}" aria-pressed="${i === 0}">${t.name}</button>`).join('')}
        </div>
        <p class="tiny" id="spHint" style="margin-top:8px">${TYPES[0].hint}</p>
      </div>
      <div class="field">
        <label class="label" for="spMsg">한 줄로 알려주세요 <span class="hint">선택</span></label>
        <input class="input" id="spMsg" type="text" maxlength="120" placeholder="예) 링크를 보냈는데 상대가 열 수 없다고 해요">
      </div>
      <div class="sp-help" id="spHelp"></div>
    `,
    foot: `<button type="button" class="btn btn--ink btn--block" id="spSend">접수하기</button>`,
    onMount(wrap) {
      wrap.querySelector('#spTypes').addEventListener('click', e => {
        const b = e.target.closest('[data-t]'); if (!b) return;
        type = b.dataset.t;
        wrap.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.t === type)));
        const t = TYPES.find(x => x.id === type);
        wrap.querySelector('#spHint').textContent = t.hint;
      });
      wrap.querySelector('#spSend').addEventListener('click', async () => {
        const t = TYPES.find(x => x.id === type);
        const msg = wrap.querySelector('#spMsg').value.trim();
        const btn = wrap.querySelector('#spSend');
        btn.disabled = true;
        btn.textContent = '접수 중…';
        const body = msg || `[${t.name}] ${t.hint}`;
        const sent = await sendSupport({ kind: t.id, message: body, giftId });
        const id = sent.ok ? sent.ticket : ticketId();
        const at = new Date().toISOString();
        const block = [
          `[디어모먼트 DearMoment 문의]`,
          `접수 ID: ${id}`,
          `유형: ${t.name}`,
          `내용: ${msg || '(입력 없음)'}`,
          `접수 시각: ${new Date(at).toLocaleString('ko-KR')}`,
          `페이지: ${location.href.split('#')[0]}`,
          `브라우저: ${navigator.userAgent}`
        ].join('\n');

        const list = store.get('tickets', []) || [];
        list.unshift({ id, type: t.id, name: t.name, msg, at, server: sent.ok });
        store.set('tickets', list.slice(0, 20));

        wrap.querySelector('.sheet-body').innerHTML = `
          <div class="sp-done">
            <p class="sp-done__eyebrow">접수 완료${sent.ok ? '' : ' · 로컬 기록'}</p>
            <p class="sp-done__id">${esc(id)}</p>
            <p class="sp-done__type">${t.name}</p>
            <p class="sp-done__guide">${t.guide}${sent.ok ? '' : '<br><br>서버에 연결하지 못해 이 브라우저에만 기록했어요. 아래 내용을 복사해 두면 나중에 그대로 이어서 확인할 수 있습니다.'}</p>
            <div class="sp-copy">
              <p class="sp-copy__t">문의 내용</p>
              <pre class="sp-copy__box">${esc(block)}</pre>
            </div>
            <button type="button" class="btn btn--ink btn--block" id="spCopy">문의 내용 1클릭 복사</button>
            <p class="tiny" style="margin-top:10px">이 ID로 다시 문의하시면 이어서 확인할 수 있어요.</p>
          </div>`;
        wrap.querySelector('.sheet-foot').innerHTML = '';
        wrap.querySelector('#spCopy').addEventListener('click', async () => {
          await copyText(block);
          toast('문의 내용을 복사했어요');
        });
      });
    }
  });
  return s;
}
