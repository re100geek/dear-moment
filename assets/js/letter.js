/* 디어모먼트 — letter builder, cliché filter, quiz */

import { seeded, hashStr, pick, fmtDate, fmtDateShort, josa, parseDate } from './core.js';

/* ---------------- clichés ---------------- */
const CLICHE = [
  [/소중한 추억/g, '그날'],
  [/소중한 기억/g, '그날'],
  [/따뜻한 마음/g, '고마운 마음'],
  [/따스한 마음/g, '고마운 마음'],
  [/행복한 순간/g, '그 순간'],
  [/행복하길 바랍니다/g, '잘 지내'],
  [/언제나 함께/g, '계속 옆에'],
  [/진심으로/g, '정말'],
  [/빛나는/g, '반짝이던'],
  [/특별한 날/g, '그날'],
  [/감사한 마음/g, '고마운 마음'],
  [/감사드립니다/g, '고마워'],
  [/추억을 되새/g, '그날을 떠올'],
  [/마음이 따뜻/g, '기분이 좋'],
  [/한 해를 보내/g, '올해를 보내'],
  [/변함없는/g, '그대로인'],
  [/그대/g, '너'],
  [/당신/g, '너'],
  [/가슴 깊이/g, '마음 한쪽에'],
  [/잊지 못할/g, '잊히지 않는'],
  [/모든 순간이/g, '그 순간들이']
];

export function countCliche(text) {
  let n = 0;
  CLICHE.forEach(([re]) => { const m = String(text || '').match(re); if (m) n += m.length; });
  return n;
}
export function deCliche(text) {
  let n = 0;
  let out = String(text || '');
  CLICHE.forEach(([re, to]) => {
    out = out.replace(re, () => { n++; return to; });
  });
  return { text: out, count: n };
}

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

/* ---------------- local letter ---------------- */
const OPENING = {
  warm: [
    (g) => `12월이 되면 괜히 ${nickOf(g)} 생각이 나서. 한참 고민하다가 이렇게 트리 하나를 만들었어.`,
    (g) => `요즘 못 했던 말들이 자꾸 쌓여서, 트리에 하나씩 걸어두기로 했어.`,
    (g) => `올해 우리 사이에 있었던 일을 세어 보다가, 이걸 한 번도 글로 남긴 적이 없다는 걸 알았어.`
  ],
  playful: [
    (g) => `어이. 12월이라 그런지 네 생각이 나서 트리나 하나 만들어봤다.`,
    (g) => `별거 아니고, 그냥 네가 생각나서. 진짜 별거 아님.`,
    (g) => `갑자기 편지 쓰는 사람이 됐다. 나도 좀 당황스럽다.`
  ],
  plain: [
    (g) => `12월이라 트리를 하나 만들었어. 길게는 안 쓸게.`,
    (g) => `올해 있었던 일 몇 개를 적어두려고 해.`
  ]
};

const REFLECT = {
  warm: [
    ['그날 네 표정이 아직도 생각나.', '별일 아니었는데, 나는 그 장면을 몇 번이나 다시 떠올렸어.', '그때 그거, 지금도 웃기다.'],
    ['그날은 추웠는데 이상하게 안 추웠어.', '그때 우리 별거 아닌 걸로 한참 웃었지.', '그날 이후로 우리 대화가 조금 이상해졌지.'],
    ['그날 네가 한 말, 아직도 생각나.', '지금 생각하면 웃기지만, 그땐 좀 진심이었잖아.', '그날 새벽 공기 냄새가 아직 기억나.']
  ],
  playful: [
    ['그날 우리 진짜 최악이었는데, 지금 생각하면 웃기다.', '그거 아직도 네 놀릴 거리로 남아 있음.', '그날 이후로 내 이미지 좀 떨어졌지.'],
    ['그때 우리 둘 다 배고파서 예민했던 거 인정한다.', '그날 일로 아직도 내가 손해 본 게 있다.', '그날 밤 우리 대화 기록 보면 좀 웃김.'],
    ['그날 새벽에 한 얘기, 지금 생각하면 좀 오글거린다.', '그때 네가 진지한 척한 거 기억남.', '그 얘기 또 하면 네가 또 부정할 거 알지.']
  ],
  plain: [
    ['그날은 그냥 그런 날이었는데, 자꾸 기억이 난다.', '별일 아니었다. 근데 남아 있다.'],
    ['그날 이후로 자주 생각난다.', '그때는 몰랐는데, 지금 보면 좋은 날이었다.'],
    ['그날 얘기는 아직 아무한테도 안 했다.', '그날 일은 나만 기억하는 것 같아서 좀 억울하다.']
  ]
};

