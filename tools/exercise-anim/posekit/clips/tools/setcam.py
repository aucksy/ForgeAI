"""setcam.py [dry]: writes the cameras of cameras.json into the recipes, and nothing else, so the movement stays the same byte for byte (31 Dec 2026). wrong(k) = the recipe has another camera than the list (a tool wrote it again from its own table); precheck.py asks for it."""
import json,os,re,sys
T=os.path.dirname(os.path.abspath(__file__)); W="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/"; C=json.load(open(T+"/cameras.json"))
def wrong(k):
    if k not in C: return None
    c=json.load(open(W+k+".json",encoding="utf8"))["camera"]; return None if [c["yaw"],c["pitch"]]==C[k] else f"camera {c['yaw']}/{c['pitch']} in the recipe, {C[k][0]}/{C[k][1]} in cameras.json"
if __name__=="__main__":
    for k,(y,p) in C.items():
        if not wrong(k): print(k,"is right"); continue
        t=open(W+k+".json",encoding="utf8",newline="").read(); m=re.search(r'"camera":\s*\{[^}]*\}',t); a=m[0]; b=re.sub(r'("pitch":\s*)-?[\d.]+',rf"\g<1>{p}",re.sub(r'("yaw":\s*)-?[\d.]+',rf"\g<1>{y}",a)); assert a!=b
        if "dry" not in sys.argv: open(W+k+".json","w",encoding="utf8",newline="").write(t.replace(a,b,1))
        print(k,"set to",y,p)
