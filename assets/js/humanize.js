/* 디어모먼트 — 한국어 AI 티 제거 필터
   IsaacEryn/humanizer-ko 의 37패턴 중 '편지' 장르에 실제로 나타나는 것들을
   탐지(detect) + 안전 교정(polish) 한다. 사실은 절대 만들지 않는다. */

const KO = {
  /* --- 어휘 --- */
  aiWords: [
    ['다양한', '여러'], ['다양하게', '여러 가지로'], ['핵심적인', '가장 중요한'], ['핵심적', '중요한'],
    ['시너지', '같이 할 때'], ['자리매김', '자리'], ['통찰', '생각'], ['여정', '시간'],
    ['지속가능한', '오래 가는'], ['혁신적인', '새로운'], ['획기적인', '큰']
  ],
  cliche: [
    ['소중한 전환점', '그날'], ['변치 않는 사랑', '그대로인 마음'], ['항상 감사드립니다', '고마워'],
    ['소중한 추억', '그날'], ['소중한 기억', '그날'], ['따뜻한 마음', '고마운 마음'], ['따스한 마음', '고마운 마음'],
    ['행복한 순간', '그 순간'], ['언제나 함께', '계속 옆에'], ['감사한 마음', '고마운 마음'],
    ['진심으로', '정말'], ['빛나는', '반짝이던'], ['특별한 날', '그날'], ['변함없는', '그대로인'],
    ['잊지 못할', '잊히지 않는'], ['가슴 깊이', '마음 한쪽에'], ['모든 순간이', '그 순간들이']
  ]
};

