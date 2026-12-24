#!/bin/sh
# Render every recipe given (full quality), one after another. Fails if any clip is incomplete.
# Usage: sh render_all.sh ../specs/a.json ../specs/b.json      (BLENDER=path overrides the Blender binary)
# PARTS=3 : that many Blenders share the frames of one clip (the line tool uses one core only; 24 Dec 2026). Cloud only.
B="${BLENDER:-D:/Tools/blender-4.5.14-windows-x64/blender.exe}"
PARTS="${PARTS:-1}"
fail=0
mkdir -p ../out
for s in "$@"; do
  key=$(basename "$s" .json)
  echo "== $key $(date +%T)"
  rm -f "../out/$key/frames/meta.json"
  i=$((PARTS - 1))
  while [ $i -gt 0 ]; do
    FA_PART=$i/$PARTS "$B" -b --addons bl_ext.user_default.mpfb --python make_clip.py -- "$s" full > "../out/_render_$key.$i.log" 2>&1 &
    i=$((i - 1))
  done
  FA_PART=0/$PARTS "$B" -b --addons bl_ext.user_default.mpfb --python make_clip.py -- "$s" full > "../out/_render_$key.log" 2>&1
  wait
  grep -hE "\[clip\]|Error|rror:" ../out/_render_$key*.log
  if [ ! -f "../out/$key/frames/meta.json" ]; then echo "!! $key did not finish (see out/_render_$key.log)"; fail=1; fi
done
echo "== all done $(date +%T)"
exit $fail
