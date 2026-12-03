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
   실제 한국인 편지 코퍼스에서 뽑은 결.
   · 첫 문장은 인사 한 줄 + 편지를 쓰는 이유 한 줄.
   · 호격은 buildLetter가 문장 맨 앞에 붙인다. 여기 문장에는 넣지 않는다.      */
const OPEN_WARM = {
  default: [
    () => `요즘 어떻게 지내? 크리스마스라 그냥 지나가기 아쉬워서 몇 줄 적어.`,
    () => `별일은 아닌데 문득 네 생각이 나서 펜을 들었어.`,
    () => `12월 되니까 네 얼굴이 자꾸 떠올라서 이렇게 써.`,
    () => `카톡으로 하기엔 좀 그래서 이렇게 왔어 ㅎㅎ`,
    () => `올해 있었던 일 정리하다 보니까 네가 제일 많이 나오더라.`
  ],
  mom: [
    () => `엄마 요즘 좀 쉬어? 크리스마스라고 편지 쓰는 나도 좀 웃기네 ㅎㅎ`,
    () => `평소엔 말도 짧게 하는 편인데 오늘은 몇 줄 길게 써 볼게.`,
    () => `이런 거 보내는 게 처음이라 좀 어색해. 그래도 읽어 줘.`
  ],
  dad: [
    () => `아빠, 나 편지 쓴다. 쑥스럽긴 한데 한번 써 봤어.`,
    () => `평소에 말 잘 안 하는 편이라 글로라도 해 두고 싶었어.`,
    () => `아빠한테 이런 거 보내는 거 나도 처음이야. 읽어 줘.`
  ],
  lover: [
    () => `요즘 네 하루는 어때? 궁금한 게 있어서 이렇게 물어봐.`,
    () => `별일 아니야. 그냥 오늘 네가 자꾸 생각나서.`,
    () => `12월이라 너한테 하는 말이 많아지네. 다 읽어 줘.`,
    () => `이런 편지 쓰는 거 나도 어색한데, 쓰다 보니까 좀 길어졌어.`
  ],
  sibling: [
    () => `요즘 뭐 하고 지내? 크리스마스라 한번 써 봤어.`,
    () => `평소엔 티격태격만 하는데 이번엔 다정하게 한번 써 본다 ㅋㅋ`
  ]
};

const OPEN_PLAYFUL = {
  default: [
    () => `나 지금 편지 쓰는 사람 됐다. 놀랍지 ㅋㅋ`,
    () => `크리스마스라 잠깐 다정해진 나를 한번 봐 ㅋㅋㅋ`,
    () => `할 얘기가 쌓여서 카톡으로는 안 되겠어. 이렇게 온다.`,
    () => `이거 읽으면서 네가 무슨 표정일지 궁금해서 썼어 ㅋㅋ`
  ],
  mom: [
    () => `엄마 나 편지 씀. 놀라지 마. 나름 진지해 ㅋㅋ`,
    () => `오늘은 엄마한테 잘 보이려고 이렇게까지 해 봤어.`
  ],
  dad: [
    () => `아빠, 나 편지 씀. 이거 읽고 좀 웃어 ㅋㅋ`,
    () => `오늘은 아빠한테 다정한 아들인 척해 볼게.`
  ],
  lover: [
    () => `이거 보면 웃을 거야. 나도 쓰면서 웃었으니까 ㅋㅋㅋ`,
    () => `오늘은 내가 먼저 다정한 척해 볼게. 어때, 어색해?`,
    () => `할 말은 많은데 카톡으로 하면 싱거워서 이렇게 온다 ㅋㅋ`
  ],
  sibling: [
    () => `놀리려고 쓴 거 아니야. 반은 진짜야 ㅋㅋ`,
    () => `우리 사이에 이런 거 어색한데 크리스마스니까 봐준다.`
  ]
};

