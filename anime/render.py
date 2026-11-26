"""Frame renderer CLI.

  python3 -m anime.render --frames 0:48 --scale 0.5 --out build/frames_prev --preview
  python3 -m anime.render --shots 4,5 --workers 3 --out build/frames          (resume: existing frames are skipped; --force to redo)
  python3 -m anime.render --test-shot 6                                        (24 evenly spaced frames + contact sheet)
  python3 -m anime.render --all --workers 4                                    (full film, 1440 frames)

--stub allows placeholder layers for departments whose modules are missing (default: refuse, so the final render can never silently
contain stubs). Output frames are PNG (compression level 1), RGB 2048x1152 at scale 1.0. Deterministic.
"""
import argparse
import glob
import hashlib
import multiprocessing as mp
import os
import pickle
import subprocess
import sys
import time

import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "build", "cache")
BUILD = os.path.join(HERE, "build")
OUT = os.path.join(HERE, "out")
FRAME_FMT = "f%05d.png"

from .config import W, H, FPS, N_FRAMES, SHOTS, shot_frames, shot_of_frame


# ----------------------------------------------------------------------------------------------------------------------
# caches
# ----------------------------------------------------------------------------------------------------------------------
def _sig(paths):
    h = hashlib.sha1()
    for p in sorted(paths):
        if os.path.exists(p):
            st = os.stat(p); h.update(("%s:%d:%d" % (os.path.basename(p), st.st_size, int(st.st_mtime))).encode())
    return h.hexdigest()[:16]


def _states_sources():
    a = [os.path.join(HERE, n) for n in ("choreo.py", "cues.py", "camera.py", "rig.py", "state.py", "world.py", "config.py")]
    a += glob.glob(os.path.join(HERE, "poses_*.py")) + glob.glob(os.path.join(HERE, "choreo_*.py"))
    return a


def _char_sources(who):
    return [os.path.join(HERE, "characters", n) for n in (who + ".py", "common.py", "common_deku.py")] + [os.path.join(HERE, "rig.py")]


def _load_cache(name, sig):
    p = os.path.join(CACHE, name)
    if os.path.exists(p):
        try:
            with open(p, "rb") as fh:
                d = pickle.load(fh)
            if d.get("sig") == sig:
                return d["data"]
        except Exception:
            pass
    return None


def _save_cache(name, sig, data):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name); tmp = p + ".tmp.%d" % os.getpid()
    with open(tmp, "wb") as fh:
        pickle.dump({"sig": sig, "data": data}, fh, protocol=pickle.HIGHEST_PROTOCOL)
    os.replace(tmp, p)


def get_states(stub=False, rebuild=False, log=print):
    """list[FrameState] (cached). stub=True -> placeholder states when choreo is missing."""
    from .compose import stub_states
    try:
        import importlib
        choreo = importlib.import_module("anime.choreo")
        build = choreo.build_all_states
    except Exception as e:
        if not stub:
            raise RuntimeError("anime.choreo.build_all_states unavailable (%s: %s); pass --stub to use placeholder states" % (type(e).__name__, e))
        log("[render] choreo unavailable (%s) -> STUB states" % e)
        return stub_states(), "stub"
    sig = _sig(_states_sources())
    st = None if rebuild else _load_cache("states.pkl", sig)
    if st is None:
        t = time.time(); log("[render] building states ...")
        st = build()
        _save_cache("states.pkl", sig, st)
        log("[render] states built in %.1fs (%d frames)" % (time.time() - t, len(st)))
    return st, sig


def get_secs(states, states_sig, stub=False, rebuild=False, log=print):
    """dict who -> list (per frame) of secondary-motion data, or None if the character module has no precompute."""
    import importlib
    secs = {}
    for who in ("toga", "deku"):
        try:
            mod = importlib.import_module("anime.characters." + who)
            pre = getattr(mod, "precompute", None)
        except Exception as e:
            if not stub:
                raise RuntimeError("anime.characters.%s unavailable (%s: %s); pass --stub for placeholders" % (who, type(e).__name__, e))
            secs[who] = None
            continue
        if pre is None:
            secs[who] = None
            continue
        sig = _sig(_char_sources(who)) + str(states_sig)
        d = None if rebuild else _load_cache(who + "_sec.pkl", sig)
        if d is None:
            t = time.time(); log("[render] precompute %s ..." % who)
            d = pre(states)
            _save_cache(who + "_sec.pkl", sig, d)
            log("[render] precompute %s done in %.1fs" % (who, time.time() - t))
        secs[who] = d
    return secs


# ----------------------------------------------------------------------------------------------------------------------
# worker side
# ----------------------------------------------------------------------------------------------------------------------
_G = {}


