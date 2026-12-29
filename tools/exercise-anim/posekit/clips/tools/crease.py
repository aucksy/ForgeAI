"""crease.py <key of curls.py> <u> <yaw:pitch ..>: the elbow crease of the far (right) arm from near, to see a fold in the skin that gives a black line (29 Dec 2026) -> curls/<key>_crease.png"""
import sys,io,contextlib
A_=list(sys.argv); sys.argv=["curls.py",A_[1],"dry"]; o_=io.StringIO(); src=open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/curls.py",encoding="utf8").read().replace('if __name__=="__main__":','if 0:')
with contextlib.redirect_stdout(o_): exec(compile(src,"curls.py","exec"))
bd=painted(); it=scene(bd,float(A_[2])); E_=b.head("lowerarm01.L")*[-1,1,1]
K.cv2.imwrite(HERE+f"curls/{KEY}_crease.png",np.hstack([K.draw(it,float(y.split(":")[0]),float(y.split(":")[1]),E_,.24,620) for y in A_[3:]])); print("elbow",E_.round(3))
