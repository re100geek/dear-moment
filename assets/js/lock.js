/* 디어모먼트 — 둘만 보는 잠금 (AES-GCM-256 + PBKDF2-SHA256, client-side only)
   - 공개부(p): 트리·이름·오너먼트 겉모습·개봉일 — 링크를 가진 누구나 볼 수 있음
   - 암호부(ct): 편지 본문 + 기억(사진 포함) — 열쇠 없이는 읽을 수 없음
   - sig: 공개부의 '고정 필드'에 대한 HMAC (변조 탐지). 오너먼트 추가는 서명 대상이 아니다.
   - KDF 1회로 512비트를 뽑아 AES-256 키와 HMAC 키로 나눠 쓴다.
   주의: IV·salt는 seal()마다 새로 생성한다. patchPublic()은 암호문을 다시 만들지 않으므로
        IV 재사용이 아니다(동일 평문·동일 암호문).
*/

import { b64url, unb64url } from './core.js';

const ITER = 310000;
const PREFIX = 'E';
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/* ---------- secret ---------- */
export function normalizeSecret(s) {
  return String(s || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}
const enc = s => new TextEncoder().encode(s);

/* ---------- key derivation (PBKDF2 once → AES + HMAC) ---------- */
async function deriveKeys(secret, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc(normalizeSecret(secret)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, 512));
  const aes = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const mac = await crypto.subtle.importKey('raw', bits.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return { aes, mac };
}

/* 공개부 중 '바뀌면 안 되는' 필드만 서명한다 */
function coreOf(p) {
  return JSON.stringify([p.id, p.to, p.from, p.title, p.openAt]);
}

/* ---------- public part ---------- */
export function publicPart(gift) {
  return {
    id: String(gift.id || ''),
    title: String(gift.title || ''),
    to: String(gift.to || ''),
    from: String(gift.from || ''),
    rel: String(gift.rel || 'friend'),
    plan: String(gift.plan || 'single'),
    groupName: String(gift.groupName || ''),
    openAt: String(gift.openAt || ''),
    created: String(gift.created || ''),
    ep: (gift.episodes || []).filter(e => e.text).length,
    ph: (gift.episodes || []).filter(e => e.photo).length,
    ornaments: (gift.ornaments || []).map(o => ({
      type: o.type, by: o.by, at: o.at, note: o.note || '', photo: o.photo || ''
    }))
  };
}

/* ---------- seal ---------- */
export async function seal(gift, opts) {
  const type = opts.type === 'q' ? 'q' : 'pin';
  const secret = type === 'pin' ? opts.pin : opts.answer;
  if (!normalizeSecret(secret)) throw new Error('empty secret');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const { aes, mac } = await deriveKeys(secret, salt, ITER);
  const p = publicPart(gift);
  const payload = JSON.stringify({
    letter: String(gift.letter || ''),
    episodes: (gift.episodes || []).map(e => ({
      date: e.date, text: e.text, photo: e.photo || '', place: e.place || '', heart: e.heart || ''
    }))
  });
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, enc(payload));
  const sig = await crypto.subtle.sign('HMAC', mac, enc(coreOf(p)));
  const env = {
    v: 3,
    p,
    k: { t: type, q: type === 'q' ? String(opts.question || '').slice(0, 60) : '', it: ITER, s: b64url(salt) },
    iv: b64url(iv),
    ct: b64url(new Uint8Array(ct)),
    sig: b64url(new Uint8Array(sig))
  };
  return encodeEnvelope(env);
}

/* ---------- open ---------- */
export async function unseal(env, secret) {
  if (!normalizeSecret(secret)) return null;
  try {
    const salt = unb64url(env.k.s);
    const { aes, mac } = await deriveKeys(secret, salt, env.k.it || ITER);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(env.iv) }, aes, unb64url(env.ct));
    let tampered = false;
    if (env.sig) {
      try {
        const ok = await crypto.subtle.verify('HMAC', mac, unb64url(env.sig), enc(coreOf(env.p)));
        tampered = !ok;
      } catch (e) { tampered = true; }
    }
    const data = JSON.parse(new TextDecoder().decode(pt));
    return { ...env.p, ...data, ornaments: env.p.ornaments || [], __tampered: tampered };
  } catch (e) {
    return null;
  }
}

