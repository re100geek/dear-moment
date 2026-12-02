/* 디어모먼트 — letter builder, cliché filter, quiz */

import { seeded, hashStr, pick, fmtDate, fmtDateShort, josa, parseDate } from './core.js';
import { polish, scan } from './humanize.js';

/* ---------------- 한국어 AI 티 필터 (humanizer-ko 37패턴) ---------------- */

export function countCliche(text) { return scan(text).total; }
export function deCliche(text) {
  const r = polish(text);
  return { text: r.text, count: Math.max(0, r.before - r.after), before: r.before, after: r.after };
}
export function scanText(text) { return scan(text); }

/* ---------------- address ---------------- */
export function addressOf(gift) {
  const rel = gift.rel;
  if (rel === 'mom') return '엄마';
  if (rel === 'dad') return '아빠';
  if (rel === 'teacher') return '선생님';
  return (gift.nick && gift.nick.to) || gift.to || '너';
}
export function nickOf(gift) {
  return (gift.nick && gift.nick.to) || gift.to || '너';
}
export function selfNick(gift) {
  return (gift.nick && gift.nick.from) || gift.from || '나';
}

const TONE_LABEL = { warm: '다정하게', playful: '장난스럽게', plain: '담백하게' };
export const toneLabel = t => TONE_LABEL[t] || TONE_LABEL.warm;

/* ================================================================
   로컬 편지 엔진
   - 사용자가 적은 날짜 · 장소 · 사건 · 별명 · 관계 · 말투만 재료로 쓴다.
   - 없는 사건을 만들지 않는다. 감정은 '기억에 남았다' 수준까지만.
   - 같은 편지가 반복되지 않도록 문단마다 문장 모양을 바꾼다.
   ================================================================ */

function cleanText(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.。!?]+$/, '');
}

function whenOf(iso, withYear = false) {
  if (!iso) return '어느 날';
  const d = parseDate(iso);
  if (!d) return '어느 날';
  /* 연도는 숫자로 늘어놓지 않는다. 올해는 그냥 '3월 14일', 지난해는 '작년 3월 14일'. */
  const diff = new Date().getFullYear() - d.getFullYear();
  if (diff === 1) return `작년 ${fmtDateShort(iso)}`;
  return diff === 0 ? fmtDateShort(iso) : fmtDate(iso);
}

/* 관계 → 호칭 · 말투(반말/존댓말) */
const REL_INFO = {
  mom: { honor: false, call: '엄마' },
  dad: { honor: false, call: '아빠' },
  friend: { honor: false, call: '' },
  lover: { honor: false, call: '' },
  teacher: { honor: true, call: '선생님' },
  sibling: { honor: false, call: '' },
  other: { honor: false, call: '' }
};

/* ---------------- 여는 문단 ----------------
   실제 편지 452통 분석(친구 117 · 부모 120 · 연인 115 · 선생님 100)에서 뽑은 결.
   · 첫 문장은 인사 한 줄 + 편지를 쓰는 이유 한 줄. 길게 설명하지 않는다.
   · 호격({n})은 buildLetter가 문장 맨 앞에 붙인다. 여기 문장에는 넣지 않는다.
   · '~했다'는 여기서 쓰지 않는다.                                              */
