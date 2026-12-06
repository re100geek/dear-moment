# 디어모먼트 숏폼 파이프라인

폰으로 찍은 9:16 클립을 **540×960 프리뷰 → 1080×1920 최종본**으로 조립한다.
편집은 "예쁘게" 대신 **부품 번호**(`TY-02`, `TR-02` …)로 지시한다. 부품표는 [`STYLE-PARTS-LIBRARY.md`](STYLE-PARTS-LIBRARY.md), 색·글자 계약서는 [`VISUAL-IDENTITY.md`](VISUAL-IDENTITY.md)에 있다.

- 1편 도면: [`REQUIREMENTS-EP01.md`](REQUIREMENTS-EP01.md) (29.8초 · 카톡 리액션 감정형)
- 만드는 방식(클로드 코드 스킬): `re100geek/claude-code-kit` → `shorts-style-pipeline`

## 폴더

```
shorts-pipeline/
  STYLE-PARTS-LIBRARY.md      부품 36개 · 12카테고리 · 레퍼런스 5개
  VISUAL-IDENTITY.md          색·타이포·자막·금지 목록, 세트 3종
  REQUIREMENTS-EP01.md        1편 타임라인·자막·촬영 목록
  episodes/ep01/
    episode.json              조립 도면(타임라인·자막·BGM)
    clips/                    사용자가 찍은 클립 (git 제외)
  assets/
    broll/br-01-crayon-envelope.webp, br-02-crayon-tree.webp
    bgm/dm-letter-bgm-01.mp3  (61.7초)
    manifest.md               파일·출처·길이
  fixtures/screens/           테스트용 우리 사이트 스크린샷
  scripts/
    build.py                  조립기
    make-fixture.sh           테스트용 가짜 녹화 클립 생성
    verify.sh                 결과 규격 검수
  out/                        결과물 (git 제외)
```

## 빠른 시작 (클립 없이 동작 확인)

```bash
python3 -m pip install --user pillow fonttools brotli   # 처음 한 번
bash scripts/make-fixture.sh
python3 scripts/build.py episodes/ep01/episode.json --check
python3 scripts/build.py episodes/ep01/episode.json --size preview
bash scripts/verify.sh out/ep01-preview-540x960.mp4 29.8
```

`make-fixture.sh`는 `fixtures/screens/`의 우리 사이트 스크린샷을 9:16으로 늘려 스크롤한 **가짜 녹화**를 만든다. 실제 편집 전에 아래 파일로 덮어쓴다.

## 실제 클립 넣기

`REQUIREMENTS-EP01.md` 1절의 목록대로 폰에서 녹화해 `episodes/ep01/clips/`에 같은 이름으로 넣는다.

| 파일 | 길이 | 화면 |
| --- | --- | --- |
| `01-create.mp4` | 5초 이상 | 만들기 3단계 |
| `02-seal.mp4` | 4초 이상 | 봉인 봉투 → 공유 |
| `03-tree.mp4` | 4초 이상 | 선물 페이지 트리 |
| `04-open.mp4` | 5초 이상 | 개봉 컷신 → 편지 |
| `05-kakao.mp4` | 6초 이상 | 받은 사람 반응 (이름·사진 가림) |

녹화 규칙: 1080×1920 세로, 알림 끔, 상태바·홈바 크롭, 손가락 천천히, 개인정보 가림. 소리는 쓰지 않는다(BGM만).

## 명령

| 명령 | 하는 일 |
| --- | --- |
| `python3 scripts/build.py <episode.json> --check` | 파일·길이·자막 검사만 |
| `--size preview` | 540×960 · crf 18 · 20~40초에 완성 |
| `--size final` | 1080×1920 · 30~60초 |
| `--keep-work` | 중간 파일(`out/work-…`) 보존, 자막·카드 확인용 |
| `bash scripts/verify.sh <mp4> [기대초]` | 해상도·fps·코덱·음량·첫/끝 프레임 |

결과: `out/ep01-preview-540x960.mp4`, `out/ep01-final-1080x1920.mp4`.

## episode.json 구조

| 키 | 뜻 |
| --- | --- |
| `fps`, `target` | 30fps, 목표 길이(초). 합계가 ±0.3초를 넘으면 검사에서 막는다 |
| `segments[]` | 순서대로 붙는 조각. `card`(훅·B-roll·아웃트로) 또는 `clip`(녹화) |
| `segments[].dur` | 조각 길이. `clip`은 `out - in`으로 자동 계산 |
| `segments[].focus_x/y` | 크롭 기준점(0~1). 얼굴·손 위치를 잡을 때 |
| `segments[].title/sub/image/underline` | 카드에 구울 글자·그림 |
| `transitions[]` | 조각 사이 전환. `{type: fade\|fadewhite\|slideup, dur}` — 반씩 양쪽에 더해 전체 길이를 유지한다 |
| `captions[]` | `start/end/text/em`. `em`은 강조 단어(레드·1.15배) |
| `bgm` | 파일, `delay`, `fade_in`, `fade_out`, `gain_db`. 최종 `loudnorm I=-14` |

자막은 화면 녹화 클립에만 아래 34% 흰 종이 띠를 깔고 그 위에 굽는다. 카드에는 띠를 두르지 않는다.

## 편집 규칙

1. 수정은 **한 번에 3개까지**, 부품 번호로 말한다: "TY-02가 12자에서 넘침", "TR-02가 16.2초에 안 보임".
2. 프리뷰(540)에서 먼저 보고, 승인 뒤 final.
3. 같은 부품을 3번 고쳐도 안 되면 부품표의 수치가 틀린 것이다. 표를 먼저 고친다.
4. 새 효과는 부품표에 카드로 추가하고 나서 쓴다. 코드에만 넣지 않는다.

## 다음 편

`episodes/ep02/episode.json`을 복사해 `segments`·`captions`만 바꾼다. 부품 세트는 `STYLE-PARTS-LIBRARY.md` 13절에서 고른다(감정형-A / 튜토리얼형-B / 시즌형-C).

## 요구 사항

- ffmpeg 6 이상( `xfade`의 `fadewhite`·`slideup` 사용)
- Python 3.10+, Pillow, fontTools, brotli (교보손글씨 woff2 → TTF 변환)
- 폰트 원본: `../assets/fonts/KyoboHandwriting2021sjy.woff2`. 변환본은 `out/fonts/`에만 생기고 저장소에 넣지 않는다.