const CLOSING = {
  warm: [
    '25일에 열어봐. 그날은 네가 좋아하는 거 하자.',
    '올해도 네 옆에 있고 싶어. 그게 다야.',
    '별거 아닌 트리지만, 받아줘.'
  ],
  playful: [
    '25일에 열어. 미리 열면 재미없음.',
    '퀴즈 다 맞히면 내가 커피 산다. 틀리면 네가 사는 거다.',
    '이거 읽고 연락 안 하면 좀 서운하다. 진짜로.'
  ],
  plain: [
    '25일에 열어. 그리고 연락해.',
    '올해 고마웠어. 다음에 밥 먹자.',
    '메리 크리스마스.'
  ]
};

const PS = {
  warm: ['P.S. 퀴즈도 몇 개 넣어뒀어. 다 맞히면 내가 커피 사는 거다.', 'P.S. 트리에 장식 하나씩 다는 재미가 있어. 25일에 다 열려.'],
  playful: ['P.S. 퀴즈 틀리면 벌칙 있음. 각오해.', 'P.S. 이 편지 아무한테도 보여주지 마. 부끄러우니까.'],
  plain: ['P.S. 퀴즈 있음.', 'P.S. 25일에 알림 올게.']
};

function normTone(t) { return OPENING[t] ? t : 'warm'; }

export function buildLetter(gift, { clean = true, nonce = 0 } = {}) {
  const tone = normTone(gift.tone);
  const rnd = seeded(hashStr(JSON.stringify([gift.to, gift.from, gift.episodes?.map(e => e.text), tone])) + nonce * 7919);
  const g = gift;
  const parts = [pick(rnd, OPENING[tone])(g)];

  const eps = (g.episodes || []).filter(e => e.text && e.text.trim());
  eps.forEach((ep, i) => {
    const when = ep.date ? fmtDate(ep.date) : '어느 날';
    const body = String(ep.text).trim().replace(/[.。]$/, '');
    let line = `${when}, ${body}.`;
    if (ep.place) line = `${when}, ${ep.place}에서 ${body}.`;
    const pool = REFLECT[tone][Math.min(i, 2)] || REFLECT[tone][0];
    let refl = pick(rnd, pool);
    /* small variation so three paragraphs don't echo */
    if (i === 0 && eps.length > 1 && rnd() > 0.55) refl = '';
    parts.push(refl ? `${line} ${refl}` : line);
  });

  parts.push(pick(rnd, CLOSING[tone]));
  parts.push(`— ${g.from || '나'}`);
  parts.push(pick(rnd, PS[tone]));
  let text = parts.join('\n\n');

  if (clean) {
    const { text: tidy } = deCliche(text);
    text = tidy;
  }
  return text;
}

