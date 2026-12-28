"""pre.py <out folder> : the clip camera row of the newest cloud sketch of each exercise without a film, to find camera and prop faults BEFORE it is filmed."""
import glob,os,subprocess,sys
from PIL import Image,ImageDraw,ImageFont
os.chdir(os.path.dirname(os.path.abspath(__file__))+'/..'); O=sys.argv[1]; os.makedirs(O,exist_ok=True)
ks=sys.argv[2].split(',') if len(sys.argv)>2 else subprocess.run([sys.executable,'-X','utf8','tools/nofilm.py'],capture_output=True,text=True).stdout.strip().splitlines()[-1].split()[16:]
F=ImageFont.truetype('arial.ttf',18); C=300; cells=[]
for k in ks:
    p=sorted(glob.glob(f'j*out/{k}/{k}.png'),key=os.path.getmtime)[-1]; I=Image.open(p).convert('RGB'); n=I.width//430
    pick=sorted(set(round(i*(n-1)/2) for i in range(3))) if n<=4 else sorted(set(round(i*(n-1)/5) for i in range(6)))
    cells.append((k,[I.crop((j*430,0,j*430+430,430)).resize((C,C)) for j in pick]))
row=[];rows=[];w=0
for k,c in cells:
    if w+len(c)>6: rows.append(row); row=[]; w=0
    row.append((k,c)); w+=len(c)
rows.append(row)
for s in range(0,len(rows),5):
    g=rows[s:s+5]; S=Image.new('RGB',(6*C+12,len(g)*(C+24)),'white'); D=ImageDraw.Draw(S)
    for r,x in enumerate(g):
        u=0
        for k,c in x:
            D.text((u*C+u//3*12+4,r*(C+24)+2),k,fill=(170,0,0),font=F)
            for i in c: S.paste(i,(u*C+(12 if u>=3 and len(x)>1 else 0),r*(C+24)+24)); u+=1
    S.save(f'{O}/pre{s//5+1:02d}.jpg',quality=88)
print(len(cells),len(rows))
