"""hinge.py <key> [check[=step]] [sketch] [yaws=a,b,..] [dry]: the hip hinge with a bar (deadlifts, bent-over rows). Writes specs/<key>.json (not with "dry"), measures the clip with the
cloud's own lines (bar_gaps.py curl_frame + carry_frame + hinge_frame + hinge_checks), draws hinge/<key>.png. Drawing parts come from curls.py.
A RELATIVE = CH[key] = dict(base=..., only what differs).
 kind "lift" (deadlifts): lean = [[bar height (m), degrees the trunk leans], ...] from the bottom up, the last one is upright (height solved); by = the bar's line (y; the middle of the foot is -.07);
   gap = m between bar and shin or shorts all the way; knees and hips are SOLVED (bar on its line, arms straight, bar close to the legs) and written as recipe "hinge" knots.
 kind "row": lean, knee = degrees of trunk and knee, hipback = degrees the line ankle - hip leans back; bottom = bar in front of the shoulder joint (m, + = forward); top = share of the trunk (0 hips, 1 neck)
   where the bar meets it, gap = m of air there; pole = where the elbow points (out, FORWARD: minus = back, up in the trunk's frame); blade = shoulder blades (start, end) in degrees.
 kind "hang" (starts standing: romanian, stiff-leg): by = the bar's line standing and at the bottom; lean = degrees at the bottom, knee = (standing, bottom), knee_at = lean at which the knees have their bend, front = m the shoulders may be in front of the bar; the hips go back
   until the bar is free of the legs by gap AND the shoulders are no farther in front than that; the arms give the bar's height.  A row with floor=(y, height of the bar) starts on the floor: knees and hips are solved.
 db = True: two dumbbells; x = hand from the middle, turn = degrees of the handles (0 across, palms to the legs; 90 palms facing each other), each (start / standing, end / bottom); by = the line of the hands; free=False (weights beside the legs): the hips follow the shoulders only.
 kind "shrug": clav = turns of the collarbone (start, end) in degrees; the weight hangs on long arms and rises with the shoulders.
 kind "split" (split stance, starts standing): foot = front ankle, back = dict(ball, yaw, knee), heel = deg the back heel is up, hip_y, lean, x, turn, hang (weight in front of the shoulder joint) each (standing, bottom);
   low = skin of the back knee over the floor at the bottom (m), kmin = least knee bend standing. Both halves of the body are measured and drawn.
   bench = dict(top, y = its middle) stands crosswise under the back foot (laces down: back flat=180, rest = m from the skin to the pad).
 kind "step" (lunges; starts standing): as "split", but one foot steps: step = dict(side = R: the right foot goes back, L: the left one forward; time = share of the way down in which it moves, high = m it lifts, pitch = L: its angle, minus = toes up);
   hip_y, lean, heel = tables [(u, value), ...], u 0 standing, 1 bottom; kmin = knees standing, soft = [(u, least bend of both knees), ...] on the way until the foot lands.
  kind "calf" (calf raise on a low block, starts with the heels low): foot = ankle of the flat foot over the block, block = size, edge = m the block's back edge stands behind the ball of the foot, tip = (heel down, heel up) in degrees,
   knee, lean = degrees, still; over = m the hips-and-all weight stands behind the ball; hold = where the hands are led, forward of the shoulder joint (m), none for the bar on the back.
  block = None: flat on the floor (foot height .0748, tip from 0).
 first = "end" when the clip starts standing; set = {"dotted.path": value} for the rest."""
import sys,os,json,copy,time,re,math
T0=time.time(); ARGV=sys.argv[1:]; KEY=ARGV[0]; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"
UP=[[0,"start"],[1.4,"end"],[1.6,"end"],[3.3,"start"],[3.4,"start"]]
CH={
 "deadlift":dict(name="Deadlift",kind="lift",primary=["lower_back","glutes"],secondary=["hamstrings","traps","forearms"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_FORE="1",FA_SIDE="1"),yaw=130,pitch=12,
   gx=.325,by=-.095,gap=.013,knee_top=6,kneeout=15,toe=15,foot=[.15,0,.074],floor=True,lean=[[.225,62],[.35,60],[.45,56.5],[.55,50.5],[.64,43]],neck=(-14,-10),keys=UP),
 "barbell_row":dict(name="Barbell Row",kind="row",primary=["upper_back"],secondary=["lats","biceps","rear_delts"],env={},yaw=134,pitch=14,plate=.15,
   gx=.33,lean=54,knee=30,hipback=15.5,bottom=0.,top=.42,gap=.004,pole=((.5,-.7,0),(.42,-.85,0)),blade=(10,-10),neck=(-12,-8),keys=[[0,"start"],[1.0,"end"],[1.3,"end"],[2.8,"start"],[3.0,"start"]]),
 "romanian_deadlift":dict(base="deadlift",name="Romanian Deadlift",kind="hang",move="romanian",primary=["hamstrings"],secondary=["glutes","lower_back"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_MIN_STROKE="9"),first="end",floor=False,
   by=(-.095,-.078),lean=75,knee=(11,26),knee_at=45,front=.13,keys=[[0,"start"],[1.8,"end"],[2.0,"end"],[3.3,"start"],[3.5,"start"]]),
 "stiff_leg_deadlift":dict(base="romanian_deadlift",name="Stiff-Leg Deadlift",move="stiff",by=(-.095,-.068),lean=88,knee=(6,9),front=.14,keys=[[0,"start"],[1.9,"end"],[2.1,"end"],[3.5,"start"],[3.7,"start"]]),
 "pendlay_row":dict(base="barbell_row",plate=.225,name="Pendlay Row",env=dict(FA_MIN_STROKE="9"),move="row_floor",pitch=30,lean=87,floor=(-.1,.225),hipback=24,knee=45,bottom=-.06,top=.64,keys=[[0,"start"],[.8,"end"],[.9,"end"],[1.9,"start"],[2.4,"start"]]),
 "reverse_grip_barbell_row":dict(base="barbell_row",pitch=18,yaw=135,name="Reverse-Grip Barbell Row",env=dict(FA_MIN_STROKE="9"),move="row_belly",lean=50,palm=1,gx=.265,bend=19,top=.24,pole=((.1,-.95,0),(.12,-.95,0))),
}
NEW={"leg_solver":"direct"}
CH.update({
 "dumbbell_romanian_deadlift":dict(base="romanian_deadlift",name="Dumbbell Romanian Deadlift",move="db_romanian",db=True,x=(.20,.20),turn=(30,30),by=(-.165,-.142),front=.06,set=NEW),
 "dumbbell_deadlift":dict(base="deadlift",name="Dumbbell Deadlift",kind="hang",move="db_deadlift",db=True,secondary=["hamstrings","quads","forearms"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_FORE="1",FA_MIN_STROKE="9"),first="end",floor=False,free=False,
   x=(.31,.33),turn=(90,90),by=(-.04,-.07),lean=52,knee=(6,85),knee_at=52,front=(.02,.05),foot=[.13,0,.074],toe=10,kneeout=10,pole=[.35,-.9,0],keys=[[0,"start"],[1.6,"end"],[1.8,"end"],[3.1,"start"],[3.3,"start"]],set=NEW),
 "dumbbell_bent_over_row":dict(base="barbell_row",name="Dumbbell Bent-Over Row",env=dict(FA_MIN_STROKE="9"),move="db_row",db=True,x=(.27,.29),turn=(25,40),lean=54,top=.36,gap=.006,set=NEW),
})
CH.update({
 "barbell_shrug":dict(name="Barbell Shrug",kind="shrug",move="shrug_bar",primary=["traps"],secondary=["forearms"],env=dict(FA_TRAPS="1",FA_FORE="1",FA_HEM="0.15",FA_MIN_STROKE="9"),yaw=160,pitch=14,gx=.29,shaft=.98,by=-.102,knee=8,hipback=5.2,toe=12,foot=[.13,0,.074],neck=(0,0),
   pole=(.6,-.75,0),clav=((0,0,0),(0,0,24)),keys=[[0,"start"],[.8,"end"],[1.4,"end"],[2.7,"start"],[3.0,"start"]],set=NEW),
 "dumbbell_shrug":dict(base="barbell_shrug",name="Dumbbell Shrug",move="shrug_db",db=True,x=(.30,.30),turn=(90,90),by=-.04,hipback=-2.3,pole=(.35,-.9,0),keys=[[0,"start"],[.8,"end"],[1.8,"end"],[3.1,"start"],[3.3,"start"]]),
})
CH.update({
 "trap_bar_deadlift":dict(base="dumbbell_deadlift",name="Trap Bar Deadlift",move="trap",trap=True,primary=["glutes","quads"],secondary=["hamstrings","lower_back","traps"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_SIDE="1",FA_MIN_STROKE="9"),yaw=130,pitch=16,
   x=(.315,.315),by=(-.05,-.05),lean=50,knee=(6,102.75),knee_at=50,front=(.02,.03),toe=10,kneeout=10),
 "trap_bar_shrug":dict(base="dumbbell_shrug",name="Trap Bar Shrug",move="shrug_trap",trap=True,x=(.315,.315)),
 "dumbbell_squat":dict(base="dumbbell_deadlift",name="Dumbbell Squat",move="db_squat",primary=["quads"],secondary=["glutes","adductors"],env=dict(FA_LEG="1",FA_HEM="0.15",FA_MIN_STROKE="9"),yaw=40,pitch=10,
   x=(.358,.412),by=(-.038,-.053),lean=38,knee=(6,123),knee_at=38,flat=True,bones={"spine03":[-2,0,0],"spine02":[-3,0,0],"clavicle.L":[-7,0,0]},front=(.02,.0),foot=[.175,0,.074],toe=17,kneeout=18,neck=(-10,-6),keys=[[0,"start"],[1.6,"end"],[1.7,"end"],[2.9,"start"],[3.0,"start"]]),
})
CH.update({
 "dumbbell_split_squat":dict(name="Dumbbell Split Squat",kind="split",move="split_squat",db=True,gx=.3,primary=["quads"],secondary=["glutes","adductors"],env=dict(FA_LEG="1",FA_HEM="0.15",FA_MIN_STROKE="9"),yaw=50,pitch=10,
   x=(.30,.30),turn=(90,90),hang=(0.,0.),foot=[.10,-.31,.074],toe=4,kneeout=4,back=dict(ball=[-.10,.50,.0305],yaw=-2,knee=2),heel=(48,68),hip_y=(.03,0.),lean=(4,8),low=.03,kmin=14,neck=(-4,-3),pole=[.35,-.9,0],
   keys=[[0,"start"],[1.6,"end"],[1.7,"end"],[2.9,"start"],[3.0,"start"]],set=NEW),
})
CH.update({
 "bulgarian_split_squat":dict(base="dumbbell_split_squat",name="Bulgarian Split Squat",move="bulgarian",bench=dict(top=.40,y=.715),back=dict(ball=[-.10,.70,.438],yaw=0,knee=2,flat=180,rest=.018),deep=(.46,.64),heel=(142,151),hip_y=(.03,0.),lean=(5,12),low=.09),
})
CH.update({
 "dumbbell_reverse_lunge":dict(base="dumbbell_split_squat",name="Dumbbell Reverse Lunge",kind="step",move="reverse_lunge",secondary=["glutes","hamstrings"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_MIN_STROKE="9"),
   step=dict(side="R",time=(.04,.6),high=.07),kmin=7,soft=[(.2,20),(.38,29),(.5,35),(.64,41)],hip_y=[(0,-.34),(.2,-.235),(.4,-.075),(.64,-.01),(1,.0)],lean=[(0,2),(.3,8),(1,8)],heel=[(0,0),(.1,20),(.64,52),(1,68)],keys=[[0,"start"],[2.2,"end"],[2.3,"end"],[4.1,"start"],[4.3,"start"]]),
})
CH.update({
 "dumbbell_lunge":dict(base="dumbbell_reverse_lunge",name="Dumbbell Lunge",move="lunge",step=dict(side="L",time=(.04,.6),high=.08,pitch=[(0,0),(.1,20),(.3,12),(.5,-8),(.62,-14),(.76,0),(1,0)]),
   soft=[(.2,18),(.34,25),(.46,33),(.64,41)],hip_y=[(0,.615),(.2,.50),(.4,.24),(.64,.03),(1,.0)],lean=[(0,2),(.3,5),(1,8)],heel=[(0,0),(.2,2),(.4,22),(.64,48),(1,68)]),
})
BACK=dict(db=False,gx=.38,shaft=1.2,plate=.18,on=(.0382,.5536),pole=[.45,-.1,-.9],bones={"spine03":[-2,0,0],"spine02":[-3,0,0],"clavicle.L":[-18,0,0]},neck0=(3,2),neck=(-3,-2),set={"leg_solver":"direct","props.bar.sleeve":.2})   # the bar on the upper back, hands and arms of barbell_back_squat
CH.update({
 "barbell_reverse_lunge":dict(base="dumbbell_reverse_lunge",name="Barbell Reverse Lunge",move="reverse_lunge_bar",**BACK,hip_y=[(0,-.36),(.2,-.245),(.4,-.075),(.64,-.01),(1,.0)],lean=[(0,9),(.3,12),(1,13)]),
 "barbell_lunge":dict(base="dumbbell_lunge",name="Barbell Lunge",move="lunge_bar",**BACK,hip_y=[(0,.595),(.2,.485),(.4,.235),(.64,.03),(1,.0)],lean=[(0,9),(.3,10),(1,13)]),
})
CH.update({
 "barbell_bulgarian_split_squat":dict(base="bulgarian_split_squat",name="Barbell Bulgarian Split Squat",move="bulgarian_bar",**BACK,lean=(9,16),hip_y=(.03,-.02)),
})
HIPS=json.load(open(HERE+"squats/hipfit.json"))   # hands on the hips: hipfit.py
CH.update({
 "bodyweight_lunge":dict(base="dumbbell_lunge",name="Bodyweight Lunge",move="lunge_free",bare="waist",pole=HIPS["pole"]),
 "good_morning":dict(base="romanian_deadlift",name="Good Morning",move="good_morning",**{**BACK,"neck":(-10,-7)},lean0=7,lean=75,knee=(12,22),line=(-.065,-.135),keys=[[0,"start"],[1.8,"end"],[2.0,"end"],[3.3,"start"],[3.5,"start"]]),
 "air_squat":dict(base="dumbbell_squat",name="Air Squat",move="air_squat",bare="front",level=True,flat=True,by=(-.04,-.06),lean=37,knee=(6,121),knee_at=37,bones={"spine03":[-2,0,0],"spine02":[-3,0,0],"clavicle.L":[0,0,0]}),
})
CH.update({   # Smith machine: the bar on the back goes straight up and down (one lean, one place); smith.py adds the frame
 "smith_machine_good_morning":dict(base="good_morning",name="Smith Machine Good Morning",line=(-.075,-.075),lean=68,knee=(12,19)),
 "smith_machine_split_squat":dict(base="dumbbell_split_squat",name="Smith Machine Split Squat",move="split_bar",**BACK,lean=(8,8),hip_y=(.02,.02)),
})
CH.update({
 "sumo_deadlift":dict(base="deadlift",name="Sumo Deadlift",move="sumo_pull",primary=["glutes","quads"],secondary=["adductors","hamstrings","lower_back"],env=dict(FA_LEG="1",FA_HAM="1",FA_HEM="0.15",FA_MIN_STROKE="9"),yaw=52,pitch=10,
   flow=.5,gx=.18,gap=.024,shaft=1.2,by=-.1,foot=[.36,0,.074],toe=38,kneeout=38,lean=[[.225,53],[.33,50],[.42,46],[.50,40.5],[.57,34.5]],neck=(-12,-8),keys=[[0,"start"],[1.4,"end"],[1.6,"end"],[3.3,"start"],[3.4,"start"]],set=NEW),
})
CH.update({   # rest = the two supports under the bar: x, width, depth (m); their height comes from the bar at the start
 "rack_pull":dict(base="deadlift",name="Rack Pull",move="rack",primary=["lower_back"],secondary=["glutes","traps","forearms"],env=dict(FA_LEG="1",FA_HEM="0.15",FA_FORE="1",FA_TRAPS="1",FA_SIDE="1",FA_MIN_STROKE="9"),yaw=150,pitch=14,
   shaft=1.2,floor=False,k0=30,flow=.5,rest=(.5,.09,.18),by=-.1,lean=[[.462,57],[.52,53],[.58,47.5],[.64,40.5]],neck=(-12,-8),keys=[[0,"start"],[1.2,"end"],[1.5,"end"],[3.0,"start"],[3.3,"start"]],set=NEW),
})
CALF=dict(kind="calf",primary=["calves"],secondary=[],env=dict(FA_CALF="1",FA_HEM="0.15",FA_MIN_STROKE="9"),yaw=130,pitch=8,gx=.3,foot=[.11,0,.1748],toe=8,kneeout=8,block=[.56,.30,.10],edge=.012,tip=(-17,37),knee=4,lean=2,over=.0,neck=(0,0),
   keys=[[0,"start"],[1.1,"end"],[1.6,"end"],[3.1,"start"],[3.5,"start"]],set={"leg_solver":"direct","camera.fill":.95})
