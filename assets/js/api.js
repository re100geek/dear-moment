/* 디어모먼트 — Cloudflare Workers + D1 백엔드 클라이언트
   규격: /workspace/dear-moment-worker/INTEGRATION.md
   서버는 암호문을 보관·중계만 한다. 열쇠와 복호화는 계속 브라우저에 있다. */

export const API_BASE = (() => {
  try {
    const p = new URLSearchParams(location.search).get('api');
    if (p) return p.replace(/\/+$/, '');
  } catch (e) { /* noop */ }
  return 'https://dear-moment-api.dearmoment.workers.dev';
})();

const TIMEOUT = 8000;

export function sessionId() {
  try {
    let s = localStorage.getItem('hangru.sid');
    if (!s) {
      s = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 32);
      localStorage.setItem('hangru.sid', s);
    }
    return s;
  } catch (e) { return 'anon'; }
}

function clientId() {
  try {
    return crypto.randomUUID ? crypto.randomUUID() : 'c-' + Math.random().toString(36).slice(2, 12);
  } catch (e) { return 'c-' + Math.random().toString(36).slice(2, 12); }
}

async function call(path, { method = 'GET', body, timeout = TIMEOUT, keep = false } = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeout);
  try {
    const res = await fetch(API_BASE + path, {
      method,
      signal: ac.signal,
      cache: 'no-store',
      credentials: 'omit',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, ok: res.ok, json, raw: keep ? res : null };
  } catch (e) {
    return { status: 0, ok: false, json: null, error: e?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

/* 서버가 살아 있는지 3초 안에 확인. 실패하면 기존 #gift= 방식으로 폴백 */
export async function apiAlive() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const r = await call('/api/health', { timeout: 3000 });
  return !!(r.ok && r.json && r.json.ok && r.json.data && r.json.data.db === 'ok');
}

/* ---------- 선물 ---------- */
export async function createGift({ publicData, encryptedPayload, auth, openAt }) {
  const r = await call('/api/gifts', {
    method: 'POST',
    body: { publicData, encryptedPayload, auth, openAt },
    timeout: 12000
  });
  if (r.ok && r.json && r.json.ok && r.json.data && r.json.data.id) return r.json.data;
  const err = new Error((r.json && r.json.message) || 'create_failed');
  err.status = r.status;
  err.code = r.json && r.json.error;
  err.retryAfter = r.json && r.json.retryAfter;
  throw err;
}

export async function getGift(id) {
  const r = await call('/api/gifts/' + encodeURIComponent(id));
  if (r.ok && r.json && r.json.ok) return r.json.data;
  const err = new Error((r.json && r.json.message) || 'not_found');
  err.status = r.status;
  err.code = r.json && r.json.error;
  throw err;
}

/* 성공 {ok:true,data} / 401 {attemptsLeft} / 429 {retryAfter} 를 그대로 돌려준다 */
export async function unlockGift(id, key) {
  const r = await call('/api/gifts/' + encodeURIComponent(id) + '/unlock', {
    method: 'POST',
    body: { key },
    timeout: 10000
  });
  const d = r.json && r.json.data;
  return {
    status: r.status,
    ok: !!(r.ok && r.json && r.json.ok),
    data: d || null,
    attemptsLeft: r.json && typeof r.json.attemptsLeft === 'number' ? r.json.attemptsLeft : null,
    retryAfter: r.json && typeof r.json.retryAfter === 'number' ? r.json.retryAfter : null,
    message: (r.json && r.json.message) || ''
  };
}

export async function addOrnament(id, { type, by, note, at, photo, cid }) {
  const body = {
    type, by, note: note || '', at,
    photo: photo || '',
    clientId: cid || clientId()
  };
  const r = await call('/api/gifts/' + encodeURIComponent(id) + '/ornaments', {
    method: 'POST',
    body,
    timeout: 12000
  });
  if (r.ok && r.json && r.json.ok && r.json.data) return r.json.data;
  const err = new Error((r.json && r.json.message) || 'ornament_failed');
  err.status = r.status;
  err.code = r.json && r.json.error;
  throw err;
}

export async function getOrnaments(id) {
  const r = await call('/api/gifts/' + encodeURIComponent(id) + '/ornaments');
  if (r.ok && r.json && r.json.ok) return (r.json.data && r.json.data.ornaments) || [];
  return null;
}

/* ---------- AI 편지 ---------- */
export async function aiLetter({ recipient, sender, relation, nickname, tone, length, memories, nonce }) {
  const r = await call('/api/letter', {
    method: 'POST',
    body: {
      recipient: String(recipient || '').slice(0, 40),
      sender: String(sender || '').slice(0, 40),
      relation: relation || 'friend',
      nickname: String(nickname || '').slice(0, 40),
      tone: tone || 'warm',
      length: ['short', 'medium', 'long'].includes(length) ? length : 'medium',
      nonce: Number(nonce) || 0,
      memories: (memories || []).slice(0, 8).map(m => ({ date: m.date || '', text: String(m.text || '').slice(0, 300), heart: String(m.heart || '').slice(0, 60) })),
      aiStyleFilter: true
    },
    timeout: 60000
  });
  if (r.ok && r.json && r.json.ok && r.json.data) return { ok: true, ...r.json.data };
  return { ok: false, status: r.status, retryAfter: r.json && r.json.retryAfter, error: (r.json && r.json.message) || r.error || 'letter_failed' };
}

/* ---------- 이벤트 · 통계 · 문의 ---------- */
/* meta 는 서버 스키마와 같은 상한(1024바이트 JSON)을 넘기 전에 여기서 덜어 낸다.
   넘겨도 서버가 자르지만, 덜린 결과를 보내는 편이 잘린 JSON 조각이 남지 않는다. */
const META_MAX = 1024;

function fitMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const enc = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  const size = (o) => (enc ? enc.encode(JSON.stringify(o)).length : JSON.stringify(o).length);
  const out = { ...meta };
  while (Object.keys(out).length && size(out) > META_MAX) {
    const keys = Object.keys(out);
    delete out[keys[keys.length - 1]];
  }
  return Object.keys(out).length ? out : null;
}

export function sendEvent(name, { giftId, meta } = {}) {
  if (!/^[a-z0-9_]{1,40}$/i.test(name)) return;
  call('/api/events', {
    method: 'POST',
    body: { name, session: sessionId(), giftId: giftId || null, meta: fitMeta(meta) },
    timeout: 4000
  }).catch(() => {});
}

export async function getStats() {
  const r = await call('/api/stats', { timeout: 6000 });
  if (r.ok && r.json && r.json.ok) return r.json.data;
  return null;
}

export async function sendSupport({ kind, message, email, giftId }) {
  const r = await call('/api/support', {
    method: 'POST',
    body: { kind, message, email: email || '', giftId: giftId || null },
    timeout: 8000
  });
  if (r.ok && r.json && r.json.ok && r.json.data) return { ok: true, ticket: r.json.data.ticket };
  return { ok: false, status: r.status, error: (r.json && r.json.message) || r.error };
}

export { clientId };
