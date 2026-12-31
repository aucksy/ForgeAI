"""sources_left.py : which films of READY still need a second expert or an opened source (rows 7.4 and 7.23). A film is done when its newest line in again.jsonl has two different sources and at least two of them were opened by the reader (31 Dec 2026)."""
import json,os,re
C="D:/Brain/Projects/mettleup-exercise-clips/"; R={}
for f in os.listdir(C+"READY"):
    m=re.match(r"(.+)\.v+(\d+)\.mp4$",f)
    if m: R[m[1]]=f[:-4]
L={}
for l in open(C+"REVIEW-2026-12-27/again.jsonl",encoding="utf8"):
    if l.strip(): d=json.loads(l); L.setdefault(d["file"],[]).append(d)
one=[x.split(".")[0] for x in open(C+"REVIEW-2026-12-27/one-source.txt",encoding="utf8").read().split()]
op=lambda s:sum(("opened" in x and "not opened" not in x) or "page read" in x for x in s)
def st(k):
    v=[x for x in L.get(R[k],[]) if x.get("sources")]; s=v[-1]["sources"] if v else []; return len(set(s)),op(s)
row74=[k for k in one if st(k)[1]<2]; late=[k for k in R if k not in one and any(re.search(r"look 1[01]",x.get("by","")) for x in L.get(R[k],[])) and st(k)[1]<2]
if __name__=="__main__":
    print("films",len(R),"| 7.4 left",len(row74),"of",len(one),":",*[f"{R[k]}{st(k)}" for k in row74]); print("7.23 left",len(late),":",*[f"{R[k]}{st(k)}" for k in late])