CH.update({
 "bodyweight_calf_raise":dict(CALF,name="Bodyweight Calf Raise",move="calf_wall",wall=dict(x=.185,down=.03,bend=39,turn=-40,pole=[1,0,-.8],size=[.70,.04,1.75],cx=-.08),bare="front",db=True,x=(.262,.262),turn=(90,90),pole=[.35,-.9,0]),
 "dumbbell_calf_raise":dict(CALF,name="Dumbbell Calf Raise",move="calf_db",db=True,x=(.31,.31),turn=(90,90),hold=0.,pole=[.35,-.9,0]),
 "smith_machine_calf_raise":{**CALF,**BACK,"name":"Smith Machine Calf Raise","move":"calf_smith","lean":7,"neck":(-3,-2)},   # with a step under the feet, as the app says; smith.py adds the frame
 "barbell_calf_raise":{**CALF,**BACK,"name":"Barbell Calf Raise","move":"calf_bar","lean":7,"neck":(-3,-2),"block":None,"foot":[.11,0,.0748],"tip":(0,37)},
})
CH.update({   # arms that work from a still, bent trunk: kind "fly" (hand = (degrees up from hanging, degrees forward of straight out), start and end) and "kick" (only the elbow moves: bend = (start, end), out = degrees the upper arm opens from the trunk)
 "rear_delt_fly":dict(name="Rear Delt Fly",kind="fly",move="fly_bent",db=True,x=(.13,.13),turn=(90,90),gx=.13,primary=["rear_delts"],secondary=["upper_back"],env=dict(FA_MIN_STROKE="9",FA_RDELT="1"),yaw=137,pitch=11,lean=78,knee=24,hipback=17,
   hand=((-4,0),(88,8)),bend=16,pole=((1,.2,0),(0,.3,1)),blade=(8,-12),neck=(-12,-8),keys=[[0,"start"],[1.1,"end"],[1.4,"end"],[2.9,"start"],[3.0,"start"]],set=NEW),
 "two_arm_dumbbell_kickback":dict(base="rear_delt_fly",lean=68,hipback=16.5,name="Two-Arm Dumbbell Kickback",kind="kick",move="kick_bent",primary=["triceps"],secondary=[],env=dict(FA_MIN_STROKE="9",FA_TRI="1"),bend=(90,8),out=12,flare=11,foot=[.11,0,.074],yaw=120,pitch=28,blade=(-4,-4),keys=[[0,"start"],[1.0,"end"],[1.4,"end"],[2.8,"start"],[3.0,"start"]]),
 "seated_rear_delt_fly":dict(base="rear_delt_fly",hipback=16.5,name="Seated Rear Delt Fly",move="fly_seat",sit=dict(root=[0,0,.61],knee=[.12,-1.4,.6],top=.49),foot=[.10,-.60,.074],toe=4,lean=68,hand=((20,-101),(88,8)),bend=(24,20),long=.72,yaw=137,pitch=10,bones={"spine03":[0,0,0],"spine02":[0,0,0],"spine01":[0,0,0]}),
 "chest_supported_dumbbell_row":dict(base="rear_delt_fly",lean=68,hipback=16.5,name="Chest-Supported Dumbbell Row",kind="prow",move="row_prone",primary=["upper_back"],secondary=["lats","rear_delts","biceps"],env=dict(FA_MIN_STROKE="9"),prone=dict(slope=33,leg=40,knee=8,pitch=45,pad=[.29,.62,.075],low=.02),foot=[.10,0,.074],toe=0,
   hand=((1,0),None),bend=(12,0),top=dict(up=40,out=21,fore=27),pole=((.5,.9,.2),None),blade=(8,-12),neck=(-10,-6),yaw=140,pitch=34,keys=[[0,"start"],[1.0,"end"],[1.3,"end"],[2.8,"start"],[3.0,"start"]]),
})
CH.update({
 "chest_supported_reverse_fly":dict(base="chest_supported_dumbbell_row",name="Chest-Supported Reverse Fly",kind="fly",move="fly_prone",primary=["rear_delts"],secondary=["upper_back"],env=dict(FA_MIN_STROKE="9",FA_RDELT="1"),
   hand=((-1,0),(88,8)),bend=16,pole=((1,.2,0),(0,.3,1)),blade=(8,-12),yaw=145,pitch=36,keys=[[0,"start"],[1.1,"end"],[1.4,"end"],[2.9,"start"],[3.0,"start"]]),
})
CH.update({
 "incline_y_raise":dict(base="chest_supported_reverse_fly",name="Incline Y Raise",move="y_prone",primary=["upper_back"],secondary=["traps","rear_delts","side_delts"],env=dict(FA_MIN_STROKE="9",FA_RDELT="1",FA_TRAPS="1",FA_SIDE="1"),
   hand=((-1,0),(114,52)),bend=17,pole=((.6,.8,0),(.7,.1,-.8)),thumb=((0,-1,0),(-.81,-.22,.55)),blade=(8,-4),yaw=145,pitch=36),
})
CH.update({   # kneel = one side on a flat bench (right knee, shin and flat hand), the left foot on the floor, the left arm works: thigh = deg the kneeling thigh leans forward, pitch = its foot, cx = the bench's middle, hand = x of the flat hand, turn = deg its fingers point out, arm = bend of that elbow
 "one_arm_dumbbell_row":dict(base="rear_delt_fly",name="One-Arm Dumbbell Row",kind="prow",move="row_one",primary=["lats"],secondary=["upper_back","biceps","rear_delts"],env=dict(FA_MIN_STROKE="9"),kneel=dict(thigh=3,pitch=150,cx=-.115,hand=.19,turn=5,arm=8),foot=[.16,0,.074],toe=8,lean=80,knee=16,hipback=4,
   hand=((1,3),None),bend=(10,0),top=dict(up=49,out=14,fore=0,turn=12),pole=((.5,.9,.2),None),blade=(8,-12),neck=(-10,-6),yaw=135,pitch=30,keys=[[0,"start"],[1.0,"end"],[1.3,"end"],[2.8,"start"],[3.0,"start"]]),
})
CH.update({
 "dumbbell_triceps_kickback":dict(base="one_arm_dumbbell_row",name="Dumbbell Triceps Kickback",kind="kick",move="kick_one",primary=["triceps"],secondary=[],env=dict(FA_MIN_STROKE="9",FA_TRI="1"),bend=(90,8),out=12,flare=11,yaw=112,pitch=24,blade=(-4,-4),keys=[[0,"start"],[1.0,"end"],[1.4,"end"],[2.8,"start"],[3.0,"start"]]),
})
FLAT=dict(flat=True,bones={"spine03":[-2,0,0],"spine02":[-3,0,0],"clavicle.L":[-18,0,0]},yaw=90,pitch=10)   # a flat back and the shoulder blades back, as in the good morning; seen from the side (experts, 27 Dec 2026)
KEEP=dict(flat=False,yaw=130,pitch=12)
FLOOR_={**FLAT["bones"],"clavicle.L":[-10,0,0]}   # the weight starts at the floor: with the blades at -18 the arms are 4 cm too short
for k_,v_ in {"deadlift":dict(bones=FLOOR_,gx=.335,lean=[[.225,68],[.35,64],[.45,59],[.55,51.5],[.64,43]],yaw=100),"romanian_deadlift":dict(lean=79,yaw=100),"stiff_leg_deadlift":dict(lean=80,knee=(13,17),yaw=102),"dumbbell_romanian_deadlift":dict(lean=76),"dumbbell_deadlift":dict(bones=FLOOR_,lean=54,knee=(6,94),knee_at=54,x=(.315,.345)),
 "trap_bar_deadlift":dict(bones=FLOOR_,lean=52,knee=(6,108.8),knee_at=52),"sumo_deadlift":dict(bones={**FLOOR_,"clavicle.L":[-6,0,0]},gx=.19,lean=[[.225,54],[.33,51],[.42,47],[.50,41],[.57,35]],yaw=60),"rack_pull":dict(yaw=105,rest=(.5,.09,.18),lean=[[.412,59],[.48,55.5],[.55,49.5],[.62,42]])}.items(): CH[k_].update({**copy.deepcopy(FLAT),**v_})
for k_ in ("good_morning","dumbbell_squat"): CH[k_].update({k:v for k,v in KEEP.items() if k not in CH[k_]})   # the relatives that stay as they were
def merged(k):
    c=CH[k]
    if "base" not in c: return copy.deepcopy(c)
    o=merged(c["base"])
    for a,v in c.items(): o[a]={**o[a],**v} if isinstance(v,dict) and isinstance(o.get(a),dict) and a!="env" else v
    return o
C=merged(KEY); [C.update(json.loads(x[4:])) for x in ARGV if x.startswith("try=")]; C.get("flat") is False and "on" not in C and C.pop("bones",None); ONE="kneel" in C; SPLIT=C["kind"] in("split","step"); CALF_=C["kind"]=="calf"; LIFT=C["kind"] in("lift","hang","calf") or SPLIT; DB=bool(C.get("db")); BARE=C.get("bare"); WALL=C.get("wall")   # bare = empty hands: "waist" (on the hips) or "front" (hanging, then level in front)
tb=json.load(open(WT+"specs/barbell_curl.json")); env=dict(tb["env"]); env.pop("FA_FORE"); env.update(C["env"])
for k,v in env.items(): os.environ[k]=v
sys.path.insert(0,WT+"pipeline/forgeanim"); sys.path.insert(0,HERE+"tools")
import inspect,pk,arc,bar_gaps as BG,muscle_map as MM
if BARE:
    import rowpose as RP; HAND_={**HIPS["fit"],**({} if BARE=="waist" else dict(angles={"2":[10,14,10],"3":[12,16,12],"4":[14,18,12],"5":[16,18,12],"1":[[10,8,10],5,10]}))}; RP.HF.update({k:HAND_[k] for k in("angles","c","axis")}); pk.G,pk.PHI=RP.grasp()
from pk import *
ns=dict(pk.__dict__); src=inspect.getsource(pk.pose); assert "range(40)" in src; exec(src.replace("range(40)","range(14)"),ns); pose14=ns["pose"]   # animate.py stops after 14 passes
HW=b.W[:,b.i["head"]].copy(); CU=open(HERE+"tools/curls.py",encoding="utf8").read()
def take(*names):
    for n in names: exec(re.search(rf"^def {n}\(.*?(?=^\S)",CU,re.M|re.S)[0],globals())
