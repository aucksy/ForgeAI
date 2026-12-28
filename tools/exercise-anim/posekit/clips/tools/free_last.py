"""free_last.py: the last clips (28 Dec 2026), for free.py: ball knee tuck, Hindu push-up, burpee, wrist and finger moves, get-up, swimming. Cards: REVIEW-2026-12-27/experts/new2.md. The left side is the one the camera sees; head at -y when the body faces the floor."""
import math, numpy as np
from free_machines import box,rod,P,two
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
TH,SHN,TR=.4705,.4486,.4840   # hip-knee, knee-ankle, middle of the shoulders - middle of the hips
def add(CH,C_,LEG,NECK,QUAD):
    J=lambda n:[f"p{i}" for i in range(n)]; U=lambda a,b,c,d,s="start",e="end":[[0,s],[a,e],[a+b,e],[a+b+c,s],[a+b+c+d,s]]; AT={"start":0,"end":1}; HD={"neck01":[-4,0,0],"head":[-4,0,0]}
    PALM=dict(aim=[-.0954,.9075,.4091],handle=[-.9945,-.1045,0]); DN=dict(aim=[0,.9125,.4091],handle=[-1,0,0])
    # ==== ball knee tuck: hands on the floor, the ball rolls from the middle of the shins to the tops of the feet; the lower legs always lie on the ball
    RB=.26; HY=-.10; SY,SZ=-.084,.570; C0=.29; RS_=lambda u:float(np.interp(u,[0,.25,.5,.75,1],[.012,.006,.008,.006,.024]))   # RS = the thickness of the leg over the ball
    def kt(u,y0=None):   # y0 = place of the ball at the start; the ball rolls on the floor and under the leg (5 cm of help at the end, where the foot is thinner than the shin)
        hz=.590+.115*u; hy=SY+math.sqrt(TR**2-(hz-SZ)**2); th=rad(6.4+88.6*u); ky=hy+TH*math.cos(th); kz=hz-TH*math.sin(th); lo,hi=-5.,70.; R=RB+RS_(u)
        for _ in range(40):
            t=(lo+hi)/2; c,s_=math.cos(rad(t)),math.sin(rad(t)); by=ky+C0*c+R*s_ if y0 is None else (ky+(C0+.05*u+y0-RB*rad(t))*c+R*s_)/(1+c); d=(by-R*s_-ky)/c
            if kz+d*s_<RB+R*c: lo=t
            else: hi=t
        return dict(hz=hz,ky=ky,t=t,az=kz+SHN*s_,by=by,hy=hy,kz=kz,d=d)
    Y0=kt(0)["by"]; kt0=kt; kt=lambda u:kt0(u,Y0)
    def ktp(i,n):
        u=i/n; k=kt(u); th=math.degrees(math.atan2(k["ky"]-k["hy"],k["hz"]-k["kz"])); return dict(root=[0,k["hy"],k["hz"]],lean=86+14*u,leg=dict(flex=max(0,100*u),knee=6+118*u,ankle=50,toes=12),vars={"root.1":k["hy"],"root.2":k["hz"],"lean":86+14*u,"leg.flex":100*u,"leg.knee":6+118*u},goal=[["shs",1,SY],["shs",2,SZ],["hip.L",2,k["hz"]],["knee.L",1,k["ky"]],["ankle.L",2,k["az"]]],hand=[.235,HY,-.0005],**PALM,pole=[.8,-.15,-1],bones={**HD,"clavicle.L":[4,0,0],"spine04":[3*u,0,0],"spine03":[3*u,0,0]})
    BK=[(i/8,kt(i/8)) for i in range(9)]
    def btr(q,I):   # the ball lies under the lower leg: u from the knee's place
        y=float(I["L"]["knee"][1]); u=float(np.interp(-y,[-k["ky"] for _,k in BK],[a for a,_ in BK])); return {"c":[0,kt(u)["by"],RB]}
    CH["stability_ball_knee_tuck"]=C_("Stability Ball Knee Tuck","abs","front_delts",82,7,U(1.0,.5,2.0,.3),J(9),{f"p{i}":ktp(i,8) for i in range(9)},at=AT,plant=True,env=LEG,track=btr,machine=[dict(name="ball",shape="ball",size=[RB],at=P("c"),mat="pad")],**QUAD)
    # ==== Hindu push-up: V, dive with the chest close to the floor, up with straight arms and low hips, back to the V. Hands and toes never move
    TY=1.10
    def hp(sh,fp,lean,y,z,flex,sp=(0,0,0,0,0),nk=(-4,-4),pole=(.8,-.15,-1),fix=False,cl=0):   # sh = shoulders (y, z); fp = how high the heel is (degrees); fix = the hip bend is given and the shoulders' y follows
        v={"root.1":y,"root.2":z,"lean":lean,"leg.flex":flex,"leg.ankle":-20,"leg.toes":-fp}; g=[["shs",1,sh[0]],["shs",2,sh[1]],["toe.L",1,TY],["toe.L",2,.0335],["sole.L",0,0],["foot.L",0,fp]]
        if fix: v.pop("leg.flex"); g=g[1:]
        return dict(root=[0,y,z],lean=lean,leg=dict(flex=flex,knee=4,ankle=-20,toes=-fp,out=1),vars=v,goal=g,hand=[.26,-.10,-.0005],**PALM,pole=list(pole),bones={**{f"spine0{5-i}":[sp[i],0,0] for i in range(5)},"neck01":[nk[0],0,0],"head":[nk[1],0,0],"clavicle.L":[cl,0,0]})
    HV=hp((.254,.452),24,139,.62,.80,95,nk=(2,2),pole=(.8,.3,-1),cl=4)
    HP={"v":HV,"a":hp((.06,.33),36,122,.45,.62,62,pole=(.8,.1,-1)),"low":hp((-.155,.195),50,100,.30,.40,25,nk=(-8,-8),pole=(.7,-.15,-1)),"b":hp((-.25,.30),62,82,.22,.27,-6,(-4,-5,-5,-4,-2),(-10,-10),fix=True,pole=(.5,-.4,-1)),
        "end":hp((-.125,.560),72,66,.22,.20,-12,(-9,-10,-9,-7,-4),(-8,-10),pole=(.6,-.5,-1)),"c":hp((-.20,.552),62,74,.25,.42,6,(-1,-1,-1,0,0),(-5,-5),fix=True,pole=(.7,-.3,-1),cl=4),"d":hp((.05,.545),42,105,.45,.70,55,pole=(.8,0,-1),nk=(-1,-1),cl=5),"v2":HV}
    CH["hindu_push_up"]=C_("Hindu Push-Up","chest","front_delts triceps",80,7,[[0,"v"],[1.0,"low","linear"],[2.0,"end","linear"],[2.5,"end"],[4.0,"v2"],[4.3,"v2"]],["v","a","low","b","end","c","d","v2"],HP,at={"v":0,"low":2/7,"end":4/7,"v2":1},mono=True,plant=True,us=[0,1/7,2/7,3/7,4/7,5/7,6/7],env={"FA_TRI":"1"},**QUAD)
