"""Packaging: frames + audio -> out/hunter_and_hero.mp4 (H.264/AAC) and a single self-contained HTML player.

  python3 -m anime.package                       # encode (CRF, auto fallback to 2-pass ABR if > 38 MB) + build /home/user/Ivan/hunter_and_hero.html
  python3 -m anime.package --skip-video          # only (re)build the HTML from an existing mp4
  python3 -m anime.package --skip-html
  python3 -m anime.package --test-webm           # also build a VP9/Opus variant of the same HTML for Chromium builds without H.264 (TEST ONLY)

The HTML: black page, centred 16:9 letterboxed stage, one discreet play button (thin circle + triangle), no text/controls/network.
The media is embedded as base64 chunks in <script type="text/plain"> elements and decoded to a Blob in JS (URL.createObjectURL).
"""
import argparse
import base64
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, "out")
BUILD = os.path.join(HERE, "build")
FPS = 24
N_FRAMES = 1440

MAX_MB = 38.0
CHUNK_RAW = 3 * 512 * 1024          # raw bytes per base64 chunk (multiple of 3 -> independent atob decoding)

HTML = r"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#000000">
<title>The Hunter and the Hero</title>
<style>
html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;-webkit-tap-highlight-color:transparent}
#s{position:fixed;left:50%;top:50%;width:100vw;height:56.25vw;max-height:100vh;max-width:177.7778vh;background:#000;
   transform:translate(-50%,-50%);overflow:hidden;user-select:none;-webkit-user-select:none}
@supports (height:100dvh){#s{max-height:100dvh;max-width:177.7778dvh}}
#v{display:block;width:100%;height:100%;object-fit:contain;background:#000;outline:none}
#p{position:absolute;left:50%;top:50%;width:76px;height:76px;margin:-38px 0 0 -38px;padding:0;border:0;background:none;
   cursor:pointer;opacity:0;transition:opacity .9s ease;outline:none;-webkit-appearance:none;appearance:none}
