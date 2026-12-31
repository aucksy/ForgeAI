"""proof_checks_all.py <list.json> <old bar_gaps.py> <out.jsonl>: proof_checks.py for each film of the list, 2 at a time; the tool = the file in tools/ that holds the recipe."""
import sys,os,re,json,glob,subprocess,concurrent.futures as F
H=os.path.dirname(os.path.abspath(__file__)); LI,OLD,OUT=sys.argv[1:4]; W={}
for f in sorted(glob.glob(H+"/*.py")):
    n=os.path.basename(f)[:-3]
    if n.startswith(("_","proof","flow","free")): continue
    for k in re.findall(r'"([a-z][a-z0-9_]+)"\s*:\s*(?:dict\(|\{)',open(f,encoding="utf8").read()): W.setdefault(k,[]).append(n)
have={json.loads(l)["key"] for l in open(OUT,encoding="utf8")} if os.path.exists(OUT) else set()
def one(k):
    for t in W.get(k,[]) or [None]:
        if not t: return json.dumps(dict(key=k,tool=None,result="NO TOOL"))
        q=subprocess.run([sys.executable,"-X","utf8",H+"/proof_checks.py",t,k,OLD,"6"],capture_output=True,text=True,encoding="utf8"); o=(q.stdout.strip().splitlines() or [""])[-1]
        if o.startswith("{") and json.loads(o)["result"] in("same","DIFFERENT"): return o
    return o if o.startswith("{") else json.dumps(dict(key=k,tool=t,result="BROKE",err=q.stderr[-200:]))
K=[x[0] for x in json.load(open(LI)) if x[0] not in have]
with F.ThreadPoolExecutor(2) as ex,open(OUT,"a",encoding="utf8") as f:
    for r in ex.map(one,K): f.write(r+"\n"); f.flush()
print("done",len(K))
