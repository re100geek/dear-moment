/* 결제를 마쳤는데 만들기 화면으로 넘어가지 않은 사람을 위한 상단 탭.
   plans.js 가 결제 성공 순간 store('paidPending') 을 남기고,
   create.html 이 열리면 그 표시를 지운다. 그래서 홈·선물 화면에 머무는 동안만
   헤더에 '바로 만들기' 가 뜬다. */
import { store } from './core.js';

const PENDING = 'paidPending';

function alreadyOnMaker() {
  const p = location.pathname.toLowerCase();
  return p.endsWith('/create.html') || p.endsWith('/create');
}

function mount() {
  if (alreadyOnMaker()) return;
  const flag = store.get(PENDING, null);
  if (!flag) return;
  if (document.querySelector('.paid-tab')) return;

  const a = document.createElement('a');
  a.className = 'paid-tab';
  a.href = 'create.html';
  a.setAttribute('aria-label', '결제한 선물 이어서 만들기');
  a.innerHTML = '<span class="paid-tab__dot" aria-hidden="true"></span><span>바로 만들기</span>'
    + '<svg class="paid-tab__arrow" viewBox="0 0 20 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 6h15"/><path d="M12 1.6 16.6 6 12 10.4"/></svg>';

  /* 선물 화면 헤더(gnav) — 공유 버튼 왼쪽 */
  const gright = document.querySelector('.gnav__right');
  if (gright) { gright.insertBefore(a, gright.firstChild); return; }
  /* 홈 헤더(nav) — 오른쪽 끝 */
  const navIn = document.querySelector('.nav__in');
  if (navIn) { a.classList.add('paid-tab--nav'); navIn.appendChild(a); return; }
  /* 헤더가 없는 화면(만들기·관리 등)에서는 띄우지 않는다 */
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount, { once: true });
} else {
  mount();
}

export { PENDING };