const OPEN_WARM = {
  default: [
    () => `요즘 어떻게 지내? 크리스마스라 인사만 하고 넘기기엔 아쉬워서 몇 줄 적어.`,
    () => `문득 네 생각이 나서 펜을 들었어. 별일은 아니고 그냥 좀 쓰고 싶었어.`,
    () => `12월이라 그런지 네 얼굴이 자꾸 떠올라. 이왕이면 글로 남겨 두려고.`,
    () => `올해 있었던 일을 세어 보니까 네가 제일 많이 나왔어. 그래서 적어 봤어.`,
    () => `툭 던지는 카톡 말고 이렇게 한번 써 보고 싶었어. 편하게 읽어.`
  ],
  mom: [
    () => `요즘 좀 쉬어? 크리스마스라고 편지를 쓰고 있는데 나도 좀 웃기네.`,
    () => `평소엔 말도 짧게 하는 편인데 오늘은 몇 줄 길게 써 볼게.`,
    () => `엄마한테 이런 거 보내는 게 처음이라 조금 어색해. 그래도 읽어 줘.`
  ],
  dad: [
    () => `아빠한테 편지 쓰는 게 좀 쑥스럽긴 한데 한번 써 봤어.`,
    () => `평소에 말 잘 안 하는 편이라 글로라도 해 두고 싶었어.`
  ],
  lover: [
    () => `요즘 네 하루는 어때? 궁금한 게 많아서 이렇게 물어봐.`,
    () => `별일 아니야. 그냥 오늘 네가 자꾸 생각나서 적어.`,
    () => `12월이라 너한테 하는 말이 많아지네. 다 읽어 줘.`
  ],
  sibling: [
    () => `요즘 뭐 하고 지내? 크리스마스라 한번 써 봤어.`,
    () => `평소엔 티격태격만 하는데 이번엔 다정하게 한번 써 본다.`
  ]
};

const OPEN_PLAYFUL = {
  default: [
    () => `요즘 잘 살아? 나는 편지 쓰는 사람 됐어. 이상하지.`,
    () => `크리스마스라고 갑자기 다정해진 나를 한번 봐.`,
    () => `할 얘기가 쌓여서 카톡으로는 안 되겠어. 이렇게 온다.`,
    () => `네가 이거 읽으면서 어떤 표정일지 궁금해서 썼어.`
  ],
  mom: [
    () => `엄마 나 편지 씀. 놀라지 마. 나름 진지해.`,
    () => `오늘은 엄마한테 잘 보이려고 이렇게까지 해 봤어.`
  ],
  dad: [
    () => `아빠, 나 편지 씀. 이거 읽고 좀 웃어.`,
    () => `아빠한테 이런 거 보내는 거 나도 처음이야. 봐 줘.`
  ],
  lover: [
    () => `이거 보면 좀 웃을 거야. 나도 쓰면서 웃었으니까.`,
    () => `오늘은 내가 먼저 다정한 척해 볼게. 어때, 어색해?`
  ],
  sibling: [
    () => `놀리려고 쓴 거 아니야. 반은 진짜야.`,
    () => `우리 사이에 이런 거 어색한데 크리스마스니까 봐준다.`
  ]
};

const OPEN_PLAIN = {
  default: [
    () => `크리스마스라 몇 줄 적어.`,
    () => `올해 있었던 일 몇 개 적어 둘게.`,
    () => `길게는 안 쓸게. 한두 개만.`
  ],
  teacher: [
    () => `크리스마스를 맞아 인사드리려고 몇 자 적어요.`,
    () => `올해가 가기 전에 감사하다는 말씀을 드리고 싶어서 편지를 써요.`
  ]
};

const OPEN_TEACHER = [
  () => `크리스마스 인사를 드리면서 제가 좋아했던 학교 이야기도 조금 들려드리고 싶었어요.`,
  () => `연말에 인사드리고 싶어서 편지를 써요. 길지는 않아요.`,
  () => `만나서 말씀드리면 짧게 끝날 것 같아서 글로 조금 더 적어요.`
];

function sceneOf(ep) {
  const body = cleanText(ep.text);
  const place = cleanText(ep.place);
  if (!body) return '';
  return place ? `${place}에서 ${body}` : body;
}

/* ---------------- 기억 문단 ----------------
   {w}=날짜, {s}=사용자가 적은 기억(명사형: '…한 날'). {s} 뒤에 조사를 붙이는 틀은
   받침에 따라 '이/가'를 골라야 하므로 josa()를 쓴다.                              */
const j = (s, a, b) => josa(String(s || '').trim(), a, b);

