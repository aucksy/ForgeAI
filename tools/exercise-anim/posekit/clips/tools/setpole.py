"""setpole.py "<start pole>" "<end pole>": elbow directions (room) of single_arm_overhead_dumbbell_extension in presses.py"""
import re,sys
p='D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/presses.py'; L=open(p,'rb').read().split(b'\n')
n=[i for i,l in enumerate(L) if l.startswith(b' "single_arm_overhead_dumbbell_extension":dict(')]; assert len(n)==1; i=n[0]; cr=L[i].endswith(b'\r')
L[i]=L[i][:L[i].index(b'top=dict(')]+f"top=dict(bend=18,pole=({sys.argv[1]})),bottom=dict(bend=127,pole=({sys.argv[2]}))),".encode()+(b'\r' if cr else b'')
open(p,'wb').write(b'\n'.join(L))
