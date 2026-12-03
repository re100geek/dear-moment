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
/* ---------------- 여는 문단 (v5) ----------------
   실제 40,000건에서 뽑은 결: 인사는 짧게, 이유는 한 줄.
   감상·격언으로 시작하지 않는다.                                   */
const OPEN_WARM = {
  default: [
    () => `요즘 어떻게 지내? 크리스마스라 몇 줄 써.`,
    () => `별일 아니고 네 생각나서 씀.`,
    () => `12월이라 그냥 인사하고 싶었어.`,
    () => `요즘 뭐 하고 지내는지 궁금해서.`,
    () => `카톡으로 하면 짧아질 것 같아서 씀.`
  ],
  mom: [
    () => `요즘 좀 쉬어? 크리스마스라 몇 줄 씀.`,
    () => `평소엔 말이 짧은데 오늘은 좀 길게 써 볼게.`,
    () => `이런 거 보내는 게 처음이라 어색해. 그래도 읽어 줘.`
  ],
  dad: [
    () => `나 편지 쓴다. 쑥스럽긴 한데 한번 써 봤어.`,
    () => `평소에 말 잘 안 하는 편이라 글로라도 해 둘게.`,
    () => `이런 거 보내는 거 나도 처음이야. 읽어 줘.`
  ],
  lover: [
    () => `요즘 하루는 어때? 궁금해서 씀.`,
    () => `오늘 네 생각이 나서 몇 줄 써.`,
    () => `12월이라 너한테 할 말이 많아졌어.`,
    () => `이런 거 쓰는 것도 어색한데 쓰다 보니까 길어졌어.`
  ],
  sibling: [
    () => `요즘 뭐 하고 지내? 크리스마스라 써 봄.`,
    () => `평소엔 티격태격만 하는데 이번엔 다정하게 써 본다 ㅋㅋ`
  ]
};

const OPEN_PLAYFUL = {
  default: [
    () => `야 이거 읽어 봐 ㅋㅋ`,
    () => `크리스마스라 잠깐 다정한 척해 봄 ㅋㅋ`,
    () => `할 얘기 있어서 씀. 별건 아니고 ㅋㅋ`,
    () => `너 지금 뭐 하냐 ㅋㅋ`,
    () => `이거 보면 웃을 듯 ㅋㅋ`,
    () => `나 지금 편지 씀. 놀라지 마 ㅋㅋ`
  ],
  mom: [
    () => `나 편지 씀. 놀라지 마 ㅋㅋ`,
    () => `오늘은 착한 아들인 척해 볼게 ㅋㅋ`
  ],
  dad: [
    () => `나 편지 씀. 이거 읽고 좀 웃어 ㅋㅋ`,
    () => `오늘은 다정한 아들인 척해 볼게 ㅋㅋ`
  ],
  lover: [
    () => `오늘은 내가 먼저 다정한 척해 볼게 ㅋㅋ`,
    () => `이거 보면 웃을걸 ㅋㅋ 나도 쓰면서 웃었음`,
    () => `할 말 많은데 카톡으로 하면 싱거워서 씀 ㅋㅋ`
  ],
  sibling: [
    () => `놀리려고 쓴 거 아니야. 반은 진짜야 ㅋㅋ`,
    () => `우리 사이에 이런 거 어색한데 크리스마스니까 봐준다 ㅋㅋ`
  ]
};

const OPEN_PLAIN = {
  default: [
    () => `몇 줄 적어.`,
    () => `크리스마스라 씀.`,
    () => `짧게 쓸게.`,
    () => `올해 있었던 일 몇 개 적어 둠.`
  ],
  mom: [() => `크리스마스라 몇 줄 적어.`],
  dad: [() => `크리스마스라 몇 줄 적어.`],
  lover: [() => `크리스마스라 몇 줄 적어.`, () => `길게는 안 쓸게.`]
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
   v5: 비기념일 날짜는 시기로 어림하고, 기억마다 여운을 붙여 호흡을 만든다. */

/* worker 엔진과 같은 이름을 쓰기 위한 얇은 어댑터 */
const josaKo = (w, a, b) => josa(String(w || '').trim(), a, b);
function fmtKDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  const diff = new Date().getFullYear() - Number(m[1]);
  const base = `${Number(m[2])}월 ${Number(m[3])}일`;
  if (diff === 1) return `작년 ${base}`;
  if (diff === 0) return base;
  return `${m[1]}년 ${base}`;
}
const j = (s, a, b) => josa(String(s || '').trim(), a, b);