const EP_FRAME_WARM = [
  [
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었잖아. 그날은 별일 아니었는데 지금도 떠올라.`,
    (w, s) => `${w}, ${s}. 이건 너도 기억하지.`,
    (w, s) => `우리 ${s}${j(s, '이', '가')} 있었잖아. 그때 나는 좀 좋았어.`
  ],
  [
    (w, s) => `또 ${w}에 ${s}도 있었고. 그것도 그냥 지나간 하루였는데.`,
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었던 거 기억나? 그날 네가 제일 신나 있었어.`,
    (w, s) => `그리고 ${w}. ${s}. 글자로 쓰니까 좀 다르네.`
  ],
  [
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었어. 그건 좀 오래 남았어.`,
    (w, s) => `${w}도 있었지. ${s}. 이건 안 적으면 잊을까 봐 적어.`,
    (w, s) => `마지막은 ${w}${josa(w, '이야', '야')}. ${s}.`
  ],
  [
    (w, s) => `${w}, ${s}. 이런 날이 몇 개 있어서 올해가 됐나 봐.`,
    (w, s) => `${w}에 있었던 ${s} 말이야. 그날 네가 제일 신나 있었어.`
  ]
];

const EP_FRAME_PLAYFUL = [
  [
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었잖아. 그거 아직도 웃기다.`,
    (w, s) => `${w} 말야. ${s}. 대충 알겠지.`
  ],
  [
    (w, s) => `그리고 ${w}에 ${s}도 있었고. 그날 우리 둘 다 별일 아니라고 했는데.`,
    (w, s) => `${w}에 ${s} 기억나? 그날 네 표정 아직도 생각난다.`
  ],
  [
    (w, s) => `${w}, ${s}. 이건 네가 더 잘 기억할 듯.`,
    (w, s) => `${w}에 ${s}도 있었어. 안 넣으면 섭섭할 것 같아서.`
  ],
  [
    (w, s) => `${w}에 ${s} 있었는데, 그거 우리 둘만 아는 거다.`,
    (w, s) => `마지막으로 ${w}. ${s}.`
  ]
];

const EP_FRAME_PLAIN = [
  [(w, s) => `${w}에 ${s}.`, (w, s) => `${w}, ${s}.`],
  [(w, s) => `${w}에는 ${s}${j(s, '이', '가')} 있었어.`, (w, s) => `또 ${w}, ${s}.`],
  [(w, s) => `${w}에 ${s}도 있었고.`, (w, s) => `${w}, ${s}. 이건 그냥 적어 둬.`],
  [(w, s) => `${w}에 ${s} 있었지.`, (w, s) => `마지막은 ${w}. ${s}.`]
];

const EP_FRAME_TEACHER = [
  [
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었는데 그날 제가 참 좋았어요.`,
    (w, s) => `${w}, ${s}. 그날 일은 아직도 기억나요.`
  ],
  [
    (w, s) => `${w}에 ${s}도 있었어요.`,
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었던 거 기억하세요? 저는 그때 많이 웃었어요.`
  ],
  [
    (w, s) => `${w}에 있었던 ${s} 말이에요. 그게 오래 남았어요.`,
    (w, s) => `${w}에는 ${s}${j(s, '이', '가')} 있었어요.`
  ],
  [
    (w, s) => `마지막은 ${w}예요. ${s}.`,
    (w, s) => `${w}에 ${s}${j(s, '이', '가')} 있었는데, 그날 선생님 덕분에 편했어요.`
  ]
];

