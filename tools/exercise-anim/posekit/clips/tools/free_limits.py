"""Limits per clip of free.py, taken from the expert cards (REVIEW-2026-12-27/experts/new.md) BEFORE anything was measured (27 Dec 2026). They go into flow_checks.FLOWS as they are.
Words: see flow_checks.py. lean = the line from the lower back to the neck, off upright; hip = thigh against that line (0 = straight, + = to the front); bend = knee; thigh = + knee lower than the hip, - = higher; arm = upper arm from hanging along the trunk (180 = overhead)."""
S_=("hand.L","hand.R")
LIMITS={
 "hanging_leg_raise":dict(fixed=S_,at=dict(start={"lean":(0,8),"hip":(0,12),"bend":(1,12),"low":(.05,.40)},end={"hip":(80,115),"bend":(1,20),"thigh":(-25,3)}),all={"elbow":(1,15),"lean":(0,16),"arm":(150,180)},time={"start>end":(.8,2),"end>start":(1.5,3)},head=30),
 "hanging_knee_raise":dict(fixed=S_,at=dict(start={"lean":(0,8),"hip":(0,12),"bend":(1,14),"low":(.05,.40)},end={"hip":(95,130),"bend":(95,115),"thigh":(-45,-20)}),all={"elbow":(1,15),"lean":(0,18),"arm":(150,180)},time={"start>end":(.8,2),"end>start":(1.5,3)},head=30),
 "dead_hang":dict(fixed=S_,at=dict(end={"lean":(0,6),"hip":(-3,12),"elbow":(1,10),"low":(.05,.40)}),all={"arm":(150,180)},head=25),
 "chest_dip":dict(fixed=S_,at=dict(start={"lean":(10,22),"elbow":(1,14),"hip":(-5,22),"bend":(55,95)},end={"lean":(20,32),"elbow":(80,100),"bend":(55,95),"fore_up":(0,20)}),all={"hip":(-5,25),"low":(.10,2)},time={"start>end":(1.5,3),"end>start":(.8,1.6)},head=30,wrist=30),
 "bench_dip":dict(fixed=S_+("foot.L","foot.R"),at=dict(start={"lean":(0,12),"elbow":(1,14)},end={"lean":(0,14),"elbow":(75,95),"arm":(-70,75),"fore_up":(0,35)}),all={"seat_z":(.08,2)},time={"start>end":(1.4,3),"end>start":(.8,1.6)},head=30,wrist=95),
 "jump_squat":dict(jump=.06,at=dict(low={"lean":(25,42),"bend":(68,88),"foot_z":(-.05,.01)},air={"lean":(0,8),"hip":(-8,10),"bend":(1,12),"toe_z":(.15,.32)}),all={"lean":(0,44)},head=35),
 "pistol_squat":dict(fixed=("foot.L",),at=dict(start={"lean":(0,8),"bend.L":(1,10),"hip.R":(12,30),"bend.R":(1,8)},end={"lean":(30,46),"bend.L":(105,142),"thigh.L":(-25,6),"bend.R":(1,10),"foot_z.R":(.08,.35)}),over=("L",-.02,.12),time={"start>end":(1.8,3.5),"end>start":(1,2.2)},head=35),
 "lateral_lunge":dict(fixed=("foot.R",),at=dict(start={"lean":(0,8),"bend":(1,12)},end={"lean":(28,44),"bend.L":(92,114),"thigh.L":(-12,14),"bend.R":(1,8)}),head=35),
 "wall_sit":dict(fixed=("foot.L","foot.R"),at=dict(end={"lean":(-4,6),"bend":(84,96),"thigh":(-6,8),"shin":(0,8)}),all={"lean":(-4,8)},head=25,touch=("wall",)),
 "sumo_squat":dict(fixed=("foot.L","foot.R"),at=dict(start={"lean":(0,8),"bend":(1,12)},end={"lean":(8,24),"bend":(85,105),"thigh":(-6,14),"elbow":(1,16)}),over=("L",-.02,.12),time={"start>end":(1.5,3),"end>start":(1,2)},head=35),
 "nordic_curl":dict(fixed=("knee.L","knee.R","foot.L","foot.R"),at=dict(start={"lean":(0,10),"bend":(78,98)},end={"lean":(62,80),"bend":(8,32),"hand_z":(-.005,.02),"elbow":(65,105)}),all={"hip":(-6,14)},time={"start>end":(2.2,4),"end>start":(1,2.4)},head=30,wrist=95,touch=("roller",)),
 "dumbbell_side_bend":dict(fixed=("foot.L","foot.R"),at=dict(start={"lean":(0,5)},end={"lean":(18,30),"hand_z.L":(.62,.67)}),all={"bend":(1,12),"hip":(-8,8)},head=30),
 # ---- floor cards, read 27 Dec 22:05, written before any measurement of these clips. low_back_z up to 2.5-3 cm: our skin does not press flat as real skin does; the hollow must not grow.
 "lying_leg_raise":dict(fixed=S_,at=dict(start={"hip":(8,25),"bend":(3,16),"foot_z":(.12,.42)},end={"hip":(78,97),"bend":(3,17)}),all={"low_back_z":(-.005,.025),"back_z":(-.005,.008)},time={"start>end":(.8,2),"end>start":(1.5,3.5)},head=30,wrist=95,press=-.02,arm_leg=-.02),
 "hollow_hold":dict(at=dict(end={"thigh":(-45,-15),"bend":(1,12),"arm":(155,180),"foot_z":(.20,.48),"back_z":(.015,.12)}),all={"low_back_z":(-.005,.03),"elbow":(1,15)},head=40,wrist=60),
 "dead_bug":dict(at=dict(mid={"hip":(80,100),"bend":(80,100),"arm":(78,102),"elbow":(1,12)},a={"arm.L":(150,180),"hand_z.L":(.01,.16),"hip.R":(3,22),"bend.R":(1,14),"foot_z.R":(.04,.24),"hip.L":(80,100),"bend.L":(80,100),"arm.R":(78,102)},b={"arm.R":(150,180),"hand_z.R":(.01,.16),"hip.L":(3,22),"bend.L":(1,14),"foot_z.L":(.04,.24),"hip.R":(80,100),"bend.R":(80,100),"arm.L":(78,102)}),all={"low_back_z":(-.005,.025)},time={"mid>a":(1.2,2.6),"a>mid":(1,2.2)},head=30,wrist=60),
 "weighted_crunch":dict(fixed=("foot.L","foot.R"),at=dict(start={"bend":(84,106),"hip":(38,60),"back_z":(-.005,.012)},end={"back_z":(.015,.10)}),all={"low_back_z":(-.005,.03),"seat_z":(-.005,.01)},time={"start>end":(.8,2.2),"end>start":(.8,2.5)},head=45,wrist=60),
 "l_sit":dict(fixed=S_,at=dict(end={"hip":(76,106),"bend":(1,10),"thigh":(-14,8),"elbow":(1,12),"lean":(0,16)}),all={"seat_z":(.02,.5)},head=30,wrist=60),
 "bird_dog":dict(at=dict(mid={"lean":(80,100),"hip":(78,102),"bend":(78,102),"elbow":(1,12)},a={"arm.L":(158,180),"elbow.L":(1,12),"hip.R":(-8,8),"bend.R":(1,12)},b={"arm.R":(158,180),"elbow.R":(1,12),"hip.L":(-8,8),"bend.L":(1,12)}),all={"lean":(78,101)},time={"mid>a":(.9,2.2),"a>mid":(.9,2.2)},head=35,wrist=95),
 "superman":dict(at=dict(start={"lean":(80,96)},end={"chest_z":(.015,.12),"foot_z":(.04,.17),"hip":(-15,2)}),all={"belly_z":(-.005,.006),"bend":(1,10),"elbow":(1,14),"arm":(150,180)},time={"start>end":(.9,2.2),"end>start":(.9,2.2)},head=35,wrist=60),
 "plank":dict(fixed=S_+("elbow.L","elbow.R"),at=dict(start={"knee_z":(-.005,.02)},end={"lean":(76,90),"hip":(-6,8),"bend":(1,8),"elbow":(78,102),"arm":(74,102)}),all={"elbow_z":(-.005,.015)},head=35,wrist=95),
 "side_plank":dict(at=dict(end={"lean":(66,86),"hip":(-8,10),"bend":(1,8),"elbow.L":(76,104),"foot_z.L":(-.005,.02)},start={"foot_z.L":(-.005,.02)}),all={"elbow_z.L":(-.005,.015)},head=35,wrist=95),
 "side_lying_leg_raise":dict(at=dict(start={"out.R":(-9,8),"hip.R":(-14,2),"bend.R":(1,8)},end={"out.R":(28,43),"hip.R":(-22,-4),"bend.R":(1,8),"foot_z.R":(.38,.88)}),all={"bend.L":(1,10),"hip.L":(-8,10),"hand_z.L":(-.005,.012),"elbow_z.L":(-.005,.03),"hand_z.R":(-.005,.012)},time={"start>end":(1,2.5),"end>start":(.9,2.5)},head=45,wrist=95),
 # ---- written 27 Dec 22:45 from the cards, before any measurement of these clips
 "pike_push_up":dict(fixed=S_+("foot.L","foot.R"),at=dict(start={"lean":(125,150),"hip":(80,112),"bend":(1,20),"elbow":(1,14),"arm":(155,180)},end={"elbow":(84,108),"head_z":(-.003,.04),"hip":(75,115)}),all={"bend":(1,20)},time={"start>end":(1.4,3),"end>start":(.8,1.8)},head=35,wrist=97),
 "handstand_push_up":dict(fixed=S_,at=dict(start={"lean":(160,176),"hip":(-6,8),"bend":(1,8),"elbow":(1,12),"arm":(160,180)},end={"elbow":(85,112),"head_z":(.035,.09),"hip":(-8,12)}),all={"hip":(-8,12),"bend":(1,8)},time={"start>end":(1.8,3.5),"end>start":(.9,2)},head=35,wrist=97,touch=("wall",)),
 "archer_push_up":dict(fixed=S_+("foot.L","foot.R"),at=dict(mid={"elbow":(1,16),"lean":(68,80),"hip":(-6,8)},a={"elbow.L":(98,125),"elbow.R":(1,14),"chest_z":(.02,.10),"hip":(-8,10)},b={"elbow.R":(98,125),"elbow.L":(1,14),"chest_z":(.02,.10),"hip":(-8,10)}),all={"hip":(-8,10),"bend":(1,9)},time={"mid>a":(1.3,3),"a>mid":(.7,1.6)},head=35,wrist=97),
 "copenhagen_plank":dict(at=dict(end={"lean":(78,97),"hip":(-8,10),"bend.R":(75,100),"bend.L":(1,10),"elbow.L":(76,106),"foot_z.L":(.03,.30)}),all={"elbow_z.L":(-.005,.02)},head=35,wrist=97,touch=("bench",)),
 "inverted_row":dict(fixed=S_+("foot.L","foot.R"),at=dict(start={"elbow":(1,14),"hip":(-6,8)},end={"elbow":(100,138),"hip":(-6,8)}),all={"hip":(-6,8),"bend":(1,10)},time={"start>end":(.8,1.6),"end>start":(1.4,3)},head=35),   # end: the chest comes to the bar (app); on our body that needs a tighter elbow than the 100-110 of the card (G)
 "weighted_russian_twist":dict(fixed=("foot.L","foot.R"),at=dict(mid={"lean":(28,46),"bend":(80,100),"hip":(78,100)}),all={"lean":(24,48),"seat_z":(-.005,.012)},time={"mid>a":(.8,1.6),"a>mid":(.8,1.6)},head=45),
 "single_leg_romanian_deadlift":dict(fixed=("foot.L",),at=dict(start={"lean":(0,8),"bend.L":(1,12)},end={"lean":(68,84),"bend.L":(12,24),"hip.R":(-8,10),"bend.R":(1,12),"elbow.R":(1,12),"hand_z.R":(.18,.42)}),over=("L",-.03,.12),time={"start>end":(1.6,3.2),"end>start":(.9,2)},head=35),
 "concentration_curl":dict(fixed=("foot.L","foot.R","elbow.L"),at=dict(start={"lean":(32,50),"elbow.L":(3,16)},end={"elbow.L":(118,136)}),all={"lean":(32,50)},time={"start>end":(.9,1.8),"end>start":(1.5,3)},head=35,arm_leg=-.02),   # the back of the upper arm rests on the thigh: skin on skin
 "weighted_dip":dict(fixed=S_,at=dict(start={"lean":(10,22),"elbow":(1,14),"hip":(-5,22),"bend":(55,95)},end={"lean":(20,32),"elbow":(80,100),"bend":(55,95),"fore_up":(0,20)}),all={"hip":(-5,25),"low":(.10,2)},time={"start>end":(1.5,3),"end>start":(.8,1.6)},head=30,wrist=30),
 "jumping_lunge":dict(jump=.06,at=dict(a={"lean":(0,14),"bend.L":(80,102),"bend.R":(78,102),"knee_z.R":(.01,.09)},b={"lean":(0,14),"bend.R":(80,102),"bend.L":(78,102),"knee_z.L":(.01,.09)}),all={"lean":(0,16)},head=35),
}
# ---- machines (27 Dec 2026, from the expert cards, before measuring; touch = these pads lie on the body)
_T=("seat","back pad"); LIMITS.update({
 "machine_chest_press":dict(fixed=("foot.L","foot.R"),at=dict(p0={"elbow":(95,118),"arm":(40,68)},p4={"elbow":(3,14),"arm":(70,92)}),all={"lean":(3,12),"hip":(70,88),"bend":(80,100)},time={"p0>p4":(.8,1.6),"p4>p0":(1.5,3)},head=30,wrist=25,touch=_T),
 "machine_shoulder_press":dict(fixed=("foot.L","foot.R"),at=dict(p0={"elbow":(105,128),"arm":(50,75),"fore_up":(166,180)},p4={"elbow":(3,14),"arm":(150,178)}),all={"lean":(3,12),"hip":(70,90),"bend":(80,100)},time={"p0>p4":(.8,1.6),"p4>p0":(1.5,3)},head=30,wrist=25,touch=_T),
 "pec_deck_fly":dict(fixed=("foot.L","foot.R"),at=dict(start={"elbow":(12,28),"arm":(75,92)},end={"elbow":(4,18),"arm":(72,95)}),all={"lean":(0,8),"hip":(74,92),"bend":(80,100)},time={"start>end":(.8,1.8),"end>start":(1.5,3)},head=30,wrist=30,touch=_T),
 "reverse_pec_deck":dict(fixed=("foot.L","foot.R"),at=dict(start={"elbow":(4,18),"arm":(78,98)},end={"elbow":(4,18),"arm":(78,98)}),all={"lean":(0,8),"hip":(78,98),"bend":(75,105)},time={"start>end":(.8,1.8),"end>start":(1.5,3)},head=30,wrist=30,touch=("seat","chest pad")),
 "lying_leg_curl":dict(at=dict(start={"bend":(1,9)},end={"bend":(110,132)}),all={"hip":(-8,28),"elbow":(75,115)},time={"start>end":(.8,1.8),"end>start":(1.5,3)},head=40,wrist=40,touch=("pad","roller")),
 "seated_leg_curl":dict(at=dict(start={"bend":(3,13)},end={"bend":(98,118)}),all={"hip":(68,86),"lean":(8,17),"elbow":(50,90)},time={"start>end":(.8,1.8),"end>start":(1.5,3)},head=35,wrist=40,touch=("seat","back pad","thigh pad","roller")),
 "hack_squat":dict(fixed=("foot.L","foot.R"),at=dict(start={"hip":(5,25),"bend":(3,14)},end={"bend":(100,116),"hip":(66,92)}),all={"lean":(40,50)},time={"start>end":(1.4,3),"end>start":(.8,1.8)},head=30,wrist=40,touch=("back pad","shoulder pad L","shoulder pad R","platform")),
 "standing_calf_raise":dict(all={"bend":(1,8),"hip":(-6,8),"lean":(0,5)},time={"start>end":(.8,1.6),"end>start":(1.5,3)},head=30,wrist=40,touch=("shoulder pad L","shoulder pad R")),
 "single_leg_calf_raise":dict(all={"bend.L":(1,8),"hip.L":(-6,8),"lean":(0,5),"elbow.L":(1,12),"bend.R":(55,95)},time={"start>end":(.8,1.6),"end>start":(1.5,3)},head=30,wrist=40),
 "seated_calf_raise":dict(all={"bend":(75,108),"hip":(76,112),"lean":(0,8)},time={"start>end":(.8,1.6),"end>start":(1.5,3)},head=30,wrist=40,touch=("seat","thigh pad")),
 # 28 Dec 2026, from the cards, written before the first measurement
 "walking_lunge":dict(at={"start":{"bend":(1,12),"lean":(0,4)},"low L":{"bend.L":(82,98),"thigh.L":(-8,8),"shin.L":(-2,12),"bend.R":(80,104),"lean":(3,12),"foot_z.L":(-.004,.006)},"low R":{"bend.R":(82,98),"thigh.R":(-8,8),"shin.R":(-2,12),"bend.L":(80,104),"lean":(3,12),"foot_z.R":(-.004,.006)}},all={"lean":(0,12),"elbow":(1,12),"arm":(3,16)},time={"start>low L":(1.2,2.2),"low L>mid":(1,2),"mid>low R":(1.2,2.2),"low R>end":(1,2)},head=30,wrist=25),
 "farmers_walk":dict(at={"start":{"bend.L":(5,20),"foot_z.L":(-.004,.008)},"other":{"bend.R":(5,20),"foot_z.R":(-.004,.008)}},all={"lean":(-1,5),"elbow":(1,10),"arm":(3,14),"bend":(1,66)},time={"start>other":(.45,.7),"other>end":(.45,.7)},head=30,wrist=25,jump=.034),
 # jump of the walk: a foot goes 0.92 m in 0.54 s from rest to rest = 18 m/s2 = 20 mm a frame a frame, its own turning adds about half
 "cable_crunch":dict(fixed=("knee.L","knee.R","foot.L","foot.R"),at=dict(start={"lean":(14,21),"hip":(28,42),"elbow":(100,134)},end={"lean":(62,76),"elbow":(100,136)}),all={"bend":(98,114)},time={"start>end":(.8,2),"end>start":(1.4,3)},head=48,wrist=35),
})
# ---- 28 Dec 02:00, group A (floor, stomach). Written before any measurement of these clips: the app's steps + the same body rules as the cards of weighted crunch, lying leg raise and dead bug; compared with new2.md when the card is there.
F2=("foot.L","foot.R"); LB={"low_back_z":(-.005,.03)}; CR_=dict(start={"back_z":(-.005,.012)},end={"back_z":(.015,.11)})
LIMITS.update({
 "crunch":dict(fixed=F2,at=dict(start={"bend":(84,106),"hip":(38,60),"back_z":(-.005,.012),"elbow":(115,150)},end={"back_z":(.015,.11)}),all={**LB,"seat_z":(-.005,.01)},time={"start>end":(.8,2.2),"end>start":(.8,2.5)},head=45,wrist=60),
 "sit_up":dict(fixed=F2,at=dict(start={"bend":(84,106),"back_z":(-.005,.012)},end={"lean":(0,30),"hip":(85,135)}),all={"seat_z":(-.005,.012)},time={"start>end":(1.2,3),"end>start":(1.5,3.5)},head=45,wrist=60),
 "reverse_crunch":dict(fixed=S_,at=dict(start={"bend":(80,105),"hip":(75,100),"low_back_z":(-.005,.03)},end={"seat_z":(.05,.30),"bend":(85,115)}),all={"back_z":(-.005,.012)},time={"start>end":(.8,2),"end>start":(1.3,3)},head=40,wrist=95,press=-.02,arm_leg=-.02),
 "flutter_kicks":dict(fixed=S_,at=dict(a={"hip.L":(14,40),"hip.R":(2,22),"bend":(1,14)},b={"hip.R":(14,40),"hip.L":(2,22),"bend":(1,14)}),all={**LB,"foot_z":(.03,.70)},time={"a>b":(.3,.7)},head=30,wrist=95,press=-.03,arm_leg=-.045,jump=.014),
 "toe_touch_crunch":dict(at=dict(start={"hip":(76,96),"bend":(1,12),"arm":(74,100)},end={"back_z":(.02,.13),"hip":(76,125),"arm":(90,125)}),all={**LB,"bend":(1,12),"elbow":(1,14)},time={"start>end":(.8,2),"end>start":(.8,2.5)},head=45,wrist=60),
 "v_up":dict(at=dict(start={"arm":(155,180),"hip":(-4,20),"bend":(1,10)},end={"lean":(25,60),"hip":(85,130),"bend":(1,15),"arm":(70,110)}),all={"seat_z":(-.005,.012),"elbow":(1,14)},time={"start>end":(.9,2),"end>start":(1.2,3)},head=45,wrist=60),
 "seated_knee_tuck":dict(fixed=S_,at=dict(start={"bend":(1,25),"foot_z":(.04,.30),"lean":(25,48)},end={"bend":(100,140),"hip":(100,145),"foot_z":(.04,.50)}),all={"seat_z":(-.005,.008)},time={"start>end":(.8,2),"end>start":(1,2.5)},head=45,wrist=97),
 "bicycle_crunch":dict(at=dict(a={"bend.R":(1,25),"bend.L":(85,120),"hip.L":(90,135),"back_z":(-.005,.12)},b={"bend.L":(1,25),"bend.R":(85,120),"hip.R":(90,135),"back_z":(-.005,.12)}),all={**LB,"foot_z":(.10,1)},time={"a>b":(.8,2)},head=45,wrist=60),
 "cross_body_crunch":dict(fixed=F2,at=dict(mid={"back_z":(-.005,.012),"bend":(84,106)},a={"chest_z":(.05,.6)},b={"chest_z":(.05,.6)}),all={**LB,"seat_z":(-.005,.01)},time={"mid>a":(.8,2.2),"a>mid":(.8,2.5)},head=45,wrist=60),
 "heel_touch":dict(fixed=F2,at=dict(a={"bend":(100,130),"back_z":(-.005,.12)},b={"bend":(100,130)}),all={**LB,"seat_z":(-.005,.012),"elbow":(1,40)},time={"a>b":(.6,1.6)},head=45,wrist=60),
 "russian_twist":dict(at=dict(mid={"lean":(28,50),"bend":(70,105)}),all={"seat_z":(-.005,.008),"foot_z":(.03,.40),"lean":(25,52)},time={"mid>a":(.7,2),"a>mid":(.7,2)},head=45,wrist=60,press=-.02),
 "decline_crunch":dict(fixed=F2,at=dict(start={"bend":(70,100)},end={}),time={"start>end":(.8,2.2),"end>start":(.8,2.5)},head=45,wrist=60,touch=("pad","knee roller","foot roller")),
 "decline_sit_up":dict(fixed=F2,at=dict(start={"bend":(70,100)},end={"lean":(0,35),"hip":(90,140)}),time={"start>end":(1.2,3),"end>start":(1.5,3.5)},head=45,wrist=60,touch=("pad","knee roller","foot roller")),
 "weighted_decline_crunch":dict(fixed=F2,at=dict(start={"bend":(70,100)},end={}),time={"start>end":(.8,2.2),"end>start":(.8,2.5)},head=45,wrist=60,touch=("pad","knee roller","foot roller")),
 "decline_oblique_crunch":dict(fixed=F2,at=dict(mid={"bend":(70,100)}),time={"mid>a":(.8,2.2),"a>mid":(.8,2.5)},head=45,wrist=60,touch=("pad","knee roller","foot roller")),
 "decline_leg_raise":dict(fixed=S_,at=dict(start={"hip":(-2,25),"bend":(1,14)},end={"hip":(78,98),"bend":(1,14)}),time={"start>end":(.9,2.2),"end>start":(1.5,3.5)},head=35,wrist=95,touch=("pad",)),
})
# fire_hydrant thigh.L (+ = the knee is LOWER than the hip): the app says hip height, but the expert card (new2.md: Zion, Mobility Doc, Healthline) warns that more height comes from turning the pelvis: thigh 50-60 degrees out from hanging down = 30-40 under level.
# ---- 28 Dec 02:25, group B (hips on the floor). Written before any measurement of these clips, from the app's steps (knee bent all the time, hip height, no turning of the body).
LIMITS.update({
 "fire_hydrant":dict(fixed=S_+("foot.R","knee.R"),at=dict(start={"bend":(78,102),"lean":(78,100),"knee_z.L":(-.005,.012)},end={"thigh.L":(28,42),"bend.L":(75,105)}),all={"lean":(78,101),"elbow":(1,12)},time={"start>end":(.8,2),"end>start":(1,2.5)},head=35,wrist=95),
 "donkey_kick":dict(fixed=S_+("foot.R","knee.R"),at=dict(start={"bend":(78,102),"hip":(78,102)},end={"hip.L":(-14,4),"bend.L":(80,100),"thigh.L":(-12,4)}),all={"lean":(78,101),"elbow":(1,12)},time={"start>end":(.8,2),"end>start":(1,2.5)},head=35,wrist=95),
 "clamshell":dict(fixed=("foot.L","foot.R","knee.L"),at=dict(start={"hip":(35,60),"bend":(78,102)},end={"bend.R":(75,102)}),all={"hand_z.L":(-.005,.012)},time={"start>end":(.7,2),"end>start":(1,2.5)},head=45,wrist=95),
 "dumbbell_leg_curl":dict(fixed=S_,at=dict(start={"bend":(2,20)},end={"bend":(80,100)}),all={"hip":(-8,28)},time={"start>end":(.8,1.8),"end>start":(1.5,3)},head=40,wrist=40,touch=("pad","bell head 2")),
})
LIMITS.update({   # the big ball, written before measuring; head of swiss_ball_leg_curl 45 -> 62 after the first look: the head lies on the floor while the trunk stands up to 45 degrees over it (card: hips up, trunk 40-45), so the neck bends by that angle
 "swiss_ball_leg_curl":dict(fixed=S_,at=dict(start={"bend":(2,16),"hip":(-8,10)},end={"bend":(85,115),"hip":(-10,35)}),all={"back_z":(-.005,.012),"seat_z":(.05,.6)},time={"start>end":(.8,2),"end>start":(1.3,3)},head=62,wrist=95,touch=("ball",)),
 "stability_ball_crunch":dict(fixed=("foot.L","foot.R"),at=dict(start={"bend":(75,105)},end={"bend":(75,105)}),all={"thigh":(-12,25)},time={"start>end":(.8,2),"end>start":(1.2,3)},head=45,wrist=60,touch=("ball",)),
})