def _init_worker(cfg):
    cv2.setNumThreads(1)
    os.environ["OMP_NUM_THREADS"] = "1"
    from .compose import Compositor, stub_states
    if cfg["stub_states"]:
        states = stub_states()
    else:
        states = _load_cache("states.pkl", cfg["states_sig"])
        if states is None:
            raise RuntimeError("states cache missing/stale in worker")
    secs = {}
    for who in ("toga", "deku"):
        secs[who] = _load_cache(who + "_sec.pkl", cfg["sec_sigs"][who]) if cfg["sec_sigs"][who] else None
    _G["states"] = states; _G["secs"] = secs
    _G["comp"] = Compositor(allow_stub=cfg["allow_stub"], verbose=False, grain=cfg["grain"])
    _G["cfg"] = cfg


def _write_png(path, rgb):
    tmp = path[:-4] + ".tmp.png"
    ok = cv2.imwrite(tmp, rgb[..., ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 1])
    if not ok:
        raise IOError("imwrite failed " + path)
    os.replace(tmp, path)


def _work(chunk):
    comp = _G["comp"]; cfg = _G["cfg"]
    res = []
    for f in chunk:
        t0 = time.perf_counter()
        before = dict(comp.timing); nerr = len(comp.errors)
        try:
            rgb = comp.render_frame(f, _G["states"], _G["secs"], cfg["scale"])
            _write_png(os.path.join(cfg["out"], FRAME_FMT % f), rgb)
            err = None
        except Exception as e:
            import traceback
            err = traceback.format_exc()
        dt = time.perf_counter() - t0
        stages = {k: v - before.get(k, 0.0) for k, v in comp.timing.items()}
        warns = [(w, tb) for (_, w, tb) in comp.errors[nerr:]]
        del comp.errors[:]
        res.append((f, dt, stages, err, warns))
    return res


# ----------------------------------------------------------------------------------------------------------------------
def parse_frames(spec):
    a, _, b = spec.partition(":")
    return int(a) if a else 0, int(b) if b else N_FRAMES


def select_frames(args):
    if args.all:
        fr_ = list(range(N_FRAMES))
    else:
        fr_ = None
        if args.shots:
            fr_ = []
            for sid in [int(x) for x in args.shots.split(",")]:
                a, b = shot_frames(sid); fr_ += list(range(a, b))
        if args.frames:
            a, b = parse_frames(args.frames)
            rng_ = range(max(0, a), min(N_FRAMES, b))
            fr_ = [f for f in fr_ if f in rng_] if fr_ is not None else list(rng_)
    return fr_


def render_frames(frames, out, scale=1.0, workers=2, force=False, stub=False, grain=2.4, chunk=6, log=print, states_cache=None):
    os.makedirs(out, exist_ok=True)
    todo = [f for f in frames if force or not os.path.exists(os.path.join(out, FRAME_FMT % f))]
    log("[render] %d frames requested, %d to render (scale %.2f -> %s) workers=%d" % (len(frames), len(todo), scale, out, workers))
    if not todo:
        return True
    states, ssig = get_states(stub=stub, rebuild=False, log=log) if states_cache is None else states_cache
    stub_states_flag = (ssig == "stub")
    secs = {"toga": None, "deku": None} if stub_states_flag else get_secs(states, ssig, stub=stub, log=log)
    sec_sigs = {}
    for who in ("toga", "deku"):
        sec_sigs[who] = (_sig(_char_sources(who)) + str(ssig)) if secs.get(who) is not None else None
    cfg = dict(out=out, scale=scale, allow_stub=stub, stub_states=stub_states_flag, states_sig=ssig, sec_sigs=sec_sigs, grain=grain)
    del states, secs
    chunks = [todo[i:i + chunk] for i in range(0, len(todo), chunk)]
    t_start = time.time(); done = 0; failed = []
    totals = {}; nwarn = {}
    ctx = mp.get_context("spawn")
    if workers <= 1:
        _init_worker(cfg)
        it = (_work(c) for c in chunks)
        pool = None
    else:
        pool = ctx.Pool(workers, initializer=_init_worker, initargs=(cfg,))
        it = pool.imap_unordered(_work, chunks)
    try:
        for res in it:
            for f, dt, stages, err, warns in res:
                done += 1
                for wname, tb in warns:
                    nwarn[wname] = nwarn.get(wname, 0) + 1
                    if nwarn[wname] == 1:
                        log("[render] WARNING swallowed error in %s (first at frame %d):\n%s" % (wname, f, tb))
                if err:
                    failed.append(f); log("[render] FAILED frame %d:\n%s" % (f, err))
                    continue
                for k, v in stages.items():
                    totals[k] = totals.get(k, 0.0) + v
                el = time.time() - t_start; eta = el / done * (len(todo) - done)
                log("f%05d shot%d %5.2fs  [%d/%d] elapsed %s ETA %s" % (f, shot_of_frame(f), dt, done, len(todo), _hms(el), _hms(eta)))
    finally:
        if pool:
            pool.close(); pool.join()
    n = max(1, done - len(failed))
    log("[render] done %d frames in %s (%.2fs/frame wall); per-frame stage ms (core time): %s" % (
        done, _hms(time.time() - t_start), (time.time() - t_start) / max(1, done),
        {k: int(v / n * 1000) for k, v in totals.items()}))
    if nwarn:
        log("[render] swallowed department errors (frames affected): %s" % nwarn)
    if failed:
        log("[render] FAILED frames: %s" % failed)
    return not failed