/* ---------- envelope <-> hash string ----------
   링크 안의 봉투는 deflate-raw 로 압축되는데 이 형식에는 체크섬이 없다. 앞부분이 stored block 이면
   주소가 옮겨지며 한 글자가 바뀌어도 압축은 그대로 풀리고, 복호화만 실패한다. 그 실패를
   '열쇠가 틀렸다'로 보여 주면 1225 를 똑바로 넣은 사람이 영문을 모른 채 갇힌다.
   그래서 봉투 본문 끝에 전송용 체크섬(sha256 앞 8자)을 붙인다. -> E<body>.<check>
   체크섬이 없는 예전 링크는 그대로 열린다. */
const CHECK_LEN = 8;
async function transportCheck(body) {
  const d = await crypto.subtle.digest('SHA-256', enc(body));
  return b64url(new Uint8Array(d)).slice(0, CHECK_LEN);
}
function damaged() {
  const e = new Error('envelope damaged');
  e.code = 'damaged';
  return e;
}

export async function encodeEnvelope(env) {
  const bytes = enc(JSON.stringify(env));
  let body = '';
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const buf = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
      body = b64url(new Uint8Array(buf));
    } catch (e) { /* fall through */ }
  }
  if (!body) body = 'j' + b64url(bytes);
  const head = PREFIX + body;
  return head + '.' + await transportCheck(head);
}

/* 파싱 직후 프로토타입 오염 키를 걸러낸다 */
function flatten(obj) {
  const out = Object.create(null);
  if (!obj || typeof obj !== 'object') return out;
  Object.keys(obj).slice(0, 30).forEach(k => {
    if (!FORBIDDEN.has(k)) out[k] = obj[k];
  });
  return out;
}

export async function decodeEnvelope(str) {
  if (!str || str.length > 4_000_000) throw new Error('too large');
  let body = str;
  let check = '';
  const dot = str.lastIndexOf('.');
  if (dot > 1) { body = str.slice(0, dot); check = str.slice(dot + 1); }
  if (check && check !== await transportCheck(body)) throw damaged();
  let bytes;
  try {
    if (body[1] === 'j') {
      bytes = unb64url(body.slice(2));
    } else {
      if (typeof DecompressionStream === 'undefined') throw new Error('unsupported');
      const ds = new DecompressionStream('deflate-raw');
      const raw = unb64url(body.slice(1));
      const buf = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
      bytes = new Uint8Array(buf);
    }
  } catch (e) {
    throw check ? damaged() : e;
  }
  let parsed;
  try { parsed = JSON.parse(new TextDecoder().decode(bytes)); }
  catch (e) { throw check ? damaged() : e; }
  /* 평탄화를 먼저 하고, 그 결과에서만 읽는다 (프로토타입 오염 차단) */
  const env = flatten(parsed);
  const pFlat = flatten(parsed.p);
  pFlat.ornaments = Array.isArray(pFlat.ornaments) ? pFlat.ornaments.slice(0, 60) : [];
  env.p = pFlat;
  env.k = flatten(parsed.k);
  return env;
}

export function isEnvelope(str) { return !!str && str[0] === PREFIX; }

/* ---------- 공개부만 갱신 (친구 오너먼트 추가) — 암호문은 그대로 ---------- */
export async function patchPublic(env, patch) {
  const next = Object.create(null);
  Object.keys(env).forEach(k => { if (!FORBIDDEN.has(k)) next[k] = env[k]; });
  /* 서명 대상(고정 필드)은 절대 바꾸지 않는다. 오너먼트만 갱신 허용. */
  const safe = {};
  if (Array.isArray(patch && patch.ornaments)) safe.ornaments = patch.ornaments.slice(0, 60);
  next.p = { ...env.p, ...safe };
  return encodeEnvelope(next);
}

export function lockInfo(env) {
  if (!env || !env.k) return null;
  return {
    type: env.k.t === 'q' ? 'q' : 'pin',
    question: String(env.k.q || '').slice(0, 60),
    isPin: env.k.t !== 'q',
    iterations: env.k.it || ITER
  };
}
