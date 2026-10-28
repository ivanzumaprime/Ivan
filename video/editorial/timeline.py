# Beat-locked edit decision list shared by compose.py and audio.py.
# Times are seconds. Source = original clip, output = edited video.

FPS = 30
W, H = 720, 1280

# Beats of the music track in the source (librosa beat_track, ~142 bpm).
BEATS = [0.813, 1.254, 1.672, 2.113, 2.554, 2.972, 3.390, 3.808, 4.226, 4.621,
         5.016, 5.410, 5.828, 6.246, 6.687, 7.129, 7.570, 7.988, 8.429, 8.847,
         9.265, 9.683, 10.124, 10.542, 10.962]

HOOK = BEATS[4] - BEATS[0]          # one bar of muffled music before the drop
OFFSET = HOOK - BEATS[0]            # output time = source music time + OFFSET


def T(k):
    """Output time of source beat k."""
    return BEATS[k] + OFFSET


COVER_IN = T(24)
DURATION = COVER_IN + 2.0

# kind: hook | step | freeze | walk | cover
# src0 = source time at seg start, speed = source seconds per output second
SEGMENTS = [
    dict(kind='hook',   t0=0.0,    t1=T(0),  src0=9.90, speed=0.575),
    dict(kind='step',   t0=T(0),   t1=T(4),  src0=0.00, speed=0.96, chap=0,
         title='Les pièces', sub='VESTE CUIR OLIVE · DERBIES NOIRS'),
    dict(kind='step',   t0=T(4),   t1=T(8),  src0=2.03, speed=1.0, chap=1,
         title='La base', sub='CHEMISE BLANCHE · PANTALON LARGE ÉCRU'),
    dict(kind='step',   t0=T(8),   t1=T(10), src0=3.93, speed=1.0, chap=2,
         title='La cravate', sub='NOUÉE SERRÉE · MOTIF DISCRET'),
    dict(kind='step',   t0=T(10),  t1=T(12), src0=4.95, speed=1.0, chap=3,
         title='La maille', sub='CARDIGAN NOIR BOUTONNÉ'),
    dict(kind='step',   t0=T(12),  t1=T(13), src0=5.95, speed=1.0, chap=3,
         title='La maille', sub='CARDIGAN NOIR BOUTONNÉ', cont=True),
    dict(kind='step',   t0=T(13),  t1=T(16), src0=6.56, speed=0.62, chap=4,
         title='La veste', sub='CUIR OLIVE · COUPE BLOUSON', wipe=True),
    dict(kind='step',   t0=T(16),  t1=T(18), src0=7.45, speed=1.0, chap=5,
         title='Le look', sub='ÉCHARPE · SAC KAKI EN MAIN'),
    dict(kind='freeze', t0=T(18),  t1=T(19), src0=8.31, speed=0.0, chap=5),
    dict(kind='walk',   t0=T(19),  t1=T(24), src0=8.82, speed=1.0),
    dict(kind='cover',  t0=T(24),  t1=DURATION, src0=10.933, speed=0.0),
]

CREDITS = ['Veste — cuir olive', 'Écharpe — laine noire', 'Cardigan — noir',
           'Chemise & cravate', 'Pantalon — large, écru', 'Derbies — cuir noir',
           'Sac — toile kaki']

# Source frames carrying the burned-in "How to style jacket" caption.
CAPTION_FRAMES = range(0, 51)
