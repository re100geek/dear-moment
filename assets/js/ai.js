/* 디어모먼트 — 편지 생성 추상화
   사용자는 버튼 하나만 누른다.
   1) 서버(Cloudflare Worker 예정) POST /api/letter 를 먼저 시도한다.
   2) 서버가 없거나 실패하면 로컬 한국어 편지 엔진으로 끊김 없이 대체한다.
   어느 쪽이든 결과는 같은 형태({ ok, text, source })로 돌려준다. */

import { buildLetter, deCliche, addressOf } from './letter.js';

const ENDPOINT = '/api/letter';
const MIN_LEN = 60;

function stripFence(t) {
  return String(t || '')
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/```$/m, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

/* 서버 응답 정리: 첫 줄 인사말 제거 · 뻔한 표현 정리 · 서명/추신 보정 */
function tidy(text, gift) {
  let t = stripFence(text);
  const lines = t.split('\n');
  if (lines.length > 1 && /^.{1,16}(에게|께)$/.test(lines[0].trim())) {
    t = lines.slice(1).join('\n').trim();
  }
  t = deCliche(t).text;
  const sign = `— ${gift.from || '나'}`;
  if (!/^\s*[—–-]\s?\S/m.test(t)) t += `\n\n${sign}`;
  if (!/P\.S\./i.test(t)) {
    t += `\n\nP.S. 12월 25일 0시에 열립니다.`;
  }
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

function payload(gift) {
  return {
    v: 1,
    to: gift.to || '',
    from: gift.from || '',
    rel: gift.rel || 'friend',
    tone: gift.tone || 'warm',
    nonce: gift.nonce || 0,
    nick: gift.nick || {},
    address: addressOf(gift),
    opening: 2026,
    episodes: (gift.episodes || [])
      .filter(e => e.text && String(e.text).trim())
      .map(e => ({ date: e.date || '', text: String(e.text).trim(), place: e.place || '' }))
  };
}

async function readServer(res, onDelta) {
  const ct = (res.headers.get('content-type') || '').toLowerCase();

  /* 스트리밍(SSE) 응답 */
  if (ct.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let acc = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const data = s.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let chunk = '';
        try {
          const j = JSON.parse(data);
          chunk = j.delta || j.text || (j.choices && j.choices[0]?.delta?.content) || '';
        } catch (e) {
          chunk = data;
        }
        if (chunk) {
          acc += chunk;
          if (onDelta) onDelta(acc);
        }
      }
    }
    return acc;
  }

  /* 일반 JSON 또는 text/plain */
  if (ct.includes('application/json')) {
    const j = await res.json().catch(() => null);
    if (!j) return '';
    if (typeof j === 'string') return j;
    return j.text || j.letter || j.content || '';
  }
  return await res.text();
}

let apiDown = false;   /* 서버가 없다고 확인되면 이 세션에서는 다시 시도하지 않는다 */

export async function generateLetter({ gift, onDelta, signal } = {}) {
  if (!gift) return { ok: false, error: '편지 재료가 없습니다.' };

  /* 1) 서버 */
  try {
    if (apiDown) throw new Error('api-down');
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload(gift)),
      signal
    });
    if (res.ok) {
      const raw = await readServer(res, onDelta);
      const text = tidy(raw, gift);
      if (text.length >= MIN_LEN) return { ok: true, text, source: 'server' };
    } else if (res.status === 404 || res.status === 405 || res.status === 501) {
      apiDown = true;   /* 아직 서버가 배포되지 않은 상태 */
    }
  } catch (e) {
    if (e && e.message === 'api-down') { /* skip */ }
    else apiDown = true;
  }

  /* 2) 로컬 엔진 */
  try {
    const text = tidy(buildLetter(gift, { clean: true, nonce: gift.nonce || 0 }), gift);
    if (onDelta) onDelta(text);
    return { ok: true, text, source: 'local' };
  } catch (e) {
    return { ok: false, error: '편지를 쓰지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
  }
}
