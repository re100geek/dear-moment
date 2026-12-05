/* 공유 카드(OG) 검사 — node 18 이상
   카카오·X·슬랙 미리보기는 head 의 메타 태그만 읽는다. 화면이 멀쩡해도 여기가 비면
   링크가 회색 상자로 뜨거나 다른 페이지 사진이 뜬다. 그래서 배포 전에 규칙으로 확인한다.

   1. index·create·gift 모두 og:title·og:description·og:image·og:url(또는 의도된 누락)·canonical 이 있다
   2. og:image 는 절대 주소이고 그 파일이 저장소에 있다 (1200×630 PNG)
   3. 페이지마다 자기 사진을 쓴다 (create 는 og-create.png — 2026-12-05 랜딩 사진 재사용 지적)
   4. gift.html 은 정적 og:url 을 두지 않는다. 대신 dearmoment-web worker 가
      /gift.html?id=… 요청에 그 선물 주소를 og:url 로 넣는지 확인한다.

   실행: node tools/og-check.mjs   (또는 npm run check:og) */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_BASE = 'https://dearmoment-web.dearmoment.workers.dev';
const PAGES = [
  { file: 'index.html', url: `${REPO_BASE}/`, image: 'assets/og/og-home.png' },
  { file: 'create.html', url: `${REPO_BASE}/create.html`, image: 'assets/og/og-create.png' },
  { file: 'gift.html', url: `${REPO_BASE}/gift.html`, image: 'assets/og/og-gift.png' }
];

const fails = [];
const fail = (page, why) => fails.push(`${page} · ${why}`);

const metaRe = (prop, attr = 'property') => new RegExp(`<meta\\s+${attr}="${prop}"\\s+content="([^"]*)"`, 'i');
const getMeta = (html, prop, attr = 'property') => (html.match(metaRe(prop, attr)) || [])[1];