/* ---------------- 잇는 문단 ---------------- */
const BRIDGE = {
  warm: [
    '쓰다 보니 좀 뭉클해.',
    '올해는 이런 게 참 많았어.',
    '그날이 왜 좋았는지는 나도 잘 모르겠어.',
    '요즘 어떻게 지내는지도 궁금하고.'
  ],
  playful: [
    '이쯤이면 내가 꽤 정성스러운 거 알겠지.',
    '더 쓰면 편지가 아니라 일기다.',
    '정리했는데도 네가 제일 많이 나온다.',
    '할 얘기가 꼬리에 꼬리를 무네.'
  ],
  plain: [
    '그래서 올해가 이랬어.',
    '이게 내가 기억하는 올해다.',
    '쓸 말은 이 정도면 된 것 같아.'
  ],
  teacher: [
    '쓰다 보니 지난 일이 금방 떠올라요.',
    '그때 받은 마음이 아직 남아 있어요.',
    '그날 일은 조금 더 말씀드리고 싶었어요.'
  ]
};

/* ---------------- 마무리 ---------------- */
const CLOSE = {
  warm: [
    '25일에 보자. 그날은 네가 좋아하는 거 먹자.',
    '답장은 천천히 해. 25일에 보자.',
    '올해도 옆에 있어 줘서 고마웠어.',
    '25일에 봐. 잘 지내고 있어.'
  ],
  playful: [
    '25일에 봐. 미리 열면 재미없음.',
    '퀴즈 다 맞히면 내가 커피 산다.',
    '답장 안 해도 돼. 읽었으면 됐다.',
    '25일에 보자. 늦으면 혼난다.'
  ],
  plain: [
    '25일에 보자.',
    '답장은 안 해도 돼. 읽어 줘서 고마워.',
    '메리 크리스마스.'
  ],
  mom: [
    '엄마, 고맙고 미안해. 25일에 봐.',
    '올해도 고마웠어. 25일에 열어 봐.',
    '밥 잘 챙겨 먹어. 사랑해.'
  ],
  dad: [
    '아빠, 올해도 고마웠어. 25일에 봐.',
    '말로는 잘 못 하는데 고맙다는 건 알아줘.',
    '건강 챙겨. 사랑해.'
  ],
  lover: [
    '25일에 열어. 그때 맛있는 거 먹자.',
    '보고 싶어. 25일에 봐.',
    '그날은 아무 데도 안 가고 우리 둘만 있자.'
  ],
  sibling: [
    '25일에 봐. 그리고 밥 사 줘.',
    '올해도 수고했어. 25일에 보자.'
  ],
  teacher: [
    '건강하게 연말 보내세요. 새해에 인사드리러 갈게요.',
    '추운데 몸 잘 챙기세요. 크리스마스 잘 보내세요.',
    '시간 되실 때 찾아뵐게요. 감사했습니다.'
  ]
};

function normTone(t) { return ['warm', 'playful', 'plain'].includes(t) ? t : 'warm'; }

function framePool(tone, rel, i) {
  if (rel === 'teacher') return EP_FRAME_TEACHER[Math.min(i, 3)];
  if (tone === 'playful') return EP_FRAME_PLAYFUL[Math.min(i, 3)];
  if (tone === 'plain') return EP_FRAME_PLAIN[Math.min(i, 3)];
  return EP_FRAME_WARM[Math.min(i, 3)];
}

function openPool(tone, rel) {
  if (rel === 'teacher') return OPEN_TEACHER;
  if (tone === 'playful') return OPEN_PLAYFUL[rel] || OPEN_PLAYFUL.default;
  if (tone === 'plain') return OPEN_PLAIN[rel] || OPEN_PLAIN.default;
  return OPEN_WARM[rel] || OPEN_WARM.default;
}

function closePool(tone, rel) {
  if (rel === 'teacher') return CLOSE.teacher;
  if (rel === 'mom') return tone === 'plain' ? CLOSE.plain : CLOSE.mom;
  if (rel === 'dad') return tone === 'plain' ? CLOSE.plain : CLOSE.dad;
  if (rel === 'lover') return tone === 'plain' ? CLOSE.plain : CLOSE.lover;
  if (rel === 'sibling') return tone === 'plain' ? CLOSE.plain : CLOSE.sibling;
  return CLOSE[tone] || CLOSE.warm;
}