take("bighead","uptwist","bar_","dumbbell")
b.reset(); REST=b.P.copy(); BG_N=BG.normals(REST,b.F); HEM=float(env.get("FA_HEM",.25)); HZ=.988-HEM
S={"key":KEY,"name":C["name"],"style":"muscle","primary":C["primary"],"secondary":C["secondary"],"grip_fit":tb["grip_fit"],
 "props":{"bar":{"type":"barbell","lead":True,"grip_x":C["gx"],"shaft":C.get("shaft",1.04),"sleeve":.2,"shaft_r":R,"plates":[C.get("plate",.225)],"plate_t":.045}},
 "camera":dict(tb["camera"],yaw=C["yaw"],pitch=C["pitch"]),"timing":{"fps":30,"keys":C["keys"]},"effort":{"start":0.0,"end":1.0},"check":{"move":C.get("move","deadlift" if LIFT else "row")},
 "defaults":{"feet":{"L":{"at":C.get("foot",[.145,0,.074]),"rot":[0,0,C.get("toe",13)]}},"hands":{"L":{"lever":True,"axis":[C.get("palm",-1),0,0]}},"bones":{}},"poses":{},"env":env}
if DB: S["props"]={f"db_{s}":{"type":"dumbbell","lead":True} for s in "LR"}; BASE=torso()[0].copy(); C["gx"]=C["x"][0]
if C.get("trap"):   # a trap bar between the two hands (27 Dec 2026)
    for s in "LR": S["props"][f"db_{s}"]["empty"]=True
    S["props"]["bar"]={"type":"trap_bar","follow":True,"handle_gap":round(2*C["x"][0],4)}; BG.TRAP.update(gap=2*C["x"][0])
if BARE: S["props"]={"hands":{"type":"free","lead":True}}; S["grip_fit"]=HAND_; S["defaults"]["hands"]["L"]["cock"]=round(HIPS["cock"],2) if BARE=="waist" else 0
if ONE:   # the right hand lies flat on the bench (flathand.py)
    S["props"]={"db_L":S["props"]["db_L"]}; S["effort"]={"start":[0.,0.],"end":[1.,0.]} if KEY=="dumbbell_triceps_kickback" else S["effort"]; KEY=="dumbbell_triceps_kickback" or S["env"].update(FA_ONE_SIDE="L"); FLAT_=json.load(open(HERE+"hinge/flathand.json")); S["grip_fit_R"]={k:FLAT_[k] for k in("angles","c","axis")}
    import rowpose as RP; HF_={**RP.HF,**S["grip_fit_R"]}; o_=RP.HF; RP.HF=HF_; FIT_=(*RP.grasp(),HF_); RP.HF=o_
if WALL:   # the right hand lies flat on a wall in front (flathand.py): x = from the middle, down = palm under the shoulder half-way (m), bend = elbow half-way (deg), size and cx = the panel
    FLAT_=json.load(open(HERE+"hinge/flathand.json")); S["grip_fit_R"]={k:FLAT_[k] for k in("angles","c","axis")}; HF_={**RP.HF,**S["grip_fit_R"]}; o_=RP.HF; RP.HF=HF_; FIT_=(*RP.grasp(),HF_); RP.HF=o_
KN=None   # what the right side does: dict(right=leg, right_arm=arm)
def two(v): return tuple(v) if isinstance(v,(tuple,list)) else (v,v)
def dbM(at,h): M=np.eye(4); M[:3,:3]=frame(np.array(h,float),np.array([0,0,1.])); M[:3,3]=at; return M
def held(u): return tuple(a+(b_-a)*u for a,b_ in(two(C["x"]),two(C["turn"]))) if DB else None   # hand x and turn of the handles, u = 0 start (standing), 1 = end (bottom)
FT_=S["defaults"]["feet"]["L"]; A=np.array(FT_["at"],float); TOE=FT_["rot"][2]; GX=C["gx"]; AX=S["defaults"]["hands"]["L"]["axis"]
j=lambda n:b.R[b.i[n]][:3,3]; HO=j("upperleg01.L")-R0; SO=j("upperarm01.L")-R0; L1=np.linalg.norm(j("lowerleg01.L")-j("upperleg01.L")); L2=np.linalg.norm(j("foot.L")-j("lowerleg01.L")); KO=C.get("kneeout",TOE); KD=np.array([math.sin(math.radians(KO)),-math.cos(math.radians(KO)),0])
LEGS=LEG&isb&(b.P[:,0]>-1e-6); z0=REST[LEGS][:,2]; OFF=np.where((z0>HZ-.01),.0085+.016*np.clip((1.008-z0)/(1.008-HZ),0,1)**.8,0)   # the shorts stand off the skin
def place(t,k,p):
    """trunk lean t, knee bend k, the line ankle - hip leans back by p (rad) -> root place, hip and shoulder joint"""
    X=np.array(euler((t,0,0))); D=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(math.radians(k))); hx=(X@HO)[0]; r=math.sqrt(D*D-(hx-A[0])**2); H=np.array([hx,A[1]+r*math.sin(p),A[2]+r*math.cos(p)]); loc=H-X@HO; return loc,H,loc+X@SO
def q_(loc,t,bones,bar,pole,hold=None):
    """hold (dumbbells) = (hand x, direction of the handle or its turn in degrees)"""
    q=q0(loc,t,bones,bar,pole)
    if "sit" in C: q["knee"]=C["sit"]["knee"]
    if "prone" in C: q.update(knee=S["defaults"]["knees"]["L"],frot=S["defaults"]["feet"]["L"]["rot"],toesL=S["defaults"]["toes"]["L"])
    if (ONE or WALL) and KN: q.update(KN)
    if DB: x,h=hold or held(0); h=arc.turned(h) if np.isscalar(h) else h; q["bar"][0]=0.; q.update(gx=float(x),step=.6,axis=((np.array(euler((float(t),0,0)))@BASE).T@np.array(h)).tolist(),**({"M":dbM([x,bar[1],bar[2]],h)} if not BARE else {"cock":S["defaults"]["hands"]["L"]["cock"]}))
    return q
def q0(loc,t,bones,bar,pole):
    q=q1(loc,t,bones,bar,pole)
    if SPLIT and RIGHT is not None: a=math.radians(RIGHT["knee"]); q["right"]={**RIGHT,"knee_at":np.array(loc)+np.array(euler((t,0,0)))@(HO*[-1,1,1])+[-math.sin(a),-math.cos(a),0]}
    if (SPLIT or CALF_) and LEFT is not None: q.update(foot=LEFT["at"],frot=LEFT["rot"],toesL=LEFT["toes"])
    return q
RIGHT=LEFT=None; BOX=[]
def q1(loc,t,bones,bar,pole): loc=np.array(loc,float); bones={**C["bones"],**bones} if C.get("flat") else bones; return dict(loc=loc.tolist(),rot=[float(t),0,0],bones=bones,foot=A.tolist(),frot=FT_["rot"],knee=(loc+np.array(euler((t,0,0)))@HO+KD).tolist(),bar=[float(v) for v in bar],gx=GX,pole=list(pole),axis=AX)
if C.get("flat"): pose(q_([0,0,1.],0,{},[0,-.1,.8],(.6,-.75,0))); SO=b.head("upperarm01.L")-np.array([0,0,1.]); b.reset()   # the shoulder joint moves with the shoulder blades
def nk(w): (n,h),(n0,h0)=C["neck"],C.get("neck0",(0,0)); return {"neck01":[n0+n*w,0,0],"head":[h0+h*w,0,0]}
def clothed(P,c,M=None):
    if M is not None: return float((BG.weight(P[LEGS],M)-OFF).min())
    d=np.hypot(P[LEGS][:,1]-c[1],P[LEGS][:,2]-c[2])-R-OFF; return float(d.min())
def PI(x,y):
    """a line through the points that never overshoots them"""
    x,y=np.array(x,float),np.array(y,float); h=np.diff(x); d=np.diff(y)/h; m=np.r_[d[0],[0 if a*c<=0 else (2*h2+h1+h2+2*h1)/((2*h2+h1)/a+(h2+2*h1)/c) for a,c,h1,h2 in zip(d,d[1:],h,h[1:])],d[-1]]
    def f(v): v=np.asarray(v,float); i=np.clip(np.searchsorted(x,v,"right")-1,0,len(h)-1); u=(v-x[i])/h[i]; return y[i]*(2*u**3-3*u**2+1)+h[i]*m[i]*(u**3-2*u**2+u)+y[i+1]*(3*u**2-2*u**3)+h[i]*m[i+1]*(u**3-u**2)
    return f
def even(x,y,lam,n=41):
    """the points y(x), smoothed, on n even places; both ends stay"""
    B=np.zeros((len(x),n)); g=np.array(x)*(n-1); i=np.minimum(g.astype(int),n-2); B[range(len(x)),i]=1-(g-i); B[range(len(x)),i+1]=g-i; W=np.ones(len(x)); W[[0,-1]]=1e4; D=np.diff(np.eye(n),2,0)*(n/12)**2; return np.linalg.solve(B.T@(W[:,None]*B)+lam*D.T@D,B.T@(W*np.array(y)))
def solve_lift():
    BY=C["by"]; pole=C.get("pole",[.6,-.75,0]); rch=lambda s_,z:math.sqrt((s_[0]-GX)**2+(s_[1]-BY)**2+(s_[2]-z)**2); ph=C.get("bend",12)
    def phi(t,k,z,L,near=False):   # the line ankle - hip that puts the shoulder one arm's length from the bar, the shoulder as near over the bar as can be
        f=lambda p:rch(place(t,k,p)[2],z)-L; ps=np.radians(np.arange(-15,60,1.)); v=[f(p) for p in ps]; best=None
        for a,c,x,y in zip(ps,ps[1:],v,v[1:]):
            if x*y<=0:
                lo,hi=a,c
                for _ in range(24): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)*x>0 else (lo,m)
                s_=place(t,k,lo)[2]
                if s_[2]>z+.3 and (best is None or abs(BY-s_[1])<best[0]): best=(abs(BY-s_[1]),lo)
        if best is None and near: i=int(np.argmin(np.abs(v))); print(f"no exact place: lean {t:.1f} knee {k:.1f} bar {z:.3f}, arm off by {v[i]*1000:.1f} mm"); return ps[i]
        return best and best[1]
    def at(t,k,p,z): return pose(q_(place(t,k,p)[0],t,{},[0,BY,z],pole))
    top=C["knee_top"]; Ls=[]
    def armlen(mk):   # arm length (shoulder joint to hand) with the wanted small bend of the elbow
        lo,hi=.59,.66
        for _ in range(12):
            m=(lo+hi)/2; I=mk(m); lo,hi=(m,hi) if I is not None and I["elbow"]>ph and I["hand_mm"]<1 else (lo,m)
        return lo
    zt=lambda p,L:place(0,top,p)[2][2]-math.sqrt(L*L-(place(0,top,p)[2][0]-GX)**2-(place(0,top,p)[2][1]-BY)**2)
    p1=math.radians(5); 
    for _ in range(3):
        LT=armlen(lambda L:at(0,top,p1,zt(p1,L))[1]); lo,hi=0.,math.radians(12)
        for _ in range(12): m=(lo+hi)/2; lo,hi=(m,hi) if clothed(at(0,top,m,zt(m,LT))[0],[0,BY,zt(m,LT)])<C["gap"] else (lo,m)
        p1=hi
    ZT=zt(p1,LT); z0_=C["lean"][0][0]; t0=C["lean"][0][1]
    LB=armlen(lambda L:(lambda p:at(t0,C.get("k0",88),p,z0_)[1] if p is not None else None)(phi(t0,C.get("k0",88),z0_,L))); arm=lambda t:LB+(LT-LB)*(1-t/t0)
    tz=PI([z for z,_ in C["lean"]]+[ZT],[t for _,t in C["lean"]]+[0.]); zs=np.linspace(z0_,C['lean'][-1][0],10); ks=[]
    kmin=C.get("kmin",top)
    for z in zs:   # the most upright shin that still leaves the bar its room: the first knee bend at which the gap falls to its size
        t=float(tz(z)); g=lambda k:(lambda p:9. if p is None else clothed(at(t,k,p,z)[0],[0,BY,z]))(phi(t,k,z,arm(t))); k=kmin; last=None
        while k<112 and g(k)>C["gap"]: last=k; k+=5
        if last is not None:
            lo,hi=last,k
            for _ in range(8): m=(lo+hi)/2; lo,hi=(m,hi) if g(m)>C["gap"] else (lo,m)
            k=lo
        ks.append(min(k,C.get("kmax",112)))
    print("bar height",zs.round(3).tolist(),ZT.__round__(3)); print("knee bend ",np.round(ks,1).tolist()); print("arm",round(LB,4),round(LT,4))
    ts=float(tz(zs[-1]))   # from here up: the knees straighten evenly with the trunk, the hips keep the bar at the thighs, the arms give the bar's height
    def lean_back(t,k):
        L=arm(t); hz=lambda p:zz(place(t,k,p)[2],L); lo,hi=math.radians(-6),math.radians(30)
        for _ in range(13): m=(lo+hi)/2; z_=hz(m); lo,hi=(m,hi) if clothed(at(t,k,m,z_)[0],[0,BY,z_])<C["gap"] else (lo,m)
        return hi,hz(hi)
    zz=lambda s_,L:s_[2]-math.sqrt(max(1e-6,L*L-(s_[0]-GX)**2-(s_[1]-BY)**2)); tu=np.linspace(ts,0,8)[1:]; ku=top+(ks[-1]-top)*tu/ts; zu_=[lean_back(a,c)[1] for a,c in zip(tu,ku)]; print("upper part: lean",tu.round(1).tolist(),"bar",np.round(zu_,3).tolist())
    z=np.r_[zs,zu_]; k=np.r_[ks,ku]; t=np.r_[tz(zs),tu]; ZT=z[-1]; s_=np.r_[0,np.cumsum(np.sqrt((np.diff(z)/(ZT-z0_))**2+(np.diff(t)/t0)**2+(np.diff(k)/(max(k)-top))**2))]; s_/=s_[-1]
    ksm=PI(np.linspace(0,1,41),even(s_,k,C.get("smooth",.3))); zu=PI(s_,z); tu_=PI(s_,t); u=np.linspace(0,1,C.get("n",17)); K=[]
    for x in u:
        z_=float(zu(x)); t_=float(tu_(x)); k_=float(ksm(x)) if x<1 else top; p,z_=(phi(t_,k_,z_,arm(t_),True),z_) if t_>ts+.01 else lean_back(t_,k_); loc=place(t_,k_,p)[0]; K.append([round(float(v),4) for v in(loc[1],loc[2],t_,BY,z_)])
    if C.get("flow"):   # one even way of the hips over the whole lift (no corner where the thighs take over); the arms give the bar's height
        Q=[]
        for x in u: t_=float(tu_(x)); k_=float(ksm(x)) if x<1 else top; Q.append((t_,k_,phi(t_,k_,float(zu(x)),arm(t_),True) if t_>ts+.01 else lean_back(t_,k_)[0]))
        ps=even(u,[q[2] for q in Q],C["flow"],len(u)); print("hips back (deg): solved",np.degrees([q[2] for q in Q]).round(1).tolist(),"taken",np.degrees(ps).round(1).tolist()); K=[]
        for (t_,k_,_),p in zip(Q,ps): loc,_,sh=place(t_,k_,p); K.append([round(float(v),4) for v in(loc[1],loc[2],t_,BY,zz(sh,arm(t_)))])
    if "knots" in ARGV: print("knots: root y, z, lean, bar z | knee bend"); [print(k_[0],k_[1],k_[2],k_[4],"|",round(float(ksm(x)),1)) for k_,x in zip(K,u)]
    S["hinge"]={"knots":K,"knee":KO}; a,c=("start","end") if C.get("first")!="end" else ("end","start")
    S["poses"]={a:{"hinge":{"u":0},"bones":nk(1),"lever":{"pole":pole}},c:{"hinge":{"u":1},"bones":nk(0),"lever":{"pole":pole}}}; S["defaults"]["bones"]=C.get("bones",{}); S["check"]["floor"]=bool(C.get("floor"))
    if "rest" in C: supports()
