"""free_hinge.py: hinges, rows with the end of a bar, back extensions (28 Dec 2026), for free.py. Card group F of REVIEW-2026-12-27/experts/new2.md.
Joints from the root at lean 0: hips (-.054, +.012), middle of the shoulders (-.079, +.483); ankle .074 over the floor, shin .45, thigh .47; a straight arm = .637 from the shoulder to the grip."""
import math, numpy as np
from free_machines import box,rod,P,two
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
sm=lambda a,b,v:(lambda x:x*x*x*(x*(6*x-15)+10))(min(1,max(0,(v-a)/(b-a))))
def root(hy,hz,l): c,s=math.cos(rad(l)),math.sin(rad(l)); return [0,hy+.054*c+.012*s,hz-.012*c+.054*s]   # from the hips to the root
def shs(hy,hz,l): c,s=math.cos(rad(l)),math.sin(rad(l)); return np.array([hy-.471*s-.025*c,hz+.471*c-.025*s])   # from the hips to the middle of the shoulders (y, z)
def hips(tb,sh,dx,y=0.,z=.074):
    """hips over a foot that stands: thigh leans back tb, shin leans forward sh, dx = how far the foot is outside the hip joint"""
    a=.4705*math.cos(rad(tb))+.4486*math.cos(rad(sh)); b=.4705*math.sin(rad(tb))-.4486*math.sin(rad(sh)); d=math.hypot(a,b); k=math.sqrt(1-(dx/d)**2); return y+b*k,z+a*k
def hang(th,l,n,x):   # hold = [out, forward, up] in the trunk's frame of arms n long that point th degrees forward of straight down in the room
    a=rad(th+l); return [x,n*math.sin(a),-n*math.cos(a)]
