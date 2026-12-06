#!/usr/bin/env bash
# 테스트용 가짜 '폰 화면 녹화' 클립을 만든다.
# fixtures/screens/*.png (우리 사이트 스크린샷)를 1080×1920으로 늘려 천천히 스크롤한다.
# 실제 EP01을 만들 때는 이 파일들을 사용자가 찍은 클립으로 덮어쓴다.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p episodes/ep01/clips
declare -A PLAN=(
  [01-create]=4.6
  [02-seal]=3.2
  [03-tree]=3.2
  [04-open]=3.4
  [05-kakao]=5.4
)

for name in "${!PLAN[@]}"; do
  dur="${PLAN[$name]}"
  src="fixtures/screens/${name}.webp"
  out="episodes/ep01/clips/${name}.mp4"
  [ -f "$src" ] || { echo "missing $src"; exit 1; }
  ffmpeg -hide_banner -loglevel error -y -loop 1 -i "$src" -t "$dur" \
    -vf "scale=1080:-2,crop=1080:1920:0:'min((ih-1920)*t/${dur},ih-1920)',fps=30,setsar=1,format=yuv420p" \
    -c:v libx264 -crf 20 -preset veryfast -an "$out"
  printf '%s  %ss\n' "$out" "$dur"
done

cat > episodes/ep01/clips/FIXTURE.txt <<'TXT'
이 폴더의 mp4는 테스트용 가짜 녹화다.
fixtures/screens/ 의 우리 사이트 스크린샷을 9:16으로 늘려 스크롤한 것이며,
실제 편집 전에 사용자가 폰으로 찍은 클립으로 덮어쓴다.
TXT
echo "done"
