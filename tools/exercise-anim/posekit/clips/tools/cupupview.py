import cup; from cup import *; J=json.load(open(HERE+"presses/cupup.json")); b.reset()
for k,v in J["fit"]["angles"].items():
    for j,e in enumerate(v,1): b.eul(f"finger{k}-{j}.L",e if isinstance(e,list) else (e,0,0))
P=mv(b.skin(),np.array(J["rot"]),np.array(J["point"])); F=b.F[np.isin(b.F,allh).all(1)]; Q=P[F]; col=np.ones((len(Q),1))*np.array([232,200,170.]); dm=[(K.cyl(np.array([0,0,s*a]),np.array([0,0,s*z]),r,36),(120,126,135)) for s in(1,-1) for a,z,r in BG.DUMBBELL]
it=[(np.concatenate([Q,(Q*[-1,1,1])[:,::-1]]),np.concatenate([col,col]))]+dm
K.cv2.imwrite(HERE+"presses/cupup.png",np.vstack([np.hstack([K.draw(it,y,p,np.array([0,0,.08]),.36,420) for y,p in v]) for v in(((0,0),(45,10),(90,0)),((20,-50),(180,0),(45,60)))]))
