## MOTION SPEC — 디어모먼트 (2026-12-02)

이 문서는 디어모먼트 프론트엔드의 모션 계약서다. 새 모션은 여기 적힌 토큰과 두 가지 이징(ease-out, 스프링) 안에서 만든다.
근거: `motion-vocabulary`(이징·전환 이름), `motion-spec-handoff`(스펙 카드 형식), `retention-onboarding`(첫 화면·재방문).

공통 규칙

- 움직이는 것은 `transform`·`opacity`만. (`width` 예외: `.wizsteps__pill` — 절대배치라 형제 레이아웃에 영향이 없다.)
- 시간 토큰: `--dur-1` 120ms · `--dur-2` 180ms · `--dur-3` 240ms · `--dur-4` 320ms · `--dur-5` 520ms.
- 이징 토큰: `--ease-out` `cubic-bezier(0,0,.2,1)` · `--ease-expo` `cubic-bezier(.16,1,.3,1)` · `--ease-spring` `cubic-bezier(.22,1.4,.36,1)` · `--ease-overshoot` `cubic-bezier(.34,1.56,.64,1)`.
- 기존 `--ease`(cubic-bezier(.22,.8,.28,1))는 유지한다. 이 페이지 톤이 이미 이 곡선으로 잡혀 있다.
- `prefers-reduced-motion: reduce`에서 모든 시간 토큰은 0.01ms로 떨어진다.

---

### 1. 토큰 — base.css

- 대상: `assets/css/base.css` `:root` (기존 `--ease`, `--ease-soft` 아래)
- 추가: `--dur-1..5`, `--ease-out`, `--ease-expo`, `--ease-spring`, `--ease-overshoot`
- 추가: `@media (prefers-reduced-motion: reduce){ :root{ --dur-*: .01ms } }`
- 수용 기준
  - [ ] 기존 화면의 전환 속도가 눈에 띄게 달라지지 않는다(토큰은 추가만 한다)
  - [ ] `--ease`·`--ease-soft`는 그대로 남아 있다

### 2. 단계 표시 — 슬라이딩 인디케이터 (create.html)

- 대상: `create.html` `.wizsteps`(ol) / `assets/js/create.js` `go()`
- 트리거: 단계 이동(다음/이전)
- 상태: 인디케이터가 이전 단계 칩에서 새 단계 칩으로 이동. 폭도 같은 시간에 보간
- 움직이는 것: `transform: translateX`, `width`
- 고정인 것: 칩의 글자 위치·순서, 헤더 높이
- 시간: 240ms (`--dur-3`)
- 이징: `--ease-out`
- 감소 모션: 즉시 전환
- 구현: `.wizsteps`를 `position: relative`로, JS가 `<i class="wizsteps__pill" aria-hidden="true">`를 첫 자식으로 넣고 활성 칩의 `offsetLeft/offsetWidth`를 읽어 위치·폭을 맞춘다. 활성 칩(`.is-on`)은 배경을 비우고 글자색만 바꾼다(인디케이터가 배경 역할).
- 수용 기준
  - [ ] 3단계 → 4단계가 없고 1→2→3에서 인디케이터가 240ms에 도착한다
  - [ ] 이동 중 칩 글자가 흔들리지 않는다
  - [ ] 창 폭을 바꿔도(모바일 390px, 데스크톱 1440px) 인디케이터가 활성 칩과 정확히 겹친다
  - [ ] reduced-motion에서 애니메이션 없이 즉시 이동한다

### 3. 진행 바 — scaleX (create.html)

- 대상: `assets/css/create.css` `.wizbar__bar i`, `assets/js/create.js` `go()`
- 트리거: 단계 이동
- 움직이는 것: `transform: scaleX(0.33|0.66|1)` (`transform-origin: left`)
- 시간: 240ms `--ease-out`
- 수용 기준
  - [ ] `width` 속성이 애니메이션되지 않는다(스타일 규칙에서 transition 대상이 transform)
  - [ ] 바 끝이 인디케이터 이동과 같은 리듬으로 채워진다

### 4. 칩 선택 — 스프링 팝 (create.html)

- 대상: `assets/css/base.css` `.chip`, `assets/css/oil.css` `.chip`, 선택 UI 공통
- 트리거: 클릭/터치 선택
- 상태: 선택 시 1 → 1.04 → 1 (260ms, `--ease-overshoot`). 누르는 동안 0.96 (`--dur-2`, `--ease-spring`)
- 고정인 것: 칩 크기·줄바꿈(레이아웃을 밀지 않는다)
- 감소 모션: 애니메이션 없음
- 수용 기준
  - [ ] 관계·말투 칩을 눌렀을 때 1.04까지 커졌다 제자리로 온다
  - [ ] 칩 줄이 재배치되지 않는다
  - [ ] 44px 터치 영역이 유지된다

### 5. 링크 복사 — 복사 버튼 (create.html 선물 링크 시트)