def supports():
    x,w,d=C["rest"]; top=round(C["lean"][0][0]-R,4); y=C["by"]; S["machine"]={"parts":[{"name":n,"shape":"box","size":[a,c,h],"at":[x,y,round(z,4)],"mirror":True,"mat":m} for n,a,c,h,z,m in(("support top",w,d,.03,top-.015,"pad"),("support",w*.7,d*.6,round(top-.055,4),.025+(top-.055)/2,"frame"),("support foot",w*1.3,.34,.025,.0125,"frame"))]}
    for q in S["machine"]["parts"]:
        for s in(1,-1): M=np.eye(4); M[:3,3]=np.array(q["at"])*[s,1,1]; BOX.append((q["name"],M,q["size"]))
def solve_on():
    """good morning: the bar lies ON the back, a fixed point of the trunk. lean0 -> lean, knees soft; the hips go back just so far that the bar stands on its line (y, standing and bottom): body and bar together balance over the foot"""
    tb=C["lean"]; n=17; ts=np.linspace(C["lean0"],tb,n); (kt,kb),(y0,y1)=C["knee"],C["line"]; s=np.linspace(0,1,n); s=s*s*(3-2*s); K=[]; on=np.array([0,*C["on"]]); p_=[]
    for t,w in zip(ts,s):
        k=kt+(kb-kt)*w; y=y0+(y1-y0)*w; lo,hi=math.radians(-20),math.radians(50); r=np.array(euler((t,0,0)))@on
        for _ in range(30): m=(lo+hi)/2; lo,hi=(m,hi) if place(t,k,m)[0][1]+r[1]<y else (lo,m)
        loc=place(t,k,m)[0]; c=loc+r; p_.append(round(math.degrees(m),1)); K.append([round(float(v),4) for v in(loc[1],loc[2],t,c[1],c[2])])
    print("hips back (deg)",p_); S["hinge"]={"knots":K[::-1],"knee":KO}; S["poses"]={a:{"hinge":{"u":u},"bones":nk(1-u),"lever":{"pole":C["pole"]}} for a,u in(("start",1),("end",0))}; S["defaults"]["bones"]=C["bones"]; S["check"]["floor"]=False
def solve_hang():
    if "on" in C: return solve_on()
    y0,y1=C["by"]; pole=C.get("pole",[.6,-.75,0]); ph=C.get("bend",12); (kt,kb),tb=C["knee"],C["lean"]; n=C.get("n",17); ts=np.linspace(0,tb,n); x=np.clip(ts/C["knee_at"],0,1); ks=kt+(kb-kt)*(x*x*(3-2*x))
    by=lambda t:y0+(y1-y0)*(lambda x:x*x*(3-2*x))(t/tb)
    at=lambda t,k,p,z:pose(q_(place(t,k,p)[0],t,{},[0,by(t),z],pole,held(t/tb))); zz=lambda s_,L,t:s_[2]-math.sqrt(max(1e-6,L*L-(s_[0]-(held(t/tb)[0] if DB else GX))**2-(s_[1]-by(t))**2)); fr_=two(C["front"]); mat=lambda t,z:dbM([held(t/tb)[0],by(t),z],arc.turned(held(t/tb)[1])) if DB else None
    def armlen(t,k,p):
        lo,hi=.59,.66
        for _ in range(12): m=(lo+hi)/2; I=at(t,k,p,zz(place(t,k,p)[2],m,t))[1]; lo,hi=(m,hi) if I["elbow"]>ph and I["hand_mm"]<1 else (lo,m)
        return lo
    def hips(t,k,L):
        lo,hi=math.radians(-6),math.radians(45)
        for _ in range(12): m=(lo+hi)/2; z_=zz(place(t,k,m)[2],L,t); lo,hi=(m,hi) if C.get("free",True) and clothed(at(t,k,m,z_)[0],[0,by(t),z_],mat(t,z_))<C["gap"] else (lo,m)
        g=hi; lo,hi=math.radians(-6),math.radians(45)
        for _ in range(20): m=(lo+hi)/2; lo,hi=(m,hi) if by(t)-place(t,k,m)[2][1]>fr_[0]+(fr_[1]-fr_[0])*t/tb else (lo,m)
        return g,hi
    LT=armlen(0,kt,.08); LB=armlen(tb,kb,.3); arm=lambda t:LT+(LB-LT)*t/tb; G=np.array([hips(t,k,arm(t)) for t,k in zip(ts,ks)]); w=C.get("soft",.012); p=np.maximum(G.max(1),(G.sum(1)+np.sqrt((G[:,0]-G[:,1])**2+w*w))/2) if C.get("free",True) else G[:,1]
    p=even(np.linspace(0,1,n),p,C.get("smooth",.02),n); print("lean",ts.round(1).tolist()); print("knee",ks.round(1).tolist()); print("hips back for the legs",np.degrees(G[:,0]).round(1).tolist()); print("  for the shoulders  ",np.degrees(G[:,1]).round(1).tolist()); print("  taken              ",np.degrees(p).round(1).tolist())
    if DB: i_=range(0,n,4); arm=PI(ts[::4],[armlen(ts[i],ks[i],p[i]) for i in i_])   # the turned hand changes the length of the hanging arm on the way
    K=[]
    for t,k,q in zip(ts,ks,p): loc,H,s_=place(t,k,q); K.append([round(float(v),4) for v in(loc[1],loc[2],t,by(t),zz(s_,arm(t),t),*(held(t/tb) if DB else ()))])
    pole=arms_front(K,tb) if BARE else pole; print("arm",round(LB,4),round(LT,4),"bar",[k_[4] for k_ in K]); S["hinge"]={"knots":K[::-1],"knee":KO}
    S["poses"]={a:{"hinge":{"u":u},"bones":nk(1-u),"lever":{"pole":pole if not BARE else pole[int(1-u)]}} for a,u in(("start",1),("end",0))}; S["defaults"]["bones"]=C.get("bones",{}); S["check"]["floor"]=False
def solve_calf():
    """the feet turn about the ball on the block, the toes stay flat; knees and trunk are still, the body's y is one number, so it goes straight up; the hands go with the shoulders"""
    global LEFT
    rA=j("foot.L"); rB=np.array([rA[0],-.158,.030]); tip=C["tip"]; yaw=TOE; an=(rA-rB)*[0,1,1]; n=9; us=np.linspace(0,1,n); Zr=euler((0,0,yaw)); ball=A-Zr@an; k=C["knee"]; t=C["lean"]; X=np.array(euler((t,0,0))); D=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(math.radians(k)))
    F_=lambda s_:{"pivot":(ball*[s_,1,1]).round(4).tolist(),"ankle":an.round(4).tolist(),"yaw":s_*yaw,"knee":KO,"knots":[[round(tip[0]+(tip[1]-tip[0])*u,3),0.] for u in us],"toes":1}; fr=F_(1); bs=C["block"]; top=A[2]-.0748
    if not bs: BOX.append(BG.FLOOR)
    else: M=[bs[0],bs[1],round(top,4)]; at=[0,round(float(ball[1])+C["edge"]-bs[1]/2,4),round(top/2,4)]; S["machine"]={"parts":[{"name":"block","shape":"box","size":M,"at":at,"mat":"frame"}]}; T_=np.eye(4); T_[:3,3]=at; BOX.append((T_,M))
    pole=C["pole"]; S["defaults"]["bones"]=C.get("bones",{}); bones={**S["defaults"]["bones"],**nk(0)}
    def body(Y,u):
        a=np.array(arc.back_foot(fr,u)["at"]); h=X@HO; dx=h[0]-a[0]; dy=Y+h[1]-a[1]; return np.array([0,Y,a[2]+math.sqrt(D*D-dx*dx-dy*dy)-h[2]])
    if "on" in C: rel=X@np.array([0,*C["on"]]); hand=lambda loc,L:loc+rel
    else:
        def hand(loc,L): s_=loc+X@SO; x=C["x"][0] if DB and not BARE else .262; a=math.asin((C["hold"] if not BARE else .0655)/L); c=math.sqrt(L*L-(x-s_[0])**2)*math.cos(a); return np.array([x,s_[1]-math.sin(a)*L,s_[2]-c])
    hd=(lambda p:(p[0],[0,-math.cos(math.radians(6)),math.sin(math.radians(6))] if BARE else float(C["turn"][0])) if DB else None)
    def mk(Y,u,L):
        global LEFT
        LEFT=arc.back_foot(fr,u); loc=body(Y,u); p=hand(loc,L); return pose(q_(loc,t,bones,[0,p[1],p[2]],pole,hd(p))),loc,p
    L=.62
    if "on" not in C:
        lo,hi=.56,.66
        for _ in range(12): m=(lo+hi)/2; I=mk(0,.5,m)[0][1]; lo,hi=(m,hi) if I["elbow"]>C.get("bend",12) and I["hand_mm"]<1 else (lo,m)
        L=lo
    FO=np.where(FOOT&isb&(REST[:,0]>0))[0]; Y=0.
    for _ in range(4):
        (P,I),loc,p=mk(Y,.5,L); w=BG.calf_frame(P,b.F,REST,isb,FO,*BOX[0],[b.head(x) for x in("upperarm01.L","upperleg01.L","lowerleg01.L","foot.L")],p[1],C["move"],TOE); Y+=float(ball[1])+C["over"]-w["weight_y"]
    K=[]
    for u in us: loc=body(Y,u); p=hand(loc,L); K.append([round(float(v),4) for v in(loc[1],loc[2],t,p[1],p[2],*((p[0],*hd(p)[1]) if BARE else hd(p) if DB else ()))])
    print("root y",round(Y,4),"arm",round(L,4),"ball",ball.round(4).tolist(),"height",[k_[1] for k_ in K]); S["hinge"]={"knots":K,"knee":KO,"front":fr,"back":F_(-1)}
    S["poses"]={a:{"hinge":{"u":u},"bones":nk(0),"lever":{"pole":list(pole)}} for a,u in(("start",0),("end",1))}; S["check"]["floor"]=False
    if WALL: solve_wall(mk(Y,.5,L)[2],lambda:mk(Y,.5,L))
def solve_wall(_,go):
    """the flat right hand: palm to the wall, fingers up; how far in front of the shoulder comes from the bend of the elbow half-way; the wall stands where the skin of the hand ends"""
    global KN
    (P,I),loc,p=go(); S_=np.array(I["S"]); gn=un(FIT_[0][:3,:3].T@np.array(FLAT_["n"])); tw=math.radians(WALL.get("turn",0)); AX_=np.array([-math.cos(tw),0,math.sin(tw)]); W_=np.array([0,-1.,0]); aim=un(gn[1]*W_-gn[2]*np.cross(AX_,W_)); c=WALL; r4=lambda v:[round(float(x),4) for x in v]
    def at(f):
        global KN
        KN=dict(right_arm=dict(bar=[0.,round(float(S_[1])-f,4),round(float(S_[2])-c["down"],4)],gx=c["x"],pole=c["pole"],axis=AX_,aim=r4(aim),step=.6,fit=FIT_,bones={**nk(1),"clavicle.L":[0,0,0]})); return go()[0]
    lo,hi=.30,.62
    for _ in range(12): m=(lo+hi)/2; I=at(m)[1]; lo,hi=(m,hi) if I["elbow_R"]>c["bend"] and I["hand_mm_R"]<1 else (lo,m)
    P,I=at(lo); hd=FIN&isb&(REST[:,0]<0); face=round(float(P[hd][:,1].min())+.001,4); M=c["size"]; b_=[c["cx"],round(face-M[1]/2,4),M[2]/2]; S["machine"]["parts"].append({"name":"wall","shape":"box","size":M,"at":b_,"mat":"frame"}); T_=np.eye(4); T_[:3,3]=b_; BOX.append((T_,M)); ra=KN["right_arm"]
    print("wall face",face,"hand in front",round(lo,3),{k:I[k] for k in("elbow_R","wrist_R","twist_R","hand_mm_R")}); S["defaults"]["hands"]["R"]={"lever":True,"axis":r4(-AX_),"aim":ra["aim"]}
    for q in S["poses"].values(): q["lever"]["R"]=dict(way="line",at=[c["x"],*ra["bar"][1:]],pivot=r4(S_),pole=c["pole"],handle=r4(AX_)); q["bones"]={**q["bones"],"clavicle.R":[0,0,0]}
