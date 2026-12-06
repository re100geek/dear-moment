/* 편지 엔진 회귀 검사 — node 18 이상
   디어모먼트는 편지 엔진이 두 벌이다. 손님에게 실제로 나가는 본문은 서버
   (dear-moment-worker/worker.js · POST /api/letter)가 쓰고, 서버가 없을 때만
   프론트(assets/js/letter.js)가 대신 쓴다. 그래서 두 엔진을 같은 규칙으로 검사한다.

   확인하는 것
   1. 한 통도 예외 없이 써진다 (2026-12-04 V7_JOSA 미정의로 전부 실패했던 일 재발 방지)
   2. '~했다' 같은 일기체·격언투 종결이 없다
   3. 반말 편지에 평서 '~다.' 종결이 없다
   4. 같은 감정 문장(고마움·남아 있음·생각남)이 한 통에서 지나치게 되풀이되지 않는다
   5. 한 통 안에 비슷한 문장이 두 번 나오지 않는다 (3글자 묶음 겹침)
   6. 선생님 편지에서 같은 감정을 다른 말로 되풀이하지 않는다
   7. 적어 준 기억이 편지에 들어간다
   8. 알려진 오타·조사 오류가 없다
   9. 서명줄(— 보낸 사람)이 살아 있다

   실행: node tools/letter-check.mjs   (또는 npm run check:letter)
   환경변수: LETTER_N 검사 통 수(기본 30) · LETTER_MAXF 출력 실패 건수(기본 25)
   서버 엔진은 ../dear-moment-worker/worker.js 가 있을 때만 함께 검사한다. */

/* 브라우저 전역을 최소한으로 흉내 낸다 — core.js 가 import 시점에 matchMedia 를 읽는다 */
globalThis.window = globalThis.window || {
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {},
  location: { search: '', hash: '' }
};
globalThis.document = globalThis.document || {
  addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
  documentElement: { classList: { add() {}, toggle() {}, remove() {} }, dataset: {} }
};
globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem() {}, removeItem() {} };

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const L = await import('../assets/js/letter.js');

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = resolve(HERE, '../../dear-moment-worker/worker.js');
let S = null;
if (existsSync(SERVER_PATH)) {
  try { S = await import(SERVER_PATH); } catch (e) { console.log(`· 서버 엔진을 불러오지 못했습니다 (${e.message})`); }
}

const PER = Number(process.env.LETTER_N || 30);
/* 예시 기억 — 실제 이름·학교명은 쓰지 않는다 */
const MEM = {
  teacher: [
    { date: '2025-04-10', text: '야자 끝나고 교무실에서 진로 상담 해주신 날' },
    { date: '2025-09-03', text: '수행평가 망쳐서 울었는데 괜찮다고 해주신 날' },
    { date: '2026-11-14', text: '수능 전날 응원 쪽지 주신 날' }
  ],
  parent: [
    { date: '2025-05-08', text: '새벽에 김밥 싸서 소풍 보내준 날' },
    { date: '2025-12-24', text: '같이 귤 까먹으면서 영화 본 날' },
    { date: '2026-08-01', text: '이사 짐 싸다가 옛날 사진 찾은 날' }
  ],
  friend: L.demoGift().episodes
};
const memFor = (rel) => (rel === 'teacher' ? MEM.teacher : rel === 'mom' || rel === 'dad' ? MEM.parent : MEM.friend);
/* 한 달 안쪽 기억 — 오늘 기준 n일 전 날짜를 만든다 (시기 어림이 '연말'·'12월쯤'으로 굳지 않는지 검사) */
const recent = (n) => { const t = new Date(); t.setDate(t.getDate() - n); return t.toISOString().slice(0, 10); };

const BAN_END = /(했다|였다|이었다|이다|것이다|법이다|않는다)\.(\s|$)/;
const TYPOS = [/그려랐/, /선생님는/, /다시 꺼내볼 테니까 다시 꺼내볼게요/, /(.)\1이 보고 싶/];
/* 감정 묶음 — 같은 묶음의 문장이 한 통에 이 수를 넘으면 반복으로 본다 */
const FEEL_GROUPS = {
  remain: { re: /(남아|남았|남는|남더라)/g, max: 3 },
  thanks: { re: /(고마웠|고맙|고마워|고마운|감사)/g, max: 4 },
  /* 음절 단위라 '생각난다'의 '난'도 따로 적는다 */
  recall: { re: /(생각나|생각난|생각났|떠올|떠오르|떠오른|기억나|기억난|기억에 남)/g, max: 4 }
};
/* 선생님 편지 전용 — 같은 감정을 다른 낱말로 되풀이하던 자리 (2026-12-06) */
const TEACHER_STEMS = [
  ['또렷', 1],
  ['그대로', 2],
  ['말씀 못|말 못 했|말을 못', 1],
  ['짧게 느껴', 1],
  ['고마운 마음', 1],
  ['힘들었|먹먹|나아졌|견딜', 3]
];

