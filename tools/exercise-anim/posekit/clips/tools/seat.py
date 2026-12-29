"""Benches to sit on for free-weight moves (26 Dec 2026), our own shapes, parts as in the bench press recipe. Used by curls.py and shoulders.py."""
import json,copy
import numpy as np
bx=lambda name,size,at,mat="frame",rot=None,role=None:{"name":name,"shape":"box","size":size,"at":at,"mat":mat,**({"rot":rot} if rot else {}),**({"role":role} if role else {})}
def flat(top=.455,front=-.17,long=1.02):
    """a flat bench along Y; the athlete sits at its front end"""
    m=round(front+long/2,4); z=top-.0375
    return [bx("seat",[.29,long,.075],[0.,m,z],"pad",role="seat"),bx("board",[.18,long-.12,.02],[0.,m,round(z-.0475,4)]),bx("beam",[.07,long-.18,.06],[0.,m,.08])]+\
           [p for k,y in(("front",front+.13),("rear",front+long-.13)) for p in(bx(k+" post",[.06,.06,round(z-.0575-.11,4)],[0.,round(y,4),round((z-.0575+.11)/2,4)]),bx(k+" foot",[.42,.07,.06],[0.,round(y,4),.03]))]
def settle(S,part,skin,depth=.006):
    """moves the root down until the body presses `depth` into the seat; skin() = the skin in the start pose"""
    import bar_gaps as BG; from pk import M4
    p=next(p for p in S["machine"]["parts"] if p.get("role")=="seat"); on=part["trunk"]|part["leg"]
    for _ in range(4):
        g=float(BG.box(skin(),M4(p.get("rot",(0,0,0)),p["at"]),p["size"])[on].min()); S["defaults"]["root"]["loc"][2]=round(S["defaults"]["root"]["loc"][2]-g-depth,4)
def things(S):
    from pk import M4
    return [(p["name"],p.get("role",""),M4(p.get("rot",(0,0,0)),p["at"]),p["size"]) for p in S["machine"]["parts"]]
def incline(S,HIP,deg=45):
    """body and bench of the incline dumbbell press (30 degrees) with trunk and back pad turned on about the hip joint; HIP = hip joint from the root in the rest pose"""
    import json,copy
    from pk import euler
    Q=json.load(open("D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/incline_dumbbell_press.json")); D=copy.deepcopy(Q["defaults"]); D["bones"]["clavicle.L"]=[0,0,0]; r0=D["root"]["rot"]; hip=np.array(D["root"]["loc"])+euler(r0)@HIP; t=deg-30; T=euler((t,0,0)); D["root"]["rot"]=[round(r0[0]+t,3),0,0]
    D["root"]["loc"]=[round(float(x),4) for x in hip-euler(D["root"]["rot"])@HIP]; h=hip*[0,1,1]; P=copy.deepcopy(Q["machine"]["parts"]); by={p["name"]:p for p in P}
    for n in("back pad","pad board"): p=by[n]; p["at"]=[round(float(x),4) for x in h+T@(np.array(p["at"])-h)]; p["rot"]=[deg,0,0]
    by["back pad"]["role"]="back"; e=np.radians(deg); z=np.array(by["pad board"]["at"])+np.array([0,np.cos(e),np.sin(e)])*.04-np.array([0,-np.sin(e),np.cos(e)])*.01; p=by["rear post"]; p["size"][2]=round(float(z[2])-.08,4); p["at"]=[0.,round(float(z[1]),4),round(float(z[2]+.10)/2,4)]
    y0=by["front floor bar"]["at"][1]-.05; y1=float(z[1])+.24; by["beam"]["size"][1]=round(y1-y0,4); by["beam"]["at"][1]=round((y0+y1)/2,4); by["rear floor bar"]["at"][1]=round(y1,4); S["defaults"].update({k:D[k] for k in("root","feet","knees","bones")}); S["machine"]={"parts":P}
def lift(S,part,skin,depth=.004):
    """the seat of an incline comes up (or down) until it lies on the skin, `depth` pressed in"""
    import bar_gaps as BG; from pk import M4
    by={p["name"]:p for p in S["machine"]["parts"]}; p=by["seat"]; on=part["trunk"]|part["leg"]
    for _ in range(5):
        g=float(BG.box(skin(),M4(p["rot"],p["at"]),p["size"])[on].min())+depth
        for n in("seat","seat board"): by[n]["at"][2]=round(by[n]["at"][2]+g,4)
        f=by["front post"]; f["size"][2]=round(f["size"][2]+g,4); f["at"][2]=round(f["at"][2]+g/2,4)
    k=by["back pad"]; n=np.array([0,-np.sin(np.radians(k["rot"][0])),np.cos(np.radians(k["rot"][0]))])   # the back pad too, until hips and lower back lie on it
    for _ in range(3):
        Q=skin(); q=BG.box(Q,M4(k["rot"],k["at"]),k["size"]); y=((Q-np.array(k["at"]))@M4(k["rot"],k["at"])[:3,:3])[:,1]; t=part["trunk"]&(q<.10); m=(y[t].min()+y[t].max())/2; lo,up=(float(q[t&h].min()) for h in(y<m,y>=m)); g=lo+.001
        for p in(k,by["pad board"]): p["at"]=[0.,*(round(float(x),4) for x in(np.array(p["at"])+n*g)[1:])]
    print("pad: lower back",round(lo,4),"upper back",round(up,4))