/* 기억 한 줄을 '명사형'으로 다듬는다.
   '체육관 뒤에서 빵을 반씩 나눠 먹은 날.' → '체육관 뒤에서 빵을 반씩 나눠 먹은 날'       */
function memPhrase(text) {
  return cleanText(text).replace(/\s*(했|였|았|었)던\s*날$/, '던 날').trim();
}

/* 기억 카드에 적힌 '그때 내 마음' — 사용자가 적은 말을 그대로 살린다.
   입력에 없는 감정을 만들지 않고, 끝 문장부호만 맞춘다(STT로 들어온 마침표 중복 방지). */
function heartPhrase(text) {
  const t = cleanText(String(text || '')).replace(/[.!?…~]+$/, '').trim();
  return t ? `${t}.` : '';
}

/* 손글씨 편지다운 마무리 정리 — 호격 뒤 쉼표, 중복 공백, 문장부호 겹침을 없앤다. */
function tidyLetter(text) {
  return String(text)
    .split(/\n{2,}/)
    .map((para) => para
      .replace(/([가-힣]{1,6}[아야]),\s+/g, '$1 ')
      .replace(/\s+/g, ' ')
      .replace(/\s*([,.!?])\s*/g, '$1 ')
      .replace(/([.!?])\1+/g, '$1')
      .trim())
    .filter(Boolean)
    .join('\n\n');
}

export function buildLetter(gift, { clean = true, nonce = 0 } = {}) {
  const g = gift;
  const rel = REL_INFO[g.rel] ? g.rel : 'other';
  const tone = normTone(g.tone);
  const seedKey = JSON.stringify([
    g.to, g.from, g.rel, g.tone, g.nick,
    (g.episodes || []).map(e => [e.date, e.text, e.place])
  ]);
  const rnd = seeded(hashStr(seedKey) + nonce * 7919);

  const n = addressOf(g);
  const pool = openPool(tone, rel);
  /* 첫 문장 끝에 호격을 붙인다. 실제 편지는 '지우야 요즘…'처럼 이름을 맨 앞에 한 번만 쓴다. */
  const vocative = rel === 'teacher' ? '선생님' : n;
  let first = pick(rnd, pool)();
  if (rel === 'teacher') {
    first = `선생님 ${first}`;
  } else if (vocative && !first.startsWith(vocative)) {
    const call = /(엄마|아빠|선생님)$/.test(vocative) ? vocative : `${vocative}${josa(vocative, '아', '야')}`;
    first = `${call} ${first}`;
  }
  const paras = [first];

  const eps = (g.episodes || []).filter(e => e.text && String(e.text).trim());
  const nowYear = new Date().getFullYear();
  const withYear = eps.some(e => {
    const d = parseDate(e.date);
    return d && d.getFullYear() !== nowYear;
  });
  /* 기억은 한 문단에 모아 쓴다. 문장마다 문단을 나누면 시처럼 벌어져 AI 티가 난다. */
  const memSentences = [];
  eps.slice(0, 4).forEach((ep, i) => {
    const w = whenOf(ep.date, withYear);
    const s = memPhrase(sceneOf(ep));
    if (!s) return;
    const frames = framePool(tone, rel, i);
    memSentences.push(pick(rnd, frames)(w, s));
    /* 그 기억에 남긴 마음이 있으면 바로 뒤에 한 문장으로 둔다 */
    const heart = heartPhrase(ep.heart);
    if (heart) memSentences.push(heart);
  });
  const br = REL_INFO[rel].honor ? BRIDGE.teacher : BRIDGE[tone] || BRIDGE.warm;
  if (memSentences.length) {
    if (eps.length <= 2) {
      memSentences.push(REL_INFO[rel].honor
        ? '요즘 어떻게 지내시는지 궁금해요.'
        : tone === 'playful'
          ? '요즘 뭐 하고 지내는지 궁금하긴 하다.'
          : '요즘 어떻게 지내는지 궁금하고.');
    }
    memSentences.push(pick(rnd, br));
    paras.push(memSentences.join(' '));
  }
  paras.push(pick(rnd, closePool(tone, rel)));
  paras.push(`— ${g.from || '나'}`);

  let text = paras.join('\n\n');

  if (clean) {
    const { text: tidy } = deCliche(text);
    text = tidy;
  }
  text = tidyLetter(text);
  return text;
}

