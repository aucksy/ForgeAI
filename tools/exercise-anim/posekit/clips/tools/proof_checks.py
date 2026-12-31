"""proof_checks.py <tool> <key> <old bar_gaps.py> [step]: point 15 of the plan (31 Dec 2026). Runs the tool that made a passed recipe, "dry" (writes no recipe). Each time the tool calls a function of the NEW bar_gaps.py, the function of the OLD file (commit 123774717) gets the same input, and the two answers are compared:
a line "CHECK" that is in the old answer must be in the new one with the same result; more lines are allowed. Prints one line."""
import sys,importlib.util,runpy,types,io,contextlib,copy,json,numpy as np
TOOL,KEY,OLD=sys.argv[1:4]; STEP=(sys.argv[4:] or ["6"])[0]; TRY=[x for x in sys.argv[5:] if x.startswith("try=")]; H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/"
NEWP="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/pipeline/forgeanim"; sys.path[:0]=[NEWP,H]
import bar_gaps as BG
sp=importlib.util.spec_from_file_location("bar_gaps_old",OLD); OB=importlib.util.module_from_spec(sp); sp.loader.exec_module(OB)
OB.TRAP=BG.TRAP   # the tool fills this table at the start (size of the trap bar): both files must see it
calls={}; diff={}; more=set(); depth=[0]
def num(v): return isinstance(v,(int,float,np.floating,np.integer,bool,np.bool_))
def same(a,z):
    if num(a) and num(z): return abs(float(a)-float(z))<1e-5 or (a!=a and z!=z)
    if isinstance(a,np.ndarray) or isinstance(z,np.ndarray): a,z=np.asarray(a),np.asarray(z); return a.shape==z.shape and bool(np.allclose(a,z,atol=1e-5,equal_nan=True)) if a.dtype!=object else str(a)==str(z)
    if isinstance(a,dict): return isinstance(z,dict) and all(k in z and same(a[k],z[k]) for k in a)
    if isinstance(a,(list,tuple)): return isinstance(z,(list,tuple)) and len(a)==len(z) and all(same(x,y) for x,y in zip(a,z))
    return a==z
def lines(r): return isinstance(r,list) and r and all(isinstance(x,tuple) and len(x)==3 and isinstance(x[0],str) for x in r)
def wrap(n,new,old):
    def f(*a,**k):
        if depth[0]: return new(*a,**k)
        depth[0]=1
        try:
            a=tuple(list(x) if type(x).__name__ in('dict_values','dict_keys','dict_items','generator','map','zip') else x for x in a); a0,k0=copy.deepcopy(a),copy.deepcopy(k); r=new(*a,**k)
            try: o=old(*a0,**k0)
            except Exception as e: diff.setdefault(n,"old broke: "+repr(e)[:90]); return r
            calls[n]=calls.get(n,0)+1
            if lines(o) and isinstance(r,list):
                R={x[0]:x for x in r}
                for x in o:
                    if x[0] not in R: diff.setdefault(n+": line gone: "+x[0][:70],1)
                    elif bool(R[x[0]][2])!=bool(x[2]) or not same(x[1],R[x[0]][1]): diff.setdefault(f"{n}: {x[0][:70]}: old {str(x[1])[:40]} {bool(x[2])}, new {str(R[x[0]][1])[:40]} {bool(R[x[0]][2])}",1)
                more.update(x[0][:60]+("" if x[2] else " = FAIL") for x in r if x[0] not in {y[0] for y in o})
            elif not same(o,r): diff.setdefault(n+": other numbers",1)
            return r
        finally: depth[0]=0
    f.__name__=n; f.__signature__=__import__("inspect").signature(new); f.__wrapped__=new; return f
for n,v in list(vars(BG).items()):
    if isinstance(v,types.FunctionType) and v.__module__=="bar_gaps" and isinstance(getattr(OB,n,None),types.FunctionType): setattr(BG,n,wrap(n,v,getattr(OB,n)))
sys.argv=[H+TOOL+".py",KEY,"dry","check="+STEP]+(["check"] if TOOL=="relatives" else [])+TRY; out=io.StringIO(); err=""
real=open; G={}
def guard(p,m="r",*a,**k):
    if any(c in m for c in "wa+") : return io.StringIO() if "b" not in m else io.BytesIO()   # this proof writes nothing
    return real(p,m,*a,**k)
import builtins; builtins.open=guard
try:
    with contextlib.redirect_stdout(out): G=runpy.run_path(H+TOOL+".py",run_name="__main__")
except SystemExit: pass
except Exception as e: err=repr(e)[:200]
builtins.open=real; t=out.getvalue(); F=[l[11:90] for l in t.splitlines() if l.startswith("CHECK FAIL")]
git=json.load(open(NEWP+"/../../specs/"+KEY+".json",encoding="utf8")); rec=json.loads(json.dumps(G["S"])) if "S" in G else None; recipe="not read" if rec is None else "as in Git" if rec==git else "not as in Git: "+", ".join(k for k in {**git,**rec} if git.get(k)!=rec.get(k))[:120]
chk={n:c for n,c in calls.items() if n.endswith("checks")}
print(json.dumps(dict(key=KEY,tool=TOOL,result="BROKE" if err else "NO CHECK" if not chk else "DIFFERENT" if diff else "same",checks=chk,functions=len(calls),recipe=recipe,diff=list(diff)[:8],new_lines=sorted(more),fails_now=F[:6],err=err),ensure_ascii=False))
