"""q.py [step=12] <key> ...: quick look on the laptop, one after the other: only what fails, and the heights of the parts under 3 cm."""
import subprocess,sys,re,ast
st=[x[5:] for x in sys.argv[1:] if x.startswith("step=")] or ["12"]; more=[x for x in sys.argv[1:] if x in("sketch",) or x.startswith("yaws=")]
for k in [x for x in sys.argv[1:] if "=" not in x and x not in("sketch","short")]:
    t=subprocess.run([sys.executable,"free.py",k,"dry","check="+st[0],*more],capture_output=True,text=True,encoding="utf8",errors="replace"); o=t.stdout
    print("=====",k,*re.findall(r"\d+ of \d+ checks fail",o),*re.findall(r"seconds \d+",o)); print(t.stderr[-900:],end="")
    for l in o.splitlines():
        if l.startswith("pose") and "short" not in sys.argv:
            f=dict(re.findall(r"'([\w.]+)': (?:array\()?(-?[\d.e-]+)",l)); lo={a:float(v) for a,v in f.items() if (a.endswith("_z") or "_z." in a) and float(v)<.03}; print("  ",l.split()[1],"low",f["low"],"lean",f["lean"],"| under 3 cm:",lo,"| hip",f.get("hip.L"),f.get("hip.R"),"bend",f.get("bend.L"),f.get("bend.R"),"arm",f.get("arm.L"),f.get("arm.R"),"elbow",f.get("elbow.L"),f.get("elbow.R"),"mass",l.split("mass")[-1])
        elif "CHECK FAIL" in l or "NOT SOLVED" in l: print("    ",l[:170].replace("CHECK FAIL",""))
