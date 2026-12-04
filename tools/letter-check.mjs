/* 편지 엔진(브라우저 로컬 v7) 회귀 검사 — node 18 이상
   관계 5 × 말투 3 × 분량 3 조합을 각각 여러 통 써 보고 아래를 확인한다.
   1. 한 통도 예외 없이 써진다 (2026-12-04 V7_JOSA 미정의로 전부 실패했던 일 재발 방지)
   2. '~했다' 같은 일기체·격언투 종결이 없다
   3. 반말 편지에 평서 '~다.' 종결이 없다
   4. 같은 감정 문장(고마움·남아 있음·생각남)이 한 통에서 지나치게 되풀이되지 않는다
   5. 적어 준 기억이 편지에 들어간다
   6. 알려진 오타·조사 오류가 없다
   실행: node tools/letter-check.mjs  (또는 npm run check:letter) */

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

const L = await import('../assets/js/letter.js');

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

const BAN_END = /(했다|였다|이었다|이다|것이다|법이다|않는다)\.(\s|$)/;
const TYPOS = [/그려랐/, /선생님는/, /다시 꺼내볼 테니까 다시 꺼내볼게요/, /(.)\1이 보고 싶/];
/* 감정 묶음 — 같은 묶음의 문장이 한 통에 이 수를 넘으면 반복으로 본다 */
const FEEL_GROUPS = {
  remain: { re: /(남아|남았|남는|남더라)/g, max: 3 },
  thanks: { re: /(고마웠|고맙|고마워|고마운|감사)/g, max: 4 },
  /* 음절 단위라 '생각난다'의 '난'도 따로 적는다 */
  recall: { re: /(생각나|생각난|생각났|떠올|떠오르|떠오른|기억나|기억난|기억에 남)/g, max: 4 }
};

const fails = [];
let total = 0;
const fail = (key, why, text) => { if (fails.length < Number(process.env.LETTER_MAXF || 25)) fails.push(`${key} · ${why}${text ? `\n    ${text.slice(0, 140)}` : ''}`); };

function checkPhrasing(key, body) {
  const fragment = body.match(/[^.!?\n]*(?:지만요?|는데)(?: [ㅋㅎ]{2,})?\.(?=\s|$)/);
  if (fragment) fail(key, '독립 말끝 조각', fragment[0].trim());
  const missedWords = body.match(/말(?:로는|로|씀을?|을)?\s*(?:다\s*)?못/g) || [];
  if (missedWords.length > 2) fail(key, '말을 못 전했다는 표현 2회 초과', missedWords.join(' / '));
}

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
        try { t = L.buildLetter(gift, { nonce: i }); } catch (e) { fail(key, `예외: ${e.message}`); continue; }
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
  ['기타 존댓말', { rel: 'other', to: '김부장님', episodes: MEM.teacher }]
];
for (const [label, g] of EDGE) {
  for (const length of ['short', 'medium', 'long']) {
    total++;
    let t;
    try { t = L.buildLetter({ to: g.to || '지우', from: '민서', tone: 'warm', length, nick: { to: '' }, ...g }, { nonce: 1 }); } catch (e) { fail(`경계/${label}/${length}`, `예외: ${e.message}`); continue; }
    checkPhrasing(label, t.replace(/\n—.*$/s, ''));
    if (!t || t.length < 80) fail(`경계/${label}/${length}`, `너무 짧음 ${t ? t.length : 0}자`, t);
    if (/undefined|null|\{[A-Za-z가-힣]+\}/.test(t)) fail(`경계/${label}/${length}`, '채워지지 않은 자리표시', t.match(/undefined|null|\{[A-Za-z가-힣]+\}/)[0]);
    for (const m of g.episodes) if (!t.includes(m.text.split(/\s+/).slice(0, 2).join(' '))) fail(`경계/${label}/${length}`, '기억 누락');
  }
}

if (fails.length) {
  console.log(`편지 검사 실패 — ${total}통 중 문제 발견 (앞 ${fails.length}건)`);
  for (const f of fails) console.log(' ✗', f);
  process.exit(1);
}
console.log(`편지 검사 통과 — ${total}통 · 예외 0 · 일기체 0 · 오타 0 · 독립 조각 0 · 지정 어간 2회 초과 0 · 감정 반복 상한 이내 · 기억 누락 0`);
