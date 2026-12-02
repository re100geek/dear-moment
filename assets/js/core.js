/* 디어모먼트 — shared core */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* deterministic random */
export function seeded(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }

export function esc(s = '') {
  return String(s).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
}

/* Korean particle helper: josa('지우','이','가') */
export function josa(word, withBatchim, withoutBatchim) {
  const w = String(word || '').trim();
  if (!w) return withoutBatchim;
  const code = w.charCodeAt(w.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return withoutBatchim;
  return (code - 0xac00) % 28 === 0 ? withoutBatchim : withBatchim;
}

/* dates */
const MONTH = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

export function parseDate(iso) {
  if (!iso) return null;
  const m = String(iso).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
}
export function fmtDate(iso, withYear = true) {
  const d = parseDate(iso);
  if (!d) return String(iso || '');
  return `${withYear ? d.getFullYear() + '년 ' : ''}${MONTH[d.getMonth()]} ${d.getDate()}일`;
}
export function fmtDateShort(iso) {
  const d = parseDate(iso);
  if (!d) return String(iso || '');
  return `${MONTH[d.getMonth()]} ${d.getDate()}일`;
}
export function weekday(iso) {
  const d = parseDate(iso);
  return d ? WEEK[d.getDay()] + '요일' : '';
}
export function todayISO(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/* this year's christmas, 00:00 local */
export const OPEN_AT = (() => {
  const now = new Date();
  let y = now.getFullYear();
  const xmas = new Date(y, 11, 25, 0, 0, 0, 0);
  if (now > new Date(y, 11, 26, 0, 0, 0)) y += 1; // after boxing day, point at next year
  return new Date(y, 11, 25, 0, 0, 0, 0);
})();

export function countdown(target = OPEN_AT, from = new Date()) {
  const diff = Math.max(0, target.getTime() - from.getTime());
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor(diff / 3600000) % 24;
  const mins = Math.floor(diff / 60000) % 60;
  const secs = Math.floor(diff / 1000) % 60;
  return { diff, days, hours, mins, secs, open: diff === 0 };
}

/* url-safe base64 */
export function b64url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function encodeGift(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const stream = new Blob([bytes]).stream().pipeThrough(cs);
      const buf = await new Response(stream).arrayBuffer();
      return 'z' + b64url(new Uint8Array(buf));
    } catch (e) { /* fall through */ }
  }
  return 'j' + b64url(bytes);
}

export async function decodeGift(str) {
  const kind = str[0];
  const bytes = unb64url(str.slice(1));
  if (kind === 'z') {
    if (typeof DecompressionStream === 'undefined') throw new Error('unsupported');
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(buf));
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function hashGift() {
  const h = location.hash || '';
  const m = h.match(/gift=([^&]+)/);
  return m ? m[1] : '';
}
export function query(name) {
  return new URLSearchParams(location.search).get(name);
}

/* storage */
export const store = {
  get(k, fallback = null) {
    try { const v = localStorage.getItem('hangru.' + k); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  },
  set(k, v) { try { localStorage.setItem('hangru.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('hangru.' + k); } catch (e) {} }
};

/* toast */
let toastTimer = null;
export function toast(msg, ms = 2200) {
  let node = $('#toast');
  if (!node) {
    node = document.createElement('div');
    node.id = 'toast';
    node.className = 'toast';
    node.setAttribute('role', 'status');
    document.body.appendChild(node);
  }
  node.textContent = msg;
  node.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('is-on'), ms);
}

/* bottom sheet */
export function sheet({ title = '', body = '', foot = '', cls = '', onMount } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-close></div>
    <div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title || '안내')}">
      <div class="sheet-grip" aria-hidden="true"></div>
      ${title ? `<div class="sheet-head"><h2 class="sheet-title">${title}</h2><button class="sheet-x" type="button" aria-label="닫기" data-close>✕</button></div>` : '<button class="sheet-x sheet-x--float" type="button" aria-label="닫기" data-close>✕</button>'}
      <div class="sheet-body">${body}</div>
      ${foot ? `<div class="sheet-foot">${foot}</div>` : ''}
    </div>`;
  document.body.appendChild(wrap);
  const prevFocus = document.activeElement;
  const close = () => {
    wrap.classList.add('is-out');
    document.body.classList.remove('no-scroll');
    setTimeout(() => { wrap.remove(); if (prevFocus && prevFocus.focus) prevFocus.focus(); }, 220);
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => wrap.classList.add('is-on'));
  document.body.classList.add('no-scroll');
  const focusable = wrap.querySelector('button:not([data-close]), input, select, textarea');
  if (focusable) setTimeout(() => focusable.focus({ preventScroll: true }), 240);
  if (onMount) onMount(wrap, close);
  return { el: wrap, close };
}

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
    ta.remove();
  });
}

export async function shareLink(url, title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancel'; }
  }
  await copyText(url);
  return 'copied';
}

/* image → small jpeg data url, upright */
export async function fileToPhoto(file, max = 460, quality = 0.66) {
  if (!file || !/^image\//.test(file.type)) throw new Error('이미지 파일이 아니에요');
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e) {
    bmp = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  const w0 = bmp.width, h0 = bmp.height;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  return { src: cv.toDataURL('image/jpeg', quality), w, h, bytes: Math.round(cv.toDataURL('image/jpeg', quality).length * 0.75) };
}

/* dataURL 길이 상한(문자 수)에 맞춰 단계적으로 줄인다. 서버는 오너먼트 사진을 12,000자까지만 보관한다. */
export async function fileToPhotoWithin(file, maxChars, fallback = '') {
  const tries = [[360, 0.62], [320, 0.56], [280, 0.52], [240, 0.46], [200, 0.42], [170, 0.38], [140, 0.34], [110, 0.3]];
  let last = '';
  for (const [m, q] of tries) {
    const p = await fileToPhoto(file, m, q);
    last = p.src;
    if (p.src.length <= maxChars) return p.src;
  }
  return last && last.length <= maxChars ? last : fallback;
}

export function photoDataUrlLength(obj) {
  let n = 0;
  (obj.episodes || []).forEach(e => { if (e.photo) n += e.photo.length; });
  (obj.ornaments || []).forEach(o => { if (o.photo) n += o.photo.length; });
  return n;
}

export function relLabel(rel) {
  return ({
    mom: '엄마', dad: '아빠', friend: '친구', lover: '연인',
    teacher: '선생님', sibling: '형제·자매', other: '소중한 사람'
  })[rel] || '소중한 사람';
}

export function scrollToEl(el, offset = 70) {
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: y, behavior: REDUCED ? 'auto' : 'smooth' });
}

export function confettiBurst(x, y, n = 14) {
  if (REDUCED) return;
  const host = document.createElement('div');
  host.className = 'burst';
  host.style.left = x + 'px';
  host.style.top = y + 'px';
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const d = 26 + Math.random() * 34;
    s.style.setProperty('--x', Math.cos(a) * d + 'px');
    s.style.setProperty('--y', Math.sin(a) * d + 'px');
    s.style.setProperty('--d', (Math.random() * 0.18).toFixed(2) + 's');
    if (i % 3 === 0) s.style.background = 'var(--berry)';
    host.appendChild(s);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 900);
}

/* 선택 칩 스프링 팝 — 클릭했을 때만(로드 시 애니메이션 없음) */
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (REDUCED) return;
    const el = e.target.closest('.chip, .orn-pick__btn, .plan-row');
    if (!el) return;
    el.classList.remove('is-pop');
    void el.offsetWidth;
    el.classList.add('is-pop');
    el.addEventListener('animationend', () => el.classList.remove('is-pop'), { once: true });
  });
}