const OPEN_PLAIN = {
  default: [
    () => `크리스마스라 몇 줄 적어.`,
    () => `길게는 안 쓸게. 한두 개만.`,
    () => `올해 있었던 일 몇 개 적어 둘게.`
  ],
  mom: [() => `엄마, 크리스마스라 몇 줄 적어.`],
  dad: [() => `아빠, 크리스마스라 몇 줄 적어.`],
  lover: [() => `크리스마스라 몇 줄 적어.`, () => `길게는 안 쓸게. 하나만.`]
};

const OPEN_TEACHER = [
  () => `크리스마스 인사드리려고 몇 자 적어요.`,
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
   v4: 기억 하나를 대화체로 풀고, 나머지는 한 문장 안에 잇는다.
   날짜가 문장 첫머리에 연달아 오지 않게 하는 것이 핵심.            */
const j = (s, a, b) => josa(String(s || '').trim(), a, b);

/* 웃긴 장면인지 — ㅋㅋㅋ/ㅎㅎ를 놓을 자리를 정한다 */
const MEM_FUN = /(웃|웃기|장난|놀|까먹|늦|뛰|넘어|실수|삐|투정|노래|춤|개그|드립|허둥|헤매|놓쳐|떠들|떠든|수다|폭소|빵 터)/;
const MEM_SAD = /(울|슬프|힘들|아팠|아프|다퉜|싸웠|미안|서운|그립|보고 싶)/;
const isFunny = (t) => MEM_FUN.test(String(t || '')) && !MEM_SAD.test(String(t || ''));

function recallLine(when, scene, style, rnd, season = false) {
  const nameday = /날$/.test(scene);
  if (season) {
    const pool = style === 'teacher'
      ? [`${when}에 ${scene} 있었죠.`, `${when}에 ${scene} 있었던 거 기억하세요?`]
      : style === 'parent'
        ? [`${when}에 ${scene} 있었잖아.`, `${when}에 ${scene} 있었지.`]
        : [`${when}에 ${scene} 있었잖아.`, `${when}에 ${scene}이었잖아.`];
    return pick(rnd, pool);
  }
  const pools = {
    friend: [
      () => `${when}에 ${scene}${nameday ? j(scene, '이', '가') : ''} 있었잖아.`,
      () => `${when}에 ${scene} 기억나?`,
      () => `${when}에 있었던 일인데, ${scene}.`,
      () => `${when} 말이야. ${scene}.`
    ],
    playful: [
      () => `${when}에 ${scene} 있었잖아. 그거 아직도 생각난다.`,
      () => `${when} 말야. ${scene}. 대충 알겠지.`
    ],
    lover: [
      () => `${when}에 ${scene} 있었잖아.`,
      () => `${when} 일 기억나? ${scene}.`,
      () => `${when}에 ${scene} 있었던 거, 너도 기억하지.`
    ],
    parent: [
      () => `${when}에 ${scene} 있었잖아.`,
      () => `${when}에 ${scene} 기억나?`,
      () => `${when}, ${scene}.`
    ],
    teacher: [
      () => `${when}에 ${scene} 있었죠.`,
      () => `${when}에 ${scene} 기억하세요?`,
      () => `${when}, ${scene}.`
    ],
    plain: [
      () => `${when}에 ${scene} 있었어.`,
      () => `${when}, ${scene}.`
    ]
  };
  return pick(rnd, pools[style] || pools.friend)();
}

function reactionLine(rel, tone, funny, heart, rnd) {
  if (heart) return heart;
  if (funny) {
    if (rel === 'friend' || rel === 'sibling') {
      return pick(rnd, tone === 'plain'
        ? ['그때 좀 웃겼어 ㅎㅎ', '지금 생각해도 웃기네.']
        : ['생각만 해도 웃기다 ㅋㅋㅋ', '그때 진짜 웃겼는데 ㅋㅋ', '아직도 그 장면 생각하면 웃음 나와 ㅋㅋㅋ', '그거 진짜 웃긴 거였지 ㅎㅎ']);
    }
    if (rel === 'lover') {
      return pick(rnd, tone === 'plain'
        ? ['그때 좀 웃겼지 ㅎㅎ', '지금 생각하면 웃기네.']
        : ['생각하면 아직도 웃음 나 ㅋㅋㅋ', '그날 생각하면 지금도 웃겨 ㅎㅎ', '그 장면은 아직도 웃겨 ㅋㅋ']);
    }
    if (rel === 'mom' || rel === 'dad') {
      return pick(rnd, ['그때 나도 웃었잖아 ㅎㅎ', '지금 생각하면 웃기네 ㅎㅎ']);
    }
    return '그날 일은 저도 오래 기억하고 있어요.';
  }
  const soft = {
    friend: ['그날은 별일 아니었는데 지금도 떠올라.', '그때 나는 그냥 좋았어.', '이상하게 그 장면이 오래 남았어.', '지금 생각해도 기분 좋다.'],
    lover: ['그 장면은 아직도 기억나.', '지금도 가끔 떠올라.', '그날 일은 내가 더 잘 기억할걸.'],
    mom: ['그거 엄마는 기억 못 하실 수도 있는데 나는 또렷해.', '그때 그거 참 좋았어.', '별일 아닌데 왜 기억나는지 모르겠어.'],
    dad: ['그때 그거 참 좋았어.', '별일 아닌데 아직도 생각나.', '그날은 좀 오래 남았어.'],
    teacher: ['그날 일은 저도 오래 기억하고 있어요.', '그때 제가 참 좋았어요.', '아직도 그 장면이 떠올라요.']
  };
  return pick(rnd, soft[rel] || soft.friend);
}

function shingles(s, n = 3) {
  const t = String(s || '').replace(/[^가-힣]/g, '');
  const set = new Set();
  for (let i = 0; i + n <= t.length; i += 1) set.add(t.slice(i, i + n));
  return set;
}
function leastOverlap(used, arr) {
  const base = shingles(used);
  const scored = arr.map((x) => {
    let n = 0;
    for (const g of shingles(x)) if (base.has(g)) n += 1;
    return { x, n };
  });
  const min = Math.min(...scored.map((s) => s.n));
  return scored.filter((s) => s.n === min).map((s) => s.x);
}

function weaveRest(rest, rel, rnd) {
  if (!rest.length) return '';
  const prefix = pick(rnd, ['그리고', '또', '그것 말고도', '돌아보면']);
  const parts = rest.map((m, i) => {
    const w = i === 0 ? m.when : m.when.replace(/^작년 /, '');
    return `${w}엔 ${m.scene}도 있었고`;
  });
  const tail = /고$/.test(parts[parts.length - 1]) ? '.' : '어.';
  const head = prefix === '돌아보면' ? '돌아보면 ' : `${prefix} `;
  return `${head}${parts.join(', ')}${tail}`;
}

function bridgeLine(rel, tone, rnd, used = '') {
  const pools = {
    teacher: ['요즘 어떻게 지내시는지 궁금해요.', '요즘도 바쁘게 지내시죠.', '요즘은 좀 한가하세요.'],
    mom: ['요즘 엄마 하루는 어때.', '요즘 좀 쉬어.', '요즘 어떻게 지내는지 궁금해.'],
    dad: ['요즘은 좀 쉬어.', '요즘 어떻게 지내.'],
    lover: ['요즘은 어때.', '요즘도 네 생각이 자주 나.', '요즘 네 하루도 궁금하고.'],
    playful: ['요즘 뭐 하고 지내는지 궁금하긴 하다.', '요즘 너 잘 살고 있는지 궁금하다.'],
    friend: ['요즘 어떻게 지내는지 궁금하고.', '요즘도 잘 지내고 있는지 궁금하다.', '요즘 네 하루는 어때.']
  };
  const key = rel === 'teacher' ? 'teacher' : rel === 'mom' ? 'mom' : rel === 'dad' ? 'dad'
    : rel === 'lover' ? 'lover' : tone === 'playful' ? 'playful' : 'friend';
  return pick(rnd, leastOverlap(used, pools[key]));
}

function turnLine(rel, tone, rnd, used = '') {
  let pool;
  if (tone === 'plain') pool = ['적다 보니까 좀 길어졌네.', '이런 거 적는 것도 오랜만이다.'];
  else if (rel === 'teacher') pool = ['적다 보니까 조금 길어졌네요.', '이런 말씀 글로 드리는 게 어색하네요.'];
  else if (rel === 'friend' || rel === 'sibling') pool = ['적다 보니까 좀 길어졌네 ㅋㅋ', '이런 거 적는 것도 오랜만이다.', '별거 아닌 것까지 다 적었네.'];
  else if (rel === 'lover') pool = ['적다 보니까 좀 길어졌네 ㅎㅎ', '이런 편지 오랜만이라 어색하네.'];
  else pool = ['적다 보니까 좀 길어졌네.', '이런 말 글로 쓰니까 어색하다.'];
  return pick(rnd, leastOverlap(used, pool));
}

function closeLine(rel, tone, rnd, avoid = '') {
  const pools = {
    teacher: ['건강하게 연말 보내세요. 새해에 인사드리러 갈게요.', '추운데 몸 잘 챙기세요. 크리스마스 잘 보내세요.', '시간 되실 때 찾아뵐게요. 감사했습니다.'],
    mom: ['밥 잘 챙겨 먹어. 사랑해.', '올해도 고마웠어. 25일에 열어 봐.', '추운데 따뜻하게 입고 다녀. 사랑해.'],
    dad: ['건강 챙겨. 사랑해.', '아빠, 올해도 고마웠어. 25일에 봐.', '말로는 잘 못 하는데 고맙다는 건 알아줘.'],
    lover: tone === 'plain' ? ['25일에 보자.', '보고 싶어.'] : ['25일에 열어. 그때 맛있는 거 먹자.', '보고 싶어. 25일에 봐.', '그날은 아무 데도 안 가고 우리 둘만 있자.'],
    sibling: ['25일에 봐. 그리고 밥 사 줘 ㅋㅋ', '올해도 수고했어. 25일에 보자.'],
    playful: ['25일에 봐. 미리 열면 재미없음 ㅋㅋ', '답장 안 해도 돼. 읽었으면 됐다.', '25일에 보자. 늦으면 혼난다.'],
    plain: ['25일에 보자.', '답장은 안 해도 돼. 읽어 줘서 고마워.', '메리 크리스마스.'],
    warm: ['25일에 보자. 그날은 네가 좋아하는 거 먹자.', '답장은 천천히 해. 25일에 보자.', '올해도 옆에 있어 줘서 고마웠어.', '25일에 봐. 잘 지내고 있어.']
  };
  const key = ['teacher', 'mom', 'dad', 'lover', 'sibling'].includes(rel) ? rel
    : tone === 'playful' ? 'playful' : tone === 'plain' ? 'plain' : 'warm';
  return pick(rnd, leastOverlap(avoid, pools[key]));
}


/* 기억 한 줄을 '명사형'으로 다듬는다. */
function memPhrase(text) {
  return cleanText(text).replace(/\s*(했|였|았|었)던\s*날$/, '던 날').trim();
}

/* 기억 카드에 적힌 '그때 내 마음' — 사용자가 적은 말을 그대로 살린다. */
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


/* 날짜를 계절말로 바꿔 사건 나열 느낌을 줄인다 */
function seasonOf(iso) {
  const m = /^(\d{4})-(\d{2})-/.exec(String(iso || ''));
  if (!m) return '';
  const mm = Number(m[2]);
  const diff = new Date().getFullYear() - Number(m[1]);
  const season = mm <= 2 || mm === 12 ? '겨울' : mm <= 5 ? '봄' : mm <= 8 ? '여름' : '가을';
  if (diff === 1) return `작년 ${season}`;
  if (diff === 0) return season;
  return `${m[1]}년 ${season}`;
}

function normTone(t) { return ['warm', 'playful', 'plain'].includes(t) ? t : 'warm'; }

export function buildLetter(gift, { clean = true, nonce = 0 } = {}) {
  const g = gift;
  const rel = REL_INFO[g.rel] ? g.rel : 'other';
  const tone = normTone(g.tone);
  const honor = REL_INFO[rel].honor;
  const seedKey = JSON.stringify([
    g.to, g.from, g.rel, g.tone, g.nick,
    (g.episodes || []).map(e => [e.date, e.text, e.place, e.heart])
  ]);
  const rnd = seeded(hashStr(seedKey) + nonce * 7919);

  const n = addressOf(g);
  const styleKey = honor ? 'teacher' : (rel === 'friend' || rel === 'sibling' || rel === 'lover') ? rel : 'parent';

  /* 1문단: 인사 + 이유 */
  const pool = honor ? OPEN_TEACHER
    : tone === 'playful' ? (OPEN_PLAYFUL[rel] || OPEN_PLAYFUL.default)
      : tone === 'plain' ? (OPEN_PLAIN[rel] || OPEN_PLAIN.default)
        : (OPEN_WARM[rel] || OPEN_WARM.default);
  let first = pick(rnd, pool)();
  if (honor) {
    if (!first.startsWith('선생님')) first = `선생님 ${first}`;
  } else if (n && !first.startsWith(n)) {
    const call = /(엄마|아빠|선생님)$/.test(n) ? n : `${n}${j(n, '아', '야')}`;
    first = `${call} ${first}`;
  }
  const paras = [first];

  const eps = (g.episodes || []).filter(e => e.text && String(e.text).trim());
  if (eps.length) {
    const main = eps[0];
    let when = whenOf(main.date);
    let seasonMode = false;
    if (eps.length >= 3 && !honor && rnd() < 0.4) {
      const season = seasonOf(main.date);
      if (season) { when = season; seasonMode = true; }
    }
    let scene = memPhrase(sceneOf(main));
    const timeHead = /^(아침|점심|저녁|밤|새벽|오후|오전|낮)(에|에는|\s)+/.exec(scene);
    if (timeHead && scene.slice(timeHead[0].length).trim()) {
      when = `${when} ${timeHead[1]}`;
      scene = scene.slice(timeHead[0].length).trim();
    }
    const funny = isFunny(scene) || isFunny(main.heart);
    const heart = heartPhrase(main.heart).replace(/[.!?…~]+$/, '').trim();
    const sentences = [
      recallLine(when, scene, rel === 'friend' && tone === 'playful' ? 'playful' : styleKey, rnd, seasonMode),
      reactionLine(rel, tone, funny, heart ? `${heart}.` : '', rnd)
    ];

    const rest = eps.slice(1, 4).map(e => ({ when: whenOf(e.date), scene: memPhrase(sceneOf(e)) })).filter(e => e.scene);
    const woven = weaveRest(rest, rel, rnd);
    if (woven) sentences.push(woven);
    if (!heart) {
      const extraHeart = eps.slice(1, 4).map(e => heartPhrase(e.heart).replace(/[.!?…~]+$/, '').trim()).find(Boolean);
      if (extraHeart) sentences.push(`${extraHeart}.`);
    }

    const usedSoFar = `${first} ${sentences.join(' ')}`;
    if (rest.length >= 1 && tone !== 'plain') sentences.push(turnLine(rel, tone, rnd, usedSoFar));
    const bridge = bridgeLine(rel, tone, rnd, usedSoFar);
    sentences.push(bridge);
    const body = sentences.filter(Boolean).join(' ');
    paras.push(body);
    paras.push(closeLine(rel, tone, rnd, `${first} ${body}`));
  } else {
    const bridge = bridgeLine(rel, tone, rnd, first);
    paras.push(bridge);
    paras.push(closeLine(rel, tone, rnd, `${first} ${bridge}`));
  }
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
