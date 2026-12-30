"""ppfold.py '[list]' ..: push press over time: is the hand on the bar, elbow fold, elbow against the hand, wrist bent back (+) / sideways (30 Dec 2026)."""
import sys,io,contextlib,os
os.environ["PPV"]=sys.argv[1]; sys.argv=["free.py","push_press","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
un_=lambda v:v/np.linalg.norm(v)
for t in [0,.86,.95,1.0,1.05,1.1,1.15,1.2,1.3,1.4,1.6,1.8,2.4,3.2,3.4,3.55,3.7,3.8,3.9,4.0,4.1,4.2,4.3,4.9]:
    q=q_at(t/5.4); FK.trunk(q,False); L=FK.arm_(q["hand.L"],q.get("aim.L")); h=np.array(q["hand.L"][:3]); e,w=L["elbow"],L["wrist"]; f=b.head("finger3-1.L"); a,c=un_(w-e),un_(f-w); s1=lambda v:math.degrees(math.atan2(v[1],v[2])); s2=lambda v:math.degrees(math.atan2(v[0],v[2]))
    print("t %.2f off %.0f mm fold %.0f elbow x %.3f (hand %.2f) in front of the bar %.1f cm | wrist %.0f back %.0f side %.0f twist %.0f | forearm lean side %.0f fwd %.0f"%(t,L["hand_mm"],L["elbow_bend"],e[0],h[0],100*(h[1]-e[1]),math.degrees(math.acos(a@c)),s1(c)-s1(a),s2(c)-s2(a),L["twist"],s2(a),s1(a)))

nm_=np.where(pk.isb,pk.nm,"").astype(str)
for t in (0,.86):
    P,I=FK.state(q_at(t/5.4)); h=np.array(q_at(t/5.4)["hand.L"][:3]); m=pk.isb&(np.abs(P[:,0])<.26)&~np.char.startswith(nm_,"finger")&~np.char.startswith(nm_,"wrist")&~np.char.startswith(nm_,"lowerarm")&~np.char.startswith(nm_,"metacarpal"); d=np.hypot(P[:,1]-h[1],P[:,2]-h[2])-.014; r=[]
    for x in (0,.05,.10,.14,.17,.20,.23):
        k=m&(np.abs(P[:,0]-x)<.018); j=np.where(k)[0]
        if len(j): i=j[np.argmin(d[j])]; r.append("x %.2f: %.1f cm (%s)"%(x,100*d[i],nm_[i]))
    print("bar to the skin at t",t,"|".join(r))
