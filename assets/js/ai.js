/* 디어모먼트 — 편지 생성 추상화
   사용자는 버튼 하나만 누른다.
   1) 서버(Cloudflare Workers + Workers AI) POST /api/letter 를 먼저 시도한다.
   2) 서버가 없거나 실패하면 로컬 한국어 편지 엔진으로 끊김 없이 대체한다.
   어느 쪽이든 결과는 같은 형태({ ok, text, source })로 돌려준다. */

import { buildLetter, deCliche } from './letter.js';
import { aiLetter } from './api.js';

const MIN_LEN = 60;

function stripFence(t) {
  return String(t || '')
    .replace(/^```[a-z]*\n?/i, '')
    .replace(/```$/m, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

/* 서버 응답 정리: 첫 줄 인사말 제거 · 뻔한 표현 정리 · 서명 보정
   앱 안내(P.S. 12월 25일 0시에 열려요)는 편지 본문에 넣지 않는다.
   개봉일은 봉인 카드·편지 머리의 12·25 스탬프가 이미 알려 준다. */
function tidy(text, gift) {
  let t = stripFence(text);
  const lines = t.split('\n');
  if (lines.length > 1 && /^.{1,16}(에게|께)$/.test(lines[0].trim())) {
    t = lines.slice(1).join('\n').trim();
  }
  /* 혹시 남아 있는 앱 안내 줄은 걷어낸다 */
  t = t.split('\n').filter((line) => {
    const s = line.trim();
    if (/^(P\.?\s?S\.?|추신)/i.test(s)) return false;
    if (/(12\s*월\s*25\s*일\s*0\s*시|편지가\s*열려|열려요|열립니다|디어모먼트|DearMoment)/.test(s)) return false;
    return true;
  }).join('\n');
  t = deCliche(t).text;
  const sign = `— ${gift.from || '나'}`;
  if (!/^\s*[—–-]\s?\S/m.test(t)) t += `\n\n${sign}`;
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

/* 서버 키 없이도 동작하도록, 실패하면 서버를 잠시 건너뛰고 로컬 엔진으로 내려간다 */
let skipUntil = 0;   /* 네트워크·서버 장애 */
let retryAt = 0;     /* 429 레이트리밋 */

export async function generateLetter({ gift, onDelta } = {}) {
  if (!gift) return { ok: false, error: '편지 재료가 없어요.' };

  const memories = (gift.episodes || [])
    .filter(e => e.text && String(e.text).trim())
    .map(e => ({ date: e.date || '', text: String(e.text).trim(), heart: String(e.heart || '').trim() }));

  /* 1) 서버 — Workers AI 가 쓰고, 실패하면 서버 로컬 엔진이 받아 준다 */
  const now = Date.now();
  if (!memories.length) return localLetter(gift, onDelta);
  if (now >= skipUntil && now >= retryAt) {
    try {
      const r = await aiLetter({
        recipient: gift.to || '',
        sender: gift.from || '',
        relation: gift.rel || 'friend',
        nickname: (gift.nick && gift.nick.to) || '',
        tone: gift.tone || 'warm',
        length: gift.length || 'medium',
        nonce: gift.nonce || 0,
        memories
      });
      if (r.ok && r.letter) {
        const text = tidy(r.letter, gift);
        if (text.length >= MIN_LEN) {
          if (onDelta) onDelta(text);
          return { ok: true, text, source: 'server', engine: r.engine || '', fallback: !!r.fallback };
        }
      }
      if (r.status === 429) {
        retryAt = Date.now() + Math.max(10, Number(r.retryAfter) || 30) * 1000;
      } else if (!r.status || r.status >= 500) {
        skipUntil = Date.now() + 120000;   /* 2분 동안은 서버를 건너뛴다 */
      }
    } catch (e) {
      skipUntil = Date.now() + 120000;
    }
  }

  return localLetter(gift, onDelta);
}

function localLetter(gift, onDelta) {
  try {
    const text = tidy(buildLetter(gift, { clean: true, nonce: gift.nonce || 0 }), gift);
    if (onDelta) onDelta(text);
    return { ok: true, text, source: 'local' };
  } catch (e) {
    return { ok: false, error: '편지를 쓰지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
  }
}
