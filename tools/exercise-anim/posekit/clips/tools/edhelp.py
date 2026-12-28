def ed(p,L):
    s=open(p,encoding="utf8").read()
    for a,b in L:
        assert s.count(a)==1,(p,a[:80],s.count(a)); s=s.replace(a,b)
    open(p,"w",encoding="utf8",newline="\n").write(s)
