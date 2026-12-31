"""proof_old_new.py <old pipeline dir> <new pipeline dir> <list.json> <out.txt>: point 15 of the plan (31 Dec 2026). For each film of the first look: what the shared DRAWING code makes from its recipe (colour pictures, muscle maps, poses of every picture, effort), with the old and with the new code. Same finger prints = the film would be drawn the same."""
import sys,os,json,subprocess,concurrent.futures as F
H=os.path.dirname(os.path.abspath(__file__)); O,N,LI,OUT=sys.argv[1:]
def one(k):
    r=[]
    for p in(O,N):
        q=subprocess.run([sys.executable,"-X","utf8",H+"/proof_same.py",p,k],capture_output=True,text=True,encoding="utf8"); r.append(q.stdout.strip() if q.returncode==0 else "BROKE "+q.stderr.strip()[-160:])
    return k,r
K=[x[0] for x in json.load(open(LI))]; s=d=b=0
with open(OUT,"w",encoding="utf8") as f,F.ThreadPoolExecutor(2) as ex:
    for k,(a,z) in ex.map(one,K):
        w="BROKE" if "BROKE" in a+z else "same" if a==z else "DIFFERENT"; s+=w=="same"; d+=w=="DIFFERENT"; b+=w=="BROKE"; f.write(f"{k}: {w}"+("" if w=="same" else f"\n  old {a}\n  new {z}")+"\n"); f.flush()
    f.write(f"RESULT {len(K)} recipes: {s} same, {d} different, {b} broke\n")