def arms_front(K,tb):
    """empty hands: from hanging beside the legs (palms in) to level in front of the shoulders (palms down), in step with the trunk"""
    for k in K:
        w=k[2]/tb; w=1. if C.get("level") else w*w*(3-2*w); X=np.array(euler((k[2],0,0))); s_=np.array([0,k[0],k[1]])+X@SO; a=math.radians(6+(C.get("raise",88)-6)*w); r=math.radians(90*w); f=np.array([0,-math.cos(a),math.sin(a)]); x=.262-.075*w; L=.627+.003*w
        h=math.cos(r)*f-math.sin(r)*np.array([1.,0,0]); d=np.array([x-s_[0],-math.sin(a)*L,-math.cos(a)*L]); k[3:]=[round(float(v),4) for v in(s_[1]+d[1],s_[2]+d[2],x,*h)]
    return ([.75,-.1,-.6] if C.get("level") else [.35,-.9,0]),[.75,-.1,-.6]   # level = True: in front from the start
def solve_split():
    global RIGHT
    if "bench" in C:   # seat.py's flat bench, turned crosswise
        import seat; bn=C["bench"]; S["machine"]={"parts":[{**p_,"size":[p_["size"][1],p_["size"][0],p_["size"][2]],"at":[p_["at"][1],round(bn["y"]+p_["at"][0],4),p_["at"][2]],**({"name":"bench"} if p_["name"]=="seat" else {})} for p_ in seat.flat(top=bn["top"],front=-.45,long=.9)]}
        for p_ in S["machine"]["parts"]: p_.pop("role",None)
        BOX.extend((t[2],t[3]) for t in seat.things(S))
    n=C.get("n",17); us=np.linspace(0,1,n); mixu=lambda v,u:v[0]+(v[1]-v[0])*u; bk=C["back"]; ball=np.array(bk["ball"],float); rA=b.R[b.i["foot.R"]][:3,3]; rB=np.mean([b.R[b.i[f"toe{i}-1.R"]][:3,3] for i in range(1,6)],0); pole=C["pole"]
    B={"pivot":ball.tolist(),"ankle":(rA-rB).round(4).tolist(),"yaw":bk["yaw"],"knee":bk["knee"],"knots":[[round(mixu(C["heel"],u),3),0.] for u in us],"toes":bk.get("toes",1),**({"flat":bk["flat"]} if "flat" in bk else {})}; FR=np.where(FOOT&isb&(REST[:,0]<0))[0]; KN=np.where(LEG&isb&(REST[:,0]<0)&(np.abs(REST[:,2]-j("lowerleg01.L")[2])<.14))[0]
    def hips(u): t=mixu(C["lean"],u); return t,np.array(euler((t,0,0)))
    def bends(u,z):
        global RIGHT
        RIGHT=arc.back_foot(B,u); t,X=hips(u); o=[]
        for m,a in((1,A),(-1,np.array(RIGHT["at"]))): H=np.array([(X@HO)[0]*m,mixu(C["hip_y"],u),z]); D=min(np.linalg.norm(a-H),L1+L2); o.append(math.degrees(math.pi-math.acos(np.clip((L1*L1+L2*L2-D*D)/(2*L1*L2),-1,1))))
        return o
    def at(u,z,hand=None):
        bends(u,z); t,X=hips(u); loc=np.array([0,mixu(C["hip_y"],u),z])-X@HO*[0,1,1]; s_=loc+X@SO; x,tn=held(u) if DB else (0,0); y=s_[1]-mixu(C["hang"],u)
        if "on" in C: c=loc+X@np.array([0,*C["on"]]); return pose14(q_(loc,t,{**C["bones"],**nk(u)},[0,c[1],c[2]],pole))+(loc,t,c[1],0,0,c[2])
        if hand is None: return pose14(q_(loc,t,nk(u),[0,y,s_[2]-.62],pole,(x,tn)))+(loc,t,y,x,tn)
        zh=s_[2]-math.sqrt(hand**2-(s_[0]-x)**2-(s_[1]-y)**2); return pose14(q_(loc,t,nk(u),[0,y,zh],pole,(x,tn)))+(loc,t,y,x,tn,zh)
    floor=float(REST[FOOT&isb][:,2].min()); goal=bk.get("rest",floor-.0008); low_=lambda Q:min(float(BG.box(Q,*t).min()) for t in BOX) if BOX else float(Q[:,2].min())
    def lifts():
        for i in range(n): P=at(us[i],(zt+(zb-zt)*us[i]))[0]; B["knots"][i][1]=round(B["knots"][i][1]+goal-low_(P[FR]),4)
    zt,zb=.8,.45
    for turn in range(2):
        lo,hi=.6,1.
        for _ in range(20): m=(lo+hi)/2; lo,hi=(m,hi) if min(bends(0,m))>C["kmin"] else (lo,m)
        zt=lo; lo,hi=C.get("deep",(.30,.62))
        for _ in range(11): m=(lo+hi)/2; lo,hi=(m,hi) if at(1,m)[0][KN][:,2].min()<C["low"] else (lo,m)
        zb=hi
        [lifts() for _ in range(3 if BOX else 1)]
    print("hips",round(zt,4),round(zb,4),"front / back knee standing",np.round(bends(0,zt),1),"bottom",np.round(bends(1,zb),1),"lift (mm)",[round(k[1]*1000,1) for k in B["knots"]][::4]); K=[]
    def armlen(u,z):
        lo,hi=.58,.66
        for _ in range(11): m=(lo+hi)/2; I=at(u,z,m)[1]; lo,hi=(m,hi) if I["elbow"]>C.get("bend",10) and I["hand_mm"]<1 else (lo,m)
        return lo
    L=[armlen(u,zt+(zb-zt)*u) if DB else 0. for u in(0,.5,1)]; arm=PI([0,.5,1],L)
    for u in us: o=at(u,zt+(zb-zt)*u,float(arm(u))); loc,t,y,x,tn,zh=o[2:]; K.append([round(float(v),4) for v in(loc[1],loc[2],t,y,zh,*((x,tn) if DB else ()))])
    S["hinge"]={"knots":K,"knee":KO,"back":B}; S["poses"]={a:{"hinge":{"u":u},"bones":nk(u),"lever":{"pole":pole}} for a,u in(("start",0),("end",1))}; S["defaults"]["bones"]=C.get("bones",{})
def solve_step():
    """a lunge: stand, step (right foot back or left foot forward), straight down; the same way back. All lines run through one u; s = the share of the time (the clip eases u = s*s*(3-2s))"""
    global RIGHT,LEFT
    st=C["step"]; side=st["side"]; n=C.get("n",33); us=np.linspace(0,1,n); sg=np.linspace(0,1,4001); tt=np.interp(us,sg*sg*(3-2*sg),sg); s0,s1=st["time"]; pole=C["pole"]; bk=C["back"]; g_=np.linspace(0,1,41); line=lambda T:(lambda f:lambda u:float(f(u)))(PI(g_,even(g_,PI(*zip(*T))(g_),C.get("smooth",.03)))); ul=float(s1*s1*(3-2*s1))
    lean,hy=line(C["lean"]),line(C["hip_y"]); x_=np.clip((tt-s0)/(s1-s0),0,1); prog=np.clip((x_-.06)/.86,0,1); prog=prog*prog*(3-2*prog); air=st["high"]*16*(x_*(1-x_))**2; goal=float(REST[FOOT&isb][:,2].min())-.0008; paths={}; pts={}
    for S_,sx in(("R",-1),("L",1)):
        if S_=="L" and side=="R": continue
        rA=b.R[b.i["foot."+S_]][:3,3]; rB=np.mean([b.R[b.i[f"toe{i}-1.{S_}"]][:3,3] for i in range(1,6)],0); an=rA-rB; yaw=bk["yaw"] if S_=="R" else TOE; w=math.radians(yaw); up=line(C["heel"] if S_=="R" else st["pitch"])
        ball=np.array(bk["ball"],float) if S_=="R" else np.array([A[0]-an[0]*math.cos(w)+an[1]*math.sin(w),A[1]-an[0]*math.sin(w)-an[1]*math.cos(w),bk["ball"][2]])
        flat_y=ball[1]+an[0]*math.sin(w)+an[1]*math.cos(w); stand=(A[1] if S_=="R" else paths["R"]["flat"])-flat_y; mv=(1-prog if S_==side else 0*prog)*(stand if S_==side else 0)
        paths[S_]={"pivot":ball.round(4).tolist(),"ankle":an.round(4).tolist(),"yaw":yaw,"knee":bk["knee"] if S_=="R" else KO,"knots":[[round(up(u),3),0.,round(float(m),4)] for u,m in zip(us,mv)],"toes":1,"flat":flat_y}; pts[S_]=np.where(FOOT&isb&((REST[:,0]>0)==(S_=="L")))[0]
    for p_ in paths.values(): p_.pop("flat")
    KN=np.where(LEG&isb&((REST[:,0]<0))&(np.abs(REST[:,2]-j("lowerleg01.L")[2])<.14))[0]
    def feet(u):
        global RIGHT,LEFT
        RIGHT=arc.back_foot(paths["R"],u); LEFT=arc.back_foot(paths["L"],u) if "L" in paths else None
    def bends(u,z):
        feet(u); X=np.array(euler((lean(u),0,0))); o=[]
        for m,a in((1,np.array(LEFT["at"]) if LEFT else A),(-1,np.array(RIGHT["at"]))): H=np.array([HO[0]*m,hy(u),z]); D=min(np.linalg.norm(a-H),L1+L2); o.append(math.degrees(math.pi-math.acos(np.clip((L1*L1+L2*L2-D*D)/(2*L1*L2),-1,1))))
        return o
    def at(u,z,hand=.62):
        feet(u); t=lean(u); X=np.array(euler((t,0,0))); loc=np.array([0,hy(u),z])-X@HO*[0,1,1]; s_=loc+X@SO
        if BARE: c=loc+X@np.array([0,*HIPS["at"][1:]]); h=X@np.array(HIPS["handle"]); return pose14(q_(loc,t,nk(u),[0,c[1],c[2]],pole,(HIPS["at"][0],h)))+(loc,t,c[1],HIPS["at"][0],h,c[2])
        if "on" in C: c=loc+X@np.array([0,*C["on"]]); return pose14(q_(loc,t,{**C["bones"],**nk(u)},[0,c[1],c[2]],pole))+(loc,t,c[1],0,0,c[2])
        x,tn=held(u); y=s_[1]; zh=s_[2]-math.sqrt(hand**2-(s_[0]-x)**2); return pose14(q_(loc,t,nk(u),[0,y,zh],pole,(x,tn)))+(loc,t,y,x,tn,zh)
    def low(u,want):
        lo,hi=.6,1.
        for _ in range(20): m=(lo+hi)/2; lo,hi=(m,hi) if min(bends(u,m))>want else (lo,m)
        return lo
    zs=lambda u:.9-.35*u
    for turn in range(3):
        for i,u in enumerate(us):
            P=at(u,zs(u))[0]
            for S_ in paths: k=paths[S_]["knots"][i]; k[1]=round(k[1]+goal+(float(air[i]) if S_==side else 0)-float(P[pts[S_]][:,2].min()),4)
        zt,zl=low(0,C["kmin"]),[(u,low(u,k)) for u,k in C["soft"]]; lo,hi=.40,.62
        for _ in range(11): m=(lo+hi)/2; lo,hi=(m,hi) if at(1,m)[0][KN][:,2].min()<C["low"] else (lo,m)
        zb=hi; zs=line([(0,zt),*zl,(1,zb)])
    B_=np.array([bends(u,zs(u)) for u in us]); print("lands at u",round(ul,3),"hips",np.round([zt,*(z for _,z in zl),zb],3)); print("knee left ",B_[:,0].round().astype(int).tolist()); print("knee right",B_[:,1].round().astype(int).tolist()); print("steps",[(S_,[[round(v,3) for v in k] for k in q["knots"][::4]]) for S_,q in paths.items()])
    def armlen(u):
        lo,hi=.58,.66
        for _ in range(11): m=(lo+hi)/2; I=at(u,zs(u),m)[1]; lo,hi=(m,hi) if I["elbow"]>C.get("bend",10) and I["hand_mm"]<1 else (lo,m)
        return lo
    arm=PI([0,ul,1],[armlen(u) if DB and not BARE else 0. for u in(0,ul,1)]); K=[]
    for u in us: loc,t,y,x,tn,zh=at(u,zs(u),float(arm(u)))[2:]; K.append([round(float(v),4) for v in(loc[1],loc[2],t,y,zh,*((x,*(tn if BARE else (tn,))) if DB else ()))])
    S["hinge"]={"knots":K,"knee":KO,"back":paths["R"],**({"front":paths["L"]} if "L" in paths else {})}; S["poses"]={a:{"hinge":{"u":u},"bones":nk(u),"lever":{"pole":pole}} for a,u in(("start",0),("end",1))}; S["defaults"]["bones"]=C.get("bones",{})
