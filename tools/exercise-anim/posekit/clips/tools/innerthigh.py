"""innerthigh.py <squat key> "yaw/pitch,yaw/pitch.." : legs close up at start, half-way and end, the inner thigh in the light colour, to choose the camera"""
import sys; o=sys.argv[2]; sys.argv=[sys.argv[0],sys.argv[1],"dry"]
exec(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/squats.py",encoding="utf8").read().split('if __name__==')[0])
S["primary"],S["secondary"]=["quads"],["adductors"]; body=painted(); it=[scene(body,w) for w in(0,.5,1)]; v=[tuple(map(float,x.split("/"))) for x in o.split(",")]
def share(im): im=im.astype(int); q=(abs(im-[26,122,255]).sum(2)<150).sum(); a=((im[:,:,2]>200)&(im[:,:,0]<175)&(im[:,:,1]>150)&(im[:,:,2]-im[:,:,0]>60)).sum(); return int(q),int(a)
rows=[]
for w,i in enumerate(it):
    r=[K.draw(i,y,p,np.array([0,-.05,[.78,.65,.5][w]]),1.0,400) for y,p in v]; print("orange, light px",[share(x) for x in r]); rows.append(np.hstack(r))
K.cv2.imwrite(HERE+f"squats/{KEY}-inner.png",np.vstack(rows))