# ---- how strong the muscle colour is at each named place of a clip (0..1). Blender stops when a place of the timing has no number (28 Dec 2026: 9 clips of run 52162732937).
EFFORT={"archer_push_up":dict(mid=0,a=1,b=1),"bird_dog":dict(mid=.4,a=1,b=1),"dead_bug":dict(mid=.4,a=1,b=1),"weighted_russian_twist":dict(mid=.5,a=1,b=1),"russian_twist":dict(mid=.5,a=1,b=1),
 "farmers_walk":dict(start=1,other=1,end=1),"walking_lunge":{"start":0,"low L":1,"mid":0,"low R":1,"end":0},"jumping_lunge":dict(a=1,b=1),"jump_squat":dict(low=1,air=.2),"lateral_lunge":dict(start=0,step=.4,end=1),
 "pistol_squat":dict(start=[0,0],end=[1,0]),"single_leg_romanian_deadlift":dict(start=[0,0],end=[1,0]),"single_leg_calf_raise":dict(start=[0,0],end=[1,0]),   # [left, right]: only the leg that works gets the strong colour
 "flutter_kicks":dict(a=1,b=1),"bicycle_crunch":dict(a=1,b=1),"heel_touch":dict(a=1,b=1),"cross_body_crunch":dict(mid=0,a=1,b=1),"decline_oblique_crunch":dict(mid=0,a=1,b=1),
 "machine_chest_press":dict(p0=0,p4=1),"machine_shoulder_press":dict(p0=0,p4=1)}
