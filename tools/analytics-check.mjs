/* analytics.js 회귀 검사 — 실제 파일을 그대로 불러와 세는지 확인한다.
   core/promos/api 는 화면 없이 돌도록 최소 스텁으로 바꿔 끼운다.

   node tools/analytics-check.mjs
*/
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets', 'js', 'analytics.js');

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'dm-analytics-'));

const STORE = `
const mem = new Map();
export const store = {
  get(k, d) { return mem.has(k) ? JSON.parse(mem.get(k)) : d; },
  set(k, v) { mem.set(k, JSON.stringify(v)); },
  del(k) { mem.delete(k); }
};
export const sheet = (opts) => {
  const out = { close() {}, el: null };
  out.body = opts && opts.body;
  sheet.last = out;
  return out;
};
export const toast = () => {};
export const copyText = async () => {};
export const esc = (s) => String(s);
`;

const PROMOS = `
export const promo = () => ({ stamps: 0 });
export const STAMP_GOAL = 3;
`;

const API = `
export const sent = [];
export function sendEvent(name, opts) { sent.push({ name, ...(opts || {}) }); }
export async function getStats() { return null; }
`;

let src = await fs.readFile(SRC, 'utf8');
src = src
  .replace(/from '\.\/core\.js'/g, "from './core.mjs'")
  .replace(/from '\.\/promos\.js'/g, "from './promos.mjs'")
  .replace(/from '\.\/api\.js'/g, "from './api.mjs'");

await fs.writeFile(path.join(tmp, 'core.mjs'), STORE);
await fs.writeFile(path.join(tmp, 'promos.mjs'), PROMOS);
await fs.writeFile(path.join(tmp, 'api.mjs'), API);
const entry = path.join(tmp, 'analytics.mjs');
await fs.writeFile(entry, src);

const A = await import(pathToFileURL(entry).href);
const api = await import(pathToFileURL(path.join(tmp, 'api.mjs')).href);

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass += 1; console.log(`PASS  ${name}${detail ? ` (${detail})` : ''}`); }
  else { fail += 1; console.log(`FAIL  ${name}${detail ? ` (${detail})` : ''}`); }
}

/* 1. 화면이 실제로 부르는 4개가 더 이상 버려지지 않는다 */
const wired = ['unlock_ok', 'ornament_add', 'letter_length', 'upgrade_click'];
check('보조 이벤트 4종이 화이트리스트에 있음', wired.every((id) => A.ALL_EVENTS.some((e) => e.id === id)), wired.join('·'));
check('퍼널 단계는 7개 그대로', A.EVENTS.length === 7, String(A.EVENTS.length));
check('보조 이벤트는 단계 배열에 없음', wired.every((id) => !A.EVENTS.some((e) => e.id === id)));
check('모든 이벤트에 한국어 라벨·힌트', A.ALL_EVENTS.every((e) => e.label && e.hint && e.label !== e.id));

/* 2. 세어지고, 서버로도 같은 이름이 간다 */
api.sent.length = 0;
A.track('unlock_ok', { giftId: 'pbr6rh98abcdefghijklm' });
A.track('ornament_add', { giftId: 'abc' });
A.track('letter_length', { length: 'long' });
A.track('upgrade_click', { from: 'share', giftId: 'abc' });
A.track('없는이벤트');
const c = A.funnel().counts;
check('보조 이벤트가 브라우저 카운터에 쌓임', c.unlock_ok === 1 && c.ornament_add === 1 && c.letter_length === 1 && c.upgrade_click === 1,
  JSON.stringify({ unlock_ok: c.unlock_ok, ornament_add: c.ornament_add, letter_length: c.letter_length, upgrade_click: c.upgrade_click }));
check('모르는 이름은 여전히 버림', A.funnel().counts['없는이벤트'] === undefined);
check('서버 전송 4건', api.sent.length === 4, String(api.sent.length));
check('giftId 는 앞 16자만', api.sent[0].giftId === 'pbr6rh98abcdefgh', String(api.sent[0].giftId));

