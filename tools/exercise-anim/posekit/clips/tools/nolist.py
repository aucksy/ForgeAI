"""nolist.py: every one of the 402 exercises must be finished, in a film list, or in the cloud now. Names what is in none of them (29 Dec 2026: Barbell 21s was forgotten this way)."""
import glob,os,re
H=os.path.dirname(os.path.abspath(__file__))+"/../"; O="D:/Apps/Exercise Animations/"; VAR={"chest_supported_t_bar_row_machine","standing_t_bar_row_machine"}   # two more pictures of the T-bar row, not of the 402
allk={os.path.basename(p)[:-5] for p in glob.glob("D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/*.json")}-VAR
fin={os.path.basename(p)[:-4].lower().replace(" ","_") for p in glob.glob(O+"1 */*.mp4")}
ls=set(" ".join(open(p,encoding="utf8").read() for p in glob.glob(H+"again-29dec2.txt")+glob.glob(H+"again-3*dec*.txt")+glob.glob(H+"again-*jan*.txt") if p.endswith(".txt")).split())
L=re.findall(r"run \d+ v\d+ \d+ (.*)",open(H+"films_all.txt",encoding="utf8").read()); now=set(" ".join(L[-2:]).split())
r=sorted(allk-fin-ls-now); print(len(allk),"exercises,",len(fin),"finished,",len(ls-fin),"in a list; in none:",len(r)," ".join(r))
