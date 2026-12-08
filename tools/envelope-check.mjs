/* 디어모먼트 — 잠금 봉투 회귀 검사 (node 18 이상)
 *
 *   node tools/envelope-check.mjs        # 저장소 루트에서 실행
 *
 * 2026-12-01 에 잡힌 버그의 재발을 막는다.
 *  - 예시 트리 링크(약 1,100자)의 주소가 옮겨지며 한 글자만 바뀌어도 deflate-raw 는 그대로 풀려
 *    봉투가 살아남고, 복호화만 실패해서 정답 PIN 1225 도 '열쇠가 맞지 않아요'로 거절됐다.
 *  - 지금은 봉투 끝에 전송 체크섬(E<body>.<sha256 앞 8자>)이 붙어 그런 링크를 '손상된 링크'로 잡는다.
 *
 * 검사 항목
 *  1. seal/unseal 3회 연속 (PIN 1225)
 *  2. 틀린 열쇠 거절
 *  3. 한 글자 오염 전수 검사 → 전부 'damaged' 로 잡히고, 변조된 채로 열리거나 조용히 통과하는 경우 0
 *  4. 체크섬 없는 예전 링크 호환
 *  5. patchPublic(친구 장식 추가) 후에도 체크섬·복호화 정상
 *  6. 질문형(q) 잠금 왕복
 */
globalThis.window = { matchMedia: () => ({ matches: false }) };

const { seal, unseal, decodeEnvelope, patchPublic } = await import('../assets/js/lock.js');
const { demoGift } = await import('../assets/js/letter.js');

const g = demoGift();
let pass = 0;
let fail = 0;
const ck = (name, cond) => {
  cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
};

for (let i = 1; i <= 3; i++) {
  const code = await seal(g, { type: 'pin', pin: '1225' });
  const opened = await unseal(await decodeEnvelope(code), '1225');
  ck(`seal/unseal #${i} (${code.length}자, 체크섬 ${code.slice(-8)})`, !!opened && opened.to === '지우');
}

const code = await seal(g, { type: 'pin', pin: '1225' });
ck('틀린 열쇠(9999) 거절', (await unseal(await decodeEnvelope(code), '9999')) === null);

let detected = 0;
let skipped = 0;
let leaked = 0;
for (let i = 5; i < code.length; i += 7) {
  /* 체크섬 구분자('.') 자리를 바꾸면 체크섬 없는 옛 링크 모양이 된다(deflate 는 꼬리 바이트를 무시해body도 그대로 풀린다).
     그 경로는 아래 '체크섬 없는 예전 링크' 검사가 이미 다루므로, 여기서는 본문·체크섬 자리만 변조한다. */
  if (code[i] === '.') { skipped++; continue; }
  const bad = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
  let env = null;
  try {
    env = await decodeEnvelope(bad);
  } catch (e) {
    if (e.code === 'damaged') detected++;
    else leaked++;
    continue;
  }
  const opened = env ? await unseal(env, '1225') : null;
  opened ? leaked++ : leaked++;   /* 체크섬을 통과했는데 열리거나 조용히 실패 → 모두 결함 */
}
ck(`한 글자 오염 ${detected}건 전부 손상으로 잡힘 (새어 나간 건 ${leaked}${skipped ? ` · 구분자 자리 ${skipped}건은 옛 링크 경로라 제외` : ''})`,
  detected > 0 && leaked === 0);

const legacy = code.replace(/\.[^.]+$/, '');
ck('체크섬 없는 예전 링크도 열림', !!(await unseal(await decodeEnvelope(legacy), '1225')));

const env = await decodeEnvelope(code);
const patched = await patchPublic(env, {
  ornaments: [...(env.p.ornaments || []), { type: 'star', by: '친구', note: '', at: '' }]
});
const reopened = await unseal(await decodeEnvelope(patched), '1225');
ck('장식 추가(patchPublic) 후에도 정상',
  !!reopened && reopened.ornaments.length === (env.p.ornaments || []).length + 1);

const q = await seal(g, { type: 'q', question: '우리 첫 여행지?', answer: '부산' });
ck('질문형 잠금 정답', !!(await unseal(await decodeEnvelope(q), '부산')));
ck('질문형 잠금 오답 거절', (await unseal(await decodeEnvelope(q), '서울')) === null);

console.log(`\n${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
