"""kneeline.py <key>: which knee direction puts the knee over the toe line, at each depth, against what the recipe gives"""
import sys; sys.argv=[sys.argv[0],sys.argv[1],"dry"]
exec(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/squats.py",encoding="utf8").read().split('if __name__==')[0])
import numpy as np
for w in np.linspace(0,1,11):
    p=1-(1-w)**2; a,z=PO["start"],PO["end"]; l=mix(a["root"]["rot"],z["root"]["rot"],p)[0]; loc,H,Kn,m=legs(l,mix(a["root"]["loc"],z["root"]["loc"],w)[2],np.array(CA["at"]),CA["y"]); have=a["carry"]["knee"]+(z["carry"]["knee"]-a["carry"]["knee"])*p; r=math.radians(have); K2,_=bend(H,A,L1,L2,np.array([math.sin(r),-math.cos(r),0.])); d=K2-A
    print(round(w,1),"p",round(p,2),"wanted",round(math.degrees(m),1),"have",round(have,1),"hip-knee",round(float(K2[2]-H[2]),2),"out",round(math.degrees(math.atan2(d[0],-d[1]))-TOE,1),"knee fwd of ankle",round(float(-d[1]),3),"side",round(float(np.cross(TD,d)[2]),3))
