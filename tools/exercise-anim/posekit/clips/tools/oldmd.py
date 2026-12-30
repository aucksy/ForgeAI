"""oldmd.py <look folder> [skip=key,key]: writes old.md (earlier findings) and BRIEF.md for one independent reader (29 Dec 2026)."""
import json,glob,sys,re
H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; L=sys.argv[1]; skip=[k for x in sys.argv if x.startswith("skip=") for k in x[5:].split(",")]
ks=[k for g in json.load(open(H+L+'/keys.json')) for k in g if k not in skip]; o=["# What an earlier independent look said about the OLD film (these films were drawn again after it)"]; have=set()
for f in sorted(glob.glob(H+'look*/*.jsonl')):
    if f.replace("\\","/").split("/")[-2]==L: continue
    for l in open(f,encoding='utf8'):
        try: d=json.loads(l)
        except Exception: continue
        if d.get('name') in ks: have.add(d['name']); o.append(f"- {d['name']} | {f.split(chr(92))[-1]} | {d.get('verdict')} | {d.get('what','')[:700]} | REPAIR ASKED: {str(d.get('repair',''))[:1500]} | SOURCES: {'; '.join(d.get('sources',[]))[:400]}")
o.append("No earlier look (new film, learn the movement from the web first): "+", ".join(k for k in ks if k not in have)); open(H+L+'/old.md','w',encoding='utf8').write("\n".join(o))
b=open(H+'look5c/BRIEF.md',encoding='utf8').read().replace('look5c/answers.jsonl',L+'/answers.jsonl').replace('independent look 5c','independent look '+L[4:]); 
if 'head lie' not in b: b=b.replace("(armpit at the top of a preacher pad,","(does the head lie on the pad when he lies on his back, armpit at the top of a preacher pad,")
import time; b=re.sub(r'\d\d \w{3} 202\d, a helper',time.strftime('%d %b %Y')+', a helper',b); open(H+L+'/BRIEF.md','w',encoding='utf8').write(b); print(len(ks),"films;",len(have),"with old findings; new:",[k for k in ks if k not in have])
