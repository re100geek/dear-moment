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
  return withYear ? fmtDate(iso) : fmtDateShort(iso);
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

/* ---------------- 여는 문단 ---------------- */
const OPEN_WARM = {
  default: [
    (g, n) => `12월이 되면 괜히 ${n}${josa(n, '이', '가')} 생각난다. 그래서 트리 하나를 만들면서 이 글도 같이 적어둔다.`,
    (g, n) => `보내는 편지를 쓰려고 앉았는데, 막상 쓰려니 뭐부터 써야 할지 모르겠더라. 그래서 기억부터 하나씩 꺼내봤다.`,
    (g, n) => `올해 있었던 일을 세어 보다가, 이걸 글로 남긴 적은 한 번도 없다는 걸 알았다. 늦었지만 지금 적어둔다.`
  ],
  mom: [
    (g, n) => `엄마한테 편지를 쓰는 게 좀 어색하긴 한데, 12월이라 한 번쯤은 해두고 싶었다.`,
    (g, n) => `올해 엄마랑 있었던 일을 몇 개 적어두려고 한다. 별일 아닌 것들인데, 나는 그게 좋았다.`
  ],
  dad: [
    (g, n) => `아빠한테 이런 걸 보내는 게 처음이라 좀 쑥스럽다. 그래도 12월이니까 한 번 적어본다.`,
    (g, n) => `평소엔 말을 잘 안 하는 편인데, 올해 아빠랑 있었던 일 몇 개는 적어두고 싶었다.`
  ],
  lover: [
    (g, n) => `12월이라 그런지 ${n}${josa(n, '이', '가')} 자주 생각난다. 이번엔 말로만 하지 말고 글로 남겨두려고 한다.`,
    (g, n) => `올해 우리 사이에 있었던 날들을 하나씩 적어봤다. 다 기억하고 있다는 걸 알려주고 싶었다.`
  ],
  sibling: [
    (g, n) => `평소엔 티격태격만 하는데, 12월이라 그런지 올해 있었던 일이 자꾸 생각난다.`,
    (g, n) => `${n}랑 있었던 일을 적어두면 나중에 웃을 수 있을 것 같아서 몇 개 적어본다.`
  ]
};

const OPEN_PLAYFUL = {
  default: [
    (g, n) => `어이, ${n}. 12월이라 그런지 네 생각이 나서 트리나 하나 만들어봤다. 별거 아님. 진짜임.`,
    (g, n) => `갑자기 편지 쓰는 사람이 됐다. 나도 좀 당황스럽다. 읽어봐라.`,
    (g, n) => `${n}, 이거 읽고 있으면 좀 웃기지. 나도 지금 좀 웃기다.`
  ],
  mom: [
    (g, n) => `엄마, 나 편지 쓰는 사람 됐다. 12월이라 그런가. 별거 아닌데 한 번 읽어봐.`,
    (g, n) => `엄마한테 이런 거 보내는 거 나도 처음이다. 이상하면 웃고 넘겨.`
  ],
  dad: [
    (g, n) => `아빠, 나 편지 씀. 놀라지 마. 12월이라 그런 거임.`,
    (g, n) => `아빠한테 보내는 편지라니 나도 어색하다. 그냥 웃으면서 읽어줘.`
  ],
  lover: [
    (g, n) => `${n}, 이거 보면 좀 웃을 거다. 나도 웃으면서 썼으니까.`,
    (g, n) => `12월이라 뭔가 해보고 싶었다. 그래서 이걸 만들었는데, 생각보다 진지해짐.`
  ],
  sibling: [
    (g, n) => `${n}, 이거 놀리려고 쓴 거 아니다. 진짜다. 반은 진짜.`,
    (g, n) => `우리 사이에 이런 거 어색한데, 12월이니까 한 번 봐준다.`
  ]
};

const OPEN_PLAIN = {
  default: [
    (g, n) => `12월이라 트리를 하나 만들었다. 올해 있었던 일 몇 개를 적어둔다.`,
    (g, n) => `길게 쓰지 않으려고 한다. 기억 몇 개만 적는다.`,
    (g, n) => `올해 있었던 일을 정리해둔다. 읽어보면 알 거다.`
  ],
  teacher: [
    (g, n) => `선생님, 12월이라 문득 생각이 나서 글을 남깁니다. 길게 쓰지는 않겠습니다.`,
    (g, n) => `선생님께 편지를 드리는 게 처음이라 조심스럽습니다. 올해 있었던 일 몇 가지만 적어봅니다.`
  ]
};

const OPEN_TEACHER = [
  (g, n) => `${REL_INFO.teacher.call}, 12월이라 문득 생각이 나서 글을 남깁니다. 올해 있었던 일 몇 가지를 적어봅니다.`,
  (g, n) => `선생님, 지난 일들을 한 번 정리해두고 싶어서 이렇게 씁니다. 길지 않습니다.`
];

/* ---------------- 기억 문단 ---------------- */
function sceneOf(ep) {
  const body = cleanText(ep.text);
  const place = cleanText(ep.place);
  if (!body) return '';
  return place ? `${place}에서 ${body}` : body;
}

