"""ready.py <film folder> <answers.jsonl> [go]: every film with an independent OK (9 points, two sources) goes to READY, the older film of the clip to parked/, its line to again.jsonl. FIX / DANGER lines are only counted: when a film that is already in READY fails later, write that line to again.jsonl by hand. Without "go" it only tells (28 Dec 2026)."""
import sys,json,glob,os,re,shutil,hashlib
C="D:/Brain/Projects/mettleup-exercise-clips/"; D=C+"clips-2026-12-25/"+sys.argv[1]; GO="go" in sys.argv; A=C+"REVIEW-2026-12-27/again.jsonl"
have={json.loads(l)["file"] for l in open(A,encoding="utf8") if l.strip() and json.loads(l)["verdict"]=="OK"}; n=[0,0,0]
ver=lambda p:int(re.search(r"\.v+(\d+)\.mp4$",p)[1])
for l in {json.loads(x)["name"].split(".")[0]:x for x in open(C+"clips-2026-12-25/"+sys.argv[2],encoding="utf8") if x.strip()}.values():   # the newest line of each film counts: a reader may change a verdict (31 Dec 2026)
    if not l.strip(): continue
    a=json.loads(l); k=a["name"].split(".")[0]; fs=glob.glob(f"{D}/{k}.v*.mp4")
    if a["verdict"]!="OK": n[2]+=1; continue
    if len(fs)!=1 or a.get("points")!=9 or len(set(a["sources"]))<2: print("LOOK AT",k,fs,a.get("points"),a["sources"]); continue
    v=ver(fs[0]); f=f"{k}.v{v}"; old=[p.replace("\\","/") for p in glob.glob(C+f"READY/{k}.v*.mp4")]; s=hashlib.sha256(open(fs[0],"rb").read()).hexdigest()[:16]
    if f in have: n[1]+=1; continue
    if any(ver(p)>=v for p in old): print("OLDER OR SAME NUMBER",f,[os.path.basename(p) for p in old]); continue
    if any(os.path.exists(C+"parked/"+os.path.basename(p)) for p in old): print("ALREADY PARKED",old); continue
    n[0]+=1
    if not GO: continue
    shutil.copyfile(fs[0],C+f"READY/{f}.mp4")
    for p in old: shutil.move(p,C+"parked/"+os.path.basename(p))
    open(A,"a",encoding="utf8",newline="\n").write(json.dumps(dict(file=f,sha=s,verdict="OK",by=a.get("by") or "independent look 28 Dec, a helper that did not draw it, film and expert card side by side",drawn_by="Exercise Animations (the chat that draws since 27 Dec)",sources=a["sources"],points=9),ensure_ascii=False)+"\n")
print("to READY",n[0],"there already",n[1],"not OK",n[2])
