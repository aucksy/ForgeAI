"""pairs31.py [key=u ..]: before/after pictures for the managing chat (31 Dec 2026): the old film (parked/ or READY/) and the new one (READY/, v8) at the same place u (0..1) of the loop, 390 pixels wide each, no words in the picture but "Before" and "After" -> look10/pairs/<key>.jpg"""
import sys,glob,os,re,subprocess,io; from PIL import Image,ImageDraw,ImageFont
H="D:/Brain/Projects/mettleup-exercise-clips/"; O=H+"clips-2026-12-25/look10/pairs/"; os.makedirs(O,exist_ok=True); F=ImageFont.truetype("arial.ttf",22); ver=lambda p:int(re.search(r"\.v+(\d+)\.mp4$",p)[1])
def pic(f,u):
    t=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f],capture_output=True,text=True).stdout)
    return Image.open(io.BytesIO(subprocess.run(["ffmpeg","-v","error","-ss",f"{u*t:.3f}","-i",f,"-frames:v","1","-vf","scale=390:390","-f","image2pipe","-c:v","png","-"],capture_output=True).stdout)).convert("RGB")
for x in sys.argv[1:]:
    k,u=x.split("="); fs=sorted(glob.glob(H+f"parked/{k}.v*.mp4")+glob.glob(H+f"READY/{k}.v*.mp4")+glob.glob(H+f"clips-2026-12-25/f7[0-9]/{k}.v8.mp4"),key=ver); new=[f for f in fs if ver(f)==8][-1]; old=[f for f in fs if ver(f)<8][-1]
    S=Image.new("RGB",(800,430),"white"); S.paste(pic(old,float(u)),(0,40)); S.paste(pic(new,float(u)),(410,40)); D=ImageDraw.Draw(S); D.text((8,8),"Before",fill="black",font=F); D.text((418,8),"After",fill="black",font=F); S.save(O+k+".jpg",quality=90); print(k,os.path.basename(old),os.path.basename(new))
