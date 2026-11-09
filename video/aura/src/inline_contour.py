"""Writes the silhouette contour (assets/contour.json) into compositions/aura.html.

The scene carries the contour inline (a render never fetches), between marker comments,
so this can be re-run after build_assets.py without touching the rest of the file.
"""
import json
import re

c = json.load(open("assets/contour.json"))
f = "compositions/aura.html"
s = open(f).read()
anchors = json.dumps(c["anchors"], separators=(",", ":"))
if "__CONTOUR_PATH__" in s:
    s = s.replace("__CONTOUR_PATH__", c["path"]).replace("__ANCHORS__", anchors)
else:
    s = re.sub(r'(<path id="aura-outline" pathLength="1000" d=")[^"]*(")', lambda m: m.group(1) + c["path"] + m.group(2), s)
    s = re.sub(r"(const ANCHORS = )\[\[.*?\]\];", lambda m: m.group(1) + anchors + ";", s, flags=re.S)
open(f, "w").write(s)
print("inlined", len(c["path"]), "chars of path,", len(c["anchors"]), "anchors")
