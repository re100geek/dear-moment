#!/usr/bin/env python3
"""디어모먼트 숏폼 조립기.

episode.json 하나로 540×960 프리뷰와 1080×1920 최종본을 만든다.
- 카드(훅·호흡·아웃트로)는 KyoboHandwriting으로 PIL에서 그린다.
- 클립은 크롭·스케일·프레임 고정을 거쳐 카드와 xfade로 잇는다.
- 전환 길이를 반씩 양쪽에 더해(마지막 프레임 유지) 전체 길이가 타임라인과 정확히 맞는다.
- 자막은 ASS로 굽고, 종이 그레인과 색 보정을 마지막에 건다.

사용:
  python3 scripts/build.py episodes/ep01/episode.json --size preview
  python3 scripts/build.py episodes/ep01/episode.json --size final
  python3 scripts/build.py episodes/ep01/episode.json --check
"""
from __future__ import annotations

import argparse
import json
import math
import random
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]          # shorts-pipeline/
FONT_SRC = ROOT.parent / "assets" / "fonts" / "KyoboHandwriting2021sjy.woff2"
FONT_FAMILY = "KyoboHandwriting2021"
SIZES = {"preview": (540, 960), "final": (1080, 1920)}
PAPER = (255, 255, 255)
INK = (22, 21, 15)
INK2 = (58, 55, 47)
INK3 = (95, 90, 81)
RED = (216, 52, 31)


# ---------------------------------------------------------------- util
def run(cmd: list[str], cwd: Path | None = None) -> None:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None,
                          capture_output=True, text=True)
    if proc.returncode != 0:
        sys.stderr.write(" ".join(cmd) + "\n" + proc.stderr[-3000:] + "\n")
        raise SystemExit(f"명령 실패: {cmd[0]}")


def ffprobe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", str(path)], capture_output=True, text=True).stdout.strip()
    return float(out or 0)


def ensure_font() -> tuple[str, Path | None]:
    """woff2를 TTF로 변환해 out/fonts에 둔다. 실패하면 시스템 폰트로 대체."""
    font_dir = ROOT / "out" / "fonts"
    font_dir.mkdir(parents=True, exist_ok=True)
    ttf = font_dir / f"{FONT_FAMILY}.ttf"
    if ttf.exists():
        return FONT_FAMILY, ttf
    if FONT_SRC.exists():
        try:
            from fontTools.ttLib import TTFont  # noqa: WPS433
            font = TTFont(str(FONT_SRC))
            font.flavor = None
            # ASS/libass가 이름으로 찾으므로 내부 패밀리명을 고정한다
            for rec in font["name"].names:
                if rec.nameID in (1, 4, 6, 16):
                    rec.string = FONT_FAMILY
            font.save(str(ttf))
            return FONT_FAMILY, ttf
        except Exception as exc:  # noqa: BLE001
            print(f"[warn] 폰트 변환 실패({exc}). 시스템 폰트로 대체한다.", file=sys.stderr)
    else:
        print(f"[warn] 폰트 원본이 없다: {FONT_SRC}", file=sys.stderr)
    fallback = shutil.which("fc-list")
    if fallback:
        out = subprocess.run(["fc-list", ":lang=ko", "file"], capture_output=True,
                             text=True).stdout.splitlines()
        for line in out:
            if line.strip():
                return "NotoSansKR", Path(line.split(":")[0].strip())
    return "Sans", None


def resolve(path: str) -> Path:
    p = Path(path)
    return p if p.is_absolute() else (ROOT / p)