def _hms(s):
    s = int(s); return "%d:%02d:%02d" % (s // 3600, (s % 3600) // 60, s % 60)


# ----------------------------------------------------------------------------------------------------------------------
def encode_preview(frames_dir, out_mp4, start=0, count=None, fps=FPS, width=1024, audio=os.path.join(OUT, "audio.wav"), crf=26,
                   pattern=FRAME_FMT):
    """Quick low-res mp4 of consecutive frames start..start+count-1 (with audio excerpt if audio exists)."""
    if count is None:
        n = 0
        while os.path.exists(os.path.join(frames_dir, pattern % (start + n))):
            n += 1
        count = n
    if count <= 0:
        raise RuntimeError("no frames to encode in " + frames_dir)
    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", str(fps), "-start_number", str(start),
           "-i", os.path.join(frames_dir, pattern), "-frames:v", str(count)]
    have_audio = audio and os.path.exists(audio)
    if have_audio:
        cmd += ["-ss", "%.4f" % (start / fps), "-t", "%.4f" % (count / fps), "-i", audio]
    cmd += ["-vf", "scale=%d:-2:flags=lanczos,format=yuv420p" % width, "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf),
            "-pix_fmt", "yuv420p"]
    if have_audio:
        cmd += ["-c:a", "aac", "-b:a", "128k", "-shortest"]
    cmd += ["-movflags", "+faststart", out_mp4]
    subprocess.run(cmd, check=True)
    return out_mp4


def contact_sheet(frames_dir, frames, out_png, cols=6, thumb_w=400):
    ims = []
    for f in frames:
        im = cv2.imread(os.path.join(frames_dir, FRAME_FMT % f))
        if im is None:
            continue
        th = int(round(thumb_w * im.shape[0] / im.shape[1]))
        t = cv2.resize(im, (thumb_w, th), interpolation=cv2.INTER_AREA)
        cv2.putText(t, "f%d" % f, (8, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
        ims.append(t)
    if not ims:
        return None
    rows = (len(ims) + cols - 1) // cols
    th, tw = ims[0].shape[:2]
    sheet = np.zeros((rows * th, cols * tw, 3), np.uint8)
    for i, t in enumerate(ims):
        r, c = divmod(i, cols); sheet[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = t
    cv2.imwrite(out_png, sheet)
    return out_png


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python3 -m anime.render")
    ap.add_argument("--frames", help="a:b (b exclusive)")
    ap.add_argument("--shots", help="comma list of shot ids")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", default=os.path.join(BUILD, "frames"))
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--stub", action="store_true", help="allow placeholder modules/states when departments are missing")
    ap.add_argument("--preview", action="store_true", help="encode a low-res mp4 (+audio) of the rendered consecutive range")
    ap.add_argument("--test-shot", type=int, help="render 24 evenly spaced frames of a shot + contact sheet")
    ap.add_argument("--grain", type=float, default=2.4)
    ap.add_argument("--chunk", type=int, default=6)
    ap.add_argument("--rebuild-cache", action="store_true", help="drop states/secondary caches")
    a = ap.parse_args(argv)
    if a.rebuild_cache:
        for p in glob.glob(os.path.join(CACHE, "*.pkl")):
            os.remove(p)
    if a.test_shot:
        s0, s1 = shot_frames(a.test_shot)
        n = 24; fr_ = sorted(set(int(round(s0 + (s1 - s0 - 1) * i / (n - 1))) for i in range(n)))
        out = os.path.join(BUILD, "test_shot", "shot%02d" % a.test_shot)
        ok = render_frames(fr_, out, a.scale, a.workers, True, a.stub, a.grain, a.chunk)
        cs = contact_sheet(out, fr_, os.path.join(BUILD, "test_shot", "shot%02d_contact.png" % a.test_shot))
        print("[render] contact sheet:", cs)
        return 0 if ok else 1
    frames = select_frames(a)
    if frames is None:
        ap.error("give --frames, --shots, --all or --test-shot")
    ok = render_frames(frames, a.out, a.scale, a.workers, a.force, a.stub, a.grain, a.chunk)
    if a.preview and ok:
        fs = sorted(frames)
        mp4 = os.path.join(BUILD, "preview_%05d_%05d.mp4" % (fs[0], fs[-1]))
        encode_preview(a.out, mp4, start=fs[0], count=len(fs))
        print("[render] preview:", mp4)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