def preacher(top=.47,y=.05):
    """a preacher bench (27 Dec 2026, our own shape): a small seat, a sloped pad for the upper arms on one post. The arm pad comes with arm_pad(), when the arms stand"""
    return [bx("seat",[.34,.30,.07],[0.,y,round(top-.035,4)],"pad",role="seat"),bx("seat board",[.24,.22,.02],[0.,y,round(top-.08,4)]),bx("seat post",[.06,.06,round(top-.09-.05,4)],[0.,y,round((top-.09+.05)/2,4)])]
def prone(S):
    """chest down on the sloped bench of the chest-supported row (its looked-at recipe): body, feet, toes and bench from there; the front post goes back under the belly, a bar swings through in front"""
    Q=json.load(open("D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/chest_supported_dumbbell_row.json")); d=S["defaults"]; [d.__setitem__(k,copy.deepcopy(Q["defaults"][k])) for k in("root","feet","knees","toes")]
    d["bones"].update({**Q["poses"]["start"]["bones"],"clavicle.L":[2,0,0]}); parts=copy.deepcopy(Q["machine"]["parts"]); f=next(p for p in parts if p["name"]=="front post"); a=np.radians(33); dy=.20; f["at"][1]=round(f["at"][1]+dy,4); drop=dy*np.tan(a); f["size"][2]=round(f["size"][2]-drop,4); f["at"][2]=round(f["at"][2]-drop/2,4)
    for p in parts: print("  ",p["name"],p["at"],p["size"])
    return parts

def arm_pad(S,P,up,trunk,Sh,E,width=.64,long=.34,thick=.06,depth=.004,past=.12,off=.0,tilt=7,notch=None,more=.09):
    """lays the sloped pad under both upper arms: its face along the back of the arm, `depth` pressed in; its upper edge comes up to the trunk. P = skin, up / trunk = which points"""
    import bar_gaps as BG; from pk import M4
    Ps=P if isinstance(P,(list,tuple)) else [P]
    u=np.array([0,*(E-Sh)[1:]]); u/=np.linalg.norm(u); n=np.array([0,u[2],-u[1]]); n=n if n[2]>0 else -n; L=float((E-Sh)@u); q=np.concatenate([p[up]-Sh for p in Ps]); t=q@u/L
    lo=lambda a,z:min((float((x)@n),float(x@u)) for x in q[(t>a)&(t<z)]); (h1,s1),(h2,s2)=lo(.62,.78),lo(.86,1.0); a=min(np.arctan2(h2-h1,s2-s1),np.radians(tilt)); u,n=np.cos(a)*u+np.sin(a)*n,np.cos(a)*n-np.sin(a)*u
    end=float((E-Sh)@u)+past; deg=round(float(np.degrees(np.arctan2(-n[1],n[2]))),2)
    for _ in range(60):   # shorter from above until the trunk is only touched
        h=float((q[(q@u>end-long)&(t<1.06)]@n).min())+depth; c=Sh*[0,1,1]+u*(end-long/2)+n*(h-thick/2); s=[width,round(long,4),thick]; at=[round(float(off),4),*(round(float(x),4) for x in c[1:])]; g=min(float(BG.box(p,M4((deg,0,0),at),s)[trunk].min()) for p in Ps)
        if g>-.003: break
        long-=.004
    if notch:   # 29 Dec 2026: the upper arms need the pad up to the armpits, but the chest is in the way: a cut-out for the chest, the two sides go up `more`
        l0=long; long=l0+more
        while long>l0:
            h=float((q[(q@u>end-long)&(t<1.06)]@n).min())+depth; c=Sh*[0,1,1]+u*(end-long/2)+n*(h-thick/2); s=[width,round(long,4),thick,notch,round(long-l0+.006,4)]; at=[round(float(off),4),*(round(float(x),4) for x in c[1:])]; g=min(float(BG.box(p,M4((deg,0,0),at),s)[trunk].min()) for p in Ps)
            if g>-.006: break
            long-=.004
    parts=S["machine"]["parts"]; b=c-n*(thick/2+.01); foot=.05; y=float(c[1]-.05); ys=next(p for p in parts if p["name"]=="seat post")["at"][1]; top=float(b[2])-.02-.05*np.tan(np.radians(deg)); y0,y1=y-.10,ys+.16
    parts+=[bx("arm pad",s,at,"pad",[deg,0,0],"arm"),bx("arm pad board",[round(width*.7,3),round(long*.55,4),.02],[at[0],*(round(float(x),4) for x in (b+u*long*.12)[1:])],rot=[deg,0,0]),bx("arm post",[.06,.06,round(top-foot,4)],[0.,round(y,4),round((top+foot)/2,4)]),
            bx("floor beam",[.07,round(y1-y0,4),.05],[0.,round((y0+y1)/2,4),.025]),*([bx("side arm",[round(off+.03,4),.05,.04],[round((off+.03)/2,4),round(y,4),round(top-.02,4)])] if off else []),bx("front foot",[.32,.07,.05],[0.,round(y0,4),.025]),bx("rear foot",[.42,.07,.05],[0.,round(y1,4),.025])]
    print("arm pad: degrees",deg,"long",round(long,3),"trunk gap",round(g,4),"slope to the arm",round(float(np.degrees(a)),1))
