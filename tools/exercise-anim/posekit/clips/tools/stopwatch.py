"""python -X utf8 stopwatch.py : for a films_all.py that started before it knew the words STOP MACHINES (30 Dec 2026). When MAIN or Mobile writes STOP MACHINES on the board, the time of that line goes into films_stops.txt;
the running program then starts no new group until a newer FILMS GO or ROUNDS DONE stands on the board. Ends by itself after ALL DONE of the list."""
import re,time,datetime as dt
B="D:/Brain/Handoffs/2026-12-23-new-setup/ANSWERS.md"; H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"
def stops(lines):
    o=[]
    for l in lines:
        m=re.match(r"- \[(\d\d \w{3} \d\d:\d\d) \| (MAIN|Mobile) ->[^\]]*\] (.*)",l)
        if m and any(not re.search(r"(line|write|writes|until|say|says|word|after|with)[: \"*]*$",m[3][:x.start()]) for x in re.finditer("STOP MACHINES",m[3])): o.append(m[1])
    return o
if __name__=="__main__":
    n0=open(H+"films_all.txt",encoding="utf8").read().count("ALL DONE")
    while open(H+"films_all.txt",encoding="utf8").read().count("ALL DONE")==n0:
        have=open(H+"films_stops.txt",encoding="utf8").read()
        for s in stops(open(B,encoding="utf8",errors="replace")):
            if s not in have: open(H+"films_stops.txt","a",encoding="utf8",newline="\n").write(("" if have.endswith("\n") else "\n")+s+"\n"); print("stop",s,flush=True); have+=s+"\n"
        time.sleep(30)
