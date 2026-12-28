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
    TY=1.17
    def pch(x,y):   # a soft way through the points that never swings past one
        x,y=np.array(x,float),np.array(y,float); h=np.diff(x); d=np.diff(y)/h; m=np.zeros(len(x))
        for i in range(1,len(x)-1):
            if d[i-1]*d[i]>0: a,b=2*h[i]+h[i-1],h[i]+2*h[i-1]; m[i]=(a+b)/(a/d[i-1]+b/d[i])
        def f(t): i=int(min(len(h)-1,max(0,np.searchsorted(x,t)-1))); s=(t-x[i])/h[i]; return float((2*s**3-3*s*s+1)*y[i]+(s**3-2*s*s+s)*h[i]*m[i]+(3*s*s-2*s**3)*y[i+1]+(s**3-s*s)*h[i]*m[i+1])
        return f
    # v, dive, low, up, end, back, back 2, v: heel height, hip bend, height of the shoulders, five back joints (low to high), neck, head, way of the elbows, shoulder blade; then the first guess of the solver
    HK_=dict(fp=[46,48,52,54,56,54,50,46],fx=[96,74.6,13,-2,-21,41,73,96],sz=[.450,.335,.223,.33,.5695,.549,.542,.450],s5=[0,0,0,-4,-9,-7,-1,0],s4=[0,0,0,-5,-10,-8,-1,0],s3=[0,0,0,-5,-9,-7,-1,0],s2=[0,0,0,-4,-7,-5,-1,0],s1=[0,0,0,-2,-4,-3,0,0],nk=[2,-6,-20,-14,-8,-5,-1,2],hd=[2,-6,-18,-14,-10,-5,-1,2],px=[.8,.8,.7,.5,.6,.7,.8,.8],py=[.3,.1,-.15,-.4,-.5,-.3,0,.3],cl=[4,2,0,0,0,4,5,4],
        r1=[.59,.41,.27,.23,.22,.28,.49,.59],r2=[.88,.726,.478,.24,.233,.52,.847,.88],le=[138,132.6,113,83,64,78,115.7,138],an=[-18,-21.7,-26.6,-30.7,-20,-13,-7.3,-18]); HF={k:pch(range(8),v) for k,v in HK_.items()}
    def hp(t):
        g=lambda k:HF[k](t); return dict(root=[0,g("r1"),g("r2")],lean=g("le"),leg=dict(flex=g("fx"),knee=4,ankle=g("an"),toes=-g("fp"),out=.4),vars={"root.1":g("r1"),"root.2":g("r2"),"lean":g("le"),"leg.ankle":g("an"),"leg.toes":-g("fp"),"leg.turn":0.},goal=[["toe.L",0,.115],["shs",2,g("sz")],["toe.L",1,TY],["toe.L",2,.0335],["sole.L",0,0],["foot.L",0,g("fp")]],hand=[.26,-.10,-.0005],**PALM,pole=[g("px"),g("py"),-1],bones={**{f"spine0{k}":[g(f"s{k}"),0,0] for k in range(1,6)},"neck01":[g("nk"),0,0],"head":[g("hd"),0,0],"clavicle.L":[g("cl"),0,0]})
    NH=28
    CH["hindu_push_up"]=C_("Hindu Push-Up","chest","front_delts triceps",80,7,[[0,"v"],[1.1,"low","linear"],[2.2,"end","linear"],[2.7,"end"],[4.2,"v2"],[4.5,"v2"]],J(NH+1),{f"p{i}":hp(7*i/NH) for i in range(NH+1)},at={"v":0,"low":2/7,"end":4/7,"v2":1},plant=True,us=[0,1/7,2/7,3/7,4/7,5/7,6/7],env={"FA_TRI":"1"},**QUAD)