def solve_row():
    t,k,p=C["lean"],C["knee"],math.radians(C["hipback"]); fr=lambda nm_:C["pole"][0 if nm_=="start" else 1]; bn={n:{**nk(1),"clavicle.L":[C["blade"][i],0,0]} for i,n in enumerate(("start","end"))}
    for turn in range(6 if C.get("floor") else 1):
        loc,H,Sh=place(t,k,p); mk=lambda n,y,z:q_(loc,t,bn[n],[0,y,z],fr(n),held(float(n=="end"))); pose(mk("start",Sh[1],Sh[2]-.6)); s_=b.head("upperarm01.L"); y=s_[1]-C["bottom"]; lo,hi=.5,.66
        for _ in range(14): m=(lo+hi)/2; I=pose(mk("start",y,s_[2]-m))[1]; lo,hi=(m,hi) if I["elbow"]>C.get("bend",10) and I["hand_mm"]<1 else (lo,m)
        start=[0,y,s_[2]-lo]
        if C.get("floor"):   # the bar lies on its plates at C["floor"]: move the shoulder by what is missing, with knees and hips
            miss=np.array(C["floor"])-start[1:]; print("knee",round(k,2),"hips back",round(math.degrees(p),2),"bar misses its place by (mm)",(miss*1000).round(2).tolist())
            if np.abs(miss).max()<2e-4: start[1:]=C["floor"]; break
            want=Sh[1:]+miss
            for _ in range(8): f=lambda k_,p_:place(t,k_,p_)[2][1:]; e=want-f(k,p); Jm=np.stack([(f(k+.1,p)-f(k,p))/.1,(f(k,p+.001)-f(k,p))/.001],1); d_=np.linalg.solve(Jm,e); k+=float(np.clip(d_[0],-15,15)); p+=float(np.clip(d_[1],-.2,.2))
    P,_=pose(mk("end",Sh[1]+.1,Sh[2]-.3)); low,neck=b.head("spine05"),b.head("neck01"); d=neck-low; n=np.linalg.norm(d); d/=n; f=np.array([0,-d[2],d[1]]); base=low+d*n*C["top"]; T_=TR&(np.abs(P[:,0])<(S["props"]["bar"]["shaft"]/2 if not DB else 9)); lo,hi=.05,.35
    for _ in range(16): m=(lo+hi)/2; c=base+f*m; g=(np.hypot(P[T_][:,1]-c[1],P[T_][:,2]-c[2])-R).min() if not DB else BG.weight(P[T_],dbM([held(1)[0],c[1],c[2]],arc.turned(held(1)[1]))).min(); lo,hi=(lo,m) if g>C["gap"] else (m,hi)
    end=(base+f*hi).tolist(); end[0]=0
    S["defaults"].update(root={"loc":loc.round(4).tolist(),"rot":[t,0,0]},knees={"L":(H+KD).round(4).tolist()})
    for n,at in(("start",start),("end",end)): S["poses"][n]={"lever":{"at":[round(float(v),4) for v in at],"pole":list(fr(n))},"bones":bn[n]}; levers(n)
def levers(n):
    """a dumbbell's pose: hand, handle, straight way"""
    if DB: x,tn=held(float(n=="end")); l=S["poses"][n]["lever"]; l["at"][0]=x; l.update(way="line",pivot=[0,0,0],handle=[round(v,5) for v in arc.turned(tn)])
def solve_shrug():
    """only the collarbones turn; the arms hang long and the weight goes straight up with the shoulders"""
    k,p,y=C["knee"],math.radians(C["hipback"]),C["by"]; pole=C["pole"]; loc,H,_=place(0,k,p); S["defaults"].update(root={"loc":loc.round(4).tolist(),"rot":[0,0,0]},knees={"L":(H+KD).round(4).tolist()},bones=C.get("bones",{}))
    for n,cl in zip(("start","end"),C["clav"]):
        bn={**nk(0),**S["defaults"]["bones"],"clavicle.L":list(cl)}; u=float(n=="end"); mk=lambda z:q_(loc,0,bn,[0,y,z],pole,held(u)); pose(mk(.85)); s_=b.head("upperarm01.L"); lo,hi=.5,.66
        for _ in range(14): m=(lo+hi)/2; I=pose(mk(s_[2]-m))[1]; lo,hi=(m,hi) if I["elbow"]>C.get("bend",12) and I["hand_mm"]<1 else (lo,m)
        print(n,"shoulder joint",s_.round(4).tolist(),"hand",round(s_[2]-lo,4)); S["poses"][n]={"lever":{"at":[0,round(float(y),4),round(float(s_[2]-lo),4)],"pole":list(pole)},"bones":{"clavicle.L":list(cl)}}; levers(n)
def solve_arms():
    """kinds "fly" and "kick": the body stands still as in a row, the hand goes round the shoulder joint or round the elbow"""
    t,k,p=C["lean"],C["knee"],math.radians(C["hipback"]); loc,H,Sh=place(t,k,p); S["defaults"].update(root={"loc":loc.round(4).tolist(),"rot":[t,0,0]},knees={"L":(H+KD).round(4).tolist()}); 
    if "bones" in C: S["defaults"]["bones"]=C["bones"]
    if "prone" in C:   # face down on a sloping bench, legs long, on the toes
        global A
        c=C["prone"]; a=math.radians(c["slope"]); W_=np.array([0,-math.cos(a),math.sin(a)]); n_=np.array([0,math.sin(a),math.cos(a)]); g=math.radians(c["leg"]); D=math.sqrt(L1*L1+L2*L2+2*L1*L2*math.cos(math.radians(c["knee"])))
        fr_=S["defaults"]["feet"]["L"]; fr_["rot"]=[c["pitch"],0,C["toe"]]; S["defaults"]["toes"]={s:-c["pitch"] for s in "LR"}; FT_i=np.where(FOOT&isb&(REST[:,0]>0))[0]
        def lie(t,za):   # root and foot for a trunk lean
            X=np.array(euler((t,0,0))); H=np.array([(X@HO)[0],.25,za+D*math.sin(g)]); lc=H-X@HO; A[:]=[C["foot"][0],H[1]+D*math.cos(g),za]; S["defaults"].update(root={"loc":lc.tolist(),"rot":[float(t),0,0]},knees={"L":(H-n_+[.05,0,0]).round(4).tolist()}); return H,pose(q_(lc,t,nk(1),[0,H[1]-.42,H[2]-.3],(1,0,0),(.35,90)))[0]
        za=.15
        for _ in range(3): za-=float(lie(t,za)[1][FT_i][:,2].min())
        lo,hi=45.,70.   # the lean at which chest and belly touch the pad together
        for _ in range(12):
            t=(lo+hi)/2; H,P=lie(t,za); T_=P[TR]; s0=float(H@W_)-c["low"]+c["pad"][1]/2; q=(T_@W_); ok=(q>s0-c["pad"][1]/2)&(q<s0+c["pad"][1]/2)&(np.abs(T_[:,0])<c["pad"][0]/2); hh=T_@n_; up_,dn_=hh[ok&(q>s0)].min(),hh[ok&(q<=s0)].min(); lo,hi=(t,hi) if up_>dn_ else (lo,t)
        t=round(t,2); H,P=lie(t,za); top=min(up_,dn_)+.005; r4=lambda v:[round(float(x),4) for x in v]; mid=W_*s0+n_*(top-c["pad"][2]/2); wd,l,th=c["pad"]; bx=lambda k,sz,at,mat="frame",**o:dict(name=k,shape="box",size=r4(sz),at=r4(at),mat=mat,**o); rt=[-c["slope"],0,0]
        und=mid-n_*(th/2+.02); a_,b_=und+W_*(l*.30),und-W_*(l*.30); print("lean",t,"hip",H.round(3),"ankle",A.round(3),"chest, belly over the plane (mm)",round((up_-top)*1000,1),round((dn_-top)*1000,1))
        S["machine"]={"parts":[bx("pad",[wd,l,th],mid,"pad",rot=rt,role="chest"),bx("pad board",[.18,l-.10,.02],mid-n_*(th/2+.01),rot=rt),bx("front post",[.06,.06,a_[2]-.08],[0,a_[1],(a_[2]+.08)/2]),bx("rear post",[.06,.06,b_[2]-.08],[0,b_[1],(b_[2]+.08)/2]),
            bx("beam",[.07,b_[1]-a_[1]+.06,.06],[0,(a_[1]+b_[1])/2,.08]),bx("front floor bar",[.42,.07,.06],[0,a_[1],.03]),bx("rear floor bar",[.42,.07,.06],[0,b_[1],.03])]}; S["check"]["seated"]=True
        S["defaults"]["root"]["loc"]=r4(S["defaults"]["root"]["loc"]); S["defaults"]["root"]["rot"][0]=t; fr_["at"]=r4(A); A[:]=fr_["at"]
    if "sit" in C:   # on the end of a flat bench: hips where an upright sitter has them, then down until the body presses 6 mm into the seat
        import seat; X=np.array(euler((t,0,0))); loc=np.array(C["sit"]["root"],float)+HO-X@HO; S["machine"]={"parts":seat.flat(long=C["long"],**({"top":C["sit"]["top"]} if "top" in C["sit"] else {}))}; S["check"]["seated"]=True; S["defaults"].update(root={"loc":loc.round(4).tolist(),"rot":[t,0,0]},knees={"L":C["sit"]["knee"]})
        seat.settle(S,dict(trunk=TR,leg=LEG&isb),lambda:pose(q_(S["defaults"]["root"]["loc"],t,{**S["defaults"]["bones"],**nk(1)},[0,-.4,.5],(1,0,0),(.35,90)))[0]); S["defaults"]["root"]["loc"]=[float(x) for x in S["defaults"]["root"]["loc"]]
    if ONE:   # the right knee and shin lie on a flat bench: its height comes from the standing leg
        global KN
        c=C["kneel"]; r4=lambda v:[round(float(x),4) for x in v]; loc=r4(loc); S["defaults"].update(root={"loc":loc,"rot":[t,0,0]}); g=math.radians(c["thigh"]); Hr=H*[-1,1,1]; Kr=Hr+[0,-L1*math.sin(g),-L1*math.cos(g)]; kz,az=j("lowerleg01.L")[2],j("foot.L")[2]; own=LEG&isb&(REST[:,0]<0)&~FOOT
        kn_=own&(np.abs(REST[:,2]-kz)<.07); sh_=own&(REST[:,2]>az+.08)&(REST[:,2]<kz-.12); dz=0.; base_=lambda:q_(loc,t,nk(1),[0,Sh[1],Sh[2]-.6],(1,0,0),(.2,90))
        for _ in range(8):
            Ar=Kr+[0,math.sqrt(L2*L2-dz*dz),dz]; KN=dict(right=dict(at=r4(Ar),rot=[c["pitch"],0,0],toes=0,knee_at=Kr)); P=pose(base_())[0]; a_,b_=P[kn_][:,2].min(),P[sh_][:,2].min()
            if abs(a_-b_)<2e-4: break
            dz-=(b_-a_)*1.3
        top=round(float(min(a_,b_))+.005,4); TT=torso()[0]; Sr=b.head("upperarm01.L"); print("hip",H.round(3),"bench top",top,"knee, shin lowest",a_.round(4),b_.round(4),"shoulder over the bench",round(float(Sr[2]-top),3)); u=math.radians(c["turn"]); ax_=np.array([-math.cos(u),-math.sin(u),0]); pl=(TT.T@np.array([.35,1.,0])).round(4).tolist(); ck=75.; n_=np.array(FLAT_["n"])
        def lean_(f):   # the flat hand f in front of the shoulder joint: its turn at the wrist until the palm is level
            global KN
            nonlocal ck
            hd=[c["hand"],float(Sr[1]-f),top-.001]
            for _ in range(5):
                ra=dict(bar=[0.,hd[1],hd[2]],gx=c["hand"],pole=pl,axis=(TT.T@ax_).tolist(),cock=ck,step=.6,fit=FIT_,bones={**nk(1),"clavicle.L":[0,0,0]}); I=pose({**{k:v for k,v in base_().items() if k not in("right","right_arm","M")},**ra})[1]; v=b.M[b.i["wrist.L"]][:3,:3]@n_; w=np.cross(ax_,np.array([0,0,-1.])); e=math.degrees(math.atan2(v@w,-v[2]))
                if abs(e)<.05: break
                ck+=SG*e
            KN={**KN,"right_arm":{**ra,"cock":round(ck,2)}}; return I,e,hd
        SG=1; e0=lean_(.1)[1]
        if abs(e0)>1: SG=-1; ck=75.; e0=lean_(.1)[1]
        lo,hi=-.05,.35
        for _ in range(11): m=(lo+hi)/2; I,e,hd=lean_(m); lo,hi=(m,hi) if I["elbow"]>c["arm"] else (lo,m)
        print("flat hand: in front of the shoulder",round(m,3),"elbow",I["elbow"],"wrist",I["wrist"],"cock",round(ck,1),"palm off level",round(e,2),"misses by mm",I["hand_mm"])
        S["defaults"]["feet"]["R"]={"at":r4(Ar),"rot":[c["pitch"],0,0]}; S["defaults"]["toes"]={"R":0}; S["defaults"]["knees"]["R"]=r4(Kr+[0,-1.,0]); S["defaults"]["hands"]["R"]={"lever":True,"axis":[1,0,0],"cock":round(ck,2)}; PO_=dict(way="line",at=r4(hd),pivot=r4(Sr),pole=pl,handle=r4(ax_))
        y0,y1=hd[1]-.19,float(Ar[1])-.08; m_=(y0+y1)/2; cx=c["cx"]; bx=lambda n,sz,at,mat="frame",**o:dict(name=n,shape="box",size=r4(sz),at=r4(at),mat=mat,**o); z=top-.0375
        S["machine"]={"parts":[bx("seat",[.29,y1-y0,.075],[cx,m_,z],"pad",role="seat"),bx("board",[.18,y1-y0-.12,.02],[cx,m_,z-.0475]),bx("beam",[.07,y1-y0-.2,.06],[cx,m_,.08])]+[p_ for n,y in(("front",y0+.14),("rear",y1-.14)) for p_ in(bx(n+" post",[.06,.06,z-.0575-.11],[cx,y,(z-.0575+.11)/2]),bx(n+" foot",[.36,.07,.06],[cx,y,.03]))]}
    lz=S["defaults"]["root"]["loc"]
    for i,n in enumerate(("start","end")):
        bn={**S["defaults"]["bones"],**nk(1),"clavicle.L":[C["blade"][i],0,0]}; pose(q_(lz,t,bn,[0,Sh[1],Sh[2]-.6],(1,0,0),(.2,90))); TT=torso()[0]; BASE[:]=np.array(euler((t,0,0))).T@TT if "bones" in C else BASE; s_=b.head("upperarm01.L"); L_=np.linalg.norm(b.R[b.i["lowerarm01.L"]][:3,3]-b.R[b.i["upperarm01.L"]][:3,3])
        if C["kind"]=="prow" and i:   # elbow past the back, forearm hanging straight down
            d=un(b.head("neck01")-b.head("spine05")); u_,o=(math.radians(C["top"][k_]) for k_ in("up","out")); bk=np.array([0,d[2],-d[1]]); up=(-d*math.cos(u_)+bk*math.sin(u_))*math.cos(o)+np.array([math.sin(o),0,0]); E=s_+L_*up; h=[-math.sin(math.radians(C["top"]["turn"])),-math.cos(math.radians(C["top"]["turn"])),0] if "turn" in C["top"] else [0,-1.,0]
            def mk(r): y_=math.radians(C["top"]["fore"]); X=E-[.03,r*math.sin(y_),r*math.cos(y_)]; k_=un(X-s_); return X,(TT.T@un(up-k_*(up@k_))).round(4).tolist()
            def off(r): X,pl=mk(r); pose(q_(lz,t,bn,X,pl,(X[0],np.array(h)))); return np.linalg.norm(b.head("lowerarm01.L")-E)
            lo,hi=.25,.42; g_=(5**.5-1)/2
            for _ in range(16): m1,m2=hi-g_*(hi-lo),lo+g_*(hi-lo); lo,hi=(lo,m2) if off(m1)<off(m2) else (m1,hi)
            print("end: elbow misses its place by (mm)",round(off(lo)*1000,1)); X,pl=mk(lo); v=dict(way="line",at=X,pivot=s_,pole=pl,handle=h)
        elif C["kind"] in("fly","prow"):
            e,a=(math.radians(v) for v in C["hand"][i]); u=np.array([math.sin(e)*math.cos(a),-math.sin(e)*math.sin(a),-math.cos(e)]); h=np.array(C["thumb"][i] if "thumb" in C else [0,-1.,0],float); h=un(h-u*(h@u)); pl=(TT.T@np.array(C["pole"][i],float)).round(4).tolist(); lo,hi=.42,.68
            for _ in range(16): m=(lo+hi)/2; I=pose(q_(lz,t,bn,s_+m*u,pl,((s_+m*u)[0],h)))[1]; lo,hi=(m,hi) if I["elbow"]>two(C["bend"])[i] and I["hand_mm"]<1 else (lo,m)
            v=dict(way="swing" if C["kind"]=="fly" else "line",at=s_+lo*u,pivot=s_,pole=pl,handle=h)
        else:
            d=un(b.head("neck01")-b.head("spine05")); o,g=math.radians(C["out"]),math.radians(C.get("flare",0)); up=-d*math.cos(o)+np.array([math.sin(o),0,0]); f=np.array([0,-d[2],d[1]])*math.cos(g)+np.array([math.sin(g),0,0]); f=un(f-up*(f@up)); E=s_+L_*up; pl=(TT.T@-f).round(4).tolist()
            hand=lambda B,r,w:E+r*(up*math.cos(math.radians(B))+f*math.sin(math.radians(B)))-[w,0,0]   # w: the grip lies nearer the body than the wrist
            def off(B,r,w): X=hand(B,r,w); h=arc.handle(dict(at=X.tolist(),pivot=(E-[w,0,0]).tolist(),palm=90)); I=pose(q_(lz,t,bn,X,pl,(X[0],h)))[1]; return b.head("lowerarm01.L")-E,I
            B,w=C["bend"][i],.035
            for _ in range(6):   # r from the bend of the elbow, then the hand's angle and side step until the elbow joint stands on the upper arm's line
                lo,hi=.30,.44
                for _ in range(13): m=(lo+hi)/2; I=off(B,m,w)[1]; lo,hi=(m,hi) if I["elbow"]>C["bend"][i] and I["hand_mm"]<1 else (lo,m)
                e_=off(B,lo,w)[0]; print("  ",n,round(B,2),round(lo,4),round(w,4),(e_*1000).round(1))
                if np.abs(e_).max()<8e-4: break
                w+=float(e_[0])*(1 if i==0 else 2); B-=float(np.degrees(e_@f/lo))*(1 if i==0 else -1)*(1 if i==0 else -2)
            v=dict(way="swing",at=hand(B,lo,w),pivot=E-[w,0,0],pole=pl,palm=90)
        S["poses"][n]={"lever":{k_:([round(float(x),4) for x in w_] if not isinstance(w_,(str,int)) else w_) for k_,w_ in v.items()},"bones":bn}; ONE and (S["poses"][n]["lever"].update(R=dict(PO_)),S["poses"][n]["bones"].update({"clavicle.R":[0,0,0]})); print(n,"shoulder",s_.round(3).tolist(),"hand",S["poses"][n]["lever"]["at"])