const ANNIV_RE = /(생일|기념일|주년|백일|천일|\d{2,4}\s*일|크리스마스|이브|발렌타인|화이트데이|빼빼로|졸업|입학|수능|결혼|사귄|사귀기|처음\s*만난|만난\s*날|첫\s*만남|프로포즈|첫\s*데이트|데이트\s*시작|고백)/;

const WHEN_BY_MONTH = {
  1: ['겨울', '한겨울', '새해 초'],
  2: ['겨울 끝자락', '겨울', '새 학기 시작 전'],
  3: ['봄 초입', '봄', '봄이 막 시작할 때'],
  4: ['봄', '봄 한창', '봄 중간쯤'],
  5: ['봄 끝날 무렵', '늦봄', '봄'],
  6: ['초여름', '여름 초입', '여름'],
  7: ['한여름', '여름 한창', '여름'],
  8: ['여름 끝자락', '늦여름', '여름'],
  9: ['초가을', '가을 초입', '가을'],
  10: ['가을', '가을 한창', '가을 중간쯤'],
  11: ['늦가을', '가을 끝자락', '가을'],
  12: ['연말', '겨울 초입', '12월 들어서']
};

const YEARLESS = /^(봄|여름|가을|겨울|초여름|초가을|늦봄|늦여름|늦가을|한겨울|한여름)$/;

/* ---------------- v5 문장 풀 ----------------
   40,000건 분석(docs/korean-tone-30k.md)에서 뽑은 실제 결.
   · 한 문장 12~30자, 한 문단 2~4문장
   · ㅋㅋ는 장난스러운 말투에서 한 편지 1~2회, 문장 끝에만
   · 격언·감상 요약·여운 문장 없음
   ------------------------------------------------------------ */

/* 1문단 둘째 줄 — 안부는 사실 한 줄 */
const OPEN2 = {
  friend: {
    warm: ['나도 그럭저럭 지내.', '요즘 좀 바빴어. 이제 숨 돌렸다.', '계속 집에만 있었어.', '연말이라 정신없이 지나갔어.'],
    playful: ['나 요즘 별거 없이 지냄 ㅋㅋ', '연말이라 그냥 놀고 있음.', '요즘 너 뭐 하는지 궁금하긴 함 ㅋㅋ'],
    plain: ['나 요즘 잘 지내.', '특별한 건 없어.']
  },
  lover: {
    warm: ['요즘 네 보고 싶은 날이 많았어.', '나는 그럭저럭 지내.', '요즘 좀 바빴어.'],
    playful: ['요즘 너 뭐 하고 지내는지 궁금함 ㅋㅋ', '나는 잘 지내고 있음.'],
    plain: ['나 잘 지내.', '특별한 건 없어.']
  },
  mom: { warm: ['나 잘 지내.', '요즘 학교는 그럭저럭.'], playful: ['나 잘 지내 ㅋㅋ', '학교는 그럭저럭 다님.'], plain: ['나 잘 지내.'] },
  dad: { warm: ['나 잘 지내.', '요즘 학교는 그럭저럭.'], playful: ['나 잘 지내 ㅋㅋ', '학교는 그럭저럭 다님.'], plain: ['나 잘 지내.'] },
  sibling: { warm: ['나 그럭저럭 지내.', '요즘 집에만 있었어.'], playful: ['나 그럭저럭 지냄 ㅋㅋ', '요즘 놀고 있음.'], plain: ['나 잘 지내.'] },
  teacher: ['학교는 곧 방학이에요.', '요즘은 과제가 많아요.', '저는 그럭저럭 지내요.']
};

