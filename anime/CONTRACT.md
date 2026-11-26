# THE HUNTER AND THE HERO — shared contract (read fully before coding)

Package: `/home/user/Ivan/anime/` (import as `anime.*`, run python from `/home/user/Ivan` e.g. `python3 -m anime.xyz`).
Python 3.13, numpy, cv2, pycairo, scipy, numba, PIL, ffmpeg are installed. **No image generation, no external image assets.**
The two reference images (seen by the lead; summary below) are design references ONLY.
Everything deterministic: `np.random.default_rng(seed)` / `anime.config.rng(seed, salt...)`. No `random`, no time-based seeds.
Machine has only 4 CPUs shared by all departments: use at most 1-2 processes while developing, small test renders, crop-render regions, and
cache expensive textures to `/home/user/Ivan/anime/build/cache/<module>/` (deterministic file names; safe to delete and regenerate).
Do NOT git commit/push. Do NOT edit files you don't own (see ownership). If you need a change in a shared file, message the lead via your final report, or add a clearly-marked function in your own file.
Scratch/test output: `/home/user/Ivan/anime/build/<yourdept>/...`. Final deliverables: `/home/user/Ivan/anime/out/`.

## Shared (read-only for everyone; owned by lead)
`config.py` (W,H=2048x1152, 24fps, 1440 frames, shot table, PALETTE `PAL`), `camera.py` (Camera3D, CameraPath, clip_polyline_near, ease),
`rig.py` (CharPose, solve(), blend(), stand_pose(), BodySpec TOGA/DEKU, mirror_pose_z), `state.py` (Layer, FrameState),
`world.py` (metric layout anchors, DAMAGE schedule), `layers.py` (blit/composite/cairo_to_layer), `cues.py` (audio/visual cue sheet; Director may refine).

Coordinates: right-handed, +X right, +Y forward (down the avenue), +Z up, metres. Camera space: x right, y up, z depth. Pixel y down.
The rig is an INVISIBLE 3D guide: character modules call `solve(pose, SPECS[who])` -> world joints -> `cam.project()` -> draw 2D anime shapes
(cairo, 2x supersample on a cropped bbox, then `layers.cairo_to_layer(..., ss=2)`). Never expose 3D shading; no rigid cutouts: redraw contours per pose/camera.