# ---------------------------------------------------------------- cards
def load_font(path: Path | None, size: int):
    from PIL import ImageFont
    if path and path.exists():
        try:
            return ImageFont.truetype(str(path), size)
        except OSError:
            pass
    try:
        return ImageFont.truetype("DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default()


def text_w(draw, text: str, font) -> float:
    box = draw.textbbox((0, 0), text, font=font)
    return box[2] - box[0]


def wrap(draw, text: str, font, max_w: float) -> list[str]:
    lines: list[str] = []
    for raw in text.split("\n"):
        cur = ""
        for word in raw.split(" "):
            trial = f"{cur} {word}".strip()
            if text_w(draw, trial, font) <= max_w or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = word
        lines.append(cur)
    return lines


def draw_spaced(draw, xy, text: str, font, spacing: float, fill) -> float:
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += text_w(draw, ch, font) + spacing
    return x


def crayon_line(draw, x1, y1, x2, y2, color, width, rng, passes=3):
    """삐뚤빼뚤한 크레용 획. 굵기를 바꿔 여러 번 겹치고 끝은 살짝 줄인다."""
    for p in range(passes):
        shrink = width * (0.9 * p)
        sx1, sx2 = x1 + shrink, x2 - shrink
        pts = []
        steps = 26
        for i in range(steps + 1):
            t = i / steps
            x = sx1 + (sx2 - sx1) * t
            y = y1 + (y2 - y1) * t
            wob = math.sin(t * math.pi * (1.5 + p * 1.3)) * width * 0.45
            pts.append((x, y + wob + rng.uniform(-width * 0.25, width * 0.25)))
        alpha = 235 if p == 0 else 120
        draw.line(pts, fill=color + (alpha,), width=max(1, int(width * (1 - 0.3 * p))), joint="curve")


def render_card(spec: dict, W: int, H: int, font_path: Path | None, out_png: Path) -> None:
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (W, H), PAPER)
    draw = ImageDraw.Draw(img, "RGBA")

    # 종이 그레인 (아주 약하게)
    rng = random.Random(7)
    dots = Image.new("L", (W // 3, H // 3), 0)
    dpx = dots.load()
    for _ in range(int(W * H / 900)):
        dpx[rng.randrange(dots.width), rng.randrange(dots.height)] = rng.randint(70, 130)
    dots = dots.resize((W, H)).filter(__import__("PIL.ImageFilter", fromlist=["GaussianBlur"]).GaussianBlur(0.6))
    img = Image.composite(Image.new("RGB", (W, H), (238, 236, 230)), img, dots.point(lambda v: v // 6))
    draw = ImageDraw.Draw(img, "RGBA")

    top = int(H * 0.20)
    if spec.get("image"):
        from PIL import Image as _Image
        art = _Image.open(resolve(spec["image"])).convert("RGBA")
        bbox = art.split()[3].getbbox() if art.mode == "RGBA" else None
        if bbox:
            art = art.crop(bbox)
        else:
            from PIL import ImageChops
            bg = _Image.new("RGB", art.size, (255, 255, 255))
            diff = ImageChops.difference(art.convert("RGB"), bg).convert("L").point(lambda v: 255 if v > 12 else 0)
            box = diff.getbbox()
            if box:
                art = art.crop(box)
        max_w, max_h = int(W * 0.86), int(H * 0.46)
        scale = min(max_w / art.width, max_h / art.height)
        art = art.resize((int(art.width * scale), int(art.height * scale)))
        img.paste(art, ((W - art.width) // 2, int(H * 0.16)), art)
        top = int(H * 0.16) + art.height + int(H * 0.04)

    title = spec.get("title", "")
    if title:
        f_size = int(round(H * spec.get("title_scale", 0.050)))
        font = load_font(font_path, f_size)
        lines = wrap(draw, title, font, W * 0.86)
        lh = int(f_size * 1.18)
        block_h = lh * len(lines)
        y = top if spec.get("image") else max(top, (H - block_h - int(H * 0.10)) // 2)
        for i, line in enumerate(lines):
            x = (W - text_w(draw, line, font)) / 2
            draw.text((x, y + i * lh), line, font=font, fill=INK)
        under_idx = spec.get("underline_line", 0)
        if spec.get("underline", True) and 0 <= under_idx < len(lines):
            line = lines[under_idx]
            lw = text_w(draw, line, font)
            ux1 = (W - lw) / 2 - lw * 0.04
            ux2 = (W + lw) / 2 + lw * 0.04
            uy = y + under_idx * lh + f_size * 1.16
            crayon_line(draw, ux1, uy, ux2, uy, RED, max(4, f_size // 18), rng)
        y += len(lines) * lh + int(H * 0.035)
    else:
        y = top

    sub = spec.get("sub", "")
    if sub:
        f_sub = load_font(font_path, int(round(H * 0.023)))
        for line in wrap(draw, sub, f_sub, W * 0.80):
            x = (W - text_w(draw, line, f_sub)) / 2
            draw.text((x, y), line, font=f_sub, fill=INK2)
            y += int(H * 0.0208 * 1.45)

    if spec.get("wordmark", True):
        f_wm = load_font(font_path, int(round(H * 0.0146)))
        text = "디어모먼트"
        total = sum(text_w(draw, c, f_wm) for c in text) + f_wm.size * 0.28 * (len(text) - 1)
        draw_spaced(draw, ((W - total) / 2, int(H * 0.945)), text, f_wm, f_wm.size * 0.24, INK3)

    img.save(out_png)


# ---------------------------------------------------------------- segments
def card_segment(png: Path, dur: float, W: int, H: int, out_mp4: Path, fps: int) -> None:
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
         "-loop", "1", "-i", str(png), "-t", f"{dur:.3f}",
         "-vf", f"scale={W}:{H},setsar=1,fps={fps},format=yuv420p",
         "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
         "-an", str(out_mp4)])


def clip_segment(src: Path, start: float, end: float, dur: float, W: int, H: int,
                 focus_x: float, focus_y: float, zoom: float,
                 out_mp4: Path, fps: int, keep_audio: bool, band: Path | None) -> None:
    length = max(0.2, end - start)
    pad = max(0.0, dur - length)
    vf = [f"fps={fps}"]
    vf.append(f"scale={W}:{H}:force_original_aspect_ratio=increase")
    vf.append(f"crop={W}:{H}:x='(iw-{W})*{focus_x:.4f}':y='(ih-{H})*{focus_y:.4f}'")
    if zoom and zoom > 1.0:
        vf.append(f"scale=iw*{zoom}:ih*{zoom},crop={W}:{H}")
    vf.append("setsar=1")
    if pad > 0.01:
        vf.append(f"tpad=stop_mode=clone:stop_duration={pad:.3f}")
    vf.append("format=yuv420p")
    if band:
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", str(src),
               "-i", str(band),
               "-filter_complex",
               f"[0:v]{','.join(vf)}[v0];[v0][1:v]overlay=0:H-h[v]",
               "-map", "[v]", "-r", str(fps),
               "-c:v", "libx264", "-crf", "18", "-preset", "veryfast"]
    else:
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", str(src),
               "-vf", ",".join(vf), "-r", str(fps),
               "-c:v", "libx264", "-crf", "18", "-preset", "veryfast"]
    cmd += ["-c:a", "aac", "-b:a", "128k"] if keep_audio else ["-an"]
    run(cmd + [str(out_mp4)])


def xfade_chain(parts: list[Path], durs: list[float], durations: list[float],
                kinds: list[str], out_mp4: Path, fps: int) -> None:
    """전환마다 양쪽을 d/2씩 늘려 뒀으므로 출력 길이는 타임라인과 같다."""
    n = len(parts)
    if n == 1:
        shutil.copyfile(parts[0], out_mp4)
        return
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y"]
    for p in parts:
        cmd += ["-i", str(p)]
    filt = []
    prev = "0:v"
    offset = 0.0
    for i in range(1, n):
        d = durations[i - 1]
        offset += durs[i - 1] - d
        kind = kinds[i - 1] or "fade"
        label = f"v{i}"
        filt.append(f"[{prev}][{i}:v]xfade=transition={kind}:duration={d:.3f}:offset={offset:.3f}[{label}]")
        prev = label
    filt.append(f"[{prev}]format=yuv420p[vout]")
    cmd += ["-filter_complex", ";".join(filt), "-map", "[vout]",
            "-r", str(fps), "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
            "-an", str(out_mp4)]
    run(cmd)


# ---------------------------------------------------------------- subtitles
def ass_time(t: float) -> str:
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def build_ass(captions: list[dict], W: int, H: int, out_ass: Path, font_name: str) -> None:
    scale = H / 1920
    base = int(round(70 * scale))
    emph = int(round(78 * scale))
    margin_v = int(round(240 * scale))
    margin_x = int(round(90 * scale))

    def wrap2(text: str, limit: int = 14) -> str:
        if r"\N" in text or "\n" in text:
            return text.replace("\n", r"\N")
        if len(text) <= limit:
            return text
        words = text.split(" ")
        if len(words) > 1:
            best = None
            for i in range(1, len(words)):
                a = " ".join(words[:i])
                b = " ".join(words[i:])
                score = abs(len(a) - len(b))
                if a.endswith(",") or a.endswith("·"):
                    score -= 3          # 쉼표 뒤에서 끊는 쪽을 살짝 선호
                if len(a) <= limit + 4 and len(b) <= limit + 4:
                    if best is None or score < best[0]:
                        best = (score, a, b)
            if best:
                return best[1] + r"\N" + best[2]
        mid = len(text) // 2
        return text[:mid] + r"\N" + text[mid:]

    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: base,{font_name},{base},&H0016150F,&H000000FF,&H00FFFFFF,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,{margin_x},{margin_x},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []
    for cap in captions:
        text = wrap2(cap["text"])
        em = cap.get("em")
        if em and em in text:
            styled = (f"{{\\c&H001F34D8&\\fs{emph}}}"
                      f"{em}{{\\r}}")
            text = text.replace(em, styled, 1)
        events.append(
            f"Dialogue: 0,{ass_time(cap['start'])},{ass_time(cap['end'])},base,,0,0,0,,"
            f"{{\\fad(180,120)}}{text}")
    out_ass.write_text(head + "\n".join(events) + "\n", encoding="utf-8")


def make_band(W: int, H: int, out_png: Path) -> None:
    """자막 아래에 까는 종이 띠. 위쪽은 투명, 아래로 갈수록 흰색."""
    from PIL import Image
    band_h = int(H * 0.30)
    img = Image.new("RGBA", (W, band_h), (255, 255, 255, 0))
    px = img.load()
    ramp = max(1, int(H * 0.060))
    for y in range(band_h):
        if y < ramp:
            a = int(250 * (y / ramp) ** 1.2)
        else:
            a = 250
        for x in range(W):
            px[x, y] = (255, 255, 255, a)
    img.save(out_png)


# ---------------------------------------------------------------- check
def check_episode(ep: dict) -> list[str]:
    problems: list[str] = []
    total = 0.0
    for seg in ep["segments"]:
        total += seg["dur"]
        if seg["type"] == "clip":
            clip = resolve(seg["file"])
            if not clip.exists():
                problems.append(f"클립 없음: {seg['file']}")
            else:
                have = ffprobe_duration(clip)
                if have + 0.05 < float(seg["out"]):
                    problems.append(f"클립이 짧다: {seg['file']} {have:.2f}s < out {seg['out']}s")
        if seg["type"] == "card" and seg.get("image") and not resolve(seg["image"]).exists():
            problems.append(f"카드 이미지 없음: {seg['image']}")
    target = ep.get("target")
    if target and abs(total - target) > 0.3:
        problems.append(f"길이 합 {total:.2f}s ≠ 목표 {target}s")
    for cap in ep.get("captions", []):
        if len(cap["text"]) > 40:
            problems.append(f"자막 40자 초과: {cap['text']}")
        if cap["end"] <= cap["start"]:
            problems.append(f"자막 구간 오류: {cap['text']}")
    tr = ep.get("transitions", [])
    if tr and len(tr) != len(ep["segments"]) - 1:
        problems.append("transitions 길이는 segments-1 이어야 한다")
    bgm = ep.get("bgm")
    if bgm and not resolve(bgm["file"]).exists():
        problems.append(f"BGM 없음: {bgm['file']}")
    return problems


# ---------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description="디어모먼트 숏폼 조립기")
    ap.add_argument("episode", help="episode.json 경로")
    ap.add_argument("--size", choices=["preview", "final"], default="preview")
    ap.add_argument("--check", action="store_true", help="검사만 한다")
    ap.add_argument("--keep-work", action="store_true", help="중간 파일을 남긴다")
    args = ap.parse_args()

    ep_path = resolve(args.episode)
    ep = json.loads(ep_path.read_text(encoding="utf-8"))
    for seg in ep["segments"]:
        if seg["type"] == "clip" and "dur" not in seg:
            seg["dur"] = float(seg["out"]) - float(seg.get("in", 0.0))
    problems = check_episode(ep)
    if problems:
        print("검사 실패:")
        for p in problems:
            print(" -", p)
        if args.check:
            raise SystemExit(1)
        raise SystemExit("클립·파일을 채운 뒤 다시 실행해라.")
    if args.check:
        total = sum(s["dur"] for s in ep["segments"])
        print(f"검사 통과 · 길이 {total:.2f}s · 세그먼트 {len(ep['segments'])}개 · 자막 {len(ep.get('captions', []))}개")
        return

    W, H = SIZES[args.size]
    fps = int(ep.get("fps", 30))
    ep_id = ep.get("id", ep_path.stem)
    out_dir = ROOT / "out"
    work = out_dir / f"work-{ep_id}-{args.size}"
    if work.exists():
        shutil.rmtree(work)
    work.mkdir(parents=True)

    font_name, font_path = ensure_font()
    (work / "fonts").mkdir(exist_ok=True)
    if font_path:
        shutil.copyfile(font_path, work / "fonts" / font_path.name)
    print(f"[1/6] 폰트 {font_name}")

    segs = ep["segments"]
    raw_tr = ep.get("transitions") or [{"type": "fade", "dur": 1 / fps}] * (len(segs) - 1)
    transitions = []
    for item in raw_tr:
        if isinstance(item, (int, float)):
            transitions.append((float(item), "fade"))
        else:
            transitions.append((float(item.get("dur", 1 / fps)), item.get("type", "fade")))
    tr_dur = [d for d, _ in transitions]
    tr_kind = [k for _, k in transitions]
    # 양쪽에 전환의 절반을 더해 출력 길이를 맞춘다
    durs = []
    for i, seg in enumerate(segs):
        d = seg["dur"]
        if i > 0:
            d += tr_dur[i - 1] / 2
        if i < len(segs) - 1:
            d += tr_dur[i] / 2
        durs.append(d)

    band = work / "band.png"
    make_band(W, H, band)

    parts: list[Path] = []
    for i, seg in enumerate(segs):
        out_mp4 = work / f"seg{i:02d}.mp4"
        if seg["type"] == "card":
            png = work / f"card{i:02d}.png"
            render_card(seg, W, H, font_path, png)
            card_segment(png, durs[i], W, H, out_mp4, fps)
        else:
            clip_segment(resolve(seg["file"]), seg.get("in", 0.0), seg["out"], durs[i],
                         W, H, seg.get("focus_x", 0.5), seg.get("focus_y", 0.5),
                         seg.get("zoom", 1.0), out_mp4, fps,
                         bool(seg.get("keep_audio")), band)
        parts.append(out_mp4)
    print(f"[2/6] 세그먼트 {len(parts)}개 합치기")
    xfade_chain(parts, durs, tr_dur, tr_kind, work / "joined.mp4", fps)

    print("[3/6] 자막")
    ass = work / f"{ep_id}.ass"
    build_ass(ep.get("captions", []), W, H, ass, font_name)
    fc = ("[0:v]eq=contrast=1.02:saturation=0.98,noise=alls=4:allf=u[v0];"
          f"[v0]ass={ass.name}:fontsdir=fonts[vout]")
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
         "-i", "joined.mp4",
         "-filter_complex", fc, "-map", "[vout]",
         "-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
         "-an", "graded.mp4"], cwd=work)

    print("[4/6] 소리")
    total = sum(s["dur"] for s in segs)
    final = out_dir / f"{ep_id}-{args.size}-{W}x{H}.mp4"
    bgm = ep.get("bgm")
    if bgm:
        delay = bgm.get("delay", 0.25)
        fade_out = bgm.get("fade_out", 1.2)
        fade_in = bgm.get("fade_in", 0.6)
        gain = bgm.get("gain_db", 0)
        af = (f"volume={gain}dB,aformat=sample_rates=48000:channel_layouts=stereo,"
              f"afade=t=in:st=0:d={fade_in},"
              f"afade=t=out:st={max(0, total - fade_out):.2f}:d={fade_out},"
              f"adelay={int(delay*1000)}|{int(delay*1000)},"
              f"loudnorm=I=-14:TP=-1.5:LRA=11")
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
             "-i", "graded.mp4", "-i", str(resolve(bgm["file"])),
             "-filter_complex", f"[1:a]{af}[a]", "-map", "0:v", "-map", "[a]",
             "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
             "-t", f"{total:.3f}", "-movflags", "+faststart", str(final)], cwd=work)
    else:
        shutil.copyfile(work / "graded.mp4", final)

    print(f"[5/6] 저장 {final.relative_to(ROOT)}")
    dur = ffprobe_duration(final)
    print(f"[6/6] 완료 · {W}x{H} · {fps}fps · {dur:.2f}s (목표 {total:.2f}s)")
    if not args.keep_work:
        shutil.rmtree(work)


if __name__ == "__main__":
    main()