/* 기억 뒤 반응 — 사실에 붙는 짧은 한마디 */
const REACT = {
  friend: {
    warm: ['그때 좀 좋았어.', '나 아직 기억해.', '그거 기억나.'],
    playful: ['그거 진짜 웃겼는데 지금 생각해도 웃김 ㅋㅋ', '그거 아직도 생각나 ㅋㅋ', '그때 완전 어이없었는데 웃겼어 ㅋㅋ', '그거 레전드였는데 기억나냐.'],
    plain: ['그거 기억해.', '그날은 그냥 그랬어.']
  },
  lover: {
    warm: ['그때 좀 좋았어.', '나 아직 기억해.', '그 장면은 기억나.'],
    playful: ['그거 아직도 생각나 ㅋㅋ', '그때 진짜 웃겼는데 지금도 웃겨 ㅋㅋ'],
    plain: ['그거 기억해.', '그날은 그냥 그랬어.']
  },
  mom: { warm: ['그때 기억나.', '그거 고마웠어.'], playful: ['그때 나도 웃었잖아 ㅎㅎ'], plain: ['그거 기억나.'] },
  dad: { warm: ['그때 기억나.', '그거 고마웠어.'], playful: ['그때 나도 웃었잖아 ㅎㅎ'], plain: ['그거 기억나.'] },
  sibling: { warm: ['그때 기억나.', '그거 웃겼지.'], playful: ['그거 아직도 웃김 ㅋㅋ'], plain: ['그거 기억나.'] },
  teacher: ['그때 참 좋았어요.', '저는 그날을 기억해요.']
};

/* 안부 묻기 · 고맙다 · 닫는 말 */
const BRIDGE = {
  friend: ['요즘 네 하루 얘기도 들려줘.', '요즘 어떻게 지내는지 궁금해.', '네 쪽 소식도 궁금하고.'],
  lover: ['요즘 네 하루도 궁금해.', '네 쪽 소식도 들려줘.'],
  mom: ['요즘 좀 쉬어.', '요즘 어떻게 지내는지 궁금해.'],
  dad: ['요즘은 좀 쉬어.', '요즘 어떻게 지내는지 궁금해.'],
  sibling: ['요즘 뭐 하고 지내.', '밥은 잘 먹고 다니지.'],
  teacher: ['요즘 어떻게 지내시는지 궁금해요.', '요즘도 바쁘신지 궁금해요.']
};

const THANKS = {
  friend: ['고마웠어.', '별거 아니라고 했는데 고마웠어.'],
  friendPlayful: ['그거 고마웠음 ㅋㅋ', '별거 아니라고 했는데 고마웠다 ㅋㅋ'],
  lover: ['올해 네가 있어서 좋았어.', '같이 있어 줘서 고마웠어.'],
  mom: ['올해도 밥 챙겨 줘서 고마웠어.', '걱정해 줘서 고마웠어.'],
  dad: ['말없이 챙겨 줘서 고마웠어.', '올해도 고마웠어.'],
  sibling: ['올해도 고마웠어.', '밥 사 준 것도 고맙고.'],
  teacher: ['올해도 잘 챙겨 주셔서 고마웠어요.', '한 해 동안 많이 배웠어요.']
};

const CLOSE = {
  friend: {
    warm: ['25일에 보자.', '답장 안 해도 돼. 잘 지내.', '메리 크리스마스.'],
    playful: ['25일에 보자 ㅋㅋ', '답장 안 해도 됨. 읽었으면 됐다.', '메리 크리스마스 ㅋㅋ'],
    plain: ['25일에 보자.', '메리 크리스마스.']
  },
  lover: {
    warm: ['25일에 보자. 그날은 네가 좋아하는 거 먹자.', '보고 싶어. 25일에 봐.'],
    playful: ['25일에 보자 ㅋㅋ 늦으면 혼난다.', '답장 안 해도 됨 ㅋㅋ'],
    plain: ['25일에 보자.', '보고 싶어.']
  },
  mom: { warm: ['밥 잘 챙겨 먹어. 사랑해.', '25일에 봐. 사랑해.'], playful: ['밥 잘 챙겨 먹어 ㅎㅎ 사랑해.'], plain: ['건강 챙겨. 사랑해.'] },
  dad: { warm: ['건강 챙겨. 사랑해.', '25일에 봐.'], playful: ['건강 챙겨 ㅎㅎ 사랑해.'], plain: ['건강 챙겨. 사랑해.'] },
  sibling: { warm: ['25일에 봐. 그리고 밥 사 줘 ㅋㅋ', '올해도 수고했어.'], playful: ['25일에 봐 ㅋㅋ 밥은 네가 사는 거다.'], plain: ['25일에 봐.'] },
  teacher: ['건강하게 연말 보내세요.', '새해에 인사드리러 갈게요.', '추운데 몸 조심하세요.']
};

