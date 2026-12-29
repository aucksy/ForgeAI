# wri.py <key> <u..>: bend of the left wrist in the plane of the forearm lift (y,z) and to the side (x), and the angle of the plate a->b axis
import sys,io,contextlib
k_=sys.argv[1]; us=[float(x) for x in sys.argv[2:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for u in us:
    q=q_at(u); FK.state(q); e,w,k3=(np.array(b.head(n)) for n in("lowerarm01.L","wrist.L","finger3-1.L")); f,h=un(w-e),un(k3-w)
    an=lambda v: math.degrees(math.atan2(v[2],-v[1])); a=np.array(q["pt.a"])-np.array(q["pt.b"]) if "pt.a" in q else np.zeros(3)
    print("u",u,"forearm up",round(an(f),1),"hand up",round(an(h),1),"bend",round(an(h)-an(f),1),"side f,h",round(math.degrees(math.asin(f[0])),1),round(math.degrees(math.asin(h[0])),1),"all",round(math.degrees(math.acos(min(1,f@h))),1),"plate axis up",round(an(a),1),"wrist",np.round(w,3),"k3",np.round(k3,3))
