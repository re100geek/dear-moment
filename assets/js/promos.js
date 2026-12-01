/* 디어모먼트 — pricing, coupons, 3+1 stamps */

import { store } from './core.js';

export const DEC_CUT = 1000;      /* 12월 한정 즉시 할인 */
export const COUPON = 1000;       /* 쌍방 할인권 1장 */
export const FLOOR = 900;         /* 할인 중복 시 최저 결제가 */
export const STAMP_GOAL = 3;

export const PLANS = {
  free: {
    id: 'free', name: '무료 체험', price: 0,
    tagline: '기본 트리 · 사진 2장 · 워터마크',
    detail: ['기본 트리와 전구', '사진 2장까지', '워터마크가 남아요', '25일 개봉 미리보기만']
  },
  single: {
    id: 'single', name: '단건 프리미엄', list: 2900,
    tagline: '사진·기억 무제한 · 추억 퀴즈 · BGM · 25일 개봉',
    detail: ['사진·기억 무제한', '추억 미니 퀴즈', '뮤직박스 BGM', 'AI 티 뺀 편지', '12월 25일 개봉']
  },
  giftcard: {
    id: 'giftcard', name: '기프티콘 결합', list: 2900, extra: true,
    tagline: '단건 프리미엄 + 토스·카톡 기프티콘 링크',
    detail: ['단건 프리미엄 전부', '기프티콘 링크를 함께 첨부', '금액은 +α로 더해져요']
  },
  group: {
    id: 'group', name: '시즌·단체 트리', list: 5900, original: 6900,
    tagline: '친구들이 각자 추억 오너먼트를 달아 함께 꾸미기',
    detail: ['단건 프리미엄 전부', '친구 오너먼트 무제한', '단체방 링크 공유', '함께 만드는 한 그루']
  }
};

export const isDecember = (d = new Date()) => d.getMonth() === 11;

export function priceOf(planId, { extra = 0 } = {}) {
  const p = PLANS[planId] || PLANS.free;
  if (p.id === 'free') return { list: 0, now: 0, cut: 0, extra: 0 };
  const cut = isDecember() ? DEC_CUT : 0;
  return {
    list: p.list,
    now: Math.max(0, p.list - cut) + (p.extra ? extra : 0),
    cut,
    extra: p.extra ? extra : 0
  };
}

/* ---------------- promo state ---------------- */
function def() { return { pair: 0, reply: 0, stamps: 0 }; }
export function promo() {
  const v = store.get('promo', def()) || def();
  return { pair: v.pair ? 1 : 0, reply: v.reply ? 1 : 0, stamps: Math.max(0, Math.min(STAMP_GOAL, v.stamps | 0)) };
}
export function savePromo(v) { store.set('promo', v); }

export function grantPairCoupon() {
  const s = promo();
  s.pair = 1;
  savePromo(s);
  return s;
}
export function grantReplyCoupon() {
  const s = promo();
  s.reply = 1;
  savePromo(s);
  return s;
}
export function addStamp() {
  const s = promo();
  if (s.stamps >= STAMP_GOAL) return s;
  s.stamps = Math.min(STAMP_GOAL, s.stamps + 1);
  savePromo(s);
  return s;
}
export function useTicket() {
  const s = promo();
  s.stamps = 0;
  savePromo(s);
  return s;
}
export const ticketReady = () => promo().stamps >= STAMP_GOAL;

/* ---------------- total ---------------- */
export function calcTotal({ plan, extra = 0, usePair = false, useReply = false, useTicket: useFree = false }) {
  const p = priceOf(plan, { extra });
  if (p.now === 0) return { base: 0, cut: 0, coupons: 0, total: 0, free: true, floor: false, p };
  if (useFree) return { base: p.now, cut: 0, coupons: p.now, total: 0, free: true, floor: false, p };
  let coupons = 0;
  if (usePair) coupons += COUPON;
  if (useReply) coupons += COUPON;
  const raw = p.now - coupons;
  const total = Math.max(FLOOR, raw);
  return {
    base: p.now,
    list: p.list,
    cut: p.cut,
    coupons: p.now - total,
    total,
    free: false,
    floor: raw < FLOOR,
    p
  };
}

export function won(n) { return (n | 0).toLocaleString('ko-KR') + '원'; }
