"""ppaim.py: push press start with a fixed direction of the fist: where can the elbow be? bar height above the shoulder joint, shoulders forward / up, grip (30 Dec 2026)."""
import sys,io,contextlib,os,itertools
os.environ["PPV"]="[0.135,0.068,0.0,0.4,0.31,12,13,-12,0,5]"; sys.argv=["free.py","push_press","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
q=q_at(0); un_=lambda v:v/np.linalg.norm(v); base=np.array(q["hand.L"],float); y0,z0=base[1]+.135,base[2]-.068; R=[]
for cx,cz in itertools.product((4,12,22),(0,6,14)):
  Q=copy.deepcopy(q); Q["bone:clavicle.L"]=[cx,0,cz]; Q["bone:clavicle.R"]=[cx,0,cz]; FK.trunk(Q,False); M_0=b.M.copy(); S=b.head("upperarm01.L"); S=np.array(S)
  for g,rb,rz,al in itertools.product((.27,.30,.33),(.12,.14),(.07,.09,.11),(-60,-40,-20,0)):
    for th in range(-60,61,20):
        for out in (0,.5,1.2):
            t=math.radians(th); a_=math.radians(al); h=base.copy(); h[:3]=[g,y0-rb,z0+rz]; h[6:9]=[out,-math.sin(t),-math.cos(t)]; b.M=M_0.copy(); I=FK.arm_(h,[0,math.sin(a_),-math.cos(a_)])
            if I["hand_mm"]>3: continue
            e,w=I["elbow"],I["wrist"]; f=b.head("finger3-1.L"); a,c=un_(w-e),un_(f-w); s1=lambda v:math.degrees(math.atan2(v[1],v[2])); s2=lambda v:math.degrees(math.atan2(v[0],v[2]))
            R.append((g-e[0],h[1]-e[1],I["elbow_bend"],s1(c)-s1(a),s2(c)-s2(a),s2(a),cx,cz,al,g,rb,rz,th,out,e[0],I["twist"],100*(h[2]-S[2]),100*(S[1]-h[1])))
print(len(R)); ok=[r for r in R if r[2]<154]
ok.sort(key=lambda r:max(0,r[0]-.04)*100+max(0,-.02-r[0])*100+max(0,.01-r[1])*70+max(0,r[1]-.07)*70+max(0,r[2]-148)*.3+max(0,abs(r[3])-35)*.12+max(0,abs(r[4])-12)*.12)
print("inside front fold back side leanside | clav fwd,up aim grip rb rz th out | elbow x twist | bar above / before the joint cm")
for r in ok[:30]: print("%.3f %.3f %.0f %.0f %.0f %.0f | %d %d %d %.2f %.2f %.2f %d %.1f | %.3f %.0f | %.1f %.1f"%r)
