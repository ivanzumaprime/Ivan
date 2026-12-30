cd /home/claude/ivan/projects/$1; S=../../.claude/skills/ivanzuma-motion-design/scripts
rm -rf test out; node $S/render.js comp.html out --dur $2 --cam fr/%04d.jpg --workers 2 2>&1 | grep "^OK\|rror"
python3 $S/assemble.py --frames out/%04d.jpg --subs subpng/sub_%05d.png --audio cut.mov --sfx sfx.json --out $3 2>&1|tail -1; python3 $S/qa.py $3 --expect $2|tail -2
python3 ../../tools/menton_mesure.py out subpng 2>&1 | grep -v WARN