const EP_FRAME_WARM = [
  [
    (w, s) => `${w}, ${s}. 그날 일이 자주 떠오른다.`,
    (w, s) => `기억나는 날이 하나 있다. ${w}. ${s}. 그때는 그냥 지나간 하루였는데, 지금 보면 좋은 날이었다.`
  ],
  [
    (w, s) => `또 하나는 ${w}. ${s}. 이렇게 적어놓고 보니, 우리 사이에도 그런 날이 꽤 있었다.`,
    (w, s) => `${w}도 넣고 싶었다. ${s}. 한 줄로 남겨두면 나중에도 꺼내볼 수 있으니까.`
  ],
  [
    (w, s) => `마지막으로 ${w}. ${s}. 이건 특히 잊지 않으려고 적는다.`,
    (w, s) => `${w}, ${s}. 그날 있었던 일은 아직 내 기억에 남아 있다.`
  ],
  [
    (w, s) => `${w}도 있었다. ${s}. 그날 생각이 나면 나도 모르게 웃는다.`,
    (w, s) => `또 ${w}. ${s}. 이런 날이 하나씩 쌓여서 올해가 됐나 보다.`
  ]
];

const EP_FRAME_PLAYFUL = [
  [
    (w, s) => `${w}. ${s}. 이거 기억하지? 기억 못 하면 좀 서운하다.`,
    (w, s) => `${w}이었나. ${s}. 대충 이쯤이면 알아듣겠지.`
  ],
  [
    (w, s) => `${w}도 있다. ${s}. 그날 우리 둘 다 별일 아니라고 했는데, 지금 보니 별일 맞다.`,
    (w, s) => `${w}. ${s}. 이건 설명 안 해도 알 거다.`
  ],
  [
    (w, s) => `그리고 ${w}. ${s}. 이건 네가 더 잘 기억할 것 같아서 설명은 생략한다.`,
    (w, s) => `${w}도 넣는다. ${s}. 안 넣으면 섭섭할 것 같아서.`
  ],
  [
    (w, s) => `${w}. ${s}. 이거 우리 둘만 아는 거다.`,
    (w, s) => `${w}도 있었다. ${s}. 어쩌다 이렇게 많이 겪었나 싶다.`
  ]
];

const EP_FRAME_PLAIN = [
  [(w, s) => `${w}, ${s}.`, (w, s) => `${w}. ${s}.`],
  [(w, s) => `또 ${w}, ${s}.`, (w, s) => `${w}도 있다. ${s}.`],
  [(w, s) => `${w}, ${s}.`, (w, s) => `그리고 ${w}. ${s}.`],
  [(w, s) => `${w}도 있었다. ${s}.`, (w, s) => `또 하나. ${w}, ${s}.`]
];

const EP_FRAME_TEACHER = [
  [
    (w, s) => `${w}, ${s}. 그날 일이 아직 기억에 남아 있습니다.`,
    (w, s) => `${w}이었습니다. ${s}. 그때는 지나가는 하루였는데, 지금도 떠오릅니다.`
  ],
  [
    (w, s) => `${w}도 있습니다. ${s}.`,
    (w, s) => `또 하나는 ${w}입니다. ${s}.`
  ],
  [
    (w, s) => `${w}, ${s}. 이 일은 특히 기억하고 있습니다.`,
    (w, s) => `${w}도 있었습니다. ${s}.`
  ],
  [
    (w, s) => `${w}, ${s}.`,
    (w, s) => `${w}도 있습니다. ${s}.`
  ]
];

/* ---------------- 잇는 문단 ---------------- */
const BRIDGE = {
  warm: [
    '이렇게 모아 보니 올해 우리 사이에 있었던 일이 한두 개가 아니다. 다 기억하고 있다고 말하면 좀 부끄러우니까, 트리에 걸어두는 걸로 대신한다.',
    '별일 아닌 것들인데, 막상 글로 쓰면 다르게 보인다. 그래서 이번엔 지우지 않고 남겨두기로 했다.',
    '돌아보면 웃긴 일도 있고, 조금 미안한 일도 있다. 그런 것까지 다 담을 수는 없어서 몇 개만 골랐다.'
  ],
  playful: [
    '정리하자면, 나는 그런 날들을 꽤 기억하고 있다. 이런 거 쓰는 것도 처음이라 좀 어색하긴 하다.',
    '어쨌든 결론은 하나다. 올해도 재밌었다.',
    '더 쓰면 길어지니까 여기서 접는다. 나머지는 25일에.'
  ],
  plain: [
    '적어놓고 보니 올해도 몇 번은 웃었다.',
    '이 정도면 정리가 된 것 같다.',
    '더 없다. 이게 올해다.'
  ],
  teacher: [
    '이런 일들이 쌓여서 올해가 되었습니다. 한 번쯤 정리해두고 싶었습니다.',
    '적어놓고 보니 지난 일이 꽤 선명합니다.'
  ]
};

