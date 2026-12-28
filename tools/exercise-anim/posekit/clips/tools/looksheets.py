"""looksheets.py <out folder> <film folders, comma> [n per sheet=4] [only=keys,comma]: material for an independent look: sheets of 8 even steps of each film (ffmpeg), and beside each sheet the text of the expert cards and the steps of the app (28 Dec 2026). Films that have a line in <out>/answers.jsonl are left out."""
import sys,glob,os,re,json,subprocess,tempfile; from PIL import Image,ImageDraw,ImageFont
H="D:/Brain/Projects/mettleup-exercise-clips/"; O=H+"clips-2026-12-25/"+sys.argv[1]; os.makedirs(O,exist_ok=True); N=int(sys.argv[3]) if len(sys.argv)>3 and sys.argv[3].isdigit() else 4
only=[x[5:].split(",") for x in sys.argv if x.startswith("only=")]; W=300; ST=6; F=ImageFont.truetype("arial.ttf",19)
films={}
for d in sys.argv[2].split(","):
    for f in glob.glob(H+f"clips-2026-12-25/{d}/*.mp4"): films[os.path.basename(f).split(".")[0]]=f.replace("\\","/")
films={k:f for k,f in films.items() if not only or k in only[0]}
cards={}
for f in glob.glob(H+"REVIEW-2026-12-27/experts/*.md"):
    for c in re.split(r"(?m)^(?=### )",open(f,encoding="utf8").read())[1:]:
        c=re.split(r"(?m)^## ",c)[0]; m=re.search(r"\(clips?: ([^)]*)\)",c.split("\n")[0])
        for k in re.findall(r"[a-z][a-z0-9_]+",m[1]) if m else []: cards.setdefault(k,[]).append((os.path.basename(f),c.strip()))
lib={}
def walk(o):
    if isinstance(o,dict):
        if "key" in o: lib[o["key"]]=o
        for v in o.values(): walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
for f in glob.glob("D:/Apps/ForgeAI/wt-tbar-clip/docs/exercise-library/part_*.json"): walk(json.load(open(f,encoding="utf8")))
ks=sorted(films); nocard=[k for k in ks if k not in cards]; print(len(ks),"films, no card:",nocard)
A="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"
for i in range(0,len(ks),N):
    g=ks[i:i+N]; n=i//N+1; S=Image.new("RGB",(ST*W,len(g)*(W+26)),"white"); D=ImageDraw.Draw(S); T=[]
    for r,k in enumerate(g):
        f=films[k]; t=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f],capture_output=True,text=True).stdout)
        with tempfile.TemporaryDirectory() as td:
            subprocess.run(["ffmpeg","-v","error","-i",f,"-vf",f"scale={W}:{W}",td+"/%04d.png"],check=True); p=sorted(glob.glob(td+"/*.png"))
            for j in range(ST): S.paste(Image.open(p[min(len(p)-1,round(j*len(p)/ST))]).convert("RGB"),(j*W,r*(W+26)+26))
        tl=json.load(open(A+k+".json",encoding="utf8")).get("timeline",[]) if os.path.exists(A+k+".json") else []
        D.text((6,r*(W+26)+3),f"{k}    film {t:.1f} s, {ST} even steps of {t/ST:.2f} s (it is a loop)    named moments: "+", ".join(f"{x[1]} {x[0]}s" for x in tl)[:150],fill=(170,0,0),font=F)
        L=lib.get(k,{}); T.append(f"# {k}  (film {t:.1f} s)\n\n## What the app says\n"+json.dumps({q:v for q,v in L.items() if q in("name","primary","secondary","steps","tips","equipment","instructions","mistakes","howto","cues")},ensure_ascii=False,indent=0)+"\n\n## Expert card\n"+"\n\n".join(f"[{a}]\n{c}" for a,c in cards.get(k,[("none","NO CARD: look for two experts yourself")])))
    S.save(f"{O}/sheet{n:02d}.jpg",quality=88); open(f"{O}/sheet{n:02d}.md","w",encoding="utf8").write("\n\n---\n\n".join(T))
json.dump([ks[i:i+N] for i in range(0,len(ks),N)],open(O+"/keys.json","w"),indent=0); print((len(ks)+N-1)//N,"sheets")