dict(fly=solve_arms,kick=solve_arms,prow=solve_arms,lift=solve_lift,hang=solve_hang,row=solve_row,split=solve_split,step=solve_step,shrug=solve_shrug,calf=solve_calf)[C["kind"]]()
for k,v in C.get("set",{}).items():
    o=S; *p,l=k.split("."); [o:=o[x] for x in p]; o[l]=v
K_=S["timing"]["keys"]; PO=S["poses"]; mix=lambda a,c,w:[x+(y-x)*w for x,y in zip(a,c)]
def depth(t):
    for (t0,p0,*_),(t1,p1,*kd) in zip(K_,K_[1:]):
        if t0<=t<=t1+1e-9: u=(t-t0)/(t1-t0); u=u**3*(u*(6*u-15)+10) if kd==["smoother"] else u*u*(3-2*u); v0,v1=(float(x=="end") for x in(p0,p1)); return v0+(v1-v0)*u
def q_at(w):
    a,z=PO["start"],PO["end"]; bn=dict(S["defaults"]["bones"],**{k:mix(a["bones"][k],z["bones"][k],w) for k in a["bones"]}); pole=mix(a["lever"]["pole"],z["lever"]["pole"],w)
    if LIFT:
        global RIGHT,LEFT
        h=arc.hinge(S["hinge"],a["hinge"]["u"]+(z["hinge"]["u"]-a["hinge"]["u"])*w); RIGHT=h.get("back"); LEFT=h.get("front"); return q_(h["loc"],h["rot"][0],bn,h["at"],pole,(h["at"][0],h["handle"]) if DB else None)
    r=S["defaults"]["root"]
    if DB: l=arc.swing(a["lever"],z["lever"],w); return q_(r["loc"],r["rot"][0],bn,l["at"],pole,(l["at"][0],arc.handle(l)))
    return q_(r["loc"],r["rot"][0],bn,mix(a["lever"]["at"],z["lever"]["at"],w),pole)