const fails = [];
const warns = [];
let total = 0;
let engineName = '';
const fail = (key, why, text) => {
  if (fails.length < Number(process.env.LETTER_MAXF || 25)) fails.push(`${engineName} ${key} · ${why}${text ? `\n    ${text.slice(0, 140)}` : ''}`);
};

/* 한 문장 안의 3글자 묶음이 얼마나 겹치는지 — 다른 낱말로 같은 말을 되풀이하면 걸린다 */
const grams = (s) => {
  const t = String(s).replace(/[^가-힣]/g, '');
  const set = new Set();
  for (let i = 0; i + 3 <= t.length; i += 1) set.add(t.slice(i, i + 3));
  return set;
};
function nearDuplicate(body) {
  /* 인사·맺음말 문단은 서로 비슷한 말을 쓰는 게 자연스러워서 뺀다 */
  const paras = body.split(/\n{2,}/);
  const core = paras.slice(0, -1).join(' ');
  const sents = core.split(/(?<=[.?!])\s+/).map((s) => s.trim())
    .filter((s) => s.replace(/[^가-힣]/g, '').length >= 16);
  for (let i = 0; i < sents.length; i += 1) {
    const A = grams(sents[i]);
    if (!A.size) continue;
    for (let j = i + 1; j < sents.length; j += 1) {
      const B = grams(sents[j]);
      if (!B.size) continue;
      let n = 0;
      for (const g of A) if (B.has(g)) n += 1;
      if (n / Math.min(A.size, B.size) > 0.55) return `${sents[i]} / ${sents[j]}`;
    }
  }
  return '';
}

function checkPhrasing(key, body) {
  const fragment = body.match(/[^.!?\\n]*(?:지만요?|는데)(?: [ㅋㅎ]{2,})?\\.(?=\\s|$)/);
  if (fragment) fail(key, '독립 말끝 조각', fragment[0].trim());
  const missedWords = body.match(/말(?:로는|로|씀을?|을)?\s*(?:다\s*)?못/g) || [];
  if (missedWords.length > 2) fail(key, '말을 못 전했다는 표현 2회 초과', missedWords.join(' / '));
}

/* 엔진마다 입력 모양이 다르다 — 둘 다 받는 build(gift, nonce) 로 맞춘다 */
function webBuild(gift, nonce) { return L.buildLetter(gift, { nonce }); }
function serverBuild(gift, nonce) {
  const input = {
    recipient: gift.to || '', sender: gift.from || '', relation: gift.rel || 'other',
    nickname: (gift.nick && gift.nick.to) || '', tone: gift.tone || 'warm',
    length: gift.length || 'medium', nonce,
    memories: (gift.episodes || []).map((e) => ({ date: e.date || '', text: e.text || '', heart: e.heart || '' }))
  };
  const draft = S.__test.localLetter(input);
  /* 실제 서버 응답과 같은 후처리 (postLetter 와 동일) */
  return S.__test.polishKo(draft.letter).replace(/\n{3,}/g, '\n\n').trim();
}

