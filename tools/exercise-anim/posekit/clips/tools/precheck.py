"""precheck.py <key ..>: the check of EVERY picture of a film on the laptop, before the cloud draws it (31 Dec 2026: the clean and press was checked at every 6th picture, and two failed numbers lay in between). films_all.py asks it for each film that is drawn again and stops when a number fails, unless the start says known=<key,key> (a fault that somebody looked at). It draws nothing."""
import subprocess,sys,os
H=os.path.dirname(os.path.abspath(__file__))
import setcam,re
def back(k):   # 31 Dec 2026: a repair of the arms let the shoulders hang forward and only a fresh plan check saw it: a loaded hinge drawn by free.py is measured with backflat.py too
    if not re.search(r"swing|pull_through|deadlift|clean|good_morning|snatch|pendlay|_row$|rear_delt",k): return []
    r=subprocess.run([sys.executable,"-X","utf8","backflat.py",k],capture_output=True,text=True,encoding="utf8",cwd=H); m=re.search(r"bend\s+(-?[\d.]+)",r.stdout)
    if "rear_delt" in k: return ["BACK IS ROUND: bend "+m[1]] if m and abs(float(m[1]))>4 else []   # the shoulders hang forward there on purpose; only a round back is a fault (31 Dec 2026: 12 degrees)
    return [] if r.stdout.startswith("PASS") else ["BACK OR SHOULDERS: "+(r.stdout.strip() or r.stderr.strip()[-100:] or "no words")[:110]]
run=lambda k:subprocess.run([sys.executable,"-X","utf8","free.py",k,"check=1","dry"],capture_output=True,text=True,encoding="utf8",cwd=H)
def failed(k):   # -> list of failed lines; None = this film has no free recipe, so the laptop cannot check it
    r=run(k)
    w=setcam.wrong(k)   # 31 Dec 2026
    if "checks fail" not in r.stdout and "KeyError: 'primary'" not in r.stderr: r=run(k)   # 31 Dec 2026: on a full laptop two checks broke off and were told as "no free recipe": try once more
    if "checks fail" not in r.stdout:
        if "KeyError: 'primary'" in r.stderr: return [w] if w else None   # really no free recipe
        return ["THE CHECK BROKE OFF, this film is NOT checked: "+(r.stderr.strip().splitlines() or ["no words"])[-1][:120]]+([w] if w else [])
    return [l[11:120] for l in r.stdout.splitlines() if l.startswith("CHECK FAIL")]+([w] if w else [])+back(k)
if __name__=="__main__":
    bad=0
    for k in sys.argv[1:]: f=failed(k); bad+=bool(f); print(k,"no free recipe" if f is None else f or "ok",flush=True)
    sys.exit(1 if bad else 0)