const WISH = {
  friend: ['새해엔 좀 덜 바빴으면 좋겠다.', '올해 남은 날 잘 보내.'],
  lover: ['새해에도 지금처럼만 있자.', '올해 남은 날 우리답게 보내자.'],
  mom: ['새해엔 좀 쉬었으면 좋겠어.', '올해 남은 날 따뜻하게 보내.'],
  dad: ['새해엔 좀 쉬었으면 좋겠어.', '올해 남은 날 따뜻하게 보내.'],
  sibling: ['새해엔 사이좋게 지내 보자.', '올해 남은 날 잘 보내.'],
  teacher: ['새해에도 건강하세요.', '남은 연말 따뜻하게 보내세요.']
};

const EXTRA_OPEN = {
  friend: ['크리스마스라 그냥 지나가기 아쉬워서.', '연말이라 한 번쯤 인사하고 싶었어.', '카톡으로 보내기엔 좀 그래서.'],
  lover: ['크리스마스라 그냥 지나가기 아쉬워서.', '연말이라 한 번쯤 인사하고 싶었어.'],
  mom: ['크리스마스라 그냥 지나가기 아쉬워서.', '연말이라 한 번쯤 인사하고 싶었어.'],
  dad: ['크리스마스라 그냥 지나가기 아쉬워서.', '연말이라 한 번쯤 인사하고 싶었어.'],
  sibling: ['크리스마스라 그냥 지나가기 아쉬워서.', '연말이라 한 번쯤 인사하고 싶었어.'],
  teacher: ['크리스마스라 그냥 지나가기 아쉬웠어요.', '연말이라 한 번쯤 인사드리고 싶었어요.']
};

const TELLME = {
  friend: ['네 쪽 소식도 알려 줘.', '요즘 네 얘기도 들려줘.'],
  lover: ['네 하루 얘기도 들려줘.'],
  mom: ['엄마 쪽 소식도 들려줘.'],
  dad: ['아빠 쪽 소식도 들려줘.'],
  sibling: ['너 쪽 소식도 알려 줘.'],
  teacher: ['요즘 학교 소식도 궁금해요.']
};

function extraOpenLine(rel, tone, honor, rnd, used = '') {
  const g = relGroupFor(rel, honor);
  if (honor) return poolPick(rnd, EXTRA_OPEN.teacher, used);
  return poolPick(rnd, EXTRA_OPEN[g] || EXTRA_OPEN.friend, used);
}

function tellMeLine(rel, tone, honor, rnd) {
  const g = relGroupFor(rel, honor);
  return poolPick(rnd, TELLME[g] || TELLME.friend);
}

const NOWLINE = {
  friend: ['요즘은 뭐 하고 지내는지 궁금하다.', '요즘 너 하루도 궁금하고.'],
  lover: ['요즘도 네 생각이 자주 나.', '요즘 네 하루도 궁금해.'],
  mom: ['요즘 집에는 잘 들어갔는지 궁금해.', '요즘 좀 쉬어.'],
  dad: ['요즘 좀 쉬어.', '요즘 어떻게 지내는지 궁금해.'],
  sibling: ['요즘 뭐 하고 지내.', '요즘 집에는 잘 들어가.'],
  teacher: ['요즘 어떻게 지내시는지 궁금해요.', '요즘도 바쁘신지 궁금해요.']
};

function poolPick(rnd, arr, used = '') {
  if (!arr || !arr.length) return '';
  const a = leastOverlap(used, arr);
  return a[Math.floor(rnd() * a.length)];
}