/* 3. meta 전달 — 한 겹 중첩 벗기기, 숫자/이름표만 */
api.sent.length = 0;
A.track('letter_length', { length: 'short' });
check('분량 meta 가 그대로 감', JSON.stringify(api.sent[0].meta) === '{"length":"short"}', JSON.stringify(api.sent[0].meta));
A.track('letter_length', { meta: { length: 'long' } });
check('예전 중첩 meta 도 벗겨서 감', JSON.stringify(api.sent[1].meta) === '{"length":"long"}', JSON.stringify(api.sent[1].meta));

api.sent.length = 0;
A.track('upgrade_click', { from: 'share', body: '편지 본문입니다', email: 'a@b.c', name: '임재백', giftId: 'x'.repeat(40) });
check('본문·이메일·이름은 서버로 안 감', JSON.stringify(api.sent[0].meta) === '{"from":"share"}', JSON.stringify(api.sent[0].meta));
check('긴 giftId 도 16자로 자름', api.sent[0].giftId === 'x'.repeat(16), String(api.sent[0].giftId));

api.sent.length = 0;
A.track('letter_length', { length: 'x'.repeat(4000), count: 12, ratio: 0.33333 });
check('긴 문자열 meta 는 통째로 버림', api.sent[0].meta && api.sent[0].meta.length === undefined && api.sent[0].meta.ratio === 0.33,
  JSON.stringify(api.sent[0].meta));
check('meta 는 1024바이트 이내', new TextEncoder().encode(JSON.stringify(api.sent[0].meta || {})).length <= 1024);
check('cleanMeta 는 배열을 거부', A.cleanMeta([1, 2]) === null && A.cleanMeta(null) === null && A.cleanMeta('x') === null);

/* 4. 퍼널 계산·K-팩터가 그대로 (steps 인덱스 계약) */
const m = A.metrics();
check('steps 는 5단계', m.steps.length === 5, String(m.steps.length));
check('steps[2] = 공유율', m.steps[2].id === 'share_click', m.steps[2].id);
check('steps[4] = 역전환율', m.steps[4].id === 'reply_create_click', m.steps[4].id);
check('보조 이벤트는 steps 에 없음', m.steps.every((s) => !wired.includes(s.id)));

api.sent.length = 0;
A.track('visit');
A.track('visit');
A.track('create_start');
A.track('create_complete');
A.track('create_complete');
A.track('share_click');
A.track('recipient_open');
A.track('reply_create_click');
const m2 = A.metrics();
const wantK = Math.round(((1 / 1) * (0.5)) * 100) / 100;
check('K-팩터 공식 유지 (공유율 × 역전환율)', Math.abs(m2.k - wantK) < 1e-9, `${m2.k}`);
check('방문→시작률 50%', Math.round(m2.steps[0].value) === 50, `${m2.steps[0].value.toFixed(0)}%`);
check('완성→공유율 50%', Math.round(m2.steps[2].value) === 50, `${m2.steps[2].value.toFixed(0)}%`);

/* 5. 대시보드 HTML — 보조 이벤트도 행으로 그려지고, 단계 비율은 안 붙는다 */
globalThis.document = { body: { classList: { contains: () => false } } };
const sheet = A.openAdmin();
const body = sheet.body;
check('대시보드에 보조 이벤트 4개 라벨이 나옴',
  A.SECONDARY_EVENTS.every((e) => body.includes(e.label)), '보조 이벤트 섹션');
check('퍼널 7단계 라벨도 그대로', A.EVENTS.every((e) => body.includes(e.label)));
check('퍼널 행에는 단계 비율이 붙음', body.includes('공유율') && body.includes('역전환율'));
check('보조 이벤트 행에는 단계 번호(08~)가 안 붙음', !body.includes('08</span>') && !body.includes('11</span>'));
check('개인정보 문구 유지', body.includes('개인정보와 편지 본문은 저장하지 않아요'));

console.log(`\n${pass} pass / ${fail} fail`);
await fs.rm(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
