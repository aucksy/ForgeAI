"""nofilm.py: accepted recipes that have no film of the last rounds yet (28 Dec 2026)."""
import json,glob,os
H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; a=json.load(open(H+"tools/accepted.json"))
have={os.path.basename(f).split(".")[0] for d in glob.glob(H+"f1[0-9]")+glob.glob(H+"f[2-9][0-9]") for f in glob.glob(d+"/*.mp4")}
print(len(a),"accepted,",len(have),"with a film"); print(" ".join(sorted(k for k in a if k not in have)))