/* AI 초안은 문장마다 줄바꿈을 넣어 오기도 한다. 그대로 두면 받는 화면에서
   한 문장이 한 문단이 되어 시처럼 벌어진다. 문단 단위로 다시 묶고,
   서명이 없으면 보낸 사람 이름을 붙인다. */
function splitParagraph(text, per = 3) {
  const parts = text.match(/[^.!?…]+[.!?…]+(?:\s|$)|[^.!?…]+$/g) || [text];
  const out = [];
  for (let i = 0; i < parts.length; i += per) {
    const p = parts.slice(i, i + per).join('').trim();
    if (p) out.push(p);
  }
  return out;
}

export function normalizeLetter(input, from = '') {
  const raw = String(input || '').replace(/\r\n?/g, '\n').trim();
  if (!raw) return '';
  const isAside = (line) => /^(—|–|-|P\.?\s?S\.?)/i.test(line);
  const blocks = [];
  for (const chunk of raw.split(/\n{2,}/)) {
    const lines = chunk.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.every(isAside)) { blocks.push(lines.join('\n')); continue; }
    /* 한 줄짜리 블록은 이미 한 문단 — 그대로 둔다 */
    if (lines.length === 1) { blocks.push(lines[0]); continue; }
    blocks.push(...splitParagraph(lines.join(' ')));
  }
  let out = blocks.join('\n\n');
  if (from && !/(^|\n)\s*(—|–|-)\s*\S/.test(out)) out += `\n\n— ${from}`;
  return out;
}

/* deliberately generic draft, to show what "AI 티" looks like */
export function buildGeneric(gift) {
  const name = gift.to || '너';
  const eps = (gift.episodes || []).filter(e => e.text);
  const dates = eps.map(e => (e.date ? fmtDate(e.date) : '어느 날'));
  return [
    `안녕, ${name}${josa(name, '아', '야')}. 12월이 되어 소중한 추억들을 떠올리며 이 편지를 씁니다.`,
    eps.length
      ? `우리가 함께한 ${dates.join(', ')} — 그 모든 순간이 제게는 정말 행복한 순간이었어요. 그날의 시간을 통해 서로를 더 잘 알게 되었고, 그때의 따뜻한 마음이 아직도 느껴집니다.`
      : '우리가 함께한 모든 순간이 제게는 정말 행복한 순간이었어요.',
    `${name}${josa(name, '은', '는')} 언제나 함께해줘서 진심으로 감사한 마음입니다. 이것은 단순한 선물이 아니라 우리 사이의 소중한 전환점이 되어집니다.`,
    '다양한 추억과 핵심적인 순간들, 그리고 변치 않는 사랑이 앞으로도 이어지길 바랍니다. 앞으로의 행보가 기대됩니다.',
    '— ' + (gift.from || '나')
  ].join('\n\n');
}

/* ---------------- quiz : 단답형 · 서술형 ----------------
   날짜(년·월·일)나 정확한 숫자를 묻지 않는다.
   기억에 적힌 장면·사물·느낌을 떠올려 한 단어(단답형)나
   한 줄(서술형)로 적게 한다. 채점은 단답형만 한다. */

