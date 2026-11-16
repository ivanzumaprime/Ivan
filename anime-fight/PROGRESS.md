# Anime Fight — production log

## Approved creative direction
Option 2 — "SAKUGA CINÉMA": third-person cinematic anime fight (girl with knife vs boy with green lightning),
cel-shaded 3D, ruined city at dusk, no HUD, no text, no audio. 100 % Three.js, rendered to MP4.

## Deliverable spec
1080x1920 (9:16), 60 fps, 30.0 s (1800 frames), H.264 High / yuv420p, no audio.

## Architecture (all animation is a pure function of t in seconds)
- `index.html` + `src/main.js` — renderer, `window.renderFrame(t)`
- `src/toon.js` — two-tone toon shader, inverted-hull ink outlines, shared light uniforms
- `src/faces.js` — Canvas-2D drawn anime faces (expressions), projected on the head
- `src/character.js` — procedural boy / girl, analytic 2-bone IK pose solver, dynamic skirt
- `src/poses.js` — pose library, mirroring, blending, keyframe tracks
- `src/environment.js` — sky shader, painted ground, ruins, fires, smoke, embers
- `src/fx.js` — lightning, slash arcs, dust, debris, shock rings/domes, cracks, speed-line backdrop
- `src/post.js` — MSAA targets, split-screen / eye cut-in combine, bloom, impact frames, focus lines
- `src/stage.js` — scene assembly, planar stencil shadows, per-view setup
- `src/timeline.js` — storyboard: 16 camera set-ups, choreography, FX cues
- `tools/render.cjs` — parallel headless-Chromium capture (t = frame / fps) + FFmpeg encode
- `tools/still.cjs`, `tools/poses.cjs` — preview contact sheets

## Storyboard (seconds)
| Shot | In | Out | Content |
|---|---|---|---|
| S1 | 0.0 | 3.2 | Crane down from the burning skyline to an over-the-shoulder stand-off |
| S2 | 3.2 | 5.4 | Girl close-up, knife raised, grin widens |
| S3 | 5.4 | 7.6 | Boy: tilt up to the face, lightning starts, drops into guard |
| S4 | 7.6 | 10.0 | Charge — diagonal split screen on speed-line backdrops |
| S5 | 10.0 | 11.0 | First clash: fist vs blade, impact frames, shock ring |
| S6a | 11.0 | 13.3 | Exchange: two slashes dodged, hook, hop back, stab parried |
| S6b | 13.3 | 15.6 | Roundhouse kick blocked, girl skids back, grins |
| S7a | 15.6 | 17.0 | Girl leaps into the dusk sky |
| S7b | 17.0 | 18.6 | Dive stab, boy leaps clear, the ground cracks |
| S8 | 18.6 | 21.3 | Power-up: lightning storm, floating rubble, eye cut-in band |
| S8c | 21.3 | 22.4 | Girl tears the knife out, coils for the last dash |
| S9a | 22.4 | 23.5 | Launch, chase camera |
| S9b | 23.5 | 25.6 | Slow-motion crossing on a rolled camera |
| S10 | 25.6 | 27.2 | Impact frames, wide shot of the shock dome |
| S11 | 27.2 | 30.0 | Aftermath: the blade snaps, she laughs, he kneels in the settling dust |

## Status
- [x] Environment inspected (Node 22, Playwright Chromium + SwiftShader WebGL2, FFmpeg 6.1)
- [x] Pipeline test (single frame, then 1 s at full resolution: h264 / 1080x1920 / 60 fps / 60 frames)
- [x] Characters, environment, FX, post chain
- [x] All shots blocked and corrected from preview stills
- [x] Full render (1800 frames, 26 min)
- [x] Final QA: h264 High, 1080x1920, 60 fps, 30.000 s, 1800 frames, no audio, decode OK, no black or frozen segments
