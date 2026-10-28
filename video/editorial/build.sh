#!/bin/bash
# Usage: build.sh input.mp4 output.mp4 [work_dir]
# Editorial re-edit of the jacket video: beat-locked re-cut, person mattes
# (BiRefNet) for type behind the subject, duotone/dimmed backgrounds,
# Didone typography and a rebuilt soundtrack.
# Needs: ffmpeg, python3 with numpy scipy opencv pillow rembg librosa.
set -e
IN="$1"; OUT="$2"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${3:-$(mktemp -d)}"
mkdir -p "$WORK/masks" "$WORK/fonts"

# Fonts: Bodoni Moda (OFL) from the Google Fonts repository.
for f in 'BodoniModa[opsz,wght].ttf' 'BodoniModa-Italic[opsz,wght].ttf'; do
  [ -f "$WORK/fonts/$f" ] || curl -sSL -o "$WORK/fonts/$f" \
    "https://raw.githubusercontent.com/google/fonts/main/ofl/bodonimoda/$(echo "$f" | sed 's/\[/%5B/;s/\]/%5D/')"
done

ffmpeg -v error -y -i "$IN" -vn -ac 2 -ar 44100 "$WORK/audio.wav"
python3 "$HERE/prep.py" "$IN" "$WORK"
python3 "$HERE/audio.py" "$WORK/audio.wav" "$WORK/sound.wav"
python3 "$HERE/compose.py" "$WORK" "$WORK/fonts" "$WORK/picture.mp4"

ffmpeg -v error -y -i "$WORK/picture.mp4" -i "$WORK/sound.wav" \
  -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-14:TP=-1.0:LRA=11,aresample=44100" -c:a aac -b:a 192k \
  -shortest -movflags +faststart "$OUT"