- 대상: `assets/js/create.js` `openShare()`의 `#copyLink`, `#copyKey`
- 트리거: 클릭 성공
- 상태: "링크 복사" → 체크 아이콘 + "복사했어요" (1.6초) → 원래대로
- 시간: 180ms 등장, 1,600ms 유지, 180ms 복귀
- 이징: `--ease-out`
- 고정인 것: 버튼 폭(글자 교체로 시트가 흔들리지 않게 `min-width` 고정)
- 수용 기준
  - [ ] 복사 후 버튼이 체크로 바뀌고 1.6초 뒤 돌아온다
  - [ ] 실패 시에는 토스트만 뜨고 버튼 상태가 바뀌지 않는다
  - [ ] reduced-motion에서도 상태 전환은 즉시 보인다(정보이므로)

### 6. 장식 착지 — 스쿼시 앤 스트레치 (gift.html)

- 대상: `assets/css/tree.css` `.orn-wrap.is-new .orn`, `@keyframes ornNew`
- 트리거: 장식을 달아 트리에 붙는 순간
- 상태: 0.1 → 1.18/0.88(납작) → 0.96/1.04 → 1
- 시간: 620ms
- 이징: `--ease-spring` (키프레임 안에서 단계별)
- 감소 모션: `prefers-reduced-motion`에서 애니메이션 없음(장식은 바로 보인다)
- 수용 기준
  - [ ] 장식이 튀어나오며 한 번 납작해졌다 자리 잡는다
  - [ ] 1.15s에서 620ms로 짧아져 다음 장식을 빨리 달 수 있다
  - [ ] reduced-motion에서 애니메이션 없이 나타난다

### 7. 첫 화면 문구 (index.html) — retention

- 대상: `index.html` `.hero__fine`
- 현재: "카드도 포장도 필요 없어요. 링크 하나면 돼요."
- 변경: 무료로 먼저 만들 수 있다는 사실과 유료 전환 조건을 한 줄로. (첫 행동의 부담을 없앤다)
- 수용 기준
  - [ ] 무료 체험의 실제 조건(사진 2장·워터마크)과 모순되지 않는다
  - [ ] 두 CTA(무료 시작 / 1,900원 선물)의 의미가 흐려지지 않는다

### 8. 빈 상태 — 첫 장식 (gift.html)

- 대상: `assets/js/gift.js`의 `#treeCap`, `#ornDesc`
- 트리거: 장식 0개로 받는 사람 화면이 열릴 때
- 현재: "장식 0개 · 0명이 함께", "0개의 장식이 걸려 있어요."
- 변경: "아직 비어 있는 트리예요", "아직 장식이 없어요. 첫 장식을 달면 트리가 자라기 시작해요."
- 이유: 빈 상태는 상태 보고가 아니라 **다음 행동 안내**여야 한다(retention-onboarding 2·4).
- 수용 기준
  - [ ] 장식이 1개 이상이면 기존 문구 그대로
  - [ ] 0개일 때만 안내 문구가 나오고, 아래 "오너먼트 달기" 버튼과 이어진다

### 9. 복사 완료 색 (create.html 시트)

- 대상: `#copyLink.is-copied`
- 색: `--pine` (완료 상태는 이 사이트에서 초록으로 통일되어 있다 — 단계 완료 칩, 진행 바)
- 이유: 검정은 "누를 것", 초록은 "끝났음"으로 읽히게 한다.

---

## 2026-12-02 — P0·P1 적용분 (이번 릴리스)

| # | 이름 | 트리거 | 시간·이징 | 파일 |
|---|---|---|---|---|
| 1 | Hold to confirm (봉인 900ms / 개봉 1,200ms) | `#makeLink` · `#openGift` pointer/key hold | rAF 진행, `--ease-out` 취소 180ms, 햅틱 10/20ms | `js/hold.js`, `js/create.js`, `js/gift.js` |
| 2 | Letter limit ring (600자 / 한마디 40자) | 입력 | `--dur-2` dashoffset, 90% `--gold`, 100% `--red` | `js/ring.js` |
| 3 | Loading → success | 발행 | 스피너 → `--pine` 체크 320ms `--ease-overshoot` → 시트 | `js/hold.js`, `js/create.js` |
| 4 | 개봉일 .ics | 링크 시트 · 봉인 카드 | 즉시 다운로드(애니메이션 없음) | `js/ics.js` |
| 5 | 빈 트리 점선 자리 | 장식 0개 | `hintPulse` 3.6s, 점선 5/6 | `js/tree.js`, `css/motion-ux.css` |
| 6 | Pull cord 조명 | 트리 상단 줄 | 220ms `--ease-spring`, 딸깍 사운드 | `js/lights.js` |
| 7 | Page flip | 편지 2페이지 이상 | 520ms `--ease-out`, `rotateY(±96deg)` | `js/letterbook.js` |
| 8 | Photo lightbox | 사진 장식 클릭 | 320ms 페이드·스케일 | `js/lightbox.js` |
| 9 | Snowflake burst | 개봉 1회 | 1.9s, 34개, `prefers-reduced-motion` 생략 | `js/snow.js` |
| 10 | 오늘의 장식 | 매일 자정 | 날짜 해시 1개 해금, 30초 카운트다운 | `js/daily.js` |

공통: `prefers-reduced-motion: reduce`에서 모든 새 전환·애니메이션은 즉시/생략. 새 UI 색은 `theme-milky.css`의 `--paper`, `--wax`, `--ink-*`만 쓴다.
