"""backline.py <key> <u ..>: how hollow is the low back of a body that lies face down (30 Dec 2026, RKC plank). Exact side view, upper outline: line from the upper back to the top of the buttocks, deepest place under it (cm)."""
import sys,io,contextlib,numpy as np
A_=sys.argv; k,us_=A_[1],[float(x) for x in A_[2:]]; sys.argv=["free.py",k,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
body_=painted(3); SP=1.2; N_=960
for u in us_:
    P,I=FK.state(q_at(u)); c=(np.array(I["L"]["hip"],float)+I["R"]["hip"])/2; c=c[:3]-[0,.2,0]; im=np.asarray(K.draw(scene(body_,u),90,0,c,SP,N_))[:,:,:3].astype(int); m=im.min(2)<245; top=np.where(m.any(0),m.argmax(0),N_).astype(float); h=-top*SP/N_*100   # cm
    x0=int(N_*(.5+.2/SP)); a,b_=x0-int(.52/SP*N_),x0+int(.12/SP*N_); best=(0,0,0,0)   # the hip joint is at x0
    for i in range(a,x0-int(.22/SP*N_),4):
        for j in range(x0-int(.10/SP*N_),b_,4):
            l=np.linspace(h[i],h[j],j-i+1); d=l-h[i:j+1]
            if d.min()>-.35 and d.max()>best[0]: best=(d.max(),i,i+int(d.argmax()),j)
    cm=lambda x:round((x-x0)*SP/N_*100,1); print("u",u,"hollow cm %.1f"%best[0],"| from the hip joint, cm to the feet: upper back",cm(best[1]),"waist",cm(best[2]),"buttocks",cm(best[3]),"| buttocks over the upper back %.1f"%(h[best[3]]-h[best[1]]),flush=True)
