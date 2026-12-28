"""contact.py <dir> <out.png> [n per row=4] [size=620] [keys..]: sheets of films beside each other, with names"""
import sys,glob,os; from PIL import Image,ImageDraw
d,out=sys.argv[1],sys.argv[2]; n=int(sys.argv[3]) if len(sys.argv)>3 else 4; z=int(sys.argv[4]) if len(sys.argv)>4 else 620; ks=sys.argv[5:]
fs=[f for f in sorted(glob.glob(d+"/*.sheet.png")) if not ks or os.path.basename(f).split(".")[0] in ks]; r=(len(fs)+n-1)//n; W=Image.new("RGB",(n*z,r*(z+16)),"white"); D=ImageDraw.Draw(W)
for i,f in enumerate(fs): im=Image.open(f).convert("RGB").resize((z,z)); W.paste(im,(i%n*z,i//n*(z+16)+16)); D.text((i%n*z+4,i//n*(z+16)+2),os.path.basename(f).split(".sheet")[0],fill="red")
W.save(out); print(W.size,len(fs))