#p.on{opacity:.34}
#p.on:hover,#p.on:focus-visible{opacity:.78}
#p svg{display:block;width:100%;height:100%}
#s.playing{cursor:none}
</style>
</head>
<body>
<div id="s">
<video id="v" playsinline webkit-playsinline preload="auto" disablepictureinpicture disableremoteplayback></video>
<button id="p" type="button" aria-label="Play"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="none" stroke="#fff" stroke-width="1.1"/><path d="M33 26.5v27l22-13.5z" fill="none" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/></svg></button>
</div>
__CHUNKS__
<script>
(function(){
"use strict";
var MIME="__MIME__";
var S=document.getElementById("s"),V=document.getElementById("v"),P=document.getElementById("p");
var ready=false,started=false,ended=false;
var els=[].slice.call(document.querySelectorAll("script[data-c]")),parts=[],i=0;
function dec(s){var b=atob(s),n=b.length,u=new Uint8Array(n);for(var k=0;k<n;k++)u[k]=b.charCodeAt(k);return u}
function step(){
  if(i<els.length){parts.push(dec(els[i].textContent));els[i].parentNode.removeChild(els[i]);i++;setTimeout(step,0)}
  else{
    var url=URL.createObjectURL(new Blob(parts,{type:MIME}));parts=null;
    V.src=url;try{V.load()}catch(e){}
    ready=true;P.classList.add("on");
  }
}
function start(){
  if(!ready)return;
  P.classList.remove("on");S.classList.add("playing");
  if(ended){V.style.visibility="visible";try{V.currentTime=0}catch(e){}ended=false}
  var r=V.play();started=true;
  if(r&&r.catch){r.catch(function(){S.classList.remove("playing");P.classList.add("on");started=false})}
}
P.addEventListener("click",function(e){e.stopPropagation();start()});
S.addEventListener("click",function(){if(ready&&(!started||ended))start()});
V.addEventListener("ended",function(){
  ended=true;V.style.visibility="hidden";S.classList.remove("playing");P.classList.add("on");
});
document.addEventListener("keydown",function(e){
  if(e.code==="Space"||e.key===" "){
    e.preventDefault();
    if(!ready)return;
    if(!started||ended){start();return}
    if(V.paused)V.play();else V.pause();
  }
});
S.addEventListener("dblclick",function(e){
  e.preventDefault();
  var d=document,fs=d.fullscreenElement||d.webkitFullscreenElement;
  try{
    if(fs){(d.exitFullscreen||d.webkitExitFullscreen).call(d)}
    else{var r=S.requestFullscreen||S.webkitRequestFullscreen;if(r)r.call(S);else if(V.webkitEnterFullscreen)V.webkitEnterFullscreen()}
  }catch(x){}
});
V.addEventListener("contextmenu",function(e){e.preventDefault()});
window.__film=V;
setTimeout(step,0);
})();
</script>
</body>
</html>
"""


def run(cmd, **kw):
    print("+", " ".join(str(c) for c in cmd))
    return subprocess.run(cmd, check=True, **kw)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", path],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def _vf():
    return "scale=in_range=full:in_color_matrix=bt709:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p"


def encode_video(frames_dir, audio, out_mp4, crf=22, n_frames=N_FRAMES, size=None, max_mb=MAX_MB, preset="slow", log=print):
    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    pat = os.path.join(frames_dir, "f%05d.png")
    dur = n_frames / FPS
    have_audio = audio and os.path.exists(audio)
    base_in = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-stats", "-framerate", str(FPS), "-start_number", "0", "-i", pat]
    if have_audio:
        base_in += ["-i", audio]
    vopts = ["-map", "0:v:0"] + (["-map", "1:a:0"] if have_audio else []) + [
        "-frames:v", str(n_frames), "-vf", _vf(), "-c:v", "libx264", "-preset", preset, "-tune", "animation", "-profile:v", "high",
        "-pix_fmt", "yuv420p", "-g", "72", "-bf", "3", "-x264-params", "aq-mode=3:aq-strength=0.8:keyint=72:min-keyint=6",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-r", str(FPS)]
    aopts = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-t", "%.3f" % dur] if have_audio else ["-t", "%.3f" % dur]
    tail = ["-movflags", "+faststart", out_mp4]

    def size_mb():
        return os.path.getsize(out_mp4) / 1e6

    run(base_in + vopts + ["-crf", str(crf)] + aopts + tail)
    mb = size_mb(); log("[package] CRF %s -> %.2f MB" % (crf, mb))
    if mb > max_mb:
        # two-pass ABR sized to the budget
        audio_kbps = 192
        target_kbps = int((max_mb * 0.965 * 8e6 / dur) / 1000 - audio_kbps)
        log("[package] > %.0f MB: falling back to 2-pass ABR at %d kbps" % (max_mb, target_kbps))
        passlog = os.path.join(BUILD, "x264pass")
        os.makedirs(BUILD, exist_ok=True)
        common = vopts + ["-b:v", "%dk" % target_kbps, "-maxrate", "%dk" % int(target_kbps * 2.2), "-bufsize", "%dk" % int(target_kbps * 4),
                          "-pass", "%d", "-passlogfile", passlog]
        c1 = [x if x != "%d" else "1" for x in common]; c2 = [x if x != "%d" else "2" for x in common]
        run(base_in + c1 + ["-an", "-f", "mp4", os.devnull])
        run(base_in + c2 + aopts + tail)
        mb = size_mb(); log("[package] 2-pass -> %.2f MB" % mb)
    return mb


def check_mp4(path, n_frames=N_FRAMES, size=(2048, 1152)):
    d = probe(path); rep = {"file": path, "size_mb": round(os.path.getsize(path) / 1e6, 3), "format_duration": float(d["format"]["duration"])}
    for s in d["streams"]:
        if s["codec_type"] == "video":
            rep["video"] = {k: s.get(k) for k in ("codec_name", "profile", "level", "width", "height", "pix_fmt", "r_frame_rate", "nb_frames",
                                                   "duration", "start_time", "color_space", "color_primaries", "color_transfer", "color_range", "bit_rate")}
        elif s["codec_type"] == "audio":
            rep["audio"] = {k: s.get(k) for k in ("codec_name", "profile", "sample_rate", "channels", "duration", "start_time", "bit_rate")}
    problems = []
    v = rep.get("video", {})
    if size and (v.get("width"), v.get("height")) != size:
        problems.append("size %sx%s != %s" % (v.get("width"), v.get("height"), size))
    if v.get("nb_frames") and int(v["nb_frames"]) != n_frames:
        problems.append("nb_frames %s != %d" % (v["nb_frames"], n_frames))
    if v.get("duration") and abs(float(v["duration"]) - n_frames / FPS) > 0.05:
        problems.append("video duration %s" % v["duration"])
    a = rep.get("audio")
    if a and a.get("duration") and abs(float(a["duration"]) - n_frames / FPS) > 0.06:
        problems.append("audio duration %s" % a["duration"])
    if a and v.get("start_time") and a.get("start_time") and abs(float(a["start_time"]) - float(v["start_time"])) > 0.05:
        problems.append("A/V start offset %s vs %s" % (a["start_time"], v["start_time"]))
    rep["problems"] = problems
    return rep


def build_html(media_path, html_path, mime="video/mp4"):
    data = open(media_path, "rb").read()
    chunks = []
    for i in range(0, len(data), CHUNK_RAW):
        chunks.append('<script type="text/plain" data-c>' + base64.b64encode(data[i:i + CHUNK_RAW]).decode("ascii") + "</script>")
    html = HTML.replace("__CHUNKS__", "\n".join(chunks)).replace("__MIME__", mime)
    tmp = html_path + ".tmp"
    with open(tmp, "w", encoding="ascii") as fh:
        fh.write(html)
    os.replace(tmp, html_path)
    return os.path.getsize(html_path)


def encode_test_webm(frames_dir, audio, out_webm, n_frames=N_FRAMES, width=640):
    """TEST ONLY: VP9/Opus variant for Chromium builds without proprietary codecs."""
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-framerate", str(FPS), "-i", os.path.join(frames_dir, "f%05d.png"),
           "-frames:v", str(n_frames)]
    if audio and os.path.exists(audio):
        cmd += ["-i", audio]
    cmd += ["-vf", "scale=%d:-2,format=yuv420p" % width, "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "40", "-deadline", "realtime", "-cpu-used", "8"]
    if audio and os.path.exists(audio):
        cmd += ["-c:a", "libopus", "-b:a", "96k", "-t", "%.3f" % (n_frames / FPS)]
    cmd += [out_webm]
    run(cmd)
    return out_webm


def main(argv=None):
    ap = argparse.ArgumentParser(prog="python3 -m anime.package")
    ap.add_argument("--frames", default=os.path.join(BUILD, "frames"))
    ap.add_argument("--audio", default=os.path.join(OUT, "audio.wav"))
    ap.add_argument("--mp4", default=os.path.join(OUT, "hunter_and_hero.mp4"))
    ap.add_argument("--html", default=os.path.join(ROOT, "hunter_and_hero.html"))
    ap.add_argument("--crf", type=float, default=22)
    ap.add_argument("--max-mb", type=float, default=MAX_MB)
    ap.add_argument("--preset", default="slow")
    ap.add_argument("--n-frames", type=int, default=N_FRAMES)
    ap.add_argument("--skip-video", action="store_true")
    ap.add_argument("--skip-html", action="store_true")
    ap.add_argument("--test-webm", action="store_true", help="also write <html>.webtest.html with VP9/Opus (validation only)")
    a = ap.parse_args(argv)
    if not a.skip_video:
        missing = [f for f in range(a.n_frames) if not os.path.exists(os.path.join(a.frames, "f%05d.png" % f))]
        if missing:
            print("[package] ERROR: %d frames missing (first %s)" % (len(missing), missing[:5])); return 2
        if not os.path.exists(a.audio):
            print("[package] WARNING: audio missing: %s (video will be silent)" % a.audio)
        encode_video(a.frames, a.audio, a.mp4, crf=a.crf, n_frames=a.n_frames, max_mb=a.max_mb, preset=a.preset)
    rep = check_mp4(a.mp4, n_frames=a.n_frames)
    print(json.dumps(rep, indent=1))
    if rep["problems"]:
        print("[package] PROBLEMS:", rep["problems"])
    if not a.skip_html:
        n = build_html(a.mp4, a.html)
        print("[package] HTML %s: %.2f MB" % (a.html, n / 1e6))
        if a.test_webm:
            wp = os.path.join(BUILD, "test.webm")
            encode_test_webm(a.frames, a.audio, wp, n_frames=a.n_frames)
            n2 = build_html(wp, a.html.replace(".html", ".webtest.html"), "video/webm")
            print("[package] webm test HTML: %.2f MB" % (n2 / 1e6))
    return 1 if rep["problems"] else 0


if __name__ == "__main__":
    sys.exit(main())
