"""zoom.py <key> <L|R|head|hips|x,y,z> <size m> <yaw:pitch,..> <u> [u ..]: near sketch of one place of a clip -> free/<key>_zoom.png (28 Dec 2026). Give yaw:pitch with "=" before a minus: "=-50:10"."""
import sys,io,contextlib
A_=sys.argv; k,wh_,sp_,yp,us_=A_[1],A_[2],float(A_[3]),[tuple(float(v) for v in x.split(":")) for x in A_[4].lstrip("=").split(",")],[float(x) for x in A_[5:]]; sys.argv=["free.py",k,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
body_=painted(3); ro=[]
for y,p in yp:
    r_=[]
    for u in us_:
        P,I=FK.state(q_at(u)); c=np.array(I[wh_]["hand"],float) if wh_ in("L","R") else (b.head("head") if wh_=="head" else (np.array(I["L"]["hip"])+I["R"]["hip"])/2 if wh_=="hips" else np.array([float(v) for v in wh_.split(",")])); c=np.asarray(c,float)[:3]*([-1,1,1] if wh_=="R" and c[0]>0 else [1,1,1]); r_.append(K.draw(scene(body_,u),y,p,c,sp_,480))
    ro.append(np.hstack(r_))
K.cv2.imwrite(HERE+"free/"+A_[1]+"_zoom.png",np.vstack(ro)); print("done")