function relGroupFor(rel, honor) {
  if (honor) return 'teacher';
  if (rel === 'mom' || rel === 'dad') return rel;
  if (rel === 'lover') return 'lover';
  if (rel === 'sibling') return 'sibling';
  return 'friend';
}

function openSecondLine(rel, tone, honor, rnd) {
  if (honor) return poolPick(rnd, OPEN2.teacher);
  const g = relGroupFor(rel, honor);
  const byTone = OPEN2[g] || OPEN2.friend;
  return poolPick(rnd, (byTone && byTone[tone]) || byTone.warm || OPEN2.friend.warm);
}

function reactLine(rel, tone, honor, rnd, used = '') {
  if (honor) return poolPick(rnd, REACT.teacher, used);
  const g = relGroupFor(rel, honor);
  const byTone = REACT[g] || REACT.friend;
  return poolPick(rnd, (byTone && byTone[tone]) || byTone.warm, used);
}

function bridgeLine(rel, tone, rnd, used = '', honor = false) {
  const g = relGroupFor(rel, honor);
  return poolPick(rnd, BRIDGE[g] || BRIDGE.friend, used);
}

function thanksLine(rel, tone, rnd, avoid = '', honor = false) {
  const g = relGroupFor(rel, honor);
  if (tone === 'playful' && !honor && g === 'friend') {
    return poolPick(rnd, THANKS.friendPlayful, avoid);
  }
  return poolPick(rnd, THANKS[g] || THANKS.friend, avoid);
}

function closeLine(rel, tone, rnd, avoid = '', honor = false) {
  const g = relGroupFor(rel, honor);
  const byTone = CLOSE[g] || CLOSE.friend;
  if (Array.isArray(byTone)) return poolPick(rnd, byTone, avoid);
  return poolPick(rnd, byTone[tone] || byTone.warm, avoid);
}

function wishLine(rel, tone, honor, rnd) {
  const g = relGroupFor(rel, honor);
  return poolPick(rnd, WISH[g] || WISH.friend);
}

function nowLine(rel, tone, honor, rnd, used = '') {
  const g = relGroupFor(rel, honor);
  return poolPick(rnd, NOWLINE[g] || NOWLINE.friend, used);
}

/* ㅋㅋ/ㅎㅎ는 한 편지에 2번까지 (40,000건 장난 표본 평균 1.05회/100자) */
function capLaugh(text, tone, honor) {
  let out = String(text || '');
  if (honor || tone !== 'playful') {
    if (tone === 'plain' || honor) out = out.replace(/\s*[ㅋㅎ]{2,}/g, '');
    return out;
  }
  let k = 0;
  out = out.replace(/ㅋ{2,}/g, (m, off, str) => (++k <= 2 ? 'ㅋㅋ' : (/[가-힣]/.test((str.slice(0, off).match(/[가-힣]\s*$/) || [''])[0].trim()) ? '.' : '')));
  let h = 0;
  out = out.replace(/ㅎ{2,}/g, (m, off, str) => (++h <= 1 ? 'ㅎㅎ' : (/[가-힣]/.test((str.slice(0, off).match(/[가-힣]\s*$/) || [''])[0].trim()) ? '.' : '')));
  return out.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.!?,])/g, '$1');
}

/* 격언·에세이체 블랙리스트 — 남아 있으면 문장을 버린다 */
const V5_BAN = /(그날 공기|공기는 아직|버텨졌|사소한 게 더 눈에|지금 보면 그날|그때는 몰랐는데|하루하루 지나가는|별일 아니었는데 왜|왜 그런지는 모르겠|그날이 참 고마워|그런 날이 하나씩|마음이 좀 놓여|별거 아닌 날이 제일|쌓여서 지금|변함없|잊지 못할|소중한 순간|진심으로|언제나 함께|그게 다다)/;
function v5Clean(s) {
  return String(s || '')
    .split(/\n{2,}/)
    .map((p) => p.split(/(?<=[.!?])\s+/).filter((x) => !V5_BAN.test(x)).join(' ').trim())
    .filter(Boolean)
    .join('\n\n');
}


