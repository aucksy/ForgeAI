"""replay_legs.py <leg_press|leg_extension>: puts the kit's knee where the cloud log of round-a had it (NUM lines) and measures both with the same lines: old = the cloud's knee, new = the kit's own."""
import sys,json; key=sys.argv[1]; H_="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; sys.argv=["legs.py",key,"dry"]
exec(compile(open(H_+"tools/legs.py",encoding="utf8").read(),"legs","exec"),globals())
SHOW=("seat","seat_thigh","belly_thigh","calf_thigh","knee_out","pad_hips","pad_back","heel","ball","thigh_up","knee_bend")
for l in open(H_+f"round-a/{key}/{key}.numbers.log",encoding="utf8"):
    if not l.startswith("NUM"): continue
    c=json.JSONDecoder().raw_decode(l[4:])[0]; w=round(depth(c["f"]/30),6)
    if c["f"]%27: continue
    for who in("cloud","kit with the cloud's knee","kit"):
        if who=="cloud": r=c
        else:
            q=q_at(w); q["knee"]=c["knee"] if "cloud" in who else q["knee"]; P,I=pose14(q); P=bighead(P); h=b.head; cc=np.array(q["bar"]); J=dict(L=[h(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[cc+[BAR["grip_x"],0,0]])
            r=BG.legs_frame(P,b.F,part,fg,FT,h("foot.L"),q["frot"],{"L":SETS},J,BAR,cc,both(standing()),(h("spine05"),h("neck01")),(h("upperleg01.L"),h("lowerleg01.L")),FOLD)
        print(c["f"],who.ljust(26),{k:round(r[k],4) for k in SHOW if k in r},"knee",[round(float(x),3) for x in r["knee"]])