def add(CH,C_,LEG,NECK,CROSS,EAR,PLATE,LATS):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; J=lambda n:[f"p{i}" for i in range(n)]; HAM={**LEG,"FA_HAM":"1"}
    import os; FLB={"spine03":[-2,0,0],"spine02":[-3,0,0]}; CA,ZA,CB,ZB,XB=map(float,os.environ.get("CLV","-11.2,0,-9.5,0,.046").split(",")); LA,HA,LB,HB,HT,HE=map(float,os.environ.get("SWG","0,1.5,6,6,46.5,7.5").split(",")); NA,PA,NB,PB=map(float,os.environ.get("ELB",".6275,-.6,.619,-.45").split(","))   # 31 Dec 2026: flat back as in the deadlifts (T/backflat.py: bend -5, shoulders behind the line of the spine)
    # ---- kettlebell swing: the hips snap first, the arms are ropes, the bell floats up
    def ks(u):
        eo=lambda b:(lambda x:x*(2-x))(min(1,u/b)); ei=max(0,(u-.15)/.85)**2; tb,sh=20.5*(1-eo(.80))+1.2,3.5*(1-eo(.80))+1.5; l=(62+LA)*(1-eo(.88)); hy,hz=hips(tb,sh,.175); th=(22+HA+HT*ei)-l; return dict(root=root(hy,hz,l),lean=l,foot=[.302,0,.074,0,0,22,0],knee=[.56,-.90,0],hold=hang(th,l,NA,.045),handle=[-1,0,0],pole=[.8,PA,0],bones={**NECK,**FLB,"clavicle.L":[CA,-13*(1-u),ZA],"neck01":[-5*(1-u),0,0],"head":[-6*(1-u),0,0]})
    def kt(q,I):
        h=np.asarray(q["hand.L"][:3],float)*[0,1,1]; s=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2*[0,1,1]; d=un(h-s); g=lambda k,x=0:(h+d*k+[x,0,0]).tolist(); return {"b":g(.165),"hl":g(0,.088),"hr":g(0,-.088),"kl":g(.09,.062),"kr":g(.09,-.062)}
    CH["kettlebell_swing"]=C_("Kettlebell Swing","glutes hamstrings","lower_back abs",82,8,[[0,"start"],[.70,"end"],[.80,"end"],[1.60,"start"]],SE,{},fn=ks,parts=5,knots=49,at={"start":0,"end":1},env=HAM,track=kt,place="free",hand="bar",
        machine=[rod("handle",P("hl"),P("hr"),.0165,"iron",held=True)]+[rod("horn "+s,P("h"+s.lower()),P("k"+s.lower()),.0155,"iron",held=True) for s in "LR"]+[dict(name="bell",shape="ball",size=[.098],at=P("b"),mat="iron")])
    # ---- cable pull-through: hips back, the rope draws the straight arms between the legs
    PL=np.array([0,1.22,.17])
    def pt(u):
        tb,sh=21*u+2.5,1.5-1.5*u; l=(68+LB)*u; hy,hz=hips(tb,sh,.219); th=25+HB-(54+HE)*u; return dict(root=root(hy,hz,l),lean=l,foot=[.338,0,.074,0,0,23,0],knee=[.57,-.84,0],hold=hang(th,l,NB,XB),square=True,handle=[0,-math.cos(rad(th)),math.sin(rad(th))],pole=[1,PB,0],bones={**NECK,**FLB,"clavicle.L":[CB,-9,ZB],"neck01":[-5*u,0,0],"head":[-6*u,0,0]})
    def rope(q,I):
        o={}; l,r=(np.array(q["hand."+s][:3])*[m,1,1] for s,m in(("L",1),("R",-1))); m=(l+r)/2; k=m+un(PL-m)*.24; o["k"]=k.tolist()
        for s,h,m_ in(("l",l,1),("r",r,-1)):
            d=un(q["hand."+s.upper()][3:6])*[m_,1,1]; d=d*(1 if d[1]>0 else -1); o[s+"t"]=(h+d*.055).tolist(); o[s+"e"]=(h-d*.060).tolist()   # d = to the rear end of the grip, there the rope goes on
        return o
    CH["cable_pull_through"]=C_("Cable Pull-Through","glutes","hamstrings lower_back",82,8,U(2.0,.2,1.1,.6),J(5),{f"p{i}":pt(i/4) for i in range(5)},at={"start":0,"end":1},env=HAM,track=rope,place="free",hand="bar",
        machine=[box("column",[.09,.09,2.10],[0,1.36,1.05]),box("base",[.60,.50,.05],[0,1.42,.025]),box("arm",[.05,.12,.05],[0,1.28,.17]),rod("wheel",[-.016,1.235,.165],[.016,1.235,.165],.045,"chrome"),rod("cable",PL.tolist(),P("k"),.006,"iron")]+[rod("rope "+a,P("k"),P(b+"t"),.012,"iron",hold=True) for a,b in(("L","l"),("R","r"))]+[rod("rope end "+a,P(b+"t"),P(b+"e"),.014,"iron",hold=True) for a,b in(("L","l"),("R","r"))]+[rod("knob "+a,P(b+"e"),P(b+"e",0,0,.02),.021,"iron",hold=True) for a,b in(("L","l"),("R","r"))])
    # ---- T-bar row: over the bar, a narrow handle under it; the bar turns round a joint on the floor behind
    import json,os; TV_=json.loads(os.environ.get("TBV","[59,0.01,0.350,-0.052,0.088,0.100]")); LN,TB_,SB=TV_[0],23.,7.; hy,hz=hips(TB_,SB,.13); S0=shs(hy,hz,LN); PV=np.array([1.46,.04]); BK=TV_[1]; h0=np.array([S0[0]+BK,S0[1]-math.sqrt(.632**2-BK**2)]); R0=float(np.linalg.norm(h0-PV))   # 29 Dec 2026: he stands further forward, so the pull ends at the belly and the plate stays in front of the chest, not under the chin
    def tr_(u,up=TV_[2]):   # 30 Dec 2026: 8 cm higher, the handle comes under the belly button (before, it stopped 8 to 14 cm lower); the small plate sits nearer to the handle, so it stays free of the ribs
        z=h0[1]+up*u; y=PV[0]-math.sqrt(R0*R0-(z-PV[1])**2); a=math.atan2(z-PV[1],PV[0]-y); return dict(root=root(hy,hz,LN),lean=LN,foot=[.23,0,.074,0,0,12,0],knee=[.21,-.98,0],hand=[.066,y,z],square=True,handle=[0,-math.cos(a),math.sin(a)],pole=[1.3,-.9,.8],bones={**NECK,"clavicle.L":[0,-12+24*u,0],"neck01":[-6,0,0],"head":[-8,0,0]})
    def tb_(q,I):
        h=np.asarray(q["hand.L"][:3],float)*[0,1,1]; p=np.array([0,*PV]); d=un(h-p); n=np.array([0,-d[2],d[1]]); n=n if n[2]>0 else -n; g=lambda k,m=TV_[3]:(h+d*k+n*m).tolist(); p_=TV_[5]; return {"s":g(p_-.075),"e":g(p_+.16),"c":g(p_-.040),"c2":g(p_-.020),"p":g(p_),"q":g(p_+.070),"u":g(0),"v1":(h+d*.055).tolist(),"v2":(h-d*.055).tolist()}
    CH["t_bar_row"]=C_("T-Bar Row","upper_back","lats biceps rear_delts",62,26,U(1.0,.4,1.9,.2),J(5),{f"p{i}":tr_(i/4) for i in range(5)},at={"start":0,"end":1},env=LATS,track=tb_,place="free",hand="bar",fill=.92,
        machine=[rod("bar",[0,*PV],P("s"),.014,"chrome"),rod("sleeve",P("s"),P("e"),.0245,"chrome"),rod("collar",P("c"),P("c2"),.036,"chrome"),rod("plate",P("p"),P("q"),TV_[4],"iron")]+two(lambda s,m:rod("grip "+s,P("v1",m*.066,0,0),P("v2",m*.066,0,0),.0155,"iron",hold=True))+[rod(f"grip link {s}{e}",P("v"+e,m*.066,0,0),P("u"),.011,"iron",hold=True) for s,m in(("L",1),("R",-1)) for e in "12"]+[box("floor joint",[.30,.34,.03],[0,PV[0]+.02,.015]),box("joint",[.07,.08,.06],[0,PV[0]+.02,.05])])
    # ---- Meadows row: side-on to the end of the bar, overhand on it, the right forearm on the right thigh; the bar turns round a joint far out to the left
    LM=78.; FF,FB=np.array([-.10,-.214]),np.array([.10,.455]); hzm=.805; Sm=shs(0,hzm,LM); PX=2.36
    x0,z0=.225,float(Sm[1])-.651; RM=math.hypot(PX-x0,z0-.05)
    # 30 Dec 2026: the free forearm lies ACROSS the top of the front thigh, 5 cm above the knee, the open hand hangs over the inner side of the knee (before, it hung in front of the knee with a fist: no support to see)
    # 30 Dec 2026, evening: in the film that forearm was hidden behind the thigh and the hand seemed to hang in the air; now the PALM lies on the top of the front thigh, just above the knee, fingers over its inner side, elbow out (ATHLEAN-X: "place your non-working hand on your forward thigh")
    import json as js_,os as os_; from free_hand import flat as FH2_; MR_=js_.loads(os_.environ.get("MRW","[0,-4,-3, 0.095,-0.343,0.606, -0.70,-0.33,-0.63, 1,-0.5,0.3, 14,20,12, 0.45,0.59,-0.67]"))
    fF,fN=un(MR_[6:9]),un(MR_[15:18]); fN=un(fN-fF*(fN@fF)); fQ,fB=FH2_("R",(np.array(MR_[3:6],float)-fN*.002).tolist(),fN.tolist(),fF.tolist(),tuple(MR_[12:15]))
    def md(u):
        z=z0+.355*u; x=PX-math.sqrt(RM*RM-(z-.05)**2); a=math.asin((z-.05)/RM); return dict(root=root(0,hzm,LM),lean=LM,footR=[-.115,FF[1],.074,0,0,-6,0],kneeR=[-.10,-1,0],footL=[.115,FB[1],.074+.0,0,0,14,0],kneeL=[.22,-1,0],handL=[x,float(Sm[0])+.02+.09*u,z],handleL=[-math.cos(a),0,math.sin(a)],poleL=[.8,-.6,.6],square=True,**fQ,poleR=MR_[9:12],bones={**NECK,**fB,"clavicle.L":[0,-12+24*u,0],"clavicle.R":MR_[:3],"neck01":[-6,0,0],"head":[-8,0,0]})
    def mt(q,I):
        h=np.asarray(q["hand.L"][:3],float); p=np.array([PX,h[1],.05]); d=un(p-h); g=lambda k:(h+d*k).tolist(); return {"e":g(-.05),"s":g(.36),"j":p.tolist(),"c":g(.135),"c2":g(.155),"p":g(.16),"q":g(.23)}
    CH["meadows_row"]=C_("Meadows Row","upper_back","lats rear_delts biceps",28,24,U(1.0,.4,1.9,.2),J(5),{f"p{i}":md(i/4) for i in range(5)},at={"start":0,"end":1},env=LATS,track=mt,place="free",hand="bar",fill=1.0,   # from the head side (30 Dec 2026, evening): the hand on the thigh, the grip and the elbow are seen; the long bar leaves the picture
        machine=[rod("bar",P("s"),P("j"),.014,"chrome",in_view=False),rod("sleeve",P("e"),P("s"),.0245,"chrome",hold="L"),rod("collar",P("c"),P("c2"),.036,"chrome"),rod("plate",P("p"),P("q"),.125,"iron")])
    # ---- 45-degree back extension: pads under the front of the thighs, rollers behind the ankles; only the hips fold
    HB=np.array([-.02,1.02]); ax=np.array([.7071,-.7071]); nb=np.array([-.7071,-.7071]); AB=HB+ax*.9177   # ax = from the hips to the heels, nb = to the front of the body
    at_=lambda t,n,x=0.:[x,*(float(v) for v in(HB+ax*t+nb*n))]
    BEN=[rod("front leg",at_(.16,.20),[0,-.10,.03],.03),box("base",[.09,1.35,.05],[0,.38,.025]),box("front foot",[.62,.09,.05],[0,-.26,.025]),box("rear foot",[.62,.09,.05],[0,1.02,.025]),rod("beam",at_(.10,.205),at_(1.02,.205),.032),box("foot plate",[.52,.36,.03],at_(.9177+.074+.017,.075),45,"iron"),rod("ankle roller",at_(.80,-.105,-.24),at_(.80,-.105,.24),.045,"pad"),*two(lambda s,m:rod("roller arm "+s,at_(.80,-.105,m*.25),at_(.88,.205,m*.25),.014)),rod("roller cross",at_(.88,.205,-.25),at_(.88,.205,.25),.016),*two(lambda s,m:box("pad "+s,[.17,.26,.09],at_(.185,.190,m*.10),135,"pad")),rod("pad cross",at_(.185,.215,-.12),at_(.185,.215,.12),.022)]
    def bx(u,arms):   # u = 0 low, 1 straight
        l=45+75*(1-u); return dict(root=root(float(HB[0]),float(HB[1]),l),lean=l,foot=[.115,float(AB[0]),float(AB[1]),45,0,8,0],knee=[.1,-.7,-.7],**{**arms,"bones":{**NECK,**arms.get("bones",{}),"neck01":[-3,0,0],"head":[-4,0,0]}})
    # the plate lies flat on the upper chest, the forearms lie folded over it, the left one higher; the fingers close round the far edges (29 Dec 2026: before, two open hands in the air under it)
    import json,os; FL_=json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/flathand.json"))["angles"]; HC=np.array([0,.1645,-.040]); CU=json.loads(os.environ.get("HCU","[62,34,14]"))
    HR_,HX_=json.loads(os.environ.get("HUGR","[0.150,-0.033]"))   # 30 Dec 2026: a plate of 28 cm, so that its edge shows in front of the near arm; the hands move out with the edge
    HL_=json.loads(os.environ.get("HUGL","[-0.085,0.14,0.012,0.10, 0.7,0.85,-0.75, 0.7,0.5,-0.35]"))   # height and way of the left hand, of the right hand; the elbows. The near (left) forearm lies LOW over the plate, so that the plate shows above it
    HUG=dict(flatL=dict(at="trunk",p=[-.060+HX_,.181,HL_[0]],n=[0,-1,0],f=[-.92,0,HL_[1]]),flatR=dict(at="trunk",p=[-.055+HX_,.181,HL_[2]],n=[0,-1,0],f=[-.97,0,HL_[3]]),poleL=HL_[4:7],poleR=HL_[7:10],bones={f"finger{k}-{j}.{s}":[FL_[k][j-1]+CU[j-1],0,0] for k in "2345" for j in(1,2,3) for s in "LR"})
    TLT,DY_,DZ_=json.loads(os.environ.get("HUGT","[14,-0.0085,0.016]")); RXT=np.array([[1,0,0],[0,math.cos(rad(TLT)),-math.sin(rad(TLT))],[0,math.sin(rad(TLT)),math.cos(rad(TLT))]]); HC2=HC+np.array([0,DY_,DZ_])   # the plate turns round its middle: the upper edge comes to the chest (29 Dec 2026: only the lower edge lay on the ribs)
    for k in("flatL","flatR"): HUG[k]=dict(HUG[k],p=(HC2+RXT@(np.array(HUG[k]["p"])-HC)).tolist(),n=(RXT@np.array(HUG[k]["n"],float)).tolist(),f=(RXT@np.array(HUG[k]["f"],float)).tolist())
    HC=HC2; NP2=RXT@np.array([0,1.,0])
    hug=lambda q,I:(lambda c,n:{"a":(c-n*.0145).tolist(),"b":(c+n*.0145).tolist(),"c":(c-n*.0155).tolist(),"d":(c+n*.0155).tolist()})(np.array(q["hand.L"][:3])+I["T"]@(HC-np.array(HUG["flatL"]["p"])),I["T"]@NP2)
    HUGM=[{**PLATE["machine"][0],"size":[HR_]},PLATE["machine"][1]]
    for k_,n_,arms,x_ in(("back_extension","Back Extension",{**CROSS,"flatL":dict(CROSS["flatL"],p=[-.125,.118,-.035],f=[-.80,-.30,.50]),"flatR":dict(CROSS["flatR"],p=[-.115,.145,-.10],f=[-.82,-.26,.48])},{}),("weighted_back_extension","Weighted Back Extension",HUG,dict(track=hug))):
        CH[k_]=C_(n_,"lower_back","glutes hamstrings",90 if x_ else 116,18 if x_ else 16,U(1.2,.5,2.2,.2),J(5),{f"p{i}":bx(i/4,arms) for i in range(5)},at={"start":0,"end":1},env=HAM,place="free",hand="flat",**x_,machine=BEN+(HUGM if x_ else []))
    # ---- back extension on the big ball: toes on the floor, hips and belly on the ball
    RB=.25; TL=24.; al=np.array([-math.cos(rad(TL)),math.sin(rad(TL))]); nl=np.array([-math.sin(rad(TL)),-math.cos(rad(TL))]); A0=np.array([1.05,.182]); H0=A0+al*.915   # al = up the body, nl = to its front
    bc=H0+al*.13+nl*(.150+RB); bc[1]=RB
    def sb(u):
        w=1-u; l=90-TL+1*w; return dict(root=root(float(H0[0]),float(H0[1]),l),lean=l,foot=[.21,float(A0[0]),float(A0[1]),62,0,4,-62],knee=[0,-.45,-1],**{**EAR,"bones":{**NECK,"spine05":[2*w,0,0],"spine04":[5*w,0,0],"spine03":[9*w,0,0],"spine02":[7*w,0,0],"spine01":[4*w,0,0],"neck01":[-4+2*w,0,0],"head":[-5+3*w,0,0]}})
    CH["stability_ball_back_extension"]=C_("Stability Ball Back Extension","lower_back","glutes",110,24,U(1.2,1.0,2.2,.2),J(5),{f"p{i}":sb(i/4) for i in range(5)},at={"start":0,"end":1},env=LEG,place="free",hand="flat",machine=[dict(name="ball",shape="ball",size=[RB-.018],at=[0,float(bc[0]),RB-.018],mat="pad")])
    # ---- reverse hyperextension: the trunk on a high bench, the legs lift
    BZ=.95; PE_=.66   # the bench ends under the collar bones: the face looks past its edge (29 Dec 2026: it sank into the bench)
    def ry(u): return dict(lean=89,on=["trunk"],height=BZ+.001,leg=dict(flex=80*(1-u)-1*u,out=1.5,knee=12-9*u,ankle=25),hand=[.19,-.60,BZ-.055],handle=[0,-1,0],pole=[1,0,.2],bones={**NECK,"neck01":[-5,0,0],"head":[-6,0,0]})
    CH["reverse_hyperextension"]=C_("Reverse Hyperextension","glutes","hamstrings lower_back",80,22,U(1.2,.9,2.2,.2),J(5),{f"p{i}":ry(i/4) for i in range(5)},at={"start":0,"end":1},env=HAM,place="lie",hand="bar",
        machine=[box("pad",[.30,PE_-.10,.08],[0,-(PE_+.10)/2,BZ-.04],0,"pad"),box("rail",[.10,PE_-.11,.06],[0,-(PE_+.068)/2,BZ-.11])]+[box("post "+n,[.08,.08,BZ-.14],[0,y,(BZ-.14)/2]) for n,y in(("front",-.56),("rear",-.18))]+[box("foot "+n,[.62,.09,.05],[0,y,.025]) for n,y in(("front",-.56),("rear",-.18))]+[box("floor beam",[.08,.70,.05],[0,-.45,.025])]+two(lambda s,m:rod("handle "+s,[m*.19,-.70,BZ-.055],[m*.19,-.50,BZ-.055],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,[m*.19,-.50,BZ-.055],[m*.05,-.50,BZ-.10],.0125)))
    # ---- seated back extension machine: the pad behind the shoulder blades goes round the hips
    Z=.52; HM=np.array([-.054,Z+.107])
    def mb(u): l=40-43*u; return dict(root=root(float(HM[0]),float(HM[1]),l),lean=l,foot=[.14,-.86,.30,-35,0,6,0],knee=[.1,-.7,1],**{**CROSS,"bones":{**NECK,"neck01":[-4*(1-u),0,0],"head":[-6*(1-u),0,0]}})
    def mp(q,I):
        a=rad(q["root"][3]); u_=np.array([-math.sin(a),math.cos(a)]); b=np.array([math.cos(a),math.sin(a)]); g=lambda t,n:(HM+u_*t+b*n).tolist(); return {"p":[0,*g(.40,.155)],"r":[0,*g(.40,.255)]}
    CH["machine_back_extension"]=C_("Seated Back Extension Machine","lower_back","glutes",140,12,U(1.2,.4,2.8,.2),J(5),{f"p{i}":mb(i/4) for i in range(5)},at={"start":0,"end":1},env=LEG,place="free",hand="flat",track=mp,
        machine=[box("seat",[.42,.40,.08],[0,-.10,Z-.04],0,"pad"),box("seat post",[.10,.10,Z-.08],[0,-.06,(Z-.08)/2]),box("floor beam",[.10,1.35,.05],[0,-.42,.025]),box("rear foot",[.72,.09,.05],[0,.20,.025]),box("front foot",[.62,.09,.05],[0,-1.05,.025]),box("foot plate",[.50,.32,.03],[0,-.86-.045-.09*math.sin(rad(35))-.0,.30-.0-.074*math.cos(rad(35))-.028],-35,"iron"),box("plate post",[.09,.09,.20],[0,-1.02,.12]),rod("pad",P("p",-.20,0,0),P("p",.20,0,0),.060,"pad"),rod("pad axle",P("p",-.31,0,0),P("p",.31,0,0),.014,"chrome"),*two(lambda s,m:rod("lever "+s,[m*.31,*HM.tolist()],P("p",m*.31,0,0),.020)),*two(lambda s,m:rod("axle "+s,[m*.27,*HM.tolist()],[m*.36,*HM.tolist()],.035,"chrome")),*two(lambda s,m:box("side post "+s,[.05,.08,float(HM[1])],[m*.355,float(HM[0]),float(HM[1])/2])),box("cross",[.76,.07,.05],[0,float(HM[0]),.03])])