function pngSize(path) {
  const b = readFileSync(path);
  if (b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

for (const page of PAGES) {
  const path = resolve(ROOT, page.file);
  const html = readFileSync(path, 'utf8');
  const canonical = (html.match(/<link rel="canonical" href="([^"]*)"/i) || [])[1] || '';

  if (page.file === 'gift.html') {
    /* 선물 링크는 id 마다 주소가 달라서 canonical·og:url 을 정적으로 둘 수 없다 */
    if (canonical) fail(page.file, '선물 링크에 canonical 을 정적으로 두면 id 가 빠진 주소가 대표 주소가 됨');
  } else if (canonical !== page.url) {
    fail(page.file, `canonical 이 대표 주소가 아님 (${canonical || '없음'})`);
  }
  const ogUrl = getMeta(html, 'og:url');
  if (page.file !== 'gift.html' && ogUrl !== page.url) fail(page.file, `og:url 이 대표 주소가 아님 (${ogUrl || '없음'})`);
  if (page.file === 'gift.html' && ogUrl) fail(page.file, '선물 링크는 og:url 을 정적으로 두면 id 가 빠진 주소가 카드 링크가 됨');

  for (const [prop, label] of [['og:title', '제목'], ['og:description', '설명'], ['og:image', '이미지'], ['og:site_name', '사이트 이름']]) {
    const v = getMeta(html, prop);
    if (!v || !v.trim()) fail(page.file, `${label}(${prop}) 없음`);
  }
  for (const [prop, label] of [['twitter:card', '카드 종류'], ['twitter:title', 'X 제목'], ['twitter:description', 'X 설명'], ['twitter:image', 'X 이미지']]) {
    const v = getMeta(html, prop, 'name');
    if (!v || !v.trim()) fail(page.file, `${label}(${prop}) 없음`);
  }
  if (getMeta(html, 'twitter:card', 'name') !== 'summary_large_image') fail(page.file, 'twitter:card 가 summary_large_image 아님');

  const ogImage = getMeta(html, 'og:image') || '';
  const twImage = getMeta(html, 'twitter:image', 'name') || '';
  if (twImage !== ogImage) fail(page.file, 'twitter:image 와 og:image 가 다름');
  if (!/^https:\/\//.test(ogImage)) fail(page.file, 'og:image 가 절대 주소가 아님');

  /* 이미지 파일 — 같은 출처의 주소만 저장소 파일로 확인한다 */
  if (ogImage.startsWith(REPO_BASE)) {
    const rel = ogImage.slice(REPO_BASE.length + 1).split('?')[0];
    const local = resolve(ROOT, rel);
    if (!existsSync(local)) fail(page.file, `og:image 파일이 저장소에 없음 (${rel})`);
    else {
      const size = pngSize(local);
      if (!size || size.w !== 1200 || size.h !== 630) fail(page.file, `og:image 크기가 1200×630 이 아님 (${size ? `${size.w}×${size.h}` : 'PNG 아님'})`);
    }
    if (page.image && rel !== page.image) fail(page.file, `페이지 전용 이미지(${page.image})가 아니라 ${rel} 사용`);
  }
  const w = getMeta(html, 'og:image:width');
  const h = getMeta(html, 'og:image:height');
  if (w !== '1200' || h !== '630') fail(page.file, `og:image:width/height 선언이 1200/630 아님 (${w}/${h})`);
  if (!getMeta(html, 'og:image:alt')) fail(page.file, 'og:image:alt 없음');
}

/* 선물 링크의 동적 og:url — 실제 워커를 가짜 ASSETS 로 불러 확인한다 */
const WORKER = resolve(ROOT, '../dear-moment-web-worker/worker.js');
if (!existsSync(WORKER)) {
  console.log('· dearmoment-web 워커가 없어 동적 og:url 검사는 건너뜁니다');
} else {
  const giftHtml = readFileSync(resolve(ROOT, 'gift.html'), 'utf8');
  const env = { ASSETS: { fetch: async () => new Response(giftHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }) } };
  /* 워커 폴더에는 package.json(type:module) 이 없어 .js 를 그대로 import 할 수 없다 — 임시 .mjs 로 복사해 부른다 */
  const tmp = mkdtempSync(join(tmpdir(), 'dm-og-'));
  const tmpWorker = join(tmp, 'worker.mjs');
  writeFileSync(tmpWorker, readFileSync(WORKER));
  const worker = (await import(pathToFileURL(tmpWorker).href)).default;
  rmSync(tmp, { recursive: true, force: true });
  const req = new Request('https://dearmoment-web.dearmoment.workers.dev/gift.html?id=ab23cd45&utm_source=kakao', { method: 'GET' });
  const res = await worker.fetch(req, env);
  const body = await res.text();
  const got = getMeta(body, 'og:url');
  const want = 'https://dearmoment-web.dearmoment.workers.dev/gift.html?id=ab23cd45';
  if (got !== want) fail('worker.js', `선물 링크 og:url 이 기대와 다름 (${got || '없음'})`);
  if ((body.match(/property="og:url"/g) || []).length > 1) fail('worker.js', 'og:url 이 두 번 들어감');
  if (!/no-cache/.test(res.headers.get('Cache-Control') || '')) fail('worker.js', '선물 화면이 no-cache 로 나가지 않음');

  const plain = await (await worker.fetch(new Request('https://dearmoment-web.dearmoment.workers.dev/gift.html'), env)).text();
  if (/property="og:url"/.test(plain)) fail('worker.js', 'id 없는 gift.html 에 og:url 을 넣음');
}

if (fails.length) {
  console.log(`공유 카드 검사 실패 — ${fails.length}건`);
  for (const f of fails) console.log(' ✗', f);
  process.exit(1);
}
console.log('공유 카드 검사 통과 — 3쪽 메타 태그·전용 이미지 1200×630·선물 링크 동적 og:url');
