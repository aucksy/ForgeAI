"""res.py <dir> [ids..]: reads the logs of a cloud test run: fails per test, one line each."""
import glob,re,sys
d=sys.argv[1]; ids=sys.argv[2:]
for f in sorted(glob.glob(d+"/*/log.txt")):
    t=open(f,encoding="utf8",errors="replace").read(); k=f.replace("\\","/").split("/")[-2]
    if ids and k not in ids: continue
    m=re.findall(r"(\d+) of (\d+) checks fail",t); e=[l[:170] for l in t.splitlines() if "Error" in l or l.startswith("EXIT")]
    print(k," ".join(a+"/"+b for a,b in m),*e[:2]); [print("    ",l[11:170]) for l in t.splitlines() if "CHECK FAIL" in l]
