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
const OPEN_WARM = {
  default: [
    () => `요즘 어떻게 지내? 크리스마스라 그냥 지나가기 아쉬워서 몇 줄 적어.`,
    () => `별일은 아닌데 문득 네 생각이 나서 펜을 들었어.`,
    () => `12월 되니까 네 얼굴이 자꾸 떠올라서 이렇게 써.`,
    () => `카톡으로 하기엔 좀 그래서 이렇게 왔어 ㅎㅎ`,
    () => `올해 있었던 일 정리하다 보니까 네 얼굴이 제일 많이 나온다.`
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

const BREATH = {
  friend: [
    '그날은 별일 아니었는데, 왜 그런지는 모르겠어.',
    '그냥 지나간 하루였는데 자꾸 그 장면이 나와.',
    '별거 아닌 날이었는데 이상하게 오래 남았어.',
    '그날 집에 오는 길에도 그 장면이 계속 나왔어.',
    '그때는 그런 게 좋은 줄 몰랐어.',
    '지금 돌아보면 그날이 참 고마워.',
    '그런 날이 하나씩 있어서 올해가 버텨졌어.',
    '별거 아닌 일이었는데, 왜 이렇게 남는지 모르겠어.',
    '그날 일은 아직도 또렷해.',
    '그날 이후로 사소한 게 더 눈에 들어와.',
    '그때는 다 그냥 그랬지.',
    '그날은 좀 유난했는데, 그게 또 기억에 남네.'
  ],
  sibling: [
    '그때는 맨날 투덜댔는데, 이상하게 그날은 좋았어.',
    '별거 아닌 일이었는데 기억에 남아.',
    '그냥 지나간 날인데 왜 남았는지 모르겠어.',
    '지금 돌아보면 그날도 괜찮았어.',
    '그때는 그런 게 좋은 줄 몰랐어.',
    '그날 일은 아직도 생각나.',
    '그날은 좀 유난했는데, 그게 또 기억에 남네.',
    '그런 날이 하나씩 있어서 올해가 버텨졌어.'
  ],
  lover: [
    '그날은 별일 아니었는데, 지금 보면 다 좋았어.',
    '별거 아닌 것도 같이 했던 게 좋았어.',
    '그때는 그냥 웃고 넘겼는데, 가끔 그 장면이 나와.',
    '그날 이후로 소소한 게 더 눈에 들어와.',
    '그런 하루가 쌓여서 지금이 된 것 같아.',
    '지금 돌아보면 그날이 참 고마워.',
    '그날 있었던 일, 나는 다 기억해.',
    '가끔 그날 생각하면 마음이 좀 놓여.',
    '그때 네 표정이 아직도 기억나.',
    '그날은 유난히 길게 느껴졌어.'
  ],
  mom: [
    '그때는 별일 아니었는데, 엄마는 기억 못 하실지 몰라도 나는 또렷해.',
    '별거 아닌 일인데도 자꾸 남아.',
    '그런 게 다 남는 거구나 싶어.',
    '지금 돌아보면 그날이 참 고마워.',
    '그때는 그런 게 좋은 줄 몰랐어.',
    '그날 일은 내가 더 잘 기억하는 것 같아.',
    '별거 아닌 일로도 고맙다는 말이 하고 싶어.',
    '그날은 좀 유난했는데, 그게 또 기억에 남네.'
  ],
  dad: [
    '그때는 별일 아니었는데, 지금 보면 참 좋았어.',
    '별거 아닌 일인데도 기억에 남아.',
    '말은 안 했지만 그때 좋았어.',
    '지금 돌아보면 그날이 참 고마워.',
    '그때는 그런 게 좋은 줄 몰랐어.',
    '그날 일은 내가 더 잘 기억하는 것 같아.',
    '별거 아닌 일로도 고맙다는 말이 하고 싶어.',
    '그날은 좀 유난했는데, 그게 또 기억에 남네.'
  ],
  teacher: [
    '그때는 별일 아니었는데, 지금 보면 참 좋았어요.',
    '별거 아닌 일인데도 오래 기억에 남아요.',
    '그 장면은 아직도 가끔 나와요.',
    '지금 돌아보면 그날이 참 고마워요.',
    '그때는 그런 게 좋은 줄 몰랐어요.',
    '그날 일은 지금도 기억하고 있어요.',
    '그런 일이 있어서 올해를 잘 버텼어요.',
    '그날 배운 게 지금도 도움이 돼요.'
  ],
  plain: [
    '그때는 별일 아니었는데, 지금 보면 좋았어.',
    '별거 아닌 날이었는데 오래 남았어.',
    '그냥 지나간 날인데 기억에 남아.',
    '지금 돌아보면 그날이 참 고마워.',
    '그때는 그런 게 좋은 줄 몰랐어.',
    '그날 일은 아직도 또렷해.',
    '별거 아닌 일이었는데, 왜 이렇게 남는지 모르겠어.'
  ],
  plainHonor: [
    '그때는 별일 아니었는데, 지금 보면 좋았어요.',
    '별거 아닌 일인데도 오래 남아요.',
    '지금 돌아보면 그날이 참 고마워요.',
    '그날 일은 지금도 기억하고 있어요.'
  ]
};

const BREATH_LONG = {
  friend: [
    '그때는 그냥 지나가는 하루인 줄 알았는데, 지금 이렇게 적어 보니까 그날이 참 좋았던 것 같아.',
    '그날 있었던 일을 하나하나 떠올려 보면, 별거 아닌 것들이 제일 먼저 나와.',
    '우리가 그날 나눈 말은 다 기억 안 나도, 그날 공기는 아직 남아 있어.',
    '그날 이후로 비슷한 하루가 여러 번 있었는데, 이상하게 그날만 자꾸 나와.',
    '그때는 몰랐는데, 지금 보면 그날 네가 참 고마웠어.',
    '그날 일은 누구한테 물어봐도 기억 못 할 텐데, 나는 왜 이렇게 또렷한지 모르겠어.'
  ],
  sibling: [
    '그때는 맨날 투덜대기만 했는데, 지금 이렇게 적어 보니까 그날도 참 좋았어.',
    '그날 일은 서로 말 안 해도 아직 기억하고 있을 거야.',
    '별거 아닌 일로 싸우고 별거 아닌 일로 웃었던 게 다 그날 같은 날이었지.',
    '그날 이후로 우리 사이가 크게 달라진 건 없는데, 왜 그날만 생각나는지 모르겠어.'
  ],
  lover: [
    '그때는 별일 아니라고 생각했는데, 지금 이렇게 적어 보니까 그날이 제일 먼저 나와.',
    '그날 네가 어떤 표정이었는지는 아직도 기억나. 그게 제일 오래 남았어.',
    '그날 이후로 비슷한 날이 여러 번 있었는데, 이상하게 그날만 자꾸 기억나.',
    '그런 하루가 하나씩 쌓여서 지금 우리가 있는 거겠지.',
    '그때는 그냥 좋았는데, 지금은 그게 얼마나 큰지 알 것 같아.'
  ],
  mom: [
    '그때는 별일 아니라고 생각했는데, 지금 이렇게 적어 보니까 그날이 참 고마워.',
    '엄마는 아마 안 기억하실 것 같은데, 나는 그날 일이 아직도 또렷해.',
    '그런 사소한 일이 오래 남는다는 게 신기해. 그게 다 엄마가 해 준 거겠지.',
    '그날 이후로 엄마한테 잘해야지 싶었는데, 그게 쉽지가 않다.',
    '그날 일은 내가 기억하는 게 더 많은 것 같아. 그래서 더 고마워.'
  ],
  dad: [
    '그때는 별일 아니라고 생각했는데, 지금 이렇게 적어 보니까 그날이 참 고마워.',
    '아빠는 아마 안 기억하실 것 같은데, 나는 그날 일이 아직도 또렷해.',
    '그날 이후로 아빠한테 잘해야지 싶었는데, 그게 쉽지가 않다.',
    '말로는 한 번도 못 했는데, 그날 일은 내가 제일 잘 기억하고 있어.',
    '그런 사소한 일이 오래 남는다는 게 신기해.'
  ],
  teacher: [
    '그때는 별일 아니라고 생각했는데, 지금 이렇게 적어 보니까 그날이 참 고마워요.',
    '선생님은 여러 일 중 하나로 기억하시겠지만, 저는 그날을 아직도 또렷하게 기억해요.',
    '그날 배운 게 지금도 도움이 돼요. 그때는 몰랐는데요.',
    '그런 사소한 일이 오래 남는다는 걸 그날 알았어요.',
    '그날 이후로 비슷한 일이 여러 번 있었는데, 이상하게 그날만 기억나요.'
  ],
  plain: [
    '그때는 별일 아니라고 생각했는데, 지금 보니까 그날이 참 좋았어.',
    '그날 이후로 비슷한 날이 여러 번 있었는데, 이상하게 그날만 기억나.',
    '우리가 그날 나눈 말은 다 기억 안 나도, 그날 공기는 아직 남아 있어.',
    '그때는 몰랐는데, 지금 보면 그날이 참 고마워.'
  ],
  plainHonor: [
    '그때는 별일 아니라고 생각했는데, 지금 보니까 그날이 참 좋았어요.',
    '그날 이후로 비슷한 날이 여러 번 있었는데, 이상하게 그날만 기억나요.'
  ]
};

const BREATH2 = {
  friend: ['그날 얘기, 지금 다시 해도 웃기다.', '가끔 그날을 떠올리면 마음이 좀 놓여.'],
  sibling: ['그날 얘기 또 하면 웃기다.', '가끔 그날이 떠올라.'],
  lover: ['그날 있었던 일, 나는 다 기억해.', '그런 하루가 쌓여서 지금이 된 것 같아.'],
  mom: ['그날 일은 아직도 기억나.', '그때 엄마 얼굴도 기억나.'],
  dad: ['그날 일은 아직도 기억나.', '그때 아빠가 고마웠어.'],
  teacher: ['그날 일은 지금도 기억하고 있어요.', '그때 배운 걸 아직도 써요.'],
  plain: ['그날 일은 아직도 기억나.', '가끔 그날이 떠올라.']
};

const REST_TAIL = {
  friend: ['그때는 몰랐는데, 그런 날이 참 좋았어.', '지금 보면 별거 아닌 날이 제일 남네.', '그날들도 다 지나갔는데, 이렇게 적으니까 새롭다.'],
  sibling: ['그때는 몰랐는데, 그런 날이 좋았어.', '별거 아닌 날이 제일 기억나.'],
  lover: ['그런 날들이 있었어서 지금 우리가 있는 거겠지.', '별거 아닌 것도 같이 한 게 좋았어.'],
  mom: ['그때는 그냥 지나갔는데, 지금 보면 다 남아.', '별거 아닌 일이었는데 기억에 남네.', '이렇게 적으니까 그날이 더 선명해.'],
  dad: ['그때는 몰랐는데, 그런 게 다 남아.', '별거 아닌 일이었는데 기억에 남네.'],
  teacher: ['그때는 그냥 지나갔는데, 지금 보면 다 남아요.', '사소한 일이 오래 남네요.', '이렇게 적으니까 그날이 더 떠올라요.'],
  plain: ['그때는 별일 아니었는데, 지금 보면 좋았어.', '별거 아닌 날이었는데 오래 남았어.']
};

const NOW = {
  friend: ['요즘은 그냥 하루하루 지나가는 것 같아.', '이렇게 앉아서 쓰는 시간이 오히려 반가웠어.', '올해 끝나기 전에 네 얼굴 한 번 보고 싶다.'],
  lover: ['요즘은 네 목소리가 자꾸 듣고 싶어.', '올해 끝나기 전에 하루는 우리 둘만 보내자.', '이렇게 글 쓰다 보니까 더 보고 싶어졌어.'],
  mom: ['요즘은 집에 들어가면 바로 눕게 돼.', '올해 끝나기 전에 한 번은 같이 밥 먹자.', '이렇게 적다 보니까 집 생각이 났어.'],
  dad: ['요즘은 집에 들어가면 바로 눕게 돼.', '올해 끝나기 전에 한 번은 같이 밥 먹자.', '이렇게 적다 보니까 집 생각이 났어.'],
  sibling: ['요즘은 그냥 하루하루 지나가는 것 같아.', '올해 끝나기 전에 한 번은 같이 밥 먹자.', '이렇게 앉아서 쓰는 시간이 오히려 반가웠어.'],
  teacher: ['요즘은 과제가 많아서 정신이 없어요.', '올해 끝나기 전에 한 번 인사드리러 갈게요.', '이렇게 적으니까 학교 생각이 많이 나요.'],
  plain: ['요즘은 그냥 하루하루 지나가는 것 같아.', '올해 끝나기 전에 한 번 보자.', '이렇게 앉아서 쓰는 시간이 오히려 반가웠어.']
};

const WISH = {
  friend: ['올해 남은 날도 잘 보내.', '새해엔 더 자주 보자.'],
  lover: ['올해 남은 날도 우리답게 보내자.', '새해에도 지금처럼만 있자.'],
  mom: ['올해 남은 날도 따뜻하게 보내.', '새해에도 건강해.'],
  dad: ['올해 남은 날도 따뜻하게 보내.', '새해에도 건강해.'],
  sibling: ['올해 남은 날도 잘 보내.', '새해엔 사이좋게 지내 보자.'],
  teacher: ['남은 연말도 따뜻하게 보내세요.', '새해에도 건강하세요.'],
  plain: ['올해 남은 날도 잘 보내.', '새해엔 좀 덜 바빴으면 좋겠다.']
};

const EXTRA = {
  friend: ['답장은 천천히 해도 돼.', '올해 끝나기 전에 한 번 보자.', '연락은 언제든 해.'],
  lover: ['답장은 천천히 해도 돼.', '연말에 시간 비워 둬.', '연락은 언제든 해.'],
  mom: ['답장 안 해도 돼. 그냥 읽어 줘.', '이번 주말엔 집에 일찍 들어갈게.', '오늘은 일찍 자. '],
  dad: ['답장 안 해도 돼. 그냥 읽어 줘.', '이번 주말엔 집에 일찍 들어갈게.', '오늘은 일찍 자. '],
  sibling: ['답장은 안 해도 돼.', '올해 끝나기 전에 한 번 보자.', '연락은 언제든 해.'],
  teacher: ['답장은 안 하셔도 돼요.', '방학 전에 한 번 뵙겠어요.', '남은 연말 건강하게 보내세요.'],
  plain: ['답장은 안 해도 돼.', '올해 끝나기 전에 한 번 보자.', '연락은 언제든 해.']
};

const TELLME = {
  friend: ['네 요즘 얘기도 들려줘.', '네 쪽 소식도 궁금해.'],
  lover: ['네 하루 얘기도 들려줘.', '네 쪽 소식도 궁금해.'],
  mom: ['요즘 엄마 얘기도 들려줘.', '엄마 쪽 소식도 궁금해.'],
  dad: ['요즘 아빠 얘기도 들려줘.', '아빠 쪽 소식도 궁금해.'],
  sibling: ['요즘 네 얘기도 들려줘.', '네 쪽 소식도 궁금해.'],
  teacher: ['요즘 학교 소식도 궁금해요.', '요즘 어떻게 지내시는지도 궁금해요.'],
  plain: ['네 얘기도 들려줘.', '네 쪽 소식도 궁금해.']
};

const THANKS = {
  teacher: ['올해도 잘 챙겨 주셔서 고마웠어요.', '한 해 동안 많이 배웠어요.', '선생님 덕분에 버틴 한 해였어요.'],
  elder: ['올해도 챙겨 주셔서 고마웠어요.', '덕분에 올해도 잘 지냈어요.', '고맙다는 말 늘 못 드렸는데, 이렇게라도 드려요.'],
  mom: ['올해도 밥 챙겨 주고 걱정해 줘서 고마웠어.', '엄마가 있어서 올해도 잘 지냈어.', '매일 뭐라고는 해도, 고맙다는 말 잘 안 하잖아. 이렇게라도.'],
  dad: ['올해도 말없이 챙겨 줘서 고마웠어.', '아빠한테 고맙다는 말 잘 안 했는데, 올해는 하고 싶어.', '든든하게 있어 줘서 고마웠어.'],
  lover: ['올해 네가 있어서 좋았어.', '별거 아닌 날도 같이 있어 줘서 좋았어.', '크리스마스도 같이 보내면 좋겠다.'],
  sibling: ['올해도 티격태격했는데 고마웠어.', '밥 사 준 것도 고맙고.'],
  friend: ['올해 네 덕분에 웃을 일이 많았어.', '별거 아닌 것도 같이 해 줘서 고마웠어.', '별일 없이 잘 지낸 것도 네 덕이야.'],
  playful: ['올해 너 덕에 웃을 일이 많았어 ㅋㅋ', '별거 아닌 것도 같이 해 줘서 고맙다.'],
  plain: ['올해 고마웠어.', '별거 아닌데 고맙다는 말 하고 싶었어.']
};

const OPEN2 = {
  friend: {
    warm: ['올해도 이렇게 끝나가네.', '요즘 아침저녁으로 많이 추워졌어.', '12월이라 그런지 하루가 빨리 지나간다.', '요즘 거리에 불 켜진 게 괜히 좋다.'],
    playful: ['연말이라 마음이 좀 들뜬다.', '12월 되니까 괜히 다정해지네.', '올해도 이렇게 끝나가네.'],
    plain: ['올해도 얼마 안 남았어.', '요즘 많이 추워졌어.']
  },
  lover: {
    warm: ['요즘 저녁에 거리가 꽤 예뻐.', '12월이라 하루가 빨리 지나가.', '아침에 나가면 손이 시려.'],
    playful: ['연말이라 마음이 좀 들뜬다.', '12월 되니까 괜히 다정해지네.'],
    plain: ['올해도 얼마 안 남았어.', '요즘 많이 추워졌어.']
  },
  mom: {
    warm: ['올해도 얼마 안 남았네.', '요즘 아침에 많이 추워.'],
    playful: ['올해도 얼마 안 남았네.', '요즘 아침에 많이 추워.'],
    plain: ['올해도 얼마 안 남았어.', '요즘 많이 추워졌어.']
  },
  dad: {
    warm: ['올해도 얼마 안 남았네.', '요즘 아침에 많이 추워.'],
    playful: ['올해도 얼마 안 남았네.', '요즘 아침에 많이 추워.'],
    plain: ['올해도 얼마 안 남았어.', '요즘 많이 추워졌어.']
  },
  sibling: {
    warm: ['올해도 이렇게 끝나가네.', '요즘 많이 추워졌어.'],
    playful: ['연말이라 마음이 좀 들뜬다.', '12월 되니까 괜히 다정해지네.'],
    plain: ['올해도 얼마 안 남았어.', '요즘 많이 추워졌어.']
  },
  teacher: ['요즘 아침저녁으로 많이 추워졌어요.', '연말이라 다들 분주하시죠.', '학교는 이제 곧 방학이에요.']
};

const OPEN3 = {
  friend: ['올해는 유난히 12월이 빨리 온 것 같아.', '요즘 하루가 짧아서 그런지 마음이 조급해.', '벌써 트리 세운 집도 보이고.'],
  lover: ['올해는 유난히 12월이 빨리 온 것 같아.', '요즘 하루가 짧아서 그런지 네가 더 보고 싶어.'],
  mom: ['올해도 참 많은 일이 있었네.', '요즘 하루가 빨리 지나가.'],
  dad: ['올해도 참 많은 일이 있었네.', '요즘 하루가 빨리 지나가.'],
  sibling: ['올해는 유난히 12월이 빨리 온 것 같아.', '요즘 하루가 짧아서 그런지 마음이 조급해.'],
  teacher: ['올해도 얼마 남지 않았네요.', '요즘 하루가 빨라서 연말이 금방 올 것 같아요.'],
  plain: ['올해는 유난히 12월이 빨리 온 것 같아.', '요즘 하루가 빨리 지나가.']
};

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
      () => `${E} 말야. ${scene}${/날$|일$/.test(scene) ? '이었잖아' : ' 있었잖아'}. 대충 알겠지.`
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

function weaveRest(rest, rel, tone, rnd, honor = false) {
  if (!rest.length) return '';
  const prefix = ['그리고', '또', '그것 말고도', '돌아보면'][Math.floor(rnd() * 4)];
  const end = honor ? '어요.' : '어.';
  const parts = rest.map((m, i) => {
    const E = withJosa(m.when.text, '엔');
    const last = i === rest.length - 1;
    return `${E} ${m.scene}도 있었${last ? end : '고'}`;
  });
  const head = prefix === '돌아보면' ? '돌아보면 ' : `${prefix} `;
  return `${head}${parts.join(', ')}`;
}

function afterLines(rel, tone, honor, rnd, used, n, long = false) {
  const key = honor ? (['mom', 'dad'].includes(rel) ? 'plainHonor' : 'teacher')
    : ['friend', 'sibling', 'lover', 'mom', 'dad'].includes(rel) ? rel
      : tone === 'plain' ? 'plain' : 'friend';
  const shortPool = (BREATH[key] || BREATH.friend);
  const pool = long
    ? (BREATH_LONG[key] || BREATH_LONG.plain).concat(shortPool)
    : shortPool.concat(REST_TAIL[key] || REST_TAIL.friend);
  const out = [];
  let acc = String(used || '');
  for (let i = 0; i < n; i += 1) {
    const cands = pool.filter((x) => !out.includes(x));
    const a = leastOverlap(acc, cands.length ? cands : pool);
    const one = a[Math.floor(rnd() * a.length)];
    out.push(one);
    acc += ` ${one}`;
  }
  return out;
}

function breathLine(rel, tone, honor, rnd, used = '') {
  return afterLines(rel, tone, honor, rnd, used, 1)[0];
}

function openSecondLine(rel, tone, honor, rnd) {
  const arr = honor ? OPEN2.teacher
    : (OPEN2[rel] && OPEN2[rel][tone]) || (OPEN2[rel] && OPEN2[rel].warm) || OPEN2.friend[tone] || OPEN2.friend.warm;
  return arr[Math.floor(rnd() * arr.length)];
}

function openThirdLine(rel, tone, honor, rnd, used = '') {
  const arr = honor ? OPEN3.teacher : OPEN3[rel] || OPEN3.plain;
  const a = leastOverlap(used, arr);
  return a[Math.floor(rnd() * a.length)];
}

function breath2Line(rel, tone, honor, rnd, used = '') {
  const arr = honor ? BREATH2.teacher : BREATH2[rel] || BREATH2.plain;
  const a = leastOverlap(used, arr);
  return a[Math.floor(rnd() * a.length)];
}

function nowLine(rel, tone, honor, rnd, used = '') {
  const arr = honor ? NOW.teacher : NOW[rel] || NOW.plain;
  const a = leastOverlap(used, arr);
  return a[Math.floor(rnd() * a.length)];
}

function tellMeLine(rel, tone, honor, rnd) {
  const arr = honor ? TELLME.teacher : TELLME[rel] || TELLME.plain;
  return arr[Math.floor(rnd() * arr.length)];
}

function wishLine(rel, tone, honor, rnd) {
  const arr = honor ? WISH.teacher : WISH[rel] || WISH.plain;
  return arr[Math.floor(rnd() * arr.length)];
}

function extraLine(rel, tone, honor, rnd, used = '') {
  const arr = honor ? EXTRA.teacher : EXTRA[rel] || EXTRA.plain;
  const a = leastOverlap(used, arr);
  return a[Math.floor(rnd() * a.length)];
}

function thanksLine(rel, tone, rnd, avoid = '', honor = false) {
  const pickFrom = (arr) => {
    const a = leastOverlap(avoid, arr);
    return a[Math.floor(rnd() * a.length)];
  };
  if (honor) return pickFrom(rel === 'teacher' ? THANKS.teacher : THANKS.elder);
  if (['mom', 'dad', 'lover', 'sibling'].includes(rel)) return pickFrom(THANKS[rel]);
  if (tone === 'plain') return pickFrom(THANKS.plain);
  if (tone === 'playful') return pickFrom(THANKS.playful);
  return pickFrom(THANKS.friend);
}

function reactionLine(rel, tone, funny, heart, rnd, honor = false) {
  if (heart) return heart;
  const pickFrom = (arr) => arr[Math.floor(rnd() * arr.length)];
  if (honor) {
    if (funny) return pickFrom(['그때 저도 웃었어요.', '지금 생각하면 웃기네요.']);
    return pickFrom(['그날 일은 저도 오래 기억하고 있어요.', '그때 제가 참 좋았어요.', '그 장면은 아직도 기억나요.']);
  }
  if (funny) {
    if (rel === 'friend' || rel === 'sibling') {
      return pickFrom(tone === 'plain'
        ? ['그때 좀 웃겼어 ㅎㅎ', '지금 생각해도 웃기네.']
        : ['생각만 해도 웃기다 ㅋㅋㅋ', '그때 진짜 웃겼는데 ㅋㅋ', '아직도 그 장면 생각하면 웃음 나와 ㅋㅋㅋ', '그거 진짜 웃긴 거였지 ㅎㅎ']);
    }
    if (rel === 'lover') {
      return pickFrom(tone === 'plain'
        ? ['그때 좀 웃겼지 ㅎㅎ', '지금 생각하면 웃기네.']
        : ['생각하면 아직도 웃음 나 ㅋㅋㅋ', '그날 생각하면 지금도 웃겨 ㅎㅎ', '그 장면은 아직도 웃겨 ㅋㅋ']);
    }
    if (rel === 'mom' || rel === 'dad') {
      return pickFrom(['그때 나도 웃었잖아 ㅎㅎ', '지금 생각하면 웃기네 ㅎㅎ']);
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
  const pool = soft[rel] || soft.friend;
  return pickFrom(pool);
}

function bridgeLine(rel, tone, rnd, used = '', honor = false) {
  const pick = (arr) => {
    const a = leastOverlap(used, arr);
    return a[Math.floor(rnd() * a.length)];
  };
  if (rel === 'teacher' || honor) return pick(['요즘 어떻게 지내시는지 궁금해요.', '요즘도 바쁘게 지내시죠.', '요즘은 좀 한가하세요.']);
  if (rel === 'mom') return pick(['요즘 엄마 하루는 어때.', '요즘 좀 쉬어.', '요즘 어떻게 지내는지 궁금해.']);
  if (rel === 'dad') return pick(['요즘은 좀 쉬어.', '요즘 어떻게 지내.']);
  if (rel === 'lover') return pick(['요즘은 어때.', '요즘도 네 생각이 자주 나.', '요즘 네 하루도 궁금하고.']);
  if (tone === 'playful') return pick(['요즘 뭐 하고 지내는지 궁금하긴 하다.', '요즘 너 잘 살고 있는지 궁금하다.']);
  return pick(['요즘 어떻게 지내는지 궁금하고.', '요즘도 잘 지내고 있는지 궁금하다.', '요즘 네 하루는 어때.']);
}

function closeLine(rel, tone, rnd, avoid = '', honor = false) {
  const pick = (arr) => {
    const a = leastOverlap(avoid, arr);
    return a[Math.floor(rnd() * a.length)];
  };
  if (honor && rel !== 'teacher') return pick(['건강하게 연말 보내세요.', '추운데 몸 조심하세요. 크리스마스 잘 보내시고요.', '다음에 찾아뵐게요.']);
  if (rel === 'teacher' || honor) return pick(['건강하게 연말 보내세요. 새해에 인사드리러 갈게요.', '추운데 몸 잘 챙기세요. 크리스마스 잘 보내세요.', '시간 되실 때 찾아뵐게요.']);
  if (rel === 'mom') return pick(['밥 잘 챙겨 먹어. 사랑해.', '25일에 열어 봐. 그날은 같이 있자.', '추운데 따뜻하게 입고 다녀. 사랑해.']);
  if (rel === 'dad') return pick(['건강 챙겨. 사랑해.', '25일에 봐. 그날은 같이 있자.', '말로는 잘 못 하는데 고맙다는 건 알아줘.']);
  if (rel === 'lover') {
    return pick(tone === 'plain'
      ? ['25일에 보자.', '보고 싶어.']
      : ['25일에 열어. 그때 맛있는 거 먹자.', '보고 싶어. 25일에 봐.', '그날은 아무 데도 안 가고 우리 둘만 있자.']);
  }
  if (rel === 'sibling') return pick(['25일에 봐. 그리고 밥 사 줘 ㅋㅋ', '올해도 수고했어. 25일에 보자.']);
  if (tone === 'playful') return pick(['25일에 봐. 미리 열면 재미없음 ㅋㅋ', '답장 안 해도 돼. 읽었으면 됐다.', '25일에 보자. 늦으면 혼난다.']);
  if (tone === 'plain') return pick(['25일에 보자.', '답장은 안 해도 돼.', '메리 크리스마스.']);
  return pick(['25일에 보자. 그날은 네가 좋아하는 거 먹자.', '답장은 천천히 해. 25일에 보자.', '25일에 보자. 그날까지 잘 지내.']);
}

function turnLine(rel, tone, rnd, used = '', honor = false) {
  const pick = (arr) => {
    const a = leastOverlap(used, arr);
    return a[Math.floor(rnd() * a.length)];
  };
  if (honor || rel === 'teacher') return pick(['적다 보니까 조금 길어졌네요.', '이런 말씀 글로 드리는 게 어색하네요.']);
  if (tone === 'plain') return pick(['적다 보니까 좀 길어졌네.', '이런 거 적는 것도 오랜만이다.']);
  if (rel === 'friend' || rel === 'sibling') return pick(['적다 보니까 좀 길어졌네 ㅋㅋ', '이런 거 적는 것도 오랜만이다.', '별거 아닌 것까지 다 적었네.']);
  if (rel === 'lover') return pick(['적다 보니까 좀 길어졌네 ㅎㅎ', '이런 편지 오랜만이라 어색하네.']);
  return pick(['적다 보니까 좀 길어졌네.', '이런 말 글로 쓰니까 어색하다.']);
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
  const isEl = honor && rel !== 'teacher' ? true : false;

  /* 1문단 — 부르고, 계절·안부 한 줄, 편지를 쓰는 이유 한 줄 */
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
  const second = openSecondLine(rel, tone, honor, rnd);
  const firstPara = [first, second];
  if (mode !== 'short') firstPara.push(openThirdLine(rel, tone, honor, rnd, `${first} ${second}`));
  const paras = [firstPara.join(' ')];

  const eps = (g.episodes || []).filter(e => e.text && String(e.text).trim());
  if (eps.length) {
    /* 2문단 — 첫 기억은 천천히: 어림한 시기 · 그날 일 · 그때 남은 것 */
    const usedPhrase = new Set();
    const main = eps[0];
    let when = whenFor(main, usedPhrase, rnd);
    let scene = memPhrase(sceneOf(main));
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
    const funny = isFunny(scene) || isFunny(main.heart);
    const heart = heartPhrase(main.heart).replace(/[.!?…~]+$/, '').trim();
    const usedHead = `${first} ${second}`;
    const recall = recallLine(when, scene, rel === 'friend' && tone === 'playful' ? 'playful' : styleKey, rnd, forceGuess);
    const reaction = reactionLine(rel, tone, funny, heart ? `${heart}.` : '', rnd, honor);
    const afterMainCount = mode === 'long' ? (eps.length >= 3 ? 4 : eps.length === 2 ? 4 : 6) : mode === 'medium' ? 2 : 1;
    const afterMain = afterLines(rel, tone, honor, rnd, `${usedHead} ${recall} ${reaction}`, afterMainCount, mode !== 'short');
    const p2 = [recall, reaction, ...afterMain].filter(Boolean);
    paras.push(p2.join(' '));

    /* 남은 기억도 하나씩, 그때 여운을 붙여 천천히 */
    const restCount = mode === 'short' ? 0 : 3;
    const rest = eps.slice(1, 1 + restCount).map(e => ({
      when: whenFor({ date: e.date, text: e.text, heart: e.heart, place: e.place }, usedPhrase, rnd),
      scene: memPhrase(sceneOf(e))
    })).filter(e => e.scene);
    if (rest.length) {
      const extraHeart = eps.slice(1, 4).map(e => heartPhrase(e.heart).replace(/[.!?…~]+$/, '').trim()).find(Boolean);
      const afterPer = mode === 'long' ? (eps.length >= 3 ? 3 : 5) : 2;
      const leads = ['또', '그리고', '그것 말고도'];
      let acc = `${usedHead} ${p2.join(' ')}`;
      rest.forEach((m, i) => {
        const E = withJosa(m.when.text, '엔');
        const lead = i === 0 ? `${pick(rnd, leads)} ` : (rnd() < 0.5 ? '또 ' : '');
        const sent = `${lead}${E} ${m.scene}도 있었${honor ? '어요' : '어'}.`;
        const afters = afterLines(rel, tone, honor, rnd, `${acc} ${sent}`, afterPer, mode !== 'short');
        const para = [sent, i === 0 && extraHeart ? `${extraHeart}.` : '', ...afters].filter(Boolean).join(' ');
        paras.push(para);
        acc += ` ${para}`;
      });
      if (mode === 'long') {
        const now1 = nowLine(rel, tone, honor, rnd, acc);
        const now2 = nowLine(rel, tone, honor, rnd, `${acc} ${now1}`);
        paras.push([now1, now2].join(' '));
      }
    }

    if (mode === 'long' && !rest.length) paras.push(nowLine(rel, tone, honor, rnd, `${usedHead} ${p2.join(' ')}`));

    /* 마지막 문단 — 안부 묻고, 고맙다고 하고, 다음 만남으로 닫는다 */
    const closeUsed = `${usedHead} ${p2.join(' ')}`;
    const closeBits = [
      bridgeLine(rel, tone, rnd, closeUsed, honor),
      thanksLine(rel, tone, rnd, closeUsed, honor),
      closeLine(rel, tone, rnd, closeUsed, honor),
      wishLine(rel, tone, honor, rnd)
    ];
    if (mode === 'long') {
      closeBits.push(extraLine(rel, tone, honor, rnd, `${closeUsed} ${closeBits.join(' ')}`));
      closeBits.push(tellMeLine(rel, tone, honor, rnd));
    }
    paras.push(closeBits.filter(Boolean).join(' '));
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