def effort_of(key,C):
    """a clip of two places: start 0, end 1. Every other place needs its own number here or in the clip, so that none is forgotten"""
    e=C.get("effort") or EFFORT.get(key) or {"start":0.0,"end":1.0}; e={k:float(v) if not isinstance(v,(list,tuple)) else v for k,v in e.items()}
    for n in C["keys"]:
        if n[1] not in e: e[n[1]]=1.0; print("NOTE no effort number for the place",n[1],"of",key,": 1.0 taken")
    return e
def env_of(C):
    """the muscle maps that the muscles of a clip need; without its map a muscle has no colour in Blender (28 Dec 2026: chest dip, archer push-up)"""
    sp=lambda v:v.split() if isinstance(v,str) else list(v); P=sp(C["primary"]); A=P+sp(C.get("secondary") or []); e={}
    if {"chest","front_delts"}&set(A): e["FA_FRONT"]="1"
    if "front_delts" in P or "side_delts" in P: e["FA_SIDE"]="1"
    if "triceps" in A: e["FA_TRI"]="1"
    return {**e,**C.get("env",{})}
# elbow at the bottom of a push-up: the card says 95-105 (G); the passed clip push_up has 121 with the chest 3-5 cm over the floor and 102 at 14 cm (our body is thick in the chest), so 105-128 at the floor and 90-116 half a hand higher.
# ---- 28 Dec 02:30, group C (planks, push-ups, roll-outs), from the cards in experts/new2.md, before any measurement of these clips
F4=("hand.L","hand.R","toe.L","toe.R")   # the foot rolls over the toes, the toes hold their place
LIMITS.update({
 "knee_plank":dict(fixed=("hand.L","hand.R","elbow.L","elbow.R","knee.L","knee.R"),at=dict(end={"lean":(66,80),"hip":(-6,8),"bend":(18,45),"elbow":(78,102),"knee_z":(-.005,.02)}),all={"elbow_z":(-.005,.015),"knee_z":(-.005,.02)},head=35,wrist=95),
 "rkc_plank":dict(fixed=("hand.L","hand.R","elbow.L","elbow.R"),at=dict(start={"knee_z":(-.005,.02)},end={"lean":(74,90),"hip":(-10,8),"bend":(1,8),"elbow":(72,100)}),all={"elbow_z":(-.005,.015)},head=35,wrist=60),
 # mountain climber: knee bend 98-122 -> 130 and long leg 10 -> 14 after the first look: our man has a long foot; with less bend it goes through the floor (card numbers are (G); hips may rise 5 cm)
 "mountain_climber":dict(fixed=("hand.L","hand.R"),at=dict(a={"hip.L":(98,118),"bend.L":(98,130),"hip.R":(-6,14),"bend.R":(1,10),"foot_z.L":(.01,.09)},b={"hip.R":(98,118),"bend.R":(98,130),"hip.L":(-6,14),"bend.L":(1,10),"foot_z.R":(.01,.09)}),all={"elbow":(1,14),"lean":(68,90)},time={"a>b":(.4,1)},head=35,wrist=97,jump=.03),
 "plank_shoulder_tap":dict(fixed=("foot.L","foot.R"),at=dict(mid={"elbow":(1,14),"hip":(-6,8)},a={"elbow.L":(110,150),"elbow.R":(1,14)},b={"elbow.R":(110,150),"elbow.L":(1,14)}),all={"hip":(-6,8),"bend":(1,10),"lean":(68,82)},time={"mid>a":(.7,1.6),"a>mid":(.7,1.6)},head=35,wrist=97),
 "ab_wheel_rollout":dict(fixed=("knee.L","knee.R"),at=dict(start={"hip":(2,20),"elbow":(1,12)},end={"hip":(-8,10),"arm":(95,118),"elbow":(1,12)}),all={"elbow":(1,12),"knee_z":(-.005,.02)},time={"start>end":(1.5,3.5),"end>start":(1.2,2.5)},head=40,wrist=45,touch=()),
 "barbell_rollout":dict(fixed=("knee.L","knee.R"),at=dict(start={"hip":(2,20),"elbow":(1,12)},end={"hip":(-8,10),"arm":(95,118),"elbow":(1,12)}),all={"elbow":(1,12),"knee_z":(-.005,.02)},time={"start>end":(1.5,3.5),"end>start":(1.2,2.5)},head=40,wrist=45,touch=()),
 "weighted_push_up":dict(fixed=F4,at=dict(start={"elbow":(1,14),"hip":(-6,8)},end={"elbow":(105,128),"arm":(30,62),"chest_z":(.02,.06)}),all={"hip":(-6,8),"bend":(1,8)},time={"start>end":(1.4,3),"end>start":(.8,1.8)},head=35,wrist=97,touch=("plate",)),
 "clap_push_up":dict(fixed=("toe.L","toe.R"),at=dict(top={"elbow":(1,14)},low={"elbow":(90,116),"chest_z":(.05,.14),"hand_z":(-.004,.012)},clap={"elbow":(45,95),"hand_z":(.10,.24)}),all={"hip":(-6,10),"bend":(1,8)},time={"low>clap":(.2,.5),"clap>low":(.25,.6)},head=35,wrist=97,jump=.06),
 "spiderman_push_up":dict(fixed=("hand.L","hand.R"),at=dict(mid={"elbow":(1,14),"hip":(-6,8)},a={"elbow":(90,116),"out.L":(45,80),"bend.L":(85,108),"chest_z":(.05,.12),"hip.R":(-8,8),"foot_z.L":(.02,.2)},b={"elbow":(90,116),"out.R":(45,80),"bend.R":(85,108),"chest_z":(.05,.12),"hip.L":(-8,8),"foot_z.R":(.02,.2)}),time={"mid>a":(1.4,3),"a>mid":(.8,1.8)},head=35,wrist=97),
})
# ---- group D (hang and dips; elbow at the top up to 147: the passed recipe pull_up has 143.6 there with the chin 3 cm over the bar, the card says about 130; toes_to_bar hip up to 155: with straight arms .64, trunk .50 and straight legs 1.05 m the toes meet the bar only at about 152, worked out by hand), 28 Dec 2026, from the cards, before any measurement. The arm of a pull-up at the top: chin 3-5 cm over the bar.
LIMITS.update({
 "toes_to_bar":dict(fixed=S_,at=dict(start={"lean":(0,8),"hip":(0,14),"bend":(1,12)},end={"hip":(110,155),"bend":(1,22),"foot_z":(2.1,2.5)}),all={"elbow":(1,15)},time={"start>end":(1.2,3.2),"end>start":(1.2,3.5)},head=40),
 "captains_chair_knee_raise":dict(fixed=S_+("elbow.L","elbow.R"),at=dict(start={"lean":(-4,5),"hip":(-3,10),"bend":(1,12),"elbow":(80,100)},end={"hip":(105,130),"bend":(92,115),"thigh":(-45,-18)}),all={"elbow":(80,100)},time={"start>end":(.8,2),"end>start":(1.8,3.5)},head=35,wrist=60,touch=("back pad",)),
 "captains_chair_leg_raise":dict(fixed=S_+("elbow.L","elbow.R"),at=dict(start={"lean":(-4,5),"hip":(-3,10),"bend":(1,12),"elbow":(80,100)},end={"hip":(80,105),"bend":(1,14),"thigh":(-14,6)}),all={"elbow":(80,100)},time={"start>end":(.8,2),"end>start":(1.8,3.5)},head=35,wrist=60,touch=("back pad",)),
 "negative_pull_up":dict(fixed=S_,at=dict(start={"elbow":(4,20),"arm":(150,182)},end={"elbow":(115,147),"lean":(0,20)}),all={"low":(.08,2)},time={"end>start":(3,5.2),"start>end":(.6,1.6)},head=35,wrist=45),
 "band_assisted_pull_up":dict(fixed=S_,at=dict(start={"elbow":(4,20),"arm":(150,182),"bend.L":(80,105),"bend.R":(1,25)},end={"elbow":(115,147),"lean":(0,20)}),all={"low":(.05,2)},time={"start>end":(.9,2),"end>start":(1.8,3.5)},head=35,wrist=45,touch=("band under the knee",)),
 "assisted_pull_up":dict(fixed=S_,at=dict(start={"elbow":(1,20),"lean":(0,10),"bend":(82,98),"hip":(-5,16)},end={"elbow":(115,147),"lean":(2,16),"hip":(-5,18),"bend":(82,98)}),all={"thigh":(82,98)},time={"start>end":(.9,2),"end>start":(1.8,3.5)},head=35,wrist=45,touch=("knee pad",)),
 "assisted_chin_up":dict(fixed=S_,at=dict(start={"elbow":(1,20),"lean":(0,10),"bend":(82,98),"hip":(-5,16)},end={"elbow":(120,150),"lean":(2,16),"hip":(-5,18),"bend":(82,98)}),all={"thigh":(82,98)},time={"start>end":(.9,2),"end>start":(1.8,3.5)},head=35,wrist=60,touch=("knee pad",)),
 "triceps_dip":dict(fixed=S_,at=dict(start={"lean":(0,12),"elbow":(1,14)},end={"lean":(6,18),"elbow":(80,100),"fore_up":(0,20)}),all={"hip":(-5,25),"low":(.10,2),"bend":(50,95)},time={"start>end":(1.5,3),"end>start":(.8,1.6)},head=30,wrist=35),
 "assisted_dip":dict(fixed=S_,at=dict(start={"lean":(8,20),"elbow":(1,14)},end={"lean":(16,29),"elbow":(80,100),"fore_up":(0,20)}),all={"hip":(-5,30),"bend":(82,98),"low":(.10,2)},time={"start>end":(1.5,3),"end>start":(.8,1.6)},head=30,wrist=35,touch=("knee pad",)),
 "seated_dip_machine":dict(fixed=F2,at=dict(start={"elbow":(82,100),"lean":(-6,12)},end={"elbow":(1,14),"arm":(-10,14)}),all={"hip":(78,104),"lean":(-6,12)},time={"start>end":(.8,1.6),"end>start":(1.4,3)},head=30,wrist=45,touch=("seat","back pad")),
 "bodyweight_triceps_extension":dict(fixed=S_+("toe.L","toe.R"),at=dict(start={"lean":(26,42),"elbow":(1,14)},end={"lean":(48,64),"elbow":(115,145)}),all={"hip":(-6,8),"bend":(1,8)},time={"start>end":(1.6,3.4),"end>start":(.8,1.7)},head=35,wrist=60),
})
EFFORT.update({"mountain_climber":dict(a=1,b=1),"plank_shoulder_tap":dict(mid=.5,a=1,b=1),"clap_push_up":dict(top=0,low=1,clap=.3),"spiderman_push_up":dict(mid=0,a=1,b=1)})
LIMITS["muscle_up"]=dict(fixed=S_,at=dict(start={"elbow":(1,14),"arm":(150,182),"hip":(4,24)},end={"elbow":(1,14),"lean":(6,18),"hip":(-4,14)}),all={"bend":(1,24)},time={"start>end":(1.6,2.6),"end>start":(2,4)},head=40,wrist=70)
LIMITS["farmers_walk"]["loop"]=False   # a walk never stands still at the end: the seam is one normal step (report.json "seamless" checks it)
LIMITS["walking_lunge"].setdefault("loop",False)