const MEM_FUN = /(웃|웃기|장난|놀|까먹|늦|뛰|넘어|실수|삐|투정|노래|춤|개그|드립|허둥|헤매|놓쳐|떠들|떠든|수다|폭소|빵 터)/;

const MEM_SAD = /(울|슬프|힘들|아팠|아프|다퉜|싸웠|미안|서운|그립|보고 싶)/;
const isFunny = (t) => MEM_FUN.test(String(t || '')) && !MEM_SAD.test(String(t || ''));

function isAnniversary(m) {
  const t = `${(m && m.text) || ''} ${(m && m.heart) || ''} ${(m && m.place) || ''}`.replace(/\s+/g, ' ');
  return ANNIV_RE.test(t);
}

function yearHead(diff) {
  if (diff <= 0) return '';
  if (diff === 1) return '작년 ';
  if (diff === 2) return '재작년 ';
  return '몇 해 전 ';
}

function withJosa(word, p) {
  const t = String(word || '').trim();
  if (!t) return p === '엔' ? '그때엔' : '그때';
  if (/(그때|그날|어느 날)$/.test(t)) return p === '엔' ? `${t}엔` : p === '에' ? t : `${t}은`;
  if (t.endsWith('때') && !t.endsWith('때쯤')) return p === '엔' ? `${t}엔` : p === '에' ? t : `${t}은`;
  return `${t}${p}`;
}

function approxWhen(iso, used = new Set(), rnd = Math.random) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return { text: '어느 날', guess: '어느 날', exact: false };
  const mm = Math.min(12, Math.max(1, Number(m[2])));
  const diff = new Date().getFullYear() - Number(m[1]);
  const cores = WHEN_BY_MONTH[mm] || ['그 무렵'];
  const head = yearHead(diff);
  const options = [];
  for (const c of cores) {
    const anchored = /^(새해|연말|12월)/.test(c);
    if (head) options.push(head + c);
    else if (anchored) options.push(c);
    else {
      options.push(`올해 ${c}`);
      if (YEARLESS.test(c)) options.push(c);
    }
  }
  const fresh = options.filter((o) => !used.has(o));
  const pool = fresh.length ? fresh : options;
  const text = pool[Math.floor(rnd() * pool.length)];
  used.add(text);
  const hedged = /(쯤|무렵|즈음|때)$/.test(text) ? text : `${text}쯤`;
  const lastCh = hedged.slice(-1);
  const hazBatchim = /[가-힣]/.test(lastCh) ? (lastCh.charCodeAt(0) - 0xac00) % 28 !== 0 : false;
  const guess = `${rnd() < 0.3 ? '아마 ' : ''}${hedged}${hazBatchim ? '이었나' : '였나'}`;
  return { text, guess, exact: false };
}

function whenFor(mem, used, rnd) {
  if (isAnniversary(mem)) {
    const d = fmtKDate(mem.date);
    if (d) return { text: d, guess: d, exact: true };
  }
  return approxWhen(mem.date, used, rnd);
}

function recallLine(when, scene, style, rnd, forceGuess = false) {
  const nameday = /날$/.test(scene);
  const S = nameday ? `${scene}이` : scene;
  const E = withJosa(when.text, '에');
  const G = when.guess;
  if (forceGuess) {
    const tail = style === 'teacher' ? '있었죠.' : style === 'plain' ? '있었어.' : '있었잖아.';
    return `${G}. ${S} ${tail}`;
  }
  const pools = {
    friend: [
      () => `${E} ${S} 있었잖아.`,
      () => `${G}, ${S} 있었잖아.`,
      () => `${E} 말이야. ${scene}${/날$|일$/.test(scene) ? '이었잖아' : ' 있었잖아'}.`,
      () => `${G}. ${S} 있었잖아.`
    ],
    playful: [
      () => `${E} ${S} 있었잖아. 그거 아직도 생각난다.`,
      () => `${G}, ${S} 있었잖아.`,
      () => `${E} 말야. ${scene}${/날$|일$/.test(scene) ? '이었잖아' : ' 있었잖아'}.`
    ],
    lover: [
      () => `${E} ${S} 있었잖아.`,
      () => `${G}, ${S} 있었잖아.`,
      () => `${E} ${S} 있었던 거, 너도 기억하지.`
    ],
    parent: [
      () => `${E} ${S} 있었잖아.`,
      () => `${G}, ${S} 있었잖아.`,
      () => `${E} ${S} 있었지.`
    ],
    teacher: [
      () => `${E} ${S} 있었죠.`,
      () => `${G}, ${scene} 있었죠.`,
      () => `${E} ${scene} 기억하세요?`
    ],
    plain: [
      () => `${E} ${S} 있었어.`,
      () => `${G}. ${S} 있었어.`
    ]
  };
  const pool = pools[style] || pools.friend;
  return pool[Math.floor(rnd() * pool.length)]();
}

