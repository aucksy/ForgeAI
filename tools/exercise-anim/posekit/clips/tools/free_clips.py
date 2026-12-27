"""The clips of free.py, in joint angles from the expert cards (REVIEW-2026-12-27/experts/new.md)."""
FLAT_={"spine05":[-1,0,0],"spine04":[-2,0,0],"spine03":[-3,0,0],"spine02":[-3,0,0]}
FL_=dict(place="lie",hand="flat")   # lies on the floor, flat hands
SIDE=dict(hand=[.33,-.17,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[.9,-.44,0])   # flat hands beside the hips
QUAD=dict(place="free",hand="flat")
CH={
 "hanging_leg_raise":dict(name="Hanging Leg Raise",primary=["abs"],secondary=["forearms"],env={"FA_FORE":"1"},yaw=60,pitch=4,place="hang",draw="bar",keys=[[0,"start"],[1.2,"end"],[1.5,"end"],[3.4,"start"],[3.6,"start"]],path=["start","end"],
   poses={"start":dict(grip=[.27,0,2.25],back=0,bend=8,lean=0,leg=dict(flex=2,knee=6,ankle=35),bones={"clavicle.L":[0,0,14]}),"end":dict(base="start",lean=-18,back=6,leg=dict(flex=100,knee=8,ankle=35),bones={"spine05":[6,0,0],"spine04":[6,0,0],"spine03":[4,0,0]})}),
 "lying_leg_raise":dict(name="Lying Leg Raise",primary=["abs"],secondary=[],yaw=60,pitch=14,**FL_,keys=[[0,"start"],[1.4,"end"],[1.6,"end"],[3.6,"start"],[3.8,"start"]],path=["start","end"],
   poses={"start":dict(lean=-84.6,on=["upper_back","seat"],leg=dict(flex=7,knee=6,ankle=30),bones={**FLAT_,"neck01":[-1,0,0],"head":[1,0,0],"clavicle.L":[5,0,0]},**SIDE),"end":dict(base="start",leg=dict(flex=88,knee=8,ankle=30))}),
 "bird_dog":dict(name="Bird Dog",primary=["lower_back"],secondary=["abs","glutes"],env={"FA_LEG":"1","FA_HEM":".15"},yaw=70,pitch=10,**QUAD,keys=[[0,"mid"],[1.2,"a"],[2.0,"a"],[3.2,"mid"],[3.4,"mid"],[4.6,"b"],[5.4,"b"],[6.6,"mid"],[6.8,"mid"]],path=["a","mid","b"],at={"a":0,"mid":.5,"b":1},us=[0,.5,1],
   poses={"mid":dict(root=[0,0,.55],lean=80,leg=dict(flex=88,knee=88,ankle=50),vars={"root.2":.55,"root.1":0,"lean":80,"leg.flex":88,"leg.knee":88},goal=[["knee.L",2,.055],["knee.L",1,0],["hip.L",1,0],["ankle.L",2,.075],["shs",2,.575]],bones={"neck01":[-2,0,0],"head":[-4,0,0]},under=[0,-.07,-.0005],handle=[-1,0,0],aim=[0,.9125,.4091],pole=[.4,1,0])}),
}
CH["bird_dog"]["poses"]["a"]=dict(base="mid",legR=dict(flex=0,knee=4,ankle=20)); CH["bird_dog"]["poses"]["b"]=dict(base="mid",legL=dict(flex=0,knee=4,ankle=20))
