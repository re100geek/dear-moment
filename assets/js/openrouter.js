/* 디어모먼트 — optional OpenRouter letter generation */

import { fmtDate } from './core.js';
import { addressOf } from './letter.js';
import { PROMPT_RULES } from './humanize.js';

export const FREE_MODELS = [
  { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B · 무료' },
  { id: 'google/gemma-4-26b-a4b-it:free', label: 'Gemma 4 26B A4B · 무료' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'Nemotron 3 Ultra · 무료' },
  { id: 'openrouter/free', label: 'OpenRouter Free 라우터' }
];
export const DEFAULT_MODEL = FREE_MODELS[0].id;
const KEY_NAME = 'orKey';
const MODEL_NAME = 'orModel';

/* 키는 이 탭의 sessionStorage 에만 둔다. localStorage·공유 링크·메모리에 남기지 않는다. */
export function getKey() { try { return sessionStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; } }
export function setKey(k) { try { k ? sessionStorage.setItem(KEY_NAME, k.trim()) : sessionStorage.removeItem(KEY_NAME); } catch (e) {} }
export function clearKey() { try { sessionStorage.removeItem(KEY_NAME); } catch (e) {} }
export function getModel() { try { return localStorage.getItem(MODEL_NAME) || DEFAULT_MODEL; } catch (e) { return DEFAULT_MODEL; } }
export function setModel(m) { try { localStorage.setItem(MODEL_NAME, String(m).slice(0, 80)); } catch (e) {} }

export function buildPrompt(gift) {
  const eps = (gift.episodes || []).filter(e => e.text && e.text.trim());
  const facts = eps.map((e, i) => `${i + 1}. 날짜 ${e.date ? fmtDate(e.date) : '미상'} / 일어난 일: ${e.text}${e.place ? ' / 장소: ' + e.place : ''}`).join('\n');
  return `받는 사람: ${gift.to}
나(보내는 사람): ${gift.from}
관계: ${({ mom: '엄마', dad: '아빠', friend: '친구', lover: '연인', teacher: '선생님', sibling: '형제·자매', other: '가까운 사람' })[gift.rel] || '가까운 사람'}
내가 받는 사람을 부르는 별명: ${(gift.nick && gift.nick.to) || '없음'}
받는 사람이 나를 부르는 별명: ${(gift.nick && gift.nick.from) || '없음'}
톤: ${({ warm: '다정하지만 과장 없이', playful: '장난스럽고 짧게', plain: '담백하고 무뚝뚝하게' })[gift.tone] || '다정하지만 과장 없이'}
문체: ${gift.rel === 'teacher' ? '존댓말' : '반말'}

실제 있었던 일:
${facts}`;
}

export const SYSTEM_PROMPT = `너는 한국어로 손편지를 쓰는 사람이다. 아래 철칙을 지킨다.

[사실]
1) 주어진 사실만 쓴다. 없는 사건·장소·감정·인물을 만들지 않는다.
2) 사용자가 준 별명, 날짜, 사건의 구체 단어를 그대로 쓴다. 요약하거나 일반화하지 않는다.
3) 사용자의 말투(반말/존댓말)를 끝까지 유지한다. 중간에 바꾸지 않는다.

${PROMPT_RULES}

[형식]
- 첫 줄에 받는 사람을 부르는 말을 쓰지 않는다. (편지지 헤더가 이미 표시한다)
- 4~6문단, 350~600자. 한 문단은 1~2문장.
- 마지막 두 줄: "- 보내는 사람 이름" 다음 줄에 "P.S. ..." 한 줄.
- 12월 25일에 열린다는 사실을 한 번 자연스럽게 언급한다.
- 이모지, 마크다운, 제목, 설명, 따옴표 없이 편지 본문만 출력한다.

[자기 점검]
다 쓴 뒤 위 금지 목록에 걸린 표현이 하나라도 있으면 그 문장을 지우고 다시 쓴다. 걸린 것이 없을 때만 출력한다.`;

function stripFence(t) {
  return String(t || '').replace(/^```[a-z]*\n?/i, '').replace(/```$/, '').trim();
}

export async function generateLetter({ key, model, gift, onDelta, signal }) {
  const body = {
    model: model || DEFAULT_MODEL,
    stream: true,
    temperature: 0.95,
    max_tokens: 900,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildPrompt(gift) + `\n\n첫 줄은 "${addressOf(gift)}에게"로 시작해.` }
    ]
  };
  let res;
  try {
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + key,
        'Content-Type': 'application/json',
        'HTTP-Referer': location.origin,
        'X-Title': 'Hangru (dear-tree)'
      },
      body: JSON.stringify(body),
      signal
    });
  } catch (e) {
    return { ok: false, error: '네트워크에 연결하지 못했어요.', detail: String(e) };
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json()).error?.message || ''; } catch (e) {}
    const msg = res.status === 401 ? 'API 키가 올바르지 않아요.' :
      res.status === 402 ? '무료 크레딧이 부족해요.' :
      res.status === 429 ? '요청이 너무 잦아요. 잠시 후 다시.' :
      `생성 실패 (${res.status})`;
    return { ok: false, error: msg, detail };
  }

  let text = '';
  try {
    if (!res.body) {
      const j = await res.json();
      text = j.choices?.[0]?.message?.content || '';
      if (onDelta) onDelta(text);
    } else {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const data = t.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const j = JSON.parse(data);
            const d = j.choices?.[0]?.delta?.content || '';
            if (d) { text += d; if (onDelta) onDelta(d); }
          } catch (e) {}
        }
      }
    }
  } catch (e) {
    return { ok: false, error: '생성이 중간에 끊겼어요.', detail: String(e) };
  }
  text = stripFence(text);
  if (!text || text.length < 40) return { ok: false, error: '생성된 편지가 너무 짧아요.', detail: text };
  return { ok: true, text };
}
