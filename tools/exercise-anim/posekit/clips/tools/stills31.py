"""stills31.py [key ..]: one row of 3 pictures (start, half-way, end) for each film of cameras.json from its new camera, by its own drawing tool -> ../look8/stills/<key>.png (31 Dec 2026)"""
import json,subprocess,sys,os; from PIL import Image
T=os.path.dirname(os.path.abspath(__file__)); O=T+"/../look8/stills/"; os.makedirs(O,exist_ok=True); C=json.load(open(T+"/cameras.json")); HI="chest_supported_dumbbell_row chest_supported_reverse_fly incline_y_raise bodyweight_calf_raise pendlay_row rack_pull stiff_leg_deadlift".split()
for k in sys.argv[1:] or C:
    y,p=C[k]; t="try="+json.dumps(dict(yaw=y,pitch=p)); r=lambda *a:subprocess.run([sys.executable,"-X","utf8",*a],cwd=T,capture_output=True,text=True,encoding="utf8")
    if k in HI: r("hinge.py",k,"dry","sketch",t); f,n=f"../hinge/{k}.png",560
    elif k in("dumbbell_front_raise","single_arm_dumbbell_shoulder_press"): r("shoulders.py",k,"dry","sketch",t); f,n=f"../shoulders/{k}.png",480
    elif k=="barbell_hip_thrust": r("hipthrust.py",k,"dry",f"yaws={y}:{p}"); f,n=f"../hipthrust/{k}-yaws.png",9999
    elif k=="single_arm_cable_front_raise": r("pulleys.py",k,"dry","sketch",t); f,n=f"../pulleys/{k}.png",520
    else: r("free.py",k,"dry","sketch",f"yaws={y}:{p}"); f,n=f"../free/{k}.png",430
    im=Image.open(T+"/"+f).convert("RGB"); im=im.crop((0,0,im.width,min(n,im.height))); im.save(O+k+".png"); print(k,im.size,flush=True)
