"""CUE SHEET: single source of truth for audio/visual synchronisation. t in SECONDS (frame = round(t*24)).
Owned by the Director (choreo). Audio reads it. Impact cues are the exact frames where the visible contact / impact drawing appears.
kind vocabulary (audio): rain(level 0-1), thunder(dist 0-1 near), debris_fall, footstep(who,wet), slide(who), cloth(who), breath(who,heavy),
punch(strength), block(strength), crack(strength), whoosh(strength), whip_emerge, whip_lash, whip_anchor, electric(level, dur), ofa_charge(dur),
shockwave(strength), wall_break, voice(text, who), impact_frame(style), flash, silence(dur), music(section)
"""
from .config import fr, FPS

def C(t, kind, **kw): return dict(t=t, f=fr(t), kind=kind, **kw)

CUES = [
 # ---------------- Shot 1 (0-5): black -> ruined city ----------------
 C(0.0, "rain", level=0.75), C(0.45, "thunder", dist=0.8), C(0.3, "debris_fall", strength=0.3), C(1.0, "fade_in", dur=1.6),
 C(2.1, "debris_fall", strength=0.4), C(3.3, "debris_fall", strength=0.25),
 C(3.7, "electric", level=0.35, dur=0.5, who="deku"), C(3.75, "thunder", dist=0.6),
 # ---------------- Shot 2 (5-10): the girl above ----------------
 C(5.0, "music", section="piano_sparse"), C(5.3, "rain", level=0.65),
 C(5.5, "cloth", who="toga"), C(6.2, "cloth", who="toga"), C(6.75, "breath", who="toga", heavy=0.1),
 C(7.5, "music_hit", note="piano_low"), C(8.35, "voice", text="Izuku...", who="toga"),
 C(9.0, "thunder", dist=0.15), C(9.0, "flash", intensity=0.6),
 # ---------------- Shot 3 (10-15): the vigilante ----------------
 C(10.0, "music", section="strings_low"), C(10.2, "breath", who="deku", heavy=0.8), C(10.9, "breath", who="deku", heavy=0.8),
 C(11.2, "electric", level=0.5, dur=0.6, who="deku"), C(11.6, "whip_emerge", dur=1.2), C(12.2, "breath", who="deku", heavy=0.8),
 C(13.0, "cloth", who="deku"), C(13.55, "breath", who="toga", heavy=0.1),
 C(14.0, "music_stop"), C(14.0, "silence", dur=1.0, keep_rain=True),
 # ---------------- Shot 4 (15-21): first contact ----------------
 C(15.0, "cloth", who="toga"), C(15.45, "crack", strength=0.5), C(15.45, "whoosh", strength=0.8), C(15.5, "music", section="strings_attack"),
 C(15.9, "footstep", who="toga", wet=1), C(16.1, "whoosh", strength=0.9),
 C(16.45, "block", strength=0.8), C(16.45, "shockwave", strength=0.3), C(16.45, "impact_frame", style="bw"),
 C(17.0, "slide", who="toga"), C(17.0, "slide", who="deku"), C(17.8, "block", strength=0.6), C(18.4, "whoosh", strength=0.6),
 C(19.0, "block", strength=0.7), C(19.9, "footstep", who="toga", wet=1), C(20.4, "cloth", who="deku"),
 # ---------------- Shot 5 (21-28): chase ----------------
 C(21.0, "music", section="percussion_chase"),
 C(21.3, "footstep", who="toga", wet=1), C(21.6, "whip_emerge", dur=0.3), C(21.8, "whip_lash", strength=0.8), C(21.9, "whip_anchor", strength=0.8),
 C(22.0, "whoosh", strength=0.9), C(22.35, "footstep", who="toga", wet=1), C(22.9, "footstep", who="toga", wet=1), C(23.4, "footstep", who="toga", wet=1),
 C(23.7, "whip_anchor", strength=0.9), C(24.0, "whoosh", strength=0.9), C(24.6, "footstep", who="toga", wet=1), C(24.85, "footstep", who="toga", wet=1),
 C(25.1, "footstep", who="toga", wet=1), C(25.65, "crack", strength=0.5), C(25.7, "whoosh", strength=1.0), C(26.1, "whoosh", strength=0.9),
 C(26.1, "electric", level=0.5, dur=0.4, who="deku"), C(26.9, "footstep", who="deku", wet=1), C(27.2, "slide", who="toga"),
 # ---------------- Shot 6 (28-36): close-quarters sakuga ----------------
 C(28.0, "music", section="orchestral_fight"),
 C(28.4, "punch", strength=0.4), C(28.65, "block", strength=0.5), C(28.9, "block", strength=0.5), C(29.2, "whoosh", strength=0.6), C(29.4, "block", strength=0.7),
 C(29.8, "punch", strength=0.5), C(30.1, "block", strength=0.6), C(30.5, "whoosh", strength=0.6), C(30.9, "slide", who="toga"), C(31.2, "whoosh", strength=0.8),
 C(31.7, "whip_lash", strength=0.9), C(31.75, "whip_anchor", strength=0.8), C(32.0, "whoosh", strength=1.0), C(32.5, "footstep", who="deku", wet=1), C(32.7, "footstep", who="toga", wet=1),
 C(33.2, "ofa_charge", dur=0.4), C(33.6, "punch", strength=1.0), C(33.6, "crack", strength=1.0), C(33.6, "shockwave", strength=0.8), C(33.6, "impact_frame", style="bw"),
 C(33.65, "debris_fall", strength=0.7), C(34.3, "cloth", who="toga"), C(35.0, "footstep", who="toga", wet=1), C(35.3, "breath", who="toga", heavy=0.5),
 # ---------------- Shot 7 (36-43): One For All ----------------
 C(36.0, "music", section="escalation"), C(36.4, "ofa_charge", dur=3.4), C(36.6, "whip_emerge", dur=1.5), C(37.6, "electric", level=0.8, dur=2.0, who="deku"),
 C(38.2, "debris_fall", strength=0.2), C(39.2, "breath", who="toga", heavy=0.3), C(39.9, "ofa_charge", dur=0.1),
 C(40.0, "crack", strength=1.0), C(40.0, "whoosh", strength=1.0), C(40.05, "impact_frame", style="bw_turq"), C(40.0, "shockwave", strength=0.9),
 C(40.5, "punch", strength=1.0), C(40.5, "electric", level=1.0, dur=0.5, who="deku"), C(40.8, "wall_break", strength=1.0), C(41.0, "debris_fall", strength=1.0),
 C(41.8, "breath", who="toga", heavy=0.7), C(42.3, "breath", who="deku", heavy=0.9),
 # ---------------- Shot 8 (43-53): final exchange ----------------
 C(43.0, "music", section="climax_run"), C(43.4, "debris_fall", strength=0.6), C(44.0, "footstep", who="toga", wet=1), C(44.7, "footstep", who="toga", wet=1),
 C(45.4, "footstep", who="toga", wet=1), C(46.2, "whoosh", strength=0.7), C(46.7, "whoosh", strength=0.9),
 C(47.0, "whip_lash", strength=1.0), C(47.1, "whip_lash", strength=1.0), C(47.2, "whip_lash", strength=1.0), C(47.6, "whoosh", strength=0.8),
 C(48.0, "music", section="slowmo_swell"), C(48.0, "electric", level=0.9, dur=2.0, who="deku"),
 C(50.2, "whoosh", strength=1.0), C(51.3, "whoosh", strength=1.0),
 C(51.5, "flash", intensity=1.0), C(51.5, "impact_frame", style="bw_turq"), C(51.5, "punch", strength=1.0), C(51.5, "shockwave", strength=1.0), C(51.5, "crack", strength=1.0),
 C(51.5, "electric", level=1.0, dur=0.3, who="deku"), C(51.55, "debris_fall", strength=1.0),
 C(51.8, "silence", dur=1.6, keep_rain=False), C(51.8, "music_stop"),
 # ---------------- Shot 9 (53-60): aftermath ----------------
 C(53.3, "rain", level=0.6, fade=1.5), C(53.8, "breath", who="deku", heavy=1.0), C(54.6, "breath", who="toga", heavy=0.9), C(55.5, "breath", who="deku", heavy=1.0),
 C(56.3, "breath", who="toga", heavy=0.9), C(56.6, "cloth", who="toga"), C(57.1, "electric", level=0.35, dur=0.35, who="deku"),
 C(58.2, "music_hit", note="piano_low_tail"), C(59.0, "thunder", dist=0.1), C(59.0, "flash", intensity=0.8),
 C(60.0, "cut_black"),
]
CUES.sort(key=lambda c: (c["t"], c["kind"]))

def cues_of(kind): return [c for c in CUES if c["kind"] == kind]