function leastOverlap(used, arr) {
  const base = shingles(used);
  const scored = arr.map((x) => {
    const set = shingles(x);
    let n = 0;
    for (const g of set) if (base.has(g)) n += 1;
    return { x, n };
  });
  const min = Math.min(...scored.map((s) => s.n));
  const pool = scored.filter((s) => s.n === min).map((s) => s.x);
  return pool;
}

function shingles(s, n = 3) {
  const t = String(s || '').replace(/[^가-힣]/g, '');
  const set = new Set();
  for (let i = 0; i + n <= t.length; i += 1) set.add(t.slice(i, i + n));
  return set;
}

function overlaps(used, cand) {
  const t = String(used || '');
  return String(cand || '').split(/[\s.,!?…~]+/).some((w) => w.length >= 2 && t.includes(w));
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


function normTone(t) { return ['warm', 'playful', 'plain'].includes(t) ? t : 'warm'; }

export function buildLetter(gift, { clean = true, nonce = 0 } = {}) {
  const g = gift;
  const rel = REL_INFO[g.rel] ? g.rel : 'other';
  const tone = normTone(g.tone);
  const honor = REL_INFO[rel].honor;
  const mode = ['short', 'medium', 'long'].includes(g.length) ? g.length : 'medium';
  const seedKey = JSON.stringify([
    g.to, g.from, g.rel, g.tone, g.nick, g.length,
    (g.episodes || []).map(e => [e.date, e.text, e.place, e.heart])
  ]);
  const rnd = seeded(hashStr(seedKey) + nonce * 7919);

  const n = addressOf(g);
  const styleKey = honor ? 'teacher' : (rel === 'friend' || rel === 'sibling' || rel === 'lover') ? rel : 'parent';

  /* 1문단 — 부르고, 안부 한 줄(사실), 길면 이유 한 줄 더 */
  const pool = honor ? OPEN_TEACHER
    : tone === 'playful' ? (OPEN_PLAYFUL[rel] || OPEN_PLAYFUL.default)
      : tone === 'plain' ? (OPEN_PLAIN[rel] || OPEN_PLAIN.default)
        : (OPEN_WARM[rel] || OPEN_WARM.default);
  let first = pick(rnd, pool)();
  if (honor) {
    if (!first.startsWith('선생님')) first = `선생님 ${first}`;
  } else if (n && !first.startsWith(n)) {
    const call = /(엄마|아빠|선생님)$/.test(n) ? n : `${n}${j(n, '아', '야')}`;
    first = `${call} ${first.replace(/^야\s+/, '')}`;
  }
  const p1 = [first];
  const second = openSecondLine(rel, tone, honor, rnd);
  if (second) p1.push(second);
  if (mode !== 'short') {
    const third = extraOpenLine(rel, tone, honor, rnd, p1.join(' '));
    if (third) p1.push(third);
  }
  const paras = [p1.join(' ')];

  const eps = (g.episodes || []).filter(e => e.text && String(e.text).trim());
  if (eps.length) {
    /* 2문단 — 기억은 어림한 시기 + 사건 + 짧은 반응 */
    const usedPhrase = new Set();
    const head = p1.join(' ');
    const recallOne = (ep, forceStyle) => {
      let when = whenFor(ep, usedPhrase, rnd);
      let scene = memPhrase(sceneOf(ep));
      let forceGuess = false;
      const timeHead = /^(아침|점심|저녁|밤|새벽|오후|오전|낮)(에|에는|\s)+/.exec(scene);
      if (timeHead && scene.slice(timeHead[0].length).trim()) {
        if (when.exact) {
          when = { ...when, text: `${when.text} ${timeHead[1]}` };
          scene = scene.slice(timeHead[0].length).trim();
        } else {
          forceGuess = true;
        }
      }
      return { when, scene, forceGuess, line: recallLine(when, scene, forceStyle, rnd, forceGuess) };
    };
    const firstRecall = recallOne(eps[0], tone === 'playful' && !honor ? 'playful' : styleKey);
    const heart = heartPhrase(eps[0].heart).replace(/[.!?…~]+$/, '').trim();
    const heartHasFeel = /(웃|좋았|고마|기뻤|서운|아쉬)/.test(heart);
    const react1 = (tone === 'plain' || heartHasFeel) ? '' : reactLine(rel, tone, honor, rnd, head);
    const p2 = [firstRecall.line, heart ? `${heart}.` : '', react1].filter(Boolean);
    const memParas = [p2.join(' ')];
    let acc = `${head} ${p2.join(' ')}`;
    /* 3문단 — 두 번째 기억 */
    if (mode !== 'short' && eps[1]) {
      const r2 = recallOne(eps[1], styleKey);
      const react2 = tone === 'playful' && !honor ? poolPick(rnd, ['그것도 웃겼음 ㅋㅋ', '그거 생각나면 웃김.'], acc) : '';
      const p3 = [`또 ${withJosa(r2.when.text, '엔')} ${r2.scene}도 있었${honor ? '어요' : '어'}.`, react2].filter(Boolean);
      memParas.push(p3.join(' '));
      acc += ` ${p3.join(' ')}`;
    }
    /* 4문단 — 세 번째 기억 */
    if (eps[2] && (mode === 'long' || mode === 'medium')) {
      const r3 = recallOne(eps[2], styleKey);
      const react3 = tone === 'playful' && !honor ? poolPick(rnd, ['이것도 웃겼음 ㅋㅋ'], acc) : '';
      const p4 = [`그리고 ${withJosa(r3.when.text, '엔')} ${r3.scene}도 있었${honor ? '어요' : '어'}.`, react3].filter(Boolean);
      memParas.push(p4.join(' '));
      acc += ` ${p4.join(' ')}`;
    }
    let nowText = '';
    if (mode === 'long') nowText = nowLine(rel, tone, honor, rnd, acc) || '';
    if (mode === 'short') {
      paras.push(memParas[0]);
    } else if (mode === 'medium') {
      paras.push(memParas.join(' '));
    } else {
      paras.push(memParas.slice(0, 2).join(' '));
      const tail = [memParas.slice(2).join(' '), nowText].filter(Boolean).join(' ');
      if (tail) paras.push(tail);
    }

    /* 마지막 문단 — 안부 · 고맙다 · 다음 약속 */
    const closeUsed = `${acc} ${paras.slice(2).join(' ')}`;
    const bits = [
      bridgeLine(rel, tone, rnd, closeUsed, honor),
      thanksLine(rel, tone, rnd, closeUsed, honor),
      closeLine(rel, tone, rnd, closeUsed, honor)
    ];
    bits.push(wishLine(rel, tone, honor, rnd));
    if (mode === 'long') bits.push(tellMeLine(rel, tone, honor, rnd));
    if (!honor && !bits.join(' ').match(/25\s*일/)) bits.push('25일에 보자.');
    paras.push(bits.filter(Boolean).join(' '));
  } else {
    const bridge = bridgeLine(rel, tone, rnd, first, honor);
    paras.push(bridge);
    paras.push([thanksLine(rel, tone, rnd, bridge, honor), closeLine(rel, tone, rnd, `${first} ${bridge}`, honor)].filter(Boolean).join(' '));
  }
  paras.push(`— ${g.from || '나'}`);

  let text = paras.join('\n\n');
  if (clean) {
    const { text: tidy } = deCliche(text);
    text = tidy;
  }
  text = v5Clean(text);
  text = capLaugh(text, tone, honor);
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