/* deliberately generic draft, to show what "AI 티" looks like */
export function buildGeneric(gift) {
  const name = gift.to || '너';
  const eps = (gift.episodes || []).filter(e => e.text);
  return [
    `안녕, ${name}${josa(name, '아', '야')}. 12월이 되어 소중한 추억들을 떠올리며 이 편지를 씁니다.`,
    eps.length
      ? `우리가 함께한 ${eps.map(e => (e.date ? fmtDate(e.date) : '어느 날')).join(', ')} — 그 모든 순간이 제게는 정말 행복한 순간이었어요. ${eps[0].text} 그때의 따뜻한 마음이 아직도 느껴집니다.`
      : '우리가 함께한 모든 순간이 제게는 정말 행복한 순간이었어요.',
    `${name}${josa(name, '은', '는')} 언제나 함께해줘서 진심으로 감사한 마음입니다. 앞으로도 변함없는 우리가 되길 바랍니다.`,
    '따뜻한 마음으로 보내는 이 선물이 당신에게 작은 위로가 되길 바랍니다. 메리 크리스마스!',
    '— ' + (gift.from || '나')
  ].join('\n\n');
}

/* ---------------- quiz ---------------- */
function shortText(t, n = 26) {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
function shuffleStable(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function withAnswer(correct, others, rnd) {
  const options = shuffleStable([correct, ...others], rnd);
  return { options, answer: options.indexOf(correct) };
}
function dateNear(iso, days) {
  const d = parseDate(iso);
  if (!d) return '2024-12-25';
  d.setDate(d.getDate() + days);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function buildQuiz(gift, { max = 4 } = {}) {
  const eps = (gift.episodes || []).filter(e => e.text && e.text.trim());
  if (!eps.length) return [];
  const rnd = seeded(hashStr('quiz' + JSON.stringify([gift.to, gift.from, eps.map(e => e.text)])));
  const qs = [];
  const usedDates = new Set(eps.map(e => e.date));

  if (eps.length >= 2) {
    const correct = shortText(eps[0].text, 30);
    const others = [shortText(eps[1].text, 30)];
    if (eps[2]) others.push(shortText(eps[2].text, 30));
    else others.push('하루 종일 집에서 아무것도 안 한 날');
    const { options, answer } = withAnswer(correct, others, rnd);
    qs.push({
      q: `${fmtDate(eps[0].date)}에 우리가 한 일은?`,
      options, answer,
      ok: '정답. 그날 기억하고 있네.',
      no: '아니야, 그건 다른 날 얘기야.'
    });
  }

  if (eps.length >= 2) {
    const target = eps[1] || eps[0];
    const correct = fmtDate(target.date);
    const others = [fmtDate(dateNear(target.date, 3)), fmtDate(dateNear(target.date, -12))];
    const { options, answer } = withAnswer(correct, others, rnd);
    qs.push({
      q: `"${shortText(target.text, 24)}" — 이건 언제였을까?`,
      options, answer,
      ok: '맞아. 그날이야.',
      no: '음, 날짜는 다시 생각해봐.'
    });
  }

  const nickTo = gift.nick && gift.nick.to;
  if (nickTo) {
    const decoys = ['감자', '말랑이', '호두'].filter(d => d !== nickTo);
    const { options, answer } = withAnswer(nickTo, decoys.slice(0, 2), rnd);
    qs.push({
      q: `내가 ${gift.to || '너'}${josa(gift.to || '너', '을', '를')} 부르는 말은?`,
      options, answer,
      ok: '그렇지. 그렇게 부르잖아.',
      no: '아니야. 그건 내가 부르는 말이 아니야.'
    });
  }

  if (eps.length >= 3) {
    const fake = '12월 24일에 편의점에서 라면 끓여 먹은 날';
    const { options, answer } = withAnswer(fake, eps.slice(0, 3).map(e => shortText(e.text, 26)), rnd);
    qs.push({
      q: '다음 중 우리 이야기가 아닌 것은?',
      options, answer,
      ok: '정확해. 그런 날은 없었어.',
      no: '그건 우리 진짜 이야기야. 다시 봐.'
    });
  }

  if (!qs.length) {
    const { options, answer } = withAnswer(gift.from || '나', ['산타', '루돌프'], rnd);
    qs.push({ q: '이 트리를 만든 사람은?', options, answer, ok: '맞아.', no: '다시 생각해봐.' });
  }
  return qs.slice(0, max);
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
