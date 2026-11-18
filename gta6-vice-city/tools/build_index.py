"""Génère index.html (composition racine) à partir du plan de montage ci-dessous.

Le plan est la seule source de vérité du minutage : scènes, voix, musiques, ambiances
et bruitages. Modifier un chiffre ici puis relancer :  python3 -I tools/build_index.py
(le fichier index.html produit reste un HTML ordinaire, éditable dans le Studio).
"""
import json, os, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def dur(path):
    return float(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0',
         os.path.join(ROOT, path)]))

# --- Scènes : (id, durée en s) dans l'ordre -----------------------------------------
SCENES = [
    ('cold', 9.6), ('title', 8.6), ('map', 15.4), ('keys', 22.0), ('drive', 9.0),
    ('vicecity', 12.0), ('clue1', 21.5), ('clue2', 30.5), ('clue3', 20.0),
    ('lastcall', 8.6), ('reveal', 31.0), ('outro', 11.0),
]
START = {}
t = 0.0
for sid, d in SCENES:
    START[sid] = round(t, 3); t += d
TOTAL = round(t, 3)

# --- Voix : segment -> (scène, départ local) ----------------------------------------
VO = {
    'c1': ('cold', 0.5), 'c2': ('cold', 4.6),
    't1': ('title', 0.5),
    'm1': ('map', 0.4), 'm2': ('map', 8.2),
    'k1': ('keys', 0.8), 'k2': ('keys', 3.1), 'k3': ('keys', 6.8), 'k4': ('keys', 9.5), 'k5': ('keys', 12.9),
    'd1': ('drive', 0.5),
    'v1': ('vicecity', 1.0), 'v2': ('vicecity', 4.6),
    'a1': ('clue1', 0.3), 'a2': ('clue1', 6.4), 'a3': ('clue1', 13.2),
    'b1': ('clue2', 0.3), 'b2': ('clue2', 3.4), 'b3': ('clue2', 11.3), 'b4': ('clue2', 16.8), 'b5': ('clue2', 24.6),
    'e1': ('clue3', 0.3), 'e2': ('clue3', 6.6), 'e3': ('clue3', 10.2),
    'l1': ('lastcall', 0.3),
    'r1': ('reveal', 0.4), 'r2': ('reveal', 5.9), 'r3': ('reveal', 10.9), 'r4': ('reveal', 15.2),
    'r5': ('reveal', 21.1), 'r6': ('reveal', 25.0),
    'o1': ('outro', 0.4), 'o2': ('outro', 3.7),
}
VO_ABS = []
for vid, (sid, off) in VO.items():
    s = round(START[sid] + off, 3)
    VO_ABS.append((vid, s, round(dur(f'assets/voice/{vid}.wav'), 3)))

# Fenêtres de recherche (aucune voix, musique plus basse) : (scène, début, fin) locaux
SEARCH = [('clue1', 2.5, 6.3), ('clue2', 12.9, 16.6), ('clue3', 2.8, 6.5), ('lastcall', 5.0, 8.4)]
SEARCH_ABS = [(START[s] + a, START[s] + b) for s, a, b in SEARCH]

# --- Musiques ------------------------------------------------------------------------
MUSIC = [
    # id, fichier, départ absolu, media-start, durée, fade-in, fade-out
    ('mus-road', 'assets/music/kim-lightyear-nights-in-june.mp3', START['title'] - 0.3, 0, None, 0.6, 2.2),
    ('mus-clues', 'assets/music/moonwalk-night-in-the-city.mp3', START['clue1'] - 0.4, 0, None, 1.5, 1.2),
    ('mus-reveal', 'assets/music/kim-lightyear-nights-in-june.mp3', START['reveal'] + 6.2, 56, None, 0.05, 3.0),
]
MUSIC[0] = MUSIC[0][:4] + (START['clue1'] + 1.6 - MUSIC[0][2],) + MUSIC[0][5:]
MUSIC[1] = MUSIC[1][:4] + (START['lastcall'] + 0.6 - MUSIC[1][2],) + MUSIC[1][5:]
MUSIC[2] = MUSIC[2][:4] + (TOTAL - MUSIC[2][2],) + MUSIC[2][5:]
MUSIC_VOL = 0.45      # niveau du lit musical hors voix
DUCK = 0.36           # facteur sous la voix
SEARCH_LVL = 0.55     # facteur pendant les fenêtres de recherche

def lane(clip_start, clip_dur):
    """Enveloppe de volume (relative au clip) : baisse sous la voix et pendant la recherche."""
    pts = {}
    def level_at(x):
        for _, s, d in VO_ABS:
            if s - 0.25 <= x <= s + d + 0.3:
                return DUCK
        for a, b in SEARCH_ABS:
            if a <= x <= b:
                return SEARCH_LVL
        return 1.0
    # échantillonnage tous les 0.1 s puis compression des plateaux
    xs = [round(clip_start + i * 0.1, 2) for i in range(int(clip_dur * 10) + 1)]
    out, prev = [], None
    for i, x in enumerate(xs):
        v = level_at(x)
        if v != prev:
            if prev is not None:
                out.append({'t': round(x - clip_start - 0.25, 2), 'v': prev})
            out.append({'t': round(x - clip_start, 2), 'v': v})
            prev = v
    out.append({'t': round(clip_dur, 2), 'v': prev})
    clean = []
    for p in out:
        if p['t'] < 0: p['t'] = 0
        if clean and p['t'] <= clean[-1]['t']:
            p['t'] = round(clean[-1]['t'] + 0.01, 2)
        clean.append(p)
    return json.dumps({'version': 1, 'lanes': [{'target': 'volume', 'points': clean}]}).replace('"', '&quot;')