/* ---------------- 마무리 ---------------- */
const CLOSE = {
  warm: [
    '25일에 열어봐. 그날은 네가 좋아하는 거 하자.',
    '올해도 네 옆에 있고 싶다. 그게 다다.',
    '별거 아닌 트리지만, 받아줘.'
  ],
  playful: [
    '25일에 열어. 미리 열면 재미없음.',
    '퀴즈 다 맞히면 내가 커피 산다. 틀리면 네가 사는 거다.',
    '답장은 안 해도 된다. 읽었으면 됐다. 진짜로.'
  ],
  plain: [
    '25일에 열어. 그리고 연락해.',
    '올해 고마웠어. 다음에 밥 먹자.',
    '메리 크리스마스.'
  ],
  mom: [
    '25일에 열어봐. 늘 고맙고, 올해도 그렇다.',
    '별거 아닌 거지만 받아줘. 그리고 올해도 고마웠어.'
  ],
  dad: [
    '25일에 열어봐. 올해도 고마웠다.',
    '말로는 잘 못 하는데, 고맙다는 건 알고 있었으면 좋겠다.'
  ],
  lover: [
    '25일에 열어봐. 그날은 우리 둘만의 하루로 하자.',
    '올해도, 내년에도 옆에 있고 싶다.'
  ],
  sibling: [
    '25일에 열어. 그리고 밥 사줘.',
    '별거 아니지만 받아둬. 올해도 수고했다.'
  ],
  teacher: [
    '12월 25일에 열립니다. 따뜻한 연말 보내십시오.',
    '부디 건강하게 연말 보내시고, 새해에도 좋은 일만 있으시길 바랍니다.'
  ]
};

const PS = {
  warm: [
    'P.S. 트리에 장식을 하나씩 달면 재미있다. 25일에 다 열린다.',
    'P.S. 퀴즈도 몇 개 넣어뒀다. 다 맞히면 내가 커피 사는 거다.'
  ],
  playful: [
    'P.S. 퀴즈 틀리면 벌칙 있음. 각오해.',
    'P.S. 이 편지 아무한테도 보여주지 마. 부끄러우니까.'
  ],
  plain: ['P.S. 퀴즈 있음.', 'P.S. 25일에 알림 온다.'],
  teacher: ['P.S. 추억 퀴즈도 몇 문항 넣어두었습니다.', 'P.S. 늘 건강하시길 바랍니다.'],
  mom: ['P.S. 퀴즈도 넣어뒀어. 재밌게 봐.'],
  dad: ['P.S. 퀴즈 몇 개 있다.'],
  lover: ['P.S. 퀴즈 다 맞히면 상 준다.'],
  sibling: ['P.S. 퀴즈 틀리면 벌칙 있음.']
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

function psPool(tone, rel) {
  if (rel === 'teacher') return PS.teacher;
  if (PS[rel]) return PS[rel];
  return PS[tone] || PS.warm;
}

export function buildLetter(gift, { clean = true, nonce = 0 } = {}) {
  const g = gift;
  const rel = REL_INFO[g.rel] ? g.rel : 'other';
  const tone = normTone(g.tone);
  const honor = REL_INFO[rel].honor;
  const seedKey = JSON.stringify([
    g.to, g.from, g.rel, g.tone, g.nick,
    (g.episodes || []).map(e => [e.date, e.text, e.place])
  ]);
  const rnd = seeded(hashStr(seedKey) + nonce * 7919);

  const n = nickOf(g);
  const pool = openPool(tone, rel);
  const paras = [pick(rnd, pool)(g, n)];

  const eps = (g.episodes || []).filter(e => e.text && String(e.text).trim());
  const nowYear = new Date().getFullYear();
  const withYear = eps.some(e => {
    const d = parseDate(e.date);
    return d && d.getFullYear() !== nowYear;
  });
  eps.slice(0, 4).forEach((ep, i) => {
    const w = whenOf(ep.date, withYear);
    const s = sceneOf(ep);
    if (!s) return;
    const frames = framePool(tone, rel, i);
    paras.push(pick(rnd, frames)(w, s));
  });

  if (eps.length <= 2) {
    const checkIn = honor
      ? ['요즘 어떻게 지내시는지 궁금합니다. 연락이 뜸했는데, 잊은 것은 아닙니다.']
      : tone === 'playful'
        ? ['요즘 어떻게 지내는지 궁금하다. 연락 좀 해라.', '요즘 뭐 하고 지내는지 궁금하긴 하다. 안 물어봤지만.']
        : tone === 'plain'
          ? ['요즘 어떻게 지내는지 궁금하다.']
          : ['요즘 어떻게 지내는지 궁금하다. 연락이 뜸했는데, 그렇다고 잊은 건 아니다.'];
    paras.push(pick(rnd, checkIn));
  }
  const br = honor ? BRIDGE.teacher : BRIDGE[tone] || BRIDGE.warm;
  paras.push(pick(rnd, br));
  paras.push(pick(rnd, closePool(tone, rel)));
  paras.push(`— ${g.from || '나'}`);
  paras.push(pick(rnd, psPool(tone, rel)));

  let text = paras.join('\n\n');

  if (clean) {
    const { text: tidy } = deCliche(text);
    text = tidy;
  }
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
