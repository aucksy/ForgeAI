"""old31.py: writes look10/old-a.md and old-b.md: for each film of the last batch (31 Dec 2026) what the earlier fresh readers said, why it is drawn again, and the sources that were read."""
import json,glob
H="D:/Brain/Projects/mettleup-exercise-clips/"; A=H+"clips-2026-12-25/"
J=lambda f:[json.loads(l) for l in open(f,encoding="utf8") if l.strip()]
K=open(A+"again-31dec-batch.txt").read().split(); al={d["key"]:d for d in J(A+"look8/all-answers.jsonl")}; st={d["key"]:d for d in J(A+"look8/stills-answers.jsonl")}; rv={}
for d in J(H+"REVIEW-2026-12-27/again.jsonl"): rv.setdefault(d["file"].split(".")[0],[]).append(d)
cam=json.load(open(A+"tools/cameras.json",encoding="utf8")); late=["dumbbell_front_raise","single_leg_romanian_deadlift","weighted_back_extension","single_arm_cable_front_raise"]
def part(ks,f,t):
    o=[f"# {t}"]
    for k in ks:
        o.append(f"\n## {k}")
        if k in al: o.append(f"- Reader of all 402 films about the OLD film: muscle {al[k]['muscle']}, bench {al[k]['bench']}, steps {al[k]['steps']}. {al[k]['note']}")
        if k in st: o.append(f"- Reader of the still picture of the NEW view: {st[k]['verdict']}. {st[k]['note']}"+("  >>> THE VIEW WAS CHANGED AFTER THIS LOOK. Nobody has checked the new one. SPECIAL LOOK: is this fault gone?" if k in late else ""))
        for d in rv.get(k,[])[-1:]: o.append(f"- Last full look ({d['file']}): {d['verdict']}. {d.get('what','')[:500]} SOURCES READ THEN: {'; '.join(d.get('sources',[]))[:600]}")
    open(A+"look10/"+f,"w",encoding="utf8").write("\n".join(o)+"\n"); print(f,len(ks))
part(K[:15],"old-a.md","Part A: the 15 films that broke a rule"); part(K[15:]+["hand_gripper","close_grip_bench_press","deadlift","smith_machine_deadlift"],"old-b.md","Part B: the 15 weak films and 4 films that were not looked at in the right order")
