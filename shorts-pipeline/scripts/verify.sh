#!/usr/bin/env bash
# 결과물 규격 검수: 해상도·fps·코덱·길이·음량·안전 영역 확인용 프레임 추출
# 사용: bash scripts/verify.sh <output.mp4> [기대초]
set -euo pipefail
IN="${1:?usage: bash scripts/verify.sh <output.mp4> [기대초]}"
WANT="${2:-}"

echo "== stream =="
ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt,r_frame_rate,nb_frames \
  -of default=nw=1 "$IN"
ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels -of default=nw=1 "$IN"

DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
echo "duration=$DUR"
if [ -n "$WANT" ]; then
  python3 -c "d=float('$DUR'); w=float('$WANT'); print(('OK' if abs(d-w)<=0.3 else 'CHECK'), f'{d:.2f}s vs {w}s')"
fi

echo "== loudness =="
ffmpeg -hide_banner -i "$IN" -af "ebur128=peak=true" -f null - 2>&1 | tail -8 | grep -E "I:|Peak:" || true

OUTDIR="$(dirname "$IN")/frames"
mkdir -p "$OUTDIR"
ffmpeg -hide_banner -loglevel error -y -ss 0.5 -i "$IN" -frames:v 1 "$OUTDIR/first.png"
ffmpeg -hide_banner -loglevel error -y -sseof -0.4 -i "$IN" -frames:v 1 "$OUTDIR/last.png"
echo "frames: $OUTDIR/first.png  $OUTDIR/last.png"
