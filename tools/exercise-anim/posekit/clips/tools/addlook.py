"""addlook.py <look folder> [go]: a look at films that are already in READY: each line of <look>/answers.jsonl goes to again.jsonl with the mark of the film that is in READY now. A line that is there already (same film, same reader) is left out. OK needs 9 points and two different sources. Without "go" it only tells (31 Dec 2026)."""
import sys,json,glob,hashlib,os
C="D:/Brain/Projects/mettleup-exercise-clips/"; A=C+"REVIEW-2026-12-27/again.jsonl"; GO="go" in sys.argv; n={}
have={(json.loads(l)["file"],json.loads(l).get("by")) for l in open(A,encoding="utf8") if l.strip()}
for a in {json.loads(x)["name"].split(".")[0]:json.loads(x) for x in open(C+f"clips-2026-12-25/{sys.argv[1]}/answers.jsonl",encoding="utf8") if x.strip()}.values():
    k=a["name"].split(".")[0]; fs=glob.glob(C+f"READY/{k}.v*.mp4"); f=os.path.basename(fs[0])[:-4] if len(fs)==1 else None
    if not f or ("." in a["name"] and a["name"]!=f): print("OTHER VERSION IN READY",a["name"],f); continue
    if (f,a.get("by")) in have: n["there"]=n.get("there",0)+1; continue
    if a["verdict"]=="OK" and (a["points"]!=9 or len(set(a["sources"]))<2): print("LOOK AT",f,a["points"],a["sources"]); continue
    n[a["verdict"]]=n.get(a["verdict"],0)+1
    if GO: open(A,"a",encoding="utf8",newline="\n").write(json.dumps(dict(file=f,sha=hashlib.sha256(open(fs[0],"rb").read()).hexdigest()[:16],verdict=a["verdict"],by=a["by"],drawn_by="Exercise Animations",sources=a["sources"],points=a["points"],what=a["what"],repair=a.get("repair","")),ensure_ascii=False)+"\n")
print(n,"written" if GO else "not written")
