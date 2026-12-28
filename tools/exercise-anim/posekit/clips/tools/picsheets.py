"""picsheets.py <out> <stills dir> <webp dir> <keys, comma> [n per sheet=3]: sheets for an independent look at the app pictures: start + end as the app shows them, the same moments from the exact side, beside it app steps + expert cards (29 Dec 2026)"""
import sys,os,json,re
from PIL import Image,ImageDraw,ImageFont
H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; src=open(H+"tools/looksheets.py",encoding="utf8").read(); a=src.index("cards={}"); b=src.index("ks=sorted(films)"); H0="D:/Brain/Projects/mettleup-exercise-clips/"
import glob; ns=dict(glob=glob,os=os,re=re,json=json,H=H0); exec(src[a:b],ns); cards,lib=ns["cards"],ns["lib"]
O=H+sys.argv[1]; P=H+sys.argv[2]; Wd=H+sys.argv[3]; ks=sys.argv[4].split(","); N=int(sys.argv[5]) if len(sys.argv)>5 else 3; W=420; F=ImageFont.truetype("arial.ttf",19); os.makedirs(O,exist_ok=True)
for i in range(0,len(ks),N):
    g=ks[i:i+N]; S=Image.new("RGB",(4*W+30,len(g)*(W+28)),(70,70,70)); D=ImageDraw.Draw(S); T=[]
    for r,k in enumerate(g):
        y=r*(W+28); D.text((6,y+3),f"{k}:   1 = start (app), 2 = end (app), 3 + 4 = the same two moments from another side",fill="white",font=F)
        for j,s in enumerate(("start","end")):
            for d,f in ((0,f"{Wd}/{k}__{s}.webp"),(2,f"{P}/{k}__qa_side_{s}.png")):
                if os.path.exists(f): im=Image.open(f).convert("RGBA"); q=Image.new("RGBA",im.size,(150,150,150,255)); q.alpha_composite(im); S.paste(q.convert("RGB").resize((W,W),Image.LANCZOS),((j+d)*(W+10),y+28))
        L=lib.get(k,{}); T.append(f"# {k}\n\n## What the app says\n"+json.dumps({q:v for q,v in L.items() if q in("name","primary","secondary","steps","equipment")},ensure_ascii=False,indent=0)+"\n\n## Expert card\n"+"\n\n".join(f"[{a}]\n{c}" for a,c in cards.get(k,[("none","NO CARD: look for two experts yourself")])))
    S.save(f"{O}/sheet{i//N+1:02d}.jpg",quality=90); open(f"{O}/sheet{i//N+1:02d}.md","w",encoding="utf8").write("\n\n---\n\n".join(T))
print((len(ks)+N-1)//N,"sheets; no card:",[k for k in ks if k not in cards])