# --- Ambiances et bruitages ------------------------------------------------------------
# id, fichier, scène, départ local, volume
SFX = [
    ('amb-cold', 'assets/sfx/amb-city-a.mp3', 'cold', 0.0, 0.55),
    ('sfx-cold-pop', 'assets/sfx/pop.mp3', 'cold', 0.42, 0.5),
    ('sfx-cold-pop2', 'assets/sfx/pop.mp3', 'cold', 6.8, 0.45),
    ('sfx-cut-title', 'assets/sfx/whoosh-cinematic.mp3', 'cold', 6.95, 0.35),  # pic mesuré à 2,5 s → coupe à 9,45
    ('sfx-title-pop1', 'assets/sfx/pop.mp3', 'title', 1.1, 0.4),
    ('sfx-title-pop2', 'assets/sfx/pop.mp3', 'title', 3.05, 0.4),
    ('sfx-title-pop3', 'assets/sfx/pop.mp3', 'title', 4.75, 0.4),
    ('sfx-map-in', 'assets/sfx/whoosh.mp3', 'map', 0.0, 0.4),
    ('sfx-map-stamp', 'assets/sfx/impact-bass-1.mp3', 'map', 5.5, 0.25),
    ('sfx-map-pin', 'assets/sfx/pop.mp3', 'map', 11.25, 0.45),
    ('amb-waves', 'assets/sfx/amb-waves.mp3', 'keys', 0.0, 0.7),
    ('amb-gulls', 'assets/sfx/amb-gulls.mp3', 'keys', 0.2, 0.35),
    ('sfx-keys-sign', 'assets/sfx/impact-bass-2.mp3', 'keys', 0.05, 0.3),
    ('sfx-pc1', 'assets/sfx/shutter.mp3', 'keys', 2.9, 0.55),
    ('sfx-pc2', 'assets/sfx/shutter.mp3', 'keys', 6.6, 0.5),
    ('sfx-pc3', 'assets/sfx/shutter.mp3', 'keys', 9.3, 0.5),
    ('sfx-keys-wide', 'assets/sfx/whoosh-short.mp3', 'keys', 12.05, 0.4),
    ('sfx-drive-in', 'assets/sfx/whoosh.mp3', 'drive', 0.0, 0.4),
    ('sfx-drive-pc', 'assets/sfx/shutter.mp3', 'drive', 5.75, 0.5),
    ('sfx-drive-dive', 'assets/sfx/whoosh-short.mp3', 'drive', 7.9, 0.4),
    ('amb-city', 'assets/sfx/amb-city-b.mp3', 'vicecity', 0.0, 0.6),
    ('sfx-vc-sign', 'assets/sfx/impact-bass-2.mp3', 'vicecity', 0.1, 0.3),
    ('sfx-vc-whip', 'assets/sfx/whoosh-short.mp3', 'vicecity', 4.2, 0.45),
    ('sfx-vc-whip2', 'assets/sfx/whoosh.mp3', 'vicecity', 7.8, 0.35),
    ('sfx-c1-card', 'assets/sfx/impact-bass-1.mp3', 'clue1', 0.05, 0.35),
    ('sfx-c1-cut', 'assets/sfx/whoosh-short.mp3', 'clue1', 2.4, 0.35),
    ('sfx-c1-ring', 'assets/sfx/pop.mp3', 'clue1', 10.25, 0.45),
    ('sfx-c1-map', 'assets/sfx/whoosh.mp3', 'clue1', 12.85, 0.35),
    ('sfx-c2-card', 'assets/sfx/impact-bass-1.mp3', 'clue2', 0.05, 0.35),
    ('sfx-c2-lead', 'assets/sfx/shutter.mp3', 'clue2', 3.2, 0.5),
    ('sfx-c2-cut', 'assets/sfx/whoosh-short.mp3', 'clue2', 11.55, 0.35),
    ('sfx-c2-zoom', 'assets/sfx/whoosh.mp3', 'clue2', 16.75, 0.35),
    ('sfx-c2-stamp', 'assets/sfx/impact-bass-1.mp3', 'clue2', 20.55, 0.3),
    ('sfx-c3-card', 'assets/sfx/impact-bass-1.mp3', 'clue3', 0.05, 0.35),
    ('sfx-c3-cut', 'assets/sfx/whoosh-short.mp3', 'clue3', 2.7, 0.35),
    ('sfx-c3-loupe', 'assets/sfx/pop.mp3', 'clue3', 7.65, 0.45),
    ('sfx-c3-pin', 'assets/sfx/pop.mp3', 'clue3', 17.2, 0.45),
    ('sfx-last-in', 'assets/sfx/whoosh.mp3', 'lastcall', 0.0, 0.4),
    ('amb-night', 'assets/sfx/amb-city-a.mp3', 'lastcall', 0.0, 0.5),
    ('sfx-riser', 'assets/sfx/riser.mp3', 'reveal', 6.15 - 3.0, 0.5),  # pic mesuré à 3,0 s → impact à 6,15
    ('sfx-reveal-swell', 'assets/sfx/whoosh-cinematic.mp3', 'reveal', 5.8 - 2.5, 0.3),
    ('sfx-impact', 'assets/sfx/impact-bass-2.mp3', 'reveal', 6.15, 0.5),  # frappe dès 0 s
    ('sfx-crowd', 'assets/sfx/crowd-cheer.mp3', 'reveal', 6.3, 0.22),
    ('sfx-rv-1', 'assets/sfx/pop.mp3', 'reveal', 12.95, 0.45),
    ('sfx-rv-2', 'assets/sfx/pop.mp3', 'reveal', 17.0, 0.45),
    ('sfx-rv-3', 'assets/sfx/pop.mp3', 'reveal', 22.35, 0.45),
    ('sfx-rv-4', 'assets/sfx/sparkle.mp3', 'reveal', 25.6, 0.35),
    ('sfx-outro-in', 'assets/sfx/whoosh.mp3', 'outro', 0.0, 0.4),
    ('sfx-outro-pop', 'assets/sfx/pop.mp3', 'outro', 1.5, 0.4),
]
# Tic-tac des fenêtres de recherche : un clic par segment de la barre (cause visible à l'écran)
for s, a, b in SEARCH:
    n = int(b - a)
    for i in range(n):
        SFX.append((f'tick-{s}-{i}', 'assets/sfx/click-soft.mp3', s, round(a + 0.5 + i, 2), 0.5))