/* --- 탐지 규칙 (humanizer-ko 패턴 번호) --- */
export const RULES = [
  { id: 7, name: 'AI 어휘 남용', hint: '다양한·핵심적인·시너지·통찰', re: /(다양한|핵심적(인|으로)?|시너지|자리매김|통찰|여정|지속가능한|혁신적인|획기적인)/g },
  { id: 1, name: '의의·전환점 부풀리기', hint: '소중한 전환점, 큰 의미', re: /(소중한 전환점|의미 있는 전환점|새로운 이정표|큰 의미가 있|발판을 마련)/g },
  { id: 13, name: '이중 피동', hint: '~되어지다 · ~보여지다', re: /(되어지|보여지|만들어지|되어졌|보여졌)/g },
  { id: 26, name: '번역투 구문', hint: '~를 통해 · ~에 의해', re: /([가-힣]+를 통해|[가-힣]+을 통해|에 의해|가장 [가-힣]+한 것 중 하나|그것은|그녀는)/g },
  { id: 9, name: '부정 병렬', hint: '단순한 A가 아니라 B', re: /단순한\s?[가-힣\s]{0,12}(이|가)\s?아니라|단순히\s?[가-힣\s]{0,12}(이|가)\s?아니라/g },
  { id: 10, name: '삼분법 나열', hint: 'A와 B, 그리고 C', re: /[가-힣]{1,6}(과|와)\s?[가-힣]{1,6},?\s?그리고\s?[가-힣]{1,6}/g },
  { id: 14, name: '줄표 남용', hint: '— 로 끊는 문장', re: /—/g },
  { id: 23, name: '군더더기 표현', hint: '~라고 할 수 있다 · ~에 있어서', re: /(라고 할 수 있|라고 볼 수 있|에 있어서|~할 수 있을 것|이라는 점에서)/g },
  { id: 25, name: '상투적 마무리', hint: '앞으로의 행보가 기대됩니다', re: /(행보가 기대|기대됩니다|바랍니다|기원합니다|소망합니다)/g },
  { id: 27, name: '권위 수사', hint: '진짜 문제는 · 본질적으로', re: /(진짜 문제는|본질적으로|결국 중요한 것은)/g },
  { id: 34, name: '문두 연결어 남용', hint: '이를 통해 · 나아가 · 아울러', re: /(^|\.\s)(이를 통해|나아가|아울러|또한,|따라서|더불어)/gm },
  { id: 19, name: '복수·대명사 남용', hint: '~들이 · ~들을', re: /(들이|들을|들의|그들의|당신의)/g },
  { id: 18, name: '이모지·강조 장식', hint: '🚀 ✨ **굵게**', re: /([\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\*\*)/gu },
  { id: 20, name: '대화 잔여물', hint: '도움이 되셨길 바랍니다', re: /(도움이 되셨|도움이 되길|궁금한 점이 있으시면)/g }
];

const SIGN_LINE = /^[—–-]\s?[^\n]*$/;

function stripSignature(text) {
  return String(text || '').split('\n').map(l => (SIGN_LINE.test(l.trim()) ? '' : l)).join('\n');
}

/* --- 탐지 --- */
export function scan(text) {
  const body = stripSignature(text);
  const hits = [];
  RULES.forEach(r => {
    const m = body.match(r.re);
    if (m && m.length) {
      hits.push({ id: r.id, name: r.name, hint: r.hint, count: m.length, samples: [...new Set(m.map(s => s.trim()))].slice(0, 3) });
    }
  });
  /* 문체 혼용 (17): 반말 편지에 습니다체가 섞이면 */
  const formal = (body.match(/(습니다|입니다|하십시오)/g) || []).length;
  const plain = (body.match(/(어|아|지|다|냐|자|거다|거야)\./g) || []).length;
  if (formal > 0 && plain > 2) {
    hits.push({ id: 17, name: '문체 혼용', hint: '반말과 습니다체가 섞임', count: formal, samples: [] });
  }
  const total = hits.reduce((a, b) => a + b.count, 0);
  return { hits, total };
}

export function countSlop(text) { return scan(text).total; }

/* --- 안전 교정 --- */
export function polish(text) {
  const before = scan(text);
  let out = String(text || '');
  const lines = out.split('\n');
  out = lines.map(line => {
    if (SIGN_LINE.test(line.trim())) return line; /* 서명 줄은 건드리지 않는다 */
    let l = line;
    KO.aiWords.forEach(([a, b]) => { l = l.split(a).join(b); });
    KO.cliche.forEach(([a, b]) => { l = l.split(a).join(b); });
    l = l
      .replace(/([가-힣]+)를 통해/g, '$1로')
      .replace(/([가-힣]+)을 통해/g, '$1으로')
      .replace(/되어지/g, '되')
      .replace(/보여지/g, '보이')
      .replace(/되어졌/g, '됐')
      .replace(/단순한\s?/g, '')
      .replace(/([가-힣])와\s?([가-힣]{1,6}),\s?그리고\s?/g, '$1와 $2 그리고 ')
      .replace(/\s·\s/g, ' ')
      .replace(/\s—\s/g, ', ')
      .replace(/\s*—\s*/g, ' ')
      .replace(/, 그리고\s?/g, ' 그리고 ')
      .replace(/라고 할 수 있(다|습니다)/g, '이다')
      .replace(/에 있어서/g, '에서')
      .replace(/[ \t]*앞으로의 행보가 기대됩니다[.]?/g, '')
      .replace(/이어지길 바랍니다[.]?/g, '이어졌으면 좋겠어')
      .replace(/기대됩니다[.]?/g, '좋겠다')
      .replace(/[.]?\s*바랍니다[.]?/g, '.')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    return l;
  }).join('\n');

  const after = scan(out);
  return { text: out, before: before.total, after: after.total, hits: before.hits };
}

/* --- 프롬프트용 규칙 문장 --- */
export const PROMPT_RULES = `[한국어 AI 티 금지 — humanizer-ko 37패턴 중 편지에 해당하는 것]
- 금지 어휘: 다양한, 핵심적인, 시너지, 자리매김, 통찰, 여정, 소중한 전환점, 변치 않는 사랑, 항상 감사드립니다
- 이중 피동 금지: ~되어지다, ~보여지다 → ~되다, ~보이다
- 번역투 금지: ~를 통해, ~에 의해, 가장 ~한 것 중 하나, 그것은/그녀는
- 부정 병렬 금지: "단순한 A가 아니라 B" 형태
- 삼분법 금지: "사랑과 감사, 그리고 행복"처럼 셋을 묶는 나열
- 줄표(—) 금지. 쉼표나 마침표로 끊는다. 감탄사·이모지·굵은 글씨 금지
- 군더더기 금지: ~라고 할 수 있다, ~에 있어서
- 상투적 마무리 금지: 앞으로의 행보가 기대됩니다, ~바랍니다
- 문체 혼용 금지: 반말이면 끝까지 반말, 존댓말이면 끝까지 존댓말
- 연결어미 뒤 쉼표 금지("웃으면서, 말하고,")
- 같은 대상은 같은 말로 부른다. 동의어를 돌려쓰지 않는다`;
