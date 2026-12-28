"""armscan.py <key> <pose> '<json>' ['<json>' ..]: for each change of one pose, at its place: how deep both arms are in the trunk, hand off its place, elbow bend. One process (28 Dec 2026)."""
import sys,io,contextlib,json
KEY_,PO,TR=sys.argv[1],sys.argv[2],sys.argv[3:]; SRC=compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec")
for t in TR:
    sys.argv=["free.py",KEY_,"dry","try="+json.dumps({"poses":{PO:json.loads(t)}})]; o=io.StringIO(); g={"__name__":"x"}
    with contextlib.redirect_stdout(o): exec(SRC,g)
    q=g["q_at"](g["C"].get("at",{}).get(PO,0)); P,I=g["FK"].state(q); b=g["b"]; r=g["FC"].frame(P,b.F[g["isb"][b.F].all(1)],g["REST"],g["M_"],g["SETS"],I)
    print(t,{k:round(float(r[k]),4) for k in("arm_trunk.L","arm_trunk.R","arm_leg.R","arm_leg.L","fore_upper.R","elbow.R","wrist.R") if k in r},"hand R",[round(float(x),3) for x in q["hand.R"][:3]],"fist is at",[round(float(x),3) for x in I["R"]["hand"]] if "hand" in I["R"] else list(I["R"]),flush=True)