def fmt(x):
    return f'{x:.3f}'.rstrip('0').rstrip('.')

lines = []
track = 1
lines.append('      <!-- ===== SCÈNES ===== -->')
for sid, d in SCENES:
    lines.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" '
                 f'data-start="{fmt(START[sid])}" data-duration="{fmt(d)}" data-track-index="1" data-track-kind="graphics" '
                 f'data-width="1920" data-height="1080"></div>')
lines.append('      <!-- ===== VOIX TÉMOIN (piste remplaçable : un fichier par réplique, voir NARRATION.md) ===== -->')
for vid, s, d in VO_ABS:
    lines.append(f'      <audio id="vo-{vid}" class="clip" src="assets/voice/{vid}.wav" data-start="{fmt(s)}" '
                 f'data-duration="{fmt(d)}" data-track-index="2" data-volume="1.25" data-audio-group="voiceover"></audio>')
lines.append('      <!-- ===== MUSIQUE (CC BY 3.0, crédits dans SOURCES.md) ===== -->')
for mid, f, s, ms, d, fi, fo in MUSIC:
    lines.append(f'      <audio id="{mid}" class="clip" src="{f}" data-start="{fmt(s)}" data-duration="{fmt(d)}" '
                 f'data-media-start="{fmt(ms)}" data-track-index="3" data-volume="{MUSIC_VOL}" data-fade-in="{fi}" '
                 f'data-fade-out="{fo}" data-audio-group="music" data-automation="{lane(s, d)}"></audio>')
lines.append('      <!-- ===== AMBIANCES ET BRUITAGES ===== -->')
def sfx_track(xid):
    if xid.startswith('amb-'): return 5
    return {'sfx-riser': 6, 'sfx-impact': 7, 'sfx-crowd': 8, 'sfx-reveal-swell': 9}.get(xid, 4)
for xid, f, sid, off, vol in SFX:
    s = START[sid] + off
    lines.append(f'      <audio id="{xid}" class="clip" src="{f}" data-start="{fmt(s)}" '
                 f'data-duration="{fmt(min(dur(f), TOTAL - s))}" data-track-index="{sfx_track(xid)}" data-volume="{vol}" '
                 f'data-audio-group="sfx"></audio>')

html = f'''<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>GTA 6 : peux-tu retrouver cet endroit de Vice City avec seulement 3 indices ?</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #140c2e; }}
      #root {{ position: relative; width: 1920px; height: 1080px; overflow: hidden; background: #140c2e; }}
    </style>
  </head>
  <body>
    <!-- Fichier généré par tools/build_index.py (plan de montage). Durée totale : {fmt(TOTAL)} s. -->
    <div id="root" data-composition-id="main" data-start="0" data-duration="{fmt(TOTAL)}" data-width="1920" data-height="1080">
{chr(10).join(lines)}
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
'''
open(os.path.join(ROOT, 'index.html'), 'w').write(html)
json.dump({'scenes': START, 'total': TOTAL, 'vo': VO_ABS},
          open(os.path.join(ROOT, 'tools', 'timeline.json'), 'w'), indent=1)
print('index.html écrit —', TOTAL, 's,', len(VO_ABS), 'répliques,', len(SFX), 'sons')
