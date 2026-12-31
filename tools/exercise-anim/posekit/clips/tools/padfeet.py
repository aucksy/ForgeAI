"""padfeet.py <key> [key ..]: how deep a shoe or a hand lies in a pad, in mm (31 Dec 2026). The check of free.py lets every pad press 25 mm in: right for a seat or a back, wrong for a shoe or a hand (the toes of the Copenhagen plank were 19 mm in the bench). Limit here: 8 mm. One line for each film is added to ../padfeet.txt; it draws nothing and changes no recipe."""
import sys,io,contextlib,subprocess
OUT_="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/padfeet.txt"
def line_(t):
    with open(OUT_,"a",encoding="utf8") as o_: o_.write(t+"\n")
TRY_=[x for x in sys.argv[1:] if x.startswith("try=")]; sys.argv=[x for x in sys.argv if not x.startswith("try=")]   # try={..}: as in free.py, for a test
if len(sys.argv)>2:
    for k_ in sys.argv[1:]:
        r_=subprocess.run([sys.executable,"-X","utf8",__file__,k_],capture_output=True,text=True,encoding="utf8")
        if r_.returncode: line_(f"{k_} ERROR {(r_.stderr.strip().splitlines() or ['?'])[-1][:120]}")
    sys.exit()
k_=sys.argv[1]; sys.argv=["free.py",k_,"dry",*TRY_]; cap_=io.StringIO()
with contextlib.redirect_stdout(cap_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
names=np.where(isb,nm,"").astype(str); grp={}
for s in "LR":
    grp["shoe "+s]=isb&np.array([n.endswith("."+s) and n.startswith(("foot","toe")) for n in names]); grp["hand "+s]=isb&M_["hand."+s]
worst={}
for u in np.linspace(0,1,7):
    q=q_at(float(u)); P,I=FK.state(q); wh=lambda p:[a+b_ for a,b_ in zip(q["pt."+p["track"]],p.get("off",(0,0,0)))] if isinstance(p,dict) and "track" in p else p
    for p in S["machine"]["parts"]:
        if p.get("mat")!="pad" or p.get("hold") or p.get("held") or p["shape"]=="ball": continue
        for m in((1,-1) if p.get("mirror") else (1,)):
            for g,mk in grp.items():
                X=P[mk]
                if "a" in p: a,b_=(np.array(wh(p[k]),float)*[m,1,1] for k in "ab"); d=b_-a; l=max(1e-9,float(np.linalg.norm(d))); d=d/l; t=(X-a)@d; Y=np.stack([np.linalg.norm(X-a-t[:,None]*d,axis=1)-p["size"][0],np.abs(t-l/2)-l/2],1); v=float((np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0)).min())
                else: v=float(BG.box(X,pk.M4(tuple(p.get("rot",(0,0,0))),np.array(wh(p["at"]),float)*[m,1,1]),p["size"]).min())
                if (g,p["name"]) not in worst or v<worst[g,p["name"]][0]: worst[g,p["name"]]=(v,round(float(u),2))
bad=[f"{g} in {n} {-v*1000:.0f} mm at {u}" for (g,n),(v,u) in worst.items() if v<-.008]; near=min((v for v,_ in worst.values()),default=9)
line_(f"{k_}{' (test)' if TRY_ else ''} {'LOOK '+'; '.join(sorted(bad)) if bad else 'ok'} "+(f"(deepest {-near*1000:.0f} mm)" if near<.5 else "(no shoe or hand near a pad)"))