function shortText(t, n = 26) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/* 조사·어미를 떼어 낼 때 쓰는 목록 (긴 것부터) */
const QUIZ_PARTICLES = ['에서', '에게', '한테', '으로', '부터', '까지', '이랑', '을', '를', '이', '가', '에', '로', '와', '과', '랑', '도', '만', '의', '은', '는'];
const QUIZ_STOP = new Set(['그날', '이날', '그때', '우리', '내가', '네가', '너랑', '같이', '함께', '정말', '너무', '하루', '아침', '저녁', '새벽', '때', '것', '거', '수', '줄', '일', '날', '그리고', '근데', '진짜', '완전', '약간', '좀', '더', '또', '다', '안', '못', '잘', '너', '나', '이거', '그거']);

/* 기억 문장에서 "빈칸"으로 낼 만한 낱말 하나를 고른다.
   - 조사가 붙은 낱말만 후보로 본다 (빵을 → 빵, 정거장을 → 정거장).
   - 한 글자 낱말은 을/를/이/가/에 같은 목적격·부사격 조사일 때만 (먹은·가는 같은 어미 제외).
   - 숫자가 든 낱말은 쓰지 않는다 (정확한 수치를 묻지 않기 위해). */
function blankTarget(text) {
  const tokens = String(text).split(/\s+/);
  let best = null;
  tokens.forEach((raw, i) => {
    const t = raw.replace(/[.,!?~…"'“”‘’()\[\]]+$/g, '');
    for (const p of QUIZ_PARTICLES) {
      if (t.length <= p.length || !t.endsWith(p)) continue;
      const stem = t.slice(0, -p.length);
      if (!stem) break;
      if (/[0-9]/.test(stem)) break;
      if (QUIZ_STOP.has(stem)) break;
      if (stem.length === 1 && (p === '은' || p === '는')) break;  /* 먹은·가는 같은 어미 */
      if (stem.length > 6) break;
      if (/(했|었|았|겠|하|되|시)$/.test(stem)) break;
      const score = stem.length * 3
        + (['을', '를', '이', '가'].includes(p) ? 2 : 0)
        + (['에', '에서', '에게', '한테', '으로', '로'].includes(p) ? 1 : 0)
        + i * 0.1;
      if (!best || score > best.score) best = { stem, particle: p, index: i, raw: t, score };
      break;
    }
  });
  if (!best) return null;
  const out = tokens.slice();
  out[best.index] = out[best.index].replace(best.raw, `___${best.particle}`);
  return { stem: best.stem, particle: best.particle, blanked: out.join(' ') };
}

/* 힌트 문구 — 조사 문제를 피하려고 "첫 글자는 ‘X’예요"로 쓴다 */
function hintOf(word) {
  const s = String(word || '');
  if (!s) return '';
  if (s.length <= 1) return '한 글자면 돼요.';
  return `첫 글자는 ‘${s[0]}’예요. ${s.length}글자면 돼요.`;
}

export function buildQuiz(gift, { max = 4 } = {}) {
  const eps = (gift.episodes || []).filter(e => e.text && e.text.trim());
  if (!eps.length) return [];
  const qs = [];

  /* 1. 단답형 — 기억 속 낱말 채우기 */
  for (const ep of eps) {
    const b = blankTarget(ep.text);
    if (!b) continue;
    qs.push({
      kind: 'short',
      q: `「${b.blanked}」 — 빈칸에 들어갈 말은 뭐예요?`,
      hint: hintOf(b.stem),
      accept: [b.stem],
      memory: ep.text,
      ok: '그날 장면이 그대로 떠오르나 봐요.',
      no: '이 장면이었어요.'
    });
    break;
  }

  /* 2. 서술형 — 그날 장면 한 줄 */
  qs.push({
    kind: 'long',
    q: `「${shortText(eps[0].text, 40)}」 — 그때 가장 기억에 남는 장면을 한 줄로 적어 주세요.`,
    hint: '',
    accept: [],
    memory: eps[0].text,
    ok: '적어 준 장면, 잘 읽었어요.',
    no: ''
  });

  /* 3. 단답형 — 별명 */
  const nickTo = gift.nick && gift.nick.to;
  if (nickTo) {
    qs.push({
      kind: 'short',
      q: '내가 너를 부르는 말은 뭐예요?',
      hint: hintOf(nickTo),
      accept: [nickTo],
      memory: '',
      ok: '그렇게 부르고 있었죠.',
      no: '조금 달라요.'
    });
  }

  /* 4. 서술형 — 그날 기분 */
  const second = eps[1] || eps[0];
  qs.push({
    kind: 'long',
    q: `「${shortText(second.text, 40)}」 — 그날 기분은 어땠어요? 한 줄로 적어 주세요.`,
    hint: '',
    accept: [],
    memory: second.text,
    ok: '그 마음도 같이 기억해 둘게요.',
    no: ''
  });

  /* 5. 단답형 — 장소를 적어 둔 기억이 있으면 */
  const withPlace = eps.find(e => e.place && String(e.place).trim());
  if (withPlace) {
    qs.push({
      kind: 'short',
      q: `「${shortText(withPlace.text, 34)}」 — 이날 있었던 곳은 어디예요?`,
      hint: hintOf(String(withPlace.place).trim()),
      accept: [String(withPlace.place).trim()],
      memory: withPlace.text,
      ok: '그곳이었죠.',
      no: '이날은 여기였어요.'
    });
  }

  /* 6. 단답형 — 만든 사람 */
  if (gift.from) {
    qs.push({
      kind: 'short',
      q: '이 트리를 만든 사람은 누구예요?',
      hint: '',
      accept: [gift.from],
      memory: '',
      ok: '맞아요.',
      no: '다시 생각해 보세요.'
    });
  }

  return qs.slice(0, max);
}

/* 단답형 채점 — 띄어쓰기·조사·‘~요’를 무시하고 견준다 */
export function normalizeAnswer(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, '')
    .replace(/(입니다|이에요|예요|이요|요|이다|다)$/, '');
}

export function checkAnswer(item, input) {
  const a = normalizeAnswer(input);
  const accepts = (item && item.accept) || [];
  if (!a) return 'empty';
  for (const raw of accepts) {
    const b = normalizeAnswer(raw);
    if (!b) continue;
    if (a === b) return 'right';
    if (b.length >= 2 && a.includes(b)) return 'right';
    if (a.length >= 2 && b.includes(a)) return 'right';
    for (let i = 0; i + 2 <= b.length; i++) {
      if (a.includes(b.slice(i, i + 2))) return 'close';
    }
  }
  return 'wrong';
}

/* ---------------- demo gift ---------------- */
export function demoGift() {
  return {
    v: 1,
    id: 'demo',
    title: '지우에게 가는 트리',
    to: '지우',
    from: '민서',
    rel: 'friend',
    nick: { to: '콩이', from: '민서' },
    tone: 'warm',
    plan: 'single',
    message: '',
    episodes: [
      { date: '2025-03-14', text: '체육관 뒤에서 급식 빵을 반씩 나눠 먹은 날', photo: '', place: '' },
      { date: '2025-11-02', text: '막차 놓쳐서 두 정거장을 걸어오며 수다 떤 날', photo: '', place: '' },
      { date: '2026-06-21', text: '수학여행 방에서 새벽 3시까지 안 자고 떠든 날', photo: '', place: '' }
    ],
    letter: '',
    openAt: '',
    ornaments: [
      { type: 'bauble', by: '민서', note: '', at: '' },
      { type: 'sock', by: '하늘', note: '', at: '' },
      { type: 'bell', by: '서준', note: '', at: '' },
      { type: 'ribbon', by: '유나', note: '', at: '' },
      { type: 'snow', by: '도윤', note: '', at: '' },
      { type: 'candy', by: '민서', note: '', at: '' },
      { type: 'star', by: '예린', note: '', at: '' }
    ],
    created: '2026-12-01'
  };
}

/* unseal a friend ornament note, if present */
export function ornamentNote(o) {
  return (o && o.note && String(o.note).trim()) || '';
}
