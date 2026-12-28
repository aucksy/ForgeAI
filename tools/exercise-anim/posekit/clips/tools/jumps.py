"""jumps.py <key> [n]: the n places where a skin point changes its step most from frame to frame (the number "no jump"), with the part of the body, its place and the place on the path"""
import sys,io,contextlib,re,time
KEY_=sys.argv[1]; NN=int(sys.argv[2]) if len(sys.argv)>2 else 6; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO(); src=open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read()
with contextlib.redirect_stdout(o): exec(compile(src,"free.py","exec"),globals())
t0=time.time(); n=int(round(K_[-1][0]*30)); PP=[np.asarray(FK.state(q_at(u_at(f/30)))[0])[isb] for f in range(n)]; nm=top[isb]
r=[]
for f in range(2,n):
    d=np.linalg.norm(PP[f]-2*PP[f-1]+PP[f-2],axis=1); j=int(d.argmax()); r.append((float(d[j]),f,nm[j],PP[f][j].round(3).tolist(),(PP[f-1][j]-PP[f-2][j]).round(3).tolist(),(PP[f][j]-PP[f-1][j]).round(3).tolist()))
print(KEY_,n,"frames",round(time.time()-t0),"s; limit",(LIM.get(KEY_) or {}).get("jump",".012"))
for v,f,b_,p,a,c in sorted(r,reverse=True)[:NN]: print("  %.4f frame %d u %.3f %s at %s step %s -> %s"%(v,f,u_at(f/30),b_,p,a,c))
