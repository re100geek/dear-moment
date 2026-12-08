# 디어모먼트 · DearMoment

**한 사람을 위한, 한 그루의 크리스마스.**

사진 두 장과 세 줄의 기억으로 만드는 초개인화 디지털 선물.
링크를 받은 사람은 트리에 장식을 달고, **12월 25일 0시**에 편지가 열립니다.

- 라이브: **https://dearmoment-web.dearmoment.workers.dev/** (예전 배포본: re100geek.github.io/dear-moment)
- 핸들: `@dearmoment_kr`
- 스택: HTML / CSS / Vanilla JS (빌드 없음) · Cloudflare Workers Static Assets · Cloudflare Workers + D1
- 디자인: **오일파스텔 + 스위스 그리드** (접힌 종이 #F7F6F2 · 크레용 레터링 · 파스텔 전나무 · 검정 산세리프 정보 위계)

---

## 무엇을 하는 서비스인가

1. **3분 만들기** — 받는 사람 → 기억 3줄(날짜 + 장면) → 편지.
2. **버튼 한 번, 기억으로 편지** — 받는 사람·관계·말투·기억 세 줄만 적고 "기억으로 편지 쓰기"를 누르면 편지가 완성됩니다. API 키 같은 설정은 없습니다.
3. **트리가 자란다** — 오너먼트를 받을 때마다 장식이 하나씩 늘어납니다.
4. **12월 25일 봉인 해제** — 그전까지는 누가 어떤 장식을 달았는지만 보입니다.
5. **친구도 참여** — 받은 사람·친구가 자기 추억 오너먼트를 달아 트리를 키웁니다.

## 빠른 체험

| 링크 | 설명 |
|---|---|
| `/` | 랜딩 + 요금제 |
| `/create.html?plan=free` | 3분 위저드 (예시 채우기 버튼 있음) |
| `/gift.html` | 예시 트리 (봉인 상태) |
| `/gift.html?open=1225` | 예시 트리 (25일 개봉 상태) |
| `/admin.html` | 무료→유료 3단 퍼널 · 서버 누적 · 이 브라우저 기록 (noindex) |
| `/?season=graduation` | 2027 졸업·새해 복주머니 테마 미리보기 |

## 요금제 (12월 특가)

| 요금제 | 정가 | 12월 |
|---|---|---|
| 무료 체험 | 0원 | 0원 · 사진 2장 · 워터마크 |
| 단건 프리미엄 | 2,900원 | **1,900원** |
| 기프티콘 결합 | 2,900원 + α | **1,900원 + α** |
| 시즌·단체 트리 | 5,900원 | **4,900원** |

- **쌍방 1,000원 할인권**: 링크를 공유하면 보낸 사람에게, 받은 사람이 "나도 선물 만들기"를 누르면 받은 사람에게도. 중복 시 최저 900원.
- **3+1 스탬프**: 유료 선물 3번이면 다음 1번은 0원.
- 지금은 MVP 데모라 실제 결제는 일어나지 않습니다.

## 로컬에서 실행

빌드 과정이 없습니다. 정적 서버만 있으면 됩니다.

```bash
python3 -m http.server 8000
# http://localhost:8000
```

ES 모듈을 쓰기 때문에 `file://`로 직접 열면 동작하지 않습니다.

|잠금 봉투 회귀 검사 (node 18 이상)

```bash
node tools/envelope-check.mjs      # 또는 npm run check:envelope
```

`#gift=E...` 봉투가 한 글자만 손상돼도 "틀린 열쇠"로 보이던 문제(2026-12-01)의 재발을 막습니다.
체크섬이 붙기 전·후 링크 호환, 장식 추가 후 재암호화, 질문형 잠금까지 9개 항목을 검사합니다.

### 편지 엔진 검사 (node 18 이상)

```bash
node tools/letter-check.mjs        # 또는 npm run check:letter
```

관계 5 × 말투 3 × 분량 3 조합을 2,730통 써 봅니다. 손님에게 실제로 나가는 본문은 서버
(`dear-moment-worker/worker.js`)가 쓰기 때문에 **프론트와 서버 두 엔진을 함께** 검사합니다.
일기체 종결·비슷한 문장 반복·선생님 편지의 감정 되풀이·서명줄 유실을 잡습니다.
엔진을 고친 뒤에는 `python3 ../dear-moment-worker/sync-engine.py` 로 서버 쪽을 맞추고 다시 돌립니다.

### 공유 카드(OG) 검사

```bash
node tools/og-check.mjs            # 또는 npm run check:og
```

index·create·gift 의 og/twitter 메타 태그, 페이지별 전용 이미지(1200×630), 그리고 선물 링크에
`dearmoment-web` 워커가 그 선물 주소를 og:url 로 넣는지까지 확인합니다.
OG 이미지를 다시 그릴 때는 `tools/og-card.html?v=home|create|gift` 를 1200×630 으로 캡처합니다.

### 퍼널 이벤트 검사

```bash
node tools/analytics-check.mjs     # 또는 npm run check:analytics
```

`analytics.js` 를 화면 없이 그대로 불러와, 화면이 부르는 이벤트가 화이트리스트에서 버려지지 않는지,
`meta` 가 숫자·짧은 이름표만 1024바이트 이내로 가는지(편지 본문·이름·연락처 제외),
퍼널 단계(`steps[2]`·`steps[4]`)와 K-팩터 공식이 그대로인지를 27개 항목으로 확인합니다.


## 폴더 구조

```
index.html            랜딩
create.html           만들기 (3단계)
gift.html             받는 사람 화면
assets/css/*.css      base / tree / home / create / gift / plans / extras / oil(오일파스텔 레이어)
assets/js/
  api.js              Cloudflare Workers + D1 클라이언트 (선물·열쇠·장식·AI 편지·이벤트·문의)
  core.js             인코딩·압축·날짜·시트·이미지 리사이즈
  tree.js             SVG 크리스마스트리 생성기 + 오너먼트 8종
  letter.js           편지 빌더 · 금지어 필터 · 추억 퀴즈
  ai.js               편지 생성 추상화 (POST /api/letter → 로컬 엔진 폴백)
  audio.js            뮤직박스 BGM (공개 도메인 멜로디, WebAudio)
  promos.js           가격 · 할인권 · 스탬프
  plans.js            요금제/결제 시트
  analytics.js        퍼널 카운터 + 성장 대시보드
  season.js           시즌 분기 + 복주머니 아트
  support.js          문의 접수
PRD.md                제품 정의서
```

## 둘만 보는 잠금

선물 링크의 편지·사진은 **AES-GCM-256**(PBKDF2-SHA256 310,000회)으로 브라우저에서 암호화됩니다.
4자리 숫자 또는 둘만 아는 질문으로 잠그고, 받는 사람이 12월 25일에 열쇠를 넣어야 열립니다.

- **짧은 링크(`gift.html?id=8자리`)** — 암호문은 서버(Cloudflare Workers + D1)에, 열쇠는 브라우저에만 있습니다. 열쇠 검증도 서버가 해서 오답 5회 → 30초, 그 뒤 5회마다 대기 시간이 두 배로 늘어납니다(최대 1시간). 잠금 상태는 D1에 남아 창을 바꿔도 유지됩니다.
- **해시 링크(`gift.html#gift=E...`)** — 서버 없이 링크 안에서만 복호화하는 기존 방식. 그대로 동작합니다(하위호환). 서버가 죽으면 새 선물도 이 방식으로 자동 폴백합니다.
  봉투 끝에는 `.<8자>` 전송 체크섬이 붙습니다. 주소가 옮겨지며 한 글자가 바뀌면 복호화 전에 '링크가 일부 손상됐어요'로 잡아, 정답 PIN을 넣은 사람이 '열쇠가 맞지 않아요'를 보는 일이 없습니다. 체크섬 없는 예전 링크도 그대로 열립니다.

> 4자리 PIN은 경우의 수가 10,000개라 오프라인 공격에는 약합니다. 서버는 오프라인 대입 자체를 잠그지만, 민감한 내용은 **질문 모드**를 권장합니다.

## 데이터는 어디에 있나

- **편지 본문·사진은 서버가 읽을 수 없습니다.** 보내는 사람의 브라우저에서 암호화된 뒤 `POST /api/gifts` 로 올라가고, D1에는 암호문과 PBKDF2 해시만 남습니다.
- 공개 조회(`GET /api/gifts/:id`)는 트리 겉모습·장식만 돌려줍니다. 암호문·해시·솔트는 포함되지 않습니다.
- 열쇠를 맞혔을 때만 `POST /api/gifts/:id/unlock` 이 암호문을 돌려주고, 복호화는 다시 브라우저에서 일어납니다.
- 장식은 `POST /api/gifts/:id/ornaments` 로 서버에 쌓여서, 같은 링크를 연 사람 모두가 같은 트리를 봅니다(45초 폴링 · `clientId` 중복 방지).
- 편지 생성은 `POST /api/letter` (Workers AI → OpenRouter → 서버 로컬 엔진). 실패하면 브라우저 엔진으로 즉시 대체합니다. 사용자가 입력하는 API 키는 없습니다.
- 퍼널 이벤트는 `POST /api/events` 로도 남고, `/admin.html` 이 `/api/stats` 를 함께 읽습니다. 브라우저 `localStorage` 에는 클릭 횟수만 기록합니다. 단계가 아닌 보조 이벤트(`unlock_ok`·`ornament_add`·`letter_length`·`upgrade_click`)는 횟수만 쌓고 단계 비율·K-팩터에는 넣지 않습니다(`SECONDARY_EVENTS`). 서버로 가는 `meta` 는 숫자·짧은 이름표만 1024바이트 이내로 보냅니다.

API 규격은 `/workspace/dear-moment-worker/INTEGRATION.md` 를 참고하세요.

## 열어둔 것

- 결제는 데모입니다.
- 서버 저장소는 Cloudflare Workers Free + D1 Free 하나뿐입니다. 생성은 IP당 시간당 20회, 열쇠 시도는 분당 20회로 제한됩니다.
- 받는 사람은 다시 방문할 때 열쇠를 한 번 더 넣어야 합니다(열쇠는 저장하지 않습니다). 보낸 사람에게는 자기 세션에서만 미리보기가 열립니다.

자세한 배경과 결정은 [`PRD.md`](./PRD.md)를 참고하세요.

---

© 2026 디어모먼트 DearMoment · `@dearmoment_kr`