function runEngine(name, build) {
  engineName = `[${name}]`;
  const teacherCounts = new Map();
  for (const rel of ['teacher', 'mom', 'dad', 'friend', 'lover']) {
    for (const tone of ['warm', 'plain', 'playful']) {
      for (const length of ['short', 'medium', 'long']) {
        const key = `${rel}/${tone}/${length}`;
        for (let i = 0; i < PER; i++) {
          total++;
          const gift = {
            to: rel === 'teacher' ? '김선생님' : '지우', from: '민서', rel, tone, length,
            nick: { to: '' }, episodes: memFor(rel)
          };
          let t;
          try { t = build(gift, i); } catch (e) { fail(key, `예외: ${e.message}`); continue; }
          if (!t || t.length < 200) { fail(key, `너무 짧음 ${t ? t.length : 0}자`); continue; }
          const body = t.replace(/\n—.*$/s, '');
          checkPhrasing(key, body);
          const sents = body.split(/(?<=[.?!])\s+/);
          const bad = sents.find((s) => BAN_END.test(s + ' '));
          if (bad) fail(key, '일기체 종결', bad);
          if (rel !== 'teacher') {
            /* 말로도 자연스러운 '좋겠다·싶다'만 허용 */
            const flat = sents.find((s) => /[가-힣]다(?: ?[ㅋㅎ]{2,})?\.$/.test(s.trim()) && !/(좋겠다|싶다)(?: ?[ㅋㅎ]{2,})?\.$/.test(s.trim()));
            if (flat) fail(key, "반말 '~다.' 종결", flat);
          }
          const typo = TYPOS.find((re) => re.test(t));
          if (typo) fail(key, `오타 ${typo}`, t.match(typo)[0]);
          for (const [g, { re, max }] of Object.entries(FEEL_GROUPS)) {
            const n = (body.match(re) || []).length;
            if (n > max + (length === 'long' ? 1 : 0)) fail(key, `감정 반복 ${g} ${n}회`);
          }
          const dup = nearDuplicate(body);
          if (dup) fail(key, '비슷한 문장 반복', dup);
          if (rel === 'teacher') {
            teacherCounts.set(key, (teacherCounts.get(key) || 0) + 1);
            for (const [re, max] of TEACHER_STEMS) {
              const n = (body.match(new RegExp(re, 'g')) || []).length;
              if (n > max + (length === 'long' && re !== '또렷' ? 1 : 0)) fail(key, `선생님 감정 되풀이 ${re} ${n}회`, body.slice(0, 60));
            }
          }
          if (!/^\s*—\s*\S/m.test(t)) fail(key, '서명줄 없음', t.slice(-40));
          for (const m of gift.episodes) {
            const head = m.text.split(/\s+/).slice(0, 2).join(' ');
            if (!t.includes(head)) fail(key, `기억 누락 "${head}"`);
          }
        }
      }
    }
  }

  /* 경계 입력 — 기억 0·1개, 아주 긴 기억, 형제·기타 관계, 이름으로 부르는 존댓말 */
  const EDGE = [
    ['기억 없음', { rel: 'friend', episodes: [] }],
    ['기억 1개', { rel: 'teacher', episodes: [MEM.teacher[0]] }],
    ['긴 기억', { rel: 'mom', episodes: [{ date: '2026-03-02', text: '아침에 늦잠 자서 허둥지둥 나가는데 현관에서 우산이랑 도시락이랑 버스 카드까지 챙겨서 뛰어나와 준 날 '.repeat(2).trim() }] }],
    ['형제', { rel: 'sibling', episodes: MEM.friend }],
    ['기타 존댓말', { rel: 'other', to: '김부장님', episodes: MEM.teacher }],
    ['한 달 안쪽 기억', { rel: 'friend', episodes: [
      { date: recent(2), text: '편의점 앞에서 라면 먹은 날' },
      { date: recent(20), text: '체육관에서 농구한 날' }
    ] }]
  ];
  for (const [label, g] of EDGE) {
    for (const length of ['short', 'medium', 'long']) {
      total++;
      let t;
      try { t = build({ to: g.to || '지우', from: '민서', tone: 'warm', length, nick: { to: '' }, ...g }, 1); } catch (e) { fail(`경계/${label}/${length}`, `예외: ${e.message}`); continue; }
      checkPhrasing(label, t.replace(/\n—.*$/s, ''));
      /* 2026-12-06 — 한 달 안쪽 기억은 '얼마 전/며칠 전'으로 읽혀야 한다 */
      if (label === '한 달 안쪽 기억' && !/(며칠 전|얼마 전)/.test(t)) fail(`경계/${label}/${length}`, '한 달 안쪽 기억이 얼마 전으로 어림되지 않음', t.slice(0, 100));
      if (!t || t.length < 80) fail(`경계/${label}/${length}`, `너무 짧음 ${t ? t.length : 0}자`, t);
      if (/undefined|null|\{[A-Za-z가-힣]+\}/.test(t)) fail(`경계/${label}/${length}`, '채워지지 않은 자리표시', t.match(/undefined|null|\{[A-Za-z가-힣]+\}/)[0]);
      for (const m of g.episodes) if (!t.includes(m.text.split(/\s+/).slice(0, 2).join(' '))) fail(`경계/${label}/${length}`, '기억 누락');
    }
  }
}

runEngine('web', webBuild);
if (S) {
  runEngine('server', serverBuild);
  /* 두 엔진이 같은 입력에 같은 편지를 쓰는지 — 다르면 한쪽만 고친 것 */
  let diff = 0;
  for (let i = 0; i < 12; i++) {
    const gift = { to: '지우', from: '민서', rel: i % 2 ? 'teacher' : 'friend', tone: 'warm', length: ['short', 'medium', 'long'][i % 3], nick: { to: '' }, episodes: i % 2 ? MEM.teacher : MEM.friend };
    if (webBuild(gift, i) !== serverBuild(gift, i)) diff += 1;
  }
  if (diff) warns.push(`프론트와 서버 편지가 ${diff}/12통 다릅니다 — dearmoment-worker/sync-engine.py 로 엔진을 맞추세요`);
} else {
  warns.push('서버 엔진(../dear-moment-worker/worker.js)을 찾지 못해 프론트만 검사했습니다');
}

if (warns.length) for (const w of warns) console.log(' ·', w);
if (fails.length) {
  console.log(`편지 검사 실패 — ${total}통 중 문제 발견 (앞 ${fails.length}건)`);
  for (const f of fails) console.log(' ✗', f);
  process.exit(1);
}
console.log(`편지 검사 통과 — ${total}통 · 엔진 ${S ? '프론트+서버' : '프론트'} · 예외 0 · 일기체 0 · 오타 0 · 독립 조각 0 · 비슷한 문장 0 · 서명줄 유지 · 감정 반복 상한 이내 · 기억 누락 0`);
