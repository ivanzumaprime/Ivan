#!/usr/bin/env bash
# Prépare musiques, ambiances et bruitages à partir des fichiers téléchargés (voir SOURCES.md).
# Usage : tools/prep_audio.sh <dossier_musique> <dossier_ambiances> <dossier_sfx_bundled>
set -euo pipefail
M="$1"; A="$2"; B="$3"; O=assets
norm() { ffmpeg -y -v error "$@"; }
# Musiques (CC BY 3.0, Jamendo via archive.org) — gardées entières, découpées par data-media-start
norm -i "$M/kim.mp3" -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -b:a 192k $O/music/kim-lightyear-nights-in-june.mp3
norm -i "$M/moonwalk.mp3" -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -b:a 192k $O/music/moonwalk-night-in-the-city.mp3
# Ambiances (domaine public / CC0 / CC BY 4.0)
norm -ss 120 -t 26 -i "$A/aporee_55131_63018.mp3" -af "loudnorm=I=-24:TP=-3,afade=t=in:d=1.5,afade=t=out:st=24:d=2" -ar 44100 $O/sfx/amb-waves.mp3
norm -ss 20 -t 22 -i "$A/seagulls.mp3" -af "loudnorm=I=-26:TP=-3,afade=t=in:d=1.5,afade=t=out:st=20:d=2" -ar 44100 $O/sfx/amb-gulls.mp3
norm -ss 30 -t 14 -i "$A/aporee_55892_63865.mp3" -af "loudnorm=I=-26:TP=-3,afade=t=in:d=1,afade=t=out:st=12:d=2" -ar 44100 $O/sfx/amb-city-a.mp3
norm -ss 60 -t 14 -i "$A/aporee_55892_63865.mp3" -af "loudnorm=I=-26:TP=-3,afade=t=in:d=1,afade=t=out:st=12:d=2" -ar 44100 $O/sfx/amb-city-b.mp3
norm -ss 161.6 -t 8 -i "$A/ACheeringCrowd.mp3" -af "loudnorm=I=-20:TP=-2,afade=t=in:d=0.3,afade=t=out:st=5.5:d=2.5" -ar 44100 $O/sfx/crowd-cheer.mp3
norm -ss 1.12 -t 0.5 -i "$A/CameraShutterSound.mp3" -af "loudnorm=I=-18:TP=-2,afade=t=out:st=0.35:d=0.15" -ar 44100 $O/sfx/shutter.mp3
# Bruitages fournis par HyperFrames (licence Pixabay)
for f in whoosh whoosh-short whoosh-cinematic pop click-soft impact-bass-1 impact-bass-2 riser sparkle; do cp "$B/$f.mp3" $O/sfx/; done
echo ok