## Dataflow per frame (compositor = `render.py`)
```
states = choreo.build_all_states()                  # list[FrameState] len 1440, cached (pickle in build/cache/states.pkl)
toga_sec = characters.toga.precompute(states)       # secondary-motion sim (hair/skirt/canister/tie...) for ALL frames, deterministic
deku_sec = characters.deku.precompute(states)       # (scarf/hood tips/cloth)
bg   = Background(seed)                             # background.py
for f: s = states[f]
   bg_layers  = bg.render(s)                        # list[Layer]  (opaque sky/city first, then structures; depth = z_cam metres)
   toga_layers= characters.toga.render(s, toga_sec[f], ss=2, mirror=False)  -> list[Layer]   (mirror=True -> reflection source)
   deku_layers= characters.deku.render(s, deku_sec[f], ss=2, mirror=False)
   fx_layers  = fx.render(s, ctx)                   # rain, lightning glow, electricity, blackwhip, shockwave, speedlines, debris...
   frame      = layers.composite(sky_base, bg_layers + toga_layers + deku_layers + fx_layers)   # depth-interleaved, far->near
   reflections, finishing (halation, vignette, CA, grain, DoF) in compose.py;  impact frames via fx.impact_frame(...)
```
`Layer.rgba` is premultiplied uint8; `depth` = z_cam of the layer (a character layer's depth = z_cam of pelvis; opaque sky = 1e6).
Background returns layers that may sit in front of characters (e.g. near vehicle, foreground rubble, foreground pole) by giving them smaller depth.
Sky/city far layers: depth 1e5..1e6; the ground & street: depth ~ 1e4 (they are always behind characters; characters' feet occlusion is by draw order).
(Ground planes cover the whole lower frame; set depth=5e4 for the ground layer so everything standing on it draws after.)

## FrameState fields (see state.py) and FX event schema (`state.fx` list of dicts; stateless: every event has start frame `t0`, effects are functions of (f - t0))
- `{"type":"impact","pos":(x,y,z),"t0":int,"dur":int,"strength":0..1,"normal":(x,y,z),"kind":"punch|ground|collision|block"}`  hand-drawn burst star/shape + debris + small shockwave
- `{"type":"shockwave","pos":(x,y,z),"t0","dur","radius":m,"strength"}`  ground ring + vertical ring distorting rain/smoke/dust (ellipse on ground plane, projected)
- `{"type":"debris_burst","pos","t0","dur","n":int,"speed":m/s,"dir":(x,y,z)|None(radial),"seed":int,"size":(min,max) m}` voronoi concrete chunks, ballistic, spin, depth-aware
- `{"type":"crack","pos","t0","dur":growth frames,"radius","seed"}` (the persistent version is in state.damage)
- `{"type":"lightning","t0","dur","intensity"}` sky flash + branching bolt (location in sky) ; `light['lightning']` is also set by director for lighting
- `{"type":"speedlines","t0","dur","strength","mode":"radial|parallel","focus":(x,y,z)|None,"dir_screen":(dx,dy)|None}` hand-drawn lines, animated on twos
- `{"type":"ofa","level":0..1}`  One For All arcs on Deku (irregular branching turquoise strokes along his solved joints) — present every frame he is charged
- `{"type":"ofa_burst","t0","dur","strength"}`  big turquoise energy tearing across composition
- `{"type":"flash","t0","dur","color","intensity"}` white flash overlay
- `{"type":"air_distort","pos","t0","dur","radius"}` rain/smoke displaced outward (rain layer reads it)
- `{"type":"smear","who":"toga|deku"}` character modules already read `pose.smear`; this is informational
- `{"type":"dust_smoke","pos","t0","dur","size","amount"}` hand-drawn rolling smoke puffs
- `{"type":"water_splash","pos","t0","dur","strength"}` rain/puddle blast outward
- `state.whip`: list of tendrils `dict(origin: 'back'|'shoulder_L'|'shoulder_R'|'wrist_L'|'wrist_R'|'chest', tip: (x,y,z) world, emerge: 0..1 length fraction, curl: 0..1, seed:int, width: m, anchor: (x,y,z)|None)`.
  FX draws them (organic, dark interior, turquoise edge). Origins resolve via `solve(state.deku, DEKU)` joints.
- `state.impact`: `None | {"style":"bw|bw_turq|white|bw_red","t0","dur"}`: whole-frame impact drawing (compositor calls `fx.impact_frame(state, rgb, masks)`).
- `state.light`: `lightning` (0..1), `lightning_dir`, `streetlights` {id: 0..1}, `deku_glow` 0..1, `moon_dir`, `rain_density` 0..1, `rain_dir` (world wind vec), `fog` 0..1.
- `state.damage`: active entries from `world.DAMAGE` (+ director's extras) — background persists them.

## Departments and file ownership
1. **choreo** (Director/storyboard/animators): `choreo.py`, `poses_toga.py`, `poses_deku.py`, `cues.py`, `storyboard.md`. Builds `build_all_states()`.
2. **toga** (character designer/animator): `characters/toga.py` (+ `characters/common.py` shared drawing helpers: owned by toga dept, deku dept may import but not edit it; deku dept should create `characters/common_deku.py` for their own helpers).
3. **deku**: `characters/deku.py`, `characters/common_deku.py`.
4. **background** (painter + layout engineer): `background.py`, `bg_paint.py`, `lighting_world.py` optional.
5. **fx** (sakuga/effects): `fx.py`, `fx_*.py`.
6. **audio**: `audio.py`, `audio_*.py` -> `out/audio.wav` (48 kHz stereo, 60.000 s exactly).
7. **compositor/pipeline**: `compose.py`, `render.py`, `package.py`, `audit.py`.
8. **auditor** (later): reads, never edits (reports).

## Reference design summary (look at images if you can: /root/.claude/uploads/df0f4c5d-05f4-5aac-be12-b151fe03d9b5/ddcb0497-image.png = Toga, 55030d4f-image.png = Deku)
**Toga (image 1):** seated on grey rock; pale blonde hair, two messy buns on top with loose wispy strands and a few wavy strands falling beside face, straight blunt bangs across forehead; golden yellow cat-like narrow eyes (slit pupils), heavy lids, blush on cheeks, wide mischievous grin showing teeth, one hand raised covering part of mouth with spread fingers; beige/cream cardigan (long, slightly oversized sleeves past wrists), red sailor-style neckerchief/tie (triangle) at the collar, dark navy blue pleated skirt, dark navy-blue thick wide neck gear/scarf with a white tooth/zipper-like pattern (white triangular teeth) around the neck, canister tubes (grey/white cylinders) at upper back sticking up behind the head on the right, green rectangular utility pouches/boxes: one on a navy belt at her hip/side, one strapped on a navy strap on her thigh, another near the skirt; a dark blue band belt; black knee-high socks, brown loafer shoes; small, slim, agile; pale skin with rosy cheeks.
**Dark Deku (image 2):** hunched head-down posture, face mostly hidden by a dark-green torn hood with long jagged pointed extensions (ears/spikes) on top; the mask covers lower face with a silver-grey metallic mouth guard with a clenched-teeth grille (rectangular pyramid-like centre plate with grid of small rectangular teeth); large ragged torn beige/tan scarf draped around neck and shoulders with frayed jagged edges; dark green damaged hero costume with dark red/maroon undersuit visible at wrists/arms; pale grey/white damaged glove; glowing teal/turquoise jagged electric lines (One For All lightning) crackling across the body; wet rain droplets; exhausted but powerful.