side=b.P[:,0]>=-1e-6; hand=FIN&isb; arm_=ARM&isb&~FIN; part=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); part["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; part={k:v&side for k,v in part.items()}; fg={}
for i in np.where(isb&side)[0]:
    if nm[i].startswith("finger"): fg.setdefault(nm[i][6],[]).append(i)
fg={k:np.array(v) for k,v in fg.items()}; FT=np.where(FOOT&part["leg"])[0]
FULL=SPLIT or ONE or bool(WALL)
if FULL:   # the whole body, not its left half
    whole=dict(hand=hand,arm=arm_,leg=LEG&isb,head=HEAD&isb); whole["trunk"]=isb&~hand&~arm_&~LEG&~HEAD; LG={s:LEG&isb&((REST[:,0]>0)==(s=="L")) for s in "LR"}; FO={s:np.where(FOOT&LG[s])[0] for s in "LR"}; fgs={s:{} for s in "LR"}
    for i in np.where(isb)[0]:
        if nm[i].startswith("finger"): fgs[nm[i][-1]].setdefault(nm[i][6],[]).append(i)
def numbers2(q,P,I,tw,sets,fold,c,J,hip,kn,an):
    WM={} if not DB or BARE else {"L":q["M"],"R":dbM([-q["gx"],c[1],c[2]],arc.turned(held(0)[1])*np.array([-1,1,1]))}; J={"L":J["L"],"R":[np.array(v)*[-1,1,1] for v in J["L"]]}; sR=BG.arm_sets(REST,b.F,np.where(isb,nm,""),"R") if "sR" not in globals() else globals()["sR"]; globals()["sR"]=sR
    r=BG.curl_frame(P,b.F,whole,{s:{k:np.array(v) for k,v in f.items()} for s,f in fgs.items()} if DB else {k+s:np.array(v) for s,f in fgs.items() for k,v in f.items()},FT,an,TOE,{"L":sets,"R":sR},J,**(dict(weights=WM) if DB else dict(bar=S["props"]["bar"],c=c))); r.update(BG.carry_frame(P,b.F,FT,fold,c,hip,kn,an,TOE)); r.update(BG.hinge_frame(c,J,b.head("spine05"),b.head("neck01"),hip,S["props"].get("bar",{}),kn,an,TOE,WM.get("L")))
    r.update(BG.split_frame(P,b.F,whole,LG,FO,{s:[b.head(x+s) for x in("upperleg01.","lowerleg01.","foot.")] for s in "LR"},(TOE,q["right"]["rot"][2],q["right"]["rot"][0]),WM,BOX)); I["ankle_mm"]=max(I["ankle_mm"],I["ankle_R_mm"])
    OL=9. if BARE else float(min((BG.weight(P[LG[s]],m)-(OFF if s=="L" else OFFR)).min() for s in "LR" for m in WM.values())) if DB else r["bar_leg"]
    r.update(arm_leg=BG.arm_leg(P,b.F,whole["arm"]|whole["hand"],whole["leg"]),knee_bend=I["knee"],uptwist=tw,cloth=OL,bar=[round(float(v),4) for v in c],**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","twist","ankle_mm")}); r.update(BG.free_hands(P,b.F,REST,nm_(isb)) if BARE else {}); return r,P[isb]
if SPLIT: zR=REST[LG["R"]][:,2]; LEGL=LG["L"]; OFF=np.where(REST[LEGL][:,2]>HZ-.01,.0085+.016*np.clip((1.008-REST[LEGL][:,2])/(1.008-HZ),0,1)**.8,0); OFFR=np.where(zR>HZ-.01,.0085+.016*np.clip((1.008-zR)/(1.008-HZ),0,1)**.8,0)
nm_=lambda m:np.where(m,nm,"")
def numbers(w,sets,fold):
    global sR
    q=q_at(w); P,I=pose14(q); P=bighead(P); tw=uptwist(); c=q["bar"]; J=dict(L=[b.head(x) for x in("upperarm01.L","lowerarm01.L","wrist.L")]+[np.array([0,c[1],c[2]])+[q["gx"],0,0]]); hip,kn,an=(b.head(x) for x in("upperleg01.L","lowerleg01.L","foot.L"))
    if SPLIT: return numbers2(q,P,I,tw,sets,fold,c,J,hip,kn,an)
    if WALL:
        if "sR" not in globals(): globals()["sR"]=BG.arm_sets(REST,b.F,np.where(isb,nm,""),"R")
        J["R"]=[b.head(x) for x in("upperarm01.R","lowerarm01.R","wrist.R")]+[np.array(KN["right_arm"]["bar"])-[KN["right_arm"]["gx"],0,0]]; r=BG.curl_frame(P,b.F,whole,{"L":fg},FT,an,TOE,{"L":sets,"R":sR},J,weights={}); r.update(BG.carry_frame(P,b.F,FT,fold,c,hip,kn,an,TOE)); r.update(BG.hinge_frame(c,J,b.head("spine05"),b.head("neck01"),hip,{},kn,an,TOE,None)); r.update(BG.free_hands(P,b.F,REST,nm_(isb)))
        r.update(BG.calf_frame(P,b.F,REST,isb,FT,*BOX[0],[b.head(x) for x in("upperarm01.L","upperleg01.L","lowerleg01.L","foot.L")],c[1],S["check"]["move"],TOE)); r.update(BG.wall_frame(P,REST,nm_(isb),BOX[1],BOX[0],J["R"]))
        r.update(arm_leg=BG.arm_leg(P,b.F,whole["arm"]|whole["hand"],whole["leg"]),knee_bend=I["knee"],uptwist=tw,cloth=9.,wrist_R=I["wrist_R"],bar=[round(float(v),4) for v in c],**{k:I[k] for k in("axis_off","elbow","wrist","twist","ankle_mm")},hand_mm=max(I["hand_mm"],I["hand_mm_R"])); return r,P[isb]
    if ONE:
        if "sR" not in globals(): sR=BG.arm_sets(REST,b.F,np.where(isb,nm,""),"R")
        J["R"]=[b.head(x) for x in("upperarm01.R","lowerarm01.R","wrist.R")]+[np.array(KN["right_arm"]["bar"])-[KN["right_arm"]["gx"],0,0]]; WM={"L":q["M"]}; HD=b.head("upperleg01.R"),b.head("lowerleg01.R")
        r=BG.curl_frame(P,b.F,whole,{"L":fg},FT,an,TOE,{"L":sets,"R":sR},J,weights=WM); r.update(BG.carry_frame(P,b.F,FT,fold,c,hip,kn,an,TOE)); r.update(BG.hinge_frame(c,J,b.head("spine05"),b.head("neck01"),hip,{},kn,an,TOE,q["M"])); r.update(BG.kneel_frame(P,whole,REST,nm_(isb),seat_things(),J,(hip,*HD),WM.values()))
        r.update(arm_leg=BG.arm_leg(P,b.F,part["arm"]|part["hand"],part["leg"]),knee_bend=I["knee"],uptwist=tw,cloth=clothed(P,c,q["M"]),wrist_R=I["wrist_R"],bar=[round(float(v),4) for v in c],**{k:I[k] for k in("axis_off","elbow","wrist","twist")},hand_mm=max(I["hand_mm"],I["hand_mm_R"]),ankle_mm=max(I["ankle_mm"],I["ankle_R_mm"])); return r,P[isb]
    r=BG.curl_frame(P,b.F,part,{"L":fg} if DB else fg,FT,an,TOE,{"L":sets},J,**(dict(weights={"L":q["M"]} if not BARE else {}) if DB else dict(bar=S["props"]["bar"],c=c))); r.update(BG.carry_frame(P,b.F,FT,fold,c,hip,kn,an,TOE)); r.update(BG.hinge_frame(c,J,b.head("spine05"),b.head("neck01"),hip,S["props"].get("bar",{}),kn,an,TOE,q.get("M")))
    r.update(BG.back_line([b.head(x) for x in BG.SPINE],[b.H[b.i[x]] for x in BG.SPINE],b.head("upperarm01.L")))
    if BARE: r.update(BG.free_hands(P,b.F,REST,nm_(isb)))
    elif DB: r["two_weights"]=9. if BG.TRAP else float(BG.weight(BG.weight_points(q["M"])*[-1,1,1],q["M"]).min())
    if S["check"].get("seated"): r.update(BG.seat_frame(P,part,seat_things(),[q["M"],np.diag([-1,1,1,1.])@q["M"]@np.diag([-1,1,1,1.])]))
    if "rest" in C: r.update(BG.rest_frame(P,c,S["props"]["bar"],isb,part["hand"],BOX))
    if CALF_: r.update(BG.calf_frame(P,b.F,REST,isb,FT,*BOX[0],[b.head(x) for x in("upperarm01.L","upperleg01.L","lowerleg01.L","foot.L")],c[1],S["check"]["move"],TOE))
    r.update(arm_leg=BG.arm_leg(P,b.F,part["arm"]|part["hand"],part["leg"]),knee_bend=I["knee"],uptwist=tw,cloth=9. if BARE else clothed(P,c,q.get("M")),bar=[round(float(v),4) for v in c],**{k:I[k] for k in("hand_mm","axis_off","elbow","wrist","twist","ankle_mm")}); return r,P[isb]
def seat_things(): import seat; return seat.things(S)
def measure(stp=1):
    n=int(round(K_[-1][0]*30)); e=int(round([k[0] for k in K_ if k[1]=="end"][0]*30)); sets=BG.arm_sets(REST,b.F,np.where(isb,nm,"")); fold=BG.folds(REST,b.F,np.where(isb,nm,"")); seen={}; rows=[]; skin=[]
    for f in range(0,n,stp):
        w=round(depth(f/30),6)
        if w not in seen: seen[w]=numbers(w,sets,fold)
        rows.append(seen[w][0]); skin.append(seen[w][1])
    e_=e//stp
    for f,t in((0,"start"),(e_//2,"half"),(e_,"end")): print("pose",t,{k:round(v,3) if isinstance(v,float) else v for k,v in rows[f].items() if k in("bar_leg","cloth","hand_up_L","hand_fwd_L","hand_out_L","el_up_L","el_fwd_L","el_out_L","bar_trunk","two_weights","plate_low","elbow","wrist","knee_bend","lean","hip_y","sh_front","bar_foot","arm_leg","weight_leg","knee_L","knee_R","shin_fwd","back_ankle","between","knee_floor","ball_R","foot_bench","leg_bench","legs_apart","heel_R","front_R","heel","ball","bar_head","plate_body","hand_near","hand_far","knee_pad","shin_pad","foot_pad","leg_bench_L","flat_far","flat_in","body_bench","weight_bench","turn","tilt","thigh_R","bend_R","wrist_R","belly_thigh","bar_arm","heel_up","ball_low","ball_all","toes_low","toes_all","on_block","weight_y","edge","foot_block","roll","bar_along","spine_bend","spine_worst","sh_drop","elbow_back","elbow_out","twist","bar","sh_z")})
    print("finger_in",[round(r["finger_in"]*1000,1) for r in rows[:e_+1]],"twist",[round(r["twist"]) for r in rows[:e_+1]]) if "fin" in ARGV else 0; print("gap to skin along the lift (mm)",[round(r["bar_leg"]*1000) for r in rows[:e_+1:max(1,e_//12)]],"clothed",[round(r["cloth"]*1000) for r in rows[:e_+1:max(1,e_//12)]])
    mx=lambda k:max(r[k] for r in rows); step=lambda k:max(abs((x[k]-y[k]+180)%360-180) for x,y in zip(rows,rows[1:])); loop=skin+[skin[0]]; J_=[float(np.linalg.norm(z-2*y+x,axis=1).max())/stp**2 for x,y,z in zip(loop,loop[1:],loop[2:])]; T_={}
    for (a,p0,*_),(c,p1,*_) in zip(K_,K_[1:]):
        if p0!=p1: T_[p1]=T_.get(p1,0)+c-a
    up,dn=T_["end"],T_["start"];
    ch=BG.hinge_checks(rows,0,e_,max(J_),round(up,2),round(dn,2),S["check"]["move"],bar=not DB)+[("hands on the bar (mm)",mx("hand_mm"),mx("hand_mm")<4),("grip line off the bar (deg)",mx("axis_off"),abs(mx("axis_off")-(0 if not DB else max(two(C["turn"]))))<3),("fingers off the bar",mx("finger_gap"),mx("finger_gap")<.002),("skin inside the bar",mx("finger_in"),mx("finger_in")<.004),
      ("wrist off straight",mx("wrist"),mx("wrist")<BG.WRISTS.get(S["check"]["move"],25)),("elbow, least",min(r["elbow"] for r in rows),min(r["elbow"] for r in rows)>4),("upper-arm twist, biggest step",step("uptwist"),step("uptwist")<8),("KIT ONLY forearm twist, step",step("twist"),step("twist")<12),("foot misses its place (mm)",mx("ankle_mm"),mx("ankle_mm")<2),("KIT bar to shorts, nearest (m)",min(r["cloth"] for r in rows),min(r["cloth"] for r in rows)>.002)]
    if S["check"].get("seated"): ch+=BG.seat_checks(rows)
    if BARE: ch=[c for c in ch if not c[0].startswith(("hands on the bar","grip line","fingers off","skin inside","KIT bar"))]+[("hands miss their place (mm)",mx("hand_mm"),mx("hand_mm")<4)]
    for n_,v,ok in ch: print("CHECK","PASS" if ok else "FAIL",n_,"=",round(v,5) if isinstance(v,float) else v)
    print("biggest jump in frame",int(np.argmax(J_))*stp+1,";",sum(not c[2] for c in ch),"of",len(ch),"checks fail,",len(seen),"different frames")
def path():
    """quick look at the movement without the checks: every frame's biggest change of step (mm) and the bone where it is, both knees; seconds long"""
    n=int(round(K_[-1][0]*30)); q=[pose14(q_at(depth(f/30)))[::1] for f in range(n)]; X=[a[0][isb] for a in q]; N_=nm[isb]; o=[]
    for f in range(n): d=np.linalg.norm(X[(f+1)%n]-2*X[f]+X[f-1],axis=1); i=int(d.argmax()); o.append((f,round(float(d[i])*1000,1),N_[i]))
    print("path: worst",sorted(o,key=lambda x:-x[1])[:12]); print("mm",[x[1] for x in o])
def strip(out,ts,yaw):
    body=painted(); K.cv2.imwrite(out,np.vstack([np.hstack([K.draw(scene(body,depth(t)),yaw,8,np.array([0,.05,.86]),2.05,330) for t in ts[i:i+5]]) for i in range(0,len(ts),5)]))
def painted(k=4):
    P0=REST; F=b.F; N=BG_N; sel=lambda *p:b.W[:,[x.startswith(p) for x in b.names]].sum(1); aw=sel("upperarm","lowerarm","wrist","finger","metacarpal"); lw=sel("upperleg","lowerleg","foot","toe"); a_,e_,w_,h_,k_=[j(x) for x in("upperarm01.L","lowerarm01.L","wrist.L","upperleg01.L","lowerleg01.L")]; pr=(S["primary"],S["secondary"])
    im=list(MM.pictures(*pr,P0,N,a_,e_)); uv=list(MM.loops(P0,N,F,aw,a_,e_))
    if MM.LEG: im.append(MM.leg_picture(*pr,P0,N,h_,k_)); uv.append(MM.leg_loops(P0,F,lw,h_,k_))
    if MM.FORE: im.append(MM.fore_picture(*pr,P0,N,e_,w_)); uv.append(MM.fore_loops(P0,F,aw,e_,w_))
    if MM.CALF: im.append(MM.calf_picture(*pr,P0,N,k_,j("foot.L"))); uv.append(MM.calf_loops(P0,F,lw,k_,j("foot.L")))
    g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v]); cut=lambda Q:np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j_]),(g[i+1],g[j_]),(g[i+1],g[j_+1]),(g[i],g[j_+1]))],1) for i in range(k) for j_ in range(k)])
    look=lambda im,uv:im[np.clip((uv[:,1]*im.shape[0]).astype(int),0,im.shape[0]-1),np.clip((uv[:,0]*im.shape[1]).astype(int),0,im.shape[1]-1)]
    c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,uv)]; half=np.tile(P0[F][:,:,0].mean(1)>=-1e-6,k*k); cz=cut(P0[F]).mean(1); arm=np.tile(aw[F].mean(1)>.5,k*k); short=~arm&(cz[:,2]<1.103)&(cz[:,2]>HZ+.012+.13*(np.abs(cz[:,0])-.11))
    col=np.array([232,230,228.])*np.ones((len(half),1)); ln=np.zeros((len(col),1)); col[short]=(75,80,90)
    for i,m in enumerate(c):
        ok=~short|((i==0)&MM.LEG)   # on the shorts only the trunk's picture (buttocks) is drawn
        col[(m[:,0]>.5)&ok]=(255,122,26); col[(m[:,1]>.5)&ok]=(255,192,138); ln=np.maximum(ln,m[:,2:]*ok[:,None])
    half=half|FULL; col=(col*(1-ln*.8)); col=np.where((ONE&(np.tile(P0[F][:,:,0].mean(1)<0,k*k)))[:,None]&(col[:,:1]!=75),np.array([232,230,228.]),col) if ONE else col; col=col[half]; off=.0065+.016*np.clip((1.008-cut(P0[F])[:,:,2])/(1.008-HZ),0,1)**.8
    def body(P):
        q=cut(P[F]); q[short]+=cut(BG.normals(P,F)[F])[short]*off[short][:,:,None]; return q[half],col
    return body
def scene(body,w):
    q=q_at(w); Q,col=body(bighead(pose(q)[0])); return (draw_parts(S["machine"]["parts"]) if "machine" in S else [])+([(Q,col)] if FULL else [(Q,col),((Q*[-1,1,1])[:,::-1],col)])+([] if BARE else bar_(q["bar"],S["props"]["bar"]) if not DB else [(v*[m,1,1],c_) for m in((1,) if ONE else (1,-1)) for v,c_ in dumbbell(q["M"])])
def sketch(out,yaws,px=560):
    body=painted(); p=next((float(x[6:]) for x in ARGV if x.startswith("pitch=")),S["camera"]["pitch"]); it=[scene(body,w) for w in(0,.5,1)]; mid=np.array([0,.05,.86]); sp=2.05; y=S["camera"]["yaw"]
    if CALF_ and yaws and "near" in ARGV: mid=np.array([0,-.05,.36]); K.cv2.imwrite(out,np.vstack([np.hstack([K.draw(it[i],y_,p,mid,.82,400) for y_ in yaws]) for i in(0,2)])); return
    if CALF_:   # the whole figure, and the lower legs near
        mid=np.array([0,.03,.97]); sp=2.12; lo=np.array([0,-.05,.36]); near=lambda i,y_,p_:K.draw(it[i],y_,p_,lo,.82,px)
        rows=[np.hstack([K.draw(it[i],y_,p,mid,sp,330) for y_ in yaws for i in(0,2)])] if yaws else [np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([near(i,y,p) for i in range(3)]),np.hstack([near(i,90,2) for i in range(3)])]
    elif yaws: rows=[np.hstack([K.draw(it[i],y_,p,mid,sp,330) for y_ in yaws]) for i in(0,2)]
    else: rows=[np.hstack([K.draw(i,y,p,mid,sp,px) for i in it]),np.hstack([K.draw(i,90,4,mid,sp,px) for i in it]),np.hstack([K.draw(it[0],180,p,mid,sp,px),K.draw(it[2],180,p,mid,sp,px),K.draw(it[0],20,8,mid,sp,px)])]
    K.cv2.imwrite(out,np.vstack(rows))
if __name__=="__main__":
    opt={x.split("=")[0]:x.split("=")[-1] for x in ARGV[1:]}; os.makedirs(HERE+"hinge",exist_ok=True)
    if "dry" not in opt and not __import__("lockrecipe").held(KEY,ARGV): open(WT+"specs/"+KEY+".json","w",newline="\n").write(json.dumps(S,indent=1)+"\n")
    if "path" in opt: path()
    if "strip" in opt: strip(HERE+f"hinge/{KEY}-strip.png",[float(x) for x in opt["strip"].split(",")],90)
    if "check" in opt: measure(int(opt["check"]) if opt["check"].isdigit() else 1)
    if "yaws" in opt: sketch(HERE+f"hinge/{KEY}-yaws.png",[int(x) for x in opt["yaws"].split(",")])
    if "sketch" in opt: sketch(HERE+f"hinge/{KEY}.png",None)
    print("seconds",round(time.time()-T0))
