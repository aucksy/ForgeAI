"""Model of task 2.1 (F676), steps 1 to 7 and 9 to 13. Not app code, not a test of the app.
It checks the steps on the examples and on random workouts. Run: python move_model.py (about half a minute, no packages).
A row: key, kind, done (tick time), num (typed numbers), plan (routine numbers of the place), typed (numbers, not done).
show(): * = done, ~ = typed and not done, :f :d :w = failure, drop, warm-up, (B1) = routine numbers of place 1."""
import random, copy, itertools
KC=itertools.count(1)
def nk(): return f"n{next(KC)}"
def R(key,kind='normal',done=None,num=None,plan=None,typed=False):
    # kind: warmup/normal/failure/drop ; done = tick time or None
    return dict(key=key,kind=kind,done=done,num=num,plan=plan,typed=typed)
def card(key,ex,rows,startTypes=None,startRows=None,split=None,group=None,note=None):
    return dict(key=key,ex=ex,rows=rows,startTypes=startTypes,startRows=startRows,split=split,group=group,note=note,gone=[],toast=False)
isW=lambda r:r['kind'] in('normal','failure')
busy=lambda r:r['done'] is None and (r['typed'])
def last_tick(L):
    b=None
    for c in L:
        for r in c['rows']:
            if r['done'] is not None and (b is None or r['done']>b[1]): b=(c['key'],r['done'])
    return b[0] if b else (L[0]['key'] if L else None)
def next_row(c):
    last=-1
    for i,r in enumerate(c['rows']):
        if r['done'] is not None:last=i
    for r in c['rows'][last+1:]:
        if r['done'] is None:return r
    for r in c['rows']:
        if r['done'] is None and r['kind']!='warmup':return r
def rest_target(L):
    f=last_tick(L); s=[i for i,c in enumerate(L) if c['key']==f]
    if not s:return None
    o=L[s[0]:]+L[:s[0]]
    for c in o:
        if not any(r['done'] is None and r['kind']!='warmup' for r in c['rows']):continue
        r=next_row(c)
        if r:return (c['key'],r['key'])
def chain(L,k):
    seen={k};ch=True
    while ch:
        ch=False
        for c in L:
            if c['key'] in seen and c['split'] and c['split'] not in seen and any(x['key']==c['split'] for x in L):seen.add(c['split']);ch=True
            if c['split'] in seen and c['key'] not in seen:seen.add(c['key']);ch=True
    return seen
def units_of(rows,ok):
    """units of rows that may move: working row + drops. A done drop under a row that is not done belongs to the nearest done working row above; none = own unit"""
    out=[];cur=None
    for r in rows:
        if r['kind']=='warmup':continue
        if isW(r):
            if ok(r): cur=[r];out.append(cur)
        elif ok(r):
            if cur is None: out.append([r])
            else: cur.append(r)
    return out
def notchanged(c,r):
    i=[x['key'] for x in c['rows']].index(r['key'])
    st=c['startTypes']
    if st and len(st)==len(c['rows']): return st[i]==r['kind']
    return r['kind']=='normal'
def move(L,frm,keys,to,built=None,correcting=False):
    watch=rest_target(L)
    L=copy.deepcopy(L)
    S=next(c for c in L if c['key']==frm)
    can=(lambda r:r['done'] is not None or r['typed']) if correcting else (lambda r:r['done'] is not None)
    # 1
    U=[u for u in units_of(S['rows'],can) if u[0]['key'] in keys]
    W=[r for r in S['rows'] if r['kind']=='warmup' and can(r) and r['key'] in keys]
    if not U and not W:return None
    moved=[r['key'] for u in U for r in u]+[r['key'] for r in W]
    # 2
    if to is None:
        i=L.index(S); g=S['group']; j=i
        if g is not None:
            for x,c in enumerate(L):
                if c['group']==g:j=max(j,x)
        L.insert(j+1,built);to=built['key']
    T=next(c for c in L if c['key']==to)
    # 3
    nc={r['key']:notchanged(S,r) for u in U for r in u if isW(r)}
    nc.update({r['key']:notchanged(T,r) for r in T['rows'] if isW(r)})
    prio=watch[1] if watch and watch[0]==to else None
    dropped=[];usedrop=[]
    def fill(units_done,placerows,isplace):
        """placerows: rows of T of this family in order. returns new list of rows"""
        nonlocal dropped
        out=[];free=[]
        # places
        seq=[]
        i=0
        rows=placerows
        while i<len(rows):
            r=rows[i]
            if isplace(r):
                j=i+1;dr=[]
                while j<len(rows) and not isplace(rows[j]):dr.append(rows[j]);j+=1
                seq.append((r,dr));i=j
            else: seq.append((None,[r]));i+=1
        opens=[p for p,_ in seq if p is not None and p['done'] is None and not p['typed']]
        if prio in [o['key'] for o in opens]:
            opens=[o for o in opens if o['key']==prio]+[o for o in opens if o['key']!=prio]
        q=list(units_done);res=[]
        for p,dr in seq:
            opend=[d for d in dr if d['done'] is None]
            if p is None:res+=opend;continue
            if p['done'] is None and p['typed']:
                res+=[p]+opend;continue
            if q:
                u=q.pop(0);h=dict(u[0]);h['plan']=p['plan']
                if isW(h) and nc.get(h['key']):h['kind']=p['kind']
                res.append(h);od=[d for d in opend if not d['typed']]
                for d in u[1:]:
                    d=dict(d)
                    if od:x=od.pop(0);d['plan']=x['plan'];opend.remove(x);usedrop.append(x['key'])
                    else:d['plan']=None
                    res.append(d)
                res+=opend
            elif opens:
                o=dict(opens.pop(0));o['plan']=p['plan'];o['kind']=p['kind'];res+=[o]+opend
            else: res+=opend
        for u in q:
            h=dict(u[0]);h['plan']=None
            if isW(h) and nc.get(h['key']):h['kind']='normal'
            res.append(h);res+=[dict(d,plan=None) for d in u[1:]]
        dropped+=opens
        return res
    # order of units (5)
    TU=units_of(T['rows'],lambda r:r['done'] is not None)
    allu=TU+U
    if all(u[0]['done'] is not None for u in allu) and not correcting: allu=sorted(allu,key=lambda u:u[0]['done'])
    work=[r for r in T['rows'] if r['kind']!='warmup'];warm=[r for r in T['rows'] if r['kind']=='warmup']
    TW=[[r] for r in warm if r['done'] is not None]
    allw=TW+[[r] for r in W]
    if not correcting: allw=sorted(allw,key=lambda u:u[0]['done'])
    neww=fill(allw,warm,lambda r:True); droppedw=dropped;dropped=[]
    neww_work=fill(allu,work,isW)
    T['rows']=neww+neww_work
    link=chain(L,frm)
    halves=to in link and frm!=to
    taken=set(moved)
    def newtypes_open(rows,types,limit_typed=True):
        # give open untyped rows the types that startTypes still misses, from the top; extra ones go from the bottom
        left=list(types)
        for r in rows:
            if r['done'] is not None or r['typed']:
                if r['kind'] in left:left.remove(r['kind'])
        out=[]
        for r in rows:
            if r['done'] is not None or r['typed']:out.append(r);continue
            if r['kind'] in left:left.remove(r['kind']);out.append(r)
            else:out.append(dict(r,kind=None))
        for r in out:
            if r['kind'] is None and left:r['kind']=left.pop(0)
        return [r for r in out if r['kind'] is not None]
    if correcting:                                   # 11
        S['rows']=[r for r in S['rows'] if r['key'] not in taken]
        goes=not any(can(r) for r in S['rows'])
    elif halves:                                     # 10
        S['rows']=[r for r in S['rows'] if r['key'] not in taken]
        goes=not S['rows']
        first=next(c for c in L if c['key'] in link and (c['split'] is None or c['split'] not in link))
        n=first['startRows']
        if n is not None:
            total=lambda:sum(1 for c in L if c['key'] in link for r in c['rows'] if isW(r))
            while total()<n:
                if dropped: o=dict(dropped.pop(0),plan=None)
                else: o=R(nk())
                o['kind']='normal'
                T['rows'].append(o)
        heir=n if goes and first is S and n is not None else None
        if first is T and T['startTypes'] and len(T['startTypes'])==len(T['rows']):
            for i,r in enumerate(T['rows']):
                if r['done'] is None and not r['typed']:r['kind']=T['startTypes'][i]
    else:                                            # 9
        if S['startTypes']:
            S['rows']=newtypes_open([R(nk(),r['kind'],plan=r['plan']) if r['key'] in taken else r for r in S['rows']],S['startTypes'])
        elif S['startRows'] is not None:
            S['rows']=[R(nk(),'normal') if (r['key'] in taken and isW(r)) else r for r in S['rows'] if not(r['key'] in taken and not isW(r))]
            def cnt():return sum(1 for r in S['rows'] if isW(r))
            while cnt()>S['startRows']:
                c=[r for r in S['rows'] if isW(r) and r['done'] is None and not r['typed']]
                if not c:break
                S['rows'].remove(c[-1])
        else:S['rows']=[R(nk(),r['kind']) if r['key'] in taken else r for r in S['rows']]
        goes=False
    if not halves or correcting:heir=None
    T['gone']=T['gone']+[o['key'] for o in droppedw+dropped]+usedrop
    if goes:
        L=[c for c in L if c is not S]
        for c in L:
            if c['split']==S['key']:
                c['split']=S['split'] if S['split']!=c['key'] else None
                if heir is not None and c['split'] is None:c['startRows']=heir
        if S['note']:T['note']=(T['note']+'\n' if T['note'] else '')+S['note']
    return L
def saved(c): return [(r['kind'],r['num']) for r in c['rows'] if r['done'] is not None]
def show(L):
    return ' | '.join(c['key']+': '+', '.join(f"{r['key']}{'*' if r['done'] is not None else ('~' if r['typed'] else '')}{'' if r['kind']=='normal' else ':'+r['kind'][0]}{'('+r['plan']+')' if r['plan'] else ''}" for r in c['rows'])+(f" gone={c['gone']}" if c['gone'] else '') for c in L)
def std(n,p,types=None):
    types=types or ['normal']*n
    return [R(f"{p}{i+1}",t,plan=f"{p.upper()}{i+1}") for i,t in enumerate(types)]
def tick(c,i,t,num): c['rows'][i].update(done=t,num=num)
def two(dt=None,bt=None):
    D=card('D','db',std(3,'d',dt),startTypes=dt or ['normal']*3,startRows=3)
    B=card('B','bb',std(3,'b',bt),startTypes=bt or ['normal']*3,startRows=3)
    return D,B
if __name__=='__main__':
    D,B=two()
    for i in range(3):tick(D,i,10+i,(60,8-(i==2)))
    r1=move([D,B],'D',{'d1','d2','d3'},'B');print('ex1 ',show(r1))
    keys=[r['key'] for r in r1[1]['rows']];print('back',show(move(r1,'B',set(keys),'D')))
    D,B=two();tick(D,0,10,(22.5,10));tick(D,1,11,(60,8));tick(D,2,12,(60,7));print('ex5 ',show(move([D,B],'D',{'d2','d3'},'B')))
    D,B=two();tick(D,0,10,(60,8));D['rows'].append(R('dx','drop',11,(40,10)));print('ex10',show(move([D,B],'D',{'d1'},'B')))
    D=card('D','db',[R('d1',done=10,num=(60,8)),R('d2'),R('d3'),R('dx','drop',11,(40,10))],startRows=3);N=card('N','bb',[R('m1'),R('m2'),R('m3')],startRows=3)
    print('ex10e',show(move([D],'D',{'d1'},None,N)))
    wt=['warmup','warmup','normal','normal','normal'];D=card('D','db',std(5,'d',wt),startTypes=wt,startRows=3);B=card('B','bb',std(5,'b',wt),startTypes=wt,startRows=3)
    for i in range(4):tick(D,i,10+i,(i,i))
    print('ex11',show(move([D,B],'D',{'d1','d2','d3','d4'},'B')))
    D,B=two();tick(D,0,5,(57.5,8));tick(D,1,10,(60,8));tick(B,0,20,(60,8));print('ex12',show(move([D,B],'D',{'d1','d2'},'B')))
    for k in(1,2,3):
        D,_=two();[tick(D,i,10+i,(60,8)) for i in range(k)];o=[r for r in D['rows'] if r['done'] is not None];n=max(1,3-k);D['rows']=o
        S=card('N','bb',[R(f'w{i+1}') for i in range(n)],startRows=n,split='D')
        r=move([D,S],'D',{x['key'] for x in o},'N');print(f'ex20/{k}',show(r),'startRows',r[0]['startRows'])
    D,B=two(dt=['normal','normal','failure']);[tick(D,i,10+i,(60,8)) for i in range(3)];print('ex21',show(move([D,B],'D',{'d1','d2','d3'},'B')))
    D,B=two(bt=['normal','normal','failure']);[tick(D,i,10+i,(60,8)) for i in range(3)];print('ex21b',show(move([D,B],'D',{'d1','d2','d3'},'B')))
    D,B=two();tick(B,1,3,(50,8));tick(D,0,10,(60,8));print('skip',show(move([D,B],'D',{'d1'},'B')),'watch',rest_target([D,B]))
    # random invariants
    rnd=random.Random(676);bad=0;N=20000
    for n in range(N):
        def mk(p):
            types=['warmup']*rnd.choice([0,0,1,2])+[rnd.choice(['normal','normal','normal','failure']) for _ in range(rnd.randint(1,4))]
            if rnd.random()<.2:types.append('drop')
            rows=[R(f'{p}{i}',t,plan=f'{p}P{i}') for i,t in enumerate(types)]
            st=list(types) if rnd.random()<.8 else None
            return card(p,p,rows,startTypes=st,startRows=sum(t in('normal','failure') for t in types))
        A,Bc,C=mk('a'),mk('b'),mk('c');t=0
        for c in rnd.choices([A,A,A,Bc,C],k=rnd.randint(1,7)):
            o=[r for r in c['rows'] if r['done'] is None]
            if o:
                t+=1;r=o[0] if rnd.random()<.8 else rnd.choice(o);r['done']=t;r['num']=(c['key'],t)
        for c in(A,Bc,C):
            for r in c['rows']:
                if r['done'] is None and rnd.random()<.07:r['typed']=True;r['num']=('typed',r['key'])
        L=[A,Bc,C];doneA=[r['key'] for r in A['rows'] if r['done'] is not None]
        if not doneA:continue
        pick={k for k in doneA if rnd.random()<.8};before=copy.deepcopy(L);w=rest_target(L)
        out=move(L,'a',pick,'b')
        if out is None:continue
        assert L==before
        allb=sorted((r['num'],r['kind'] in('warmup','drop')) for c in L for r in c['rows'] if r['done'] is not None or r['typed'])
        alla=sorted((r['num'],r['kind'] in('warmup','drop')) for c in out for r in c['rows'] if r['done'] is not None or r['typed'])
        ks=[r['key'] for c in out for r in c['rows']]
        e=[]
        if [str(x) for x in allb]!=[str(x) for x in alla]:e.append('sets lost or doubled')
        if len(ks)!=len(set(ks)):e.append('key twice')
        a2,b2=out[0],out[1]
        dk=[r['done'] for r in b2['rows'] if r['done'] is not None and isW(r)]
        if dk!=sorted(dk):e.append('not in order of time')
        # Update routine: working rows of the source against startRows, unless typed rows force more
        if a2['startRows'] is not None and sum(isW(r) for r in a2['rows'])!=a2['startRows']:e.append('source row count')
        if a2['startTypes'] and [r['kind'] for r in a2['rows']]!=a2['startTypes'] :e.append('source types')
        # the row the watch showed: still there, or known as gone
        if w and w[0]=='b':
            here=[r for r in b2['rows'] if r['key']==w[1]]
            if not here and w[1] not in b2['gone']:e.append('watch row unknown')
            openw=[r for r in b2['rows'] if r['done'] is None and not r['typed'] and isW(r)]
            wr=next(r for r in Bc['rows'] if r['key']==w[1])
            if not here and isW(wr) and openw:e.append('watch row gone while a set is open')
        if e:
            bad+=1
            if bad<=6:print('BAD',e,'\n  before',show(before),'\n  pick',sorted(pick),'\n  after ',show(out))
    print('random running',N,'bad',bad)
    # finished workout
    bad=0;cnt=0
    for n in range(N):
        def mk(p):
            rows=[];
            for i in range(rnd.randint(1,5)):
                k=rnd.choice(['normal','normal','failure','warmup'] if i else ['normal','warmup'])
                rows.append(R(f'{p}{i}',k,done=1 if rnd.random()<.9 else None,num=(p,i)));rows[-1]['done']=rows[-1]['done'] and 100
                if rows[-1]['done'] is None:
                    if rnd.random()<.5:rows[-1]['typed']=True
                    else:rows[-1]['num']=None
            return card(p,p,rows,note='note '+p if rnd.random()<.4 else None)
        A,B=mk('a'),mk('b');keys={r['key'] for r in A['rows'] if (r['done'] or r['typed']) and rnd.random()<.9}
        if not keys:continue
        out=move([A,B],'a',keys,'b',correcting=True)
        if out is None:continue
        cnt+=1;val=lambda L:sorted(str(r['num']) for c in L for r in c['rows'] if r['done'] is not None or r['typed'])
        e=[]
        if val([A,B])!=val(out):e.append('sets lost')
        if not any(c['key']=='a' for c in out) and A['note'] and A['note'] not in (next(c for c in out if c['key']=='b')['note'] or ''):e.append('note lost')
        s=next((c for c in out if c['key']=='a'),None)
        if s and not any(r['done'] is not None or r['typed'] for r in s['rows']):e.append('empty exercise stays')
        own=[r['num'][1] for r in out[-1]['rows'] if r['num'] and r['num'][0]=='b' and isW(r) and r['done'] is not None]
        if own!=sorted(own):e.append('own order changed')
        if e:
            bad+=1
            if bad<4:print('BAD',e,show([A,B]),'->',show(out))
    print('random finished',cnt,'bad',bad)
    # swap, then move, both directions
    bad=0;cnt=0
    for n in range(N):
        R0=rnd.randint(2,5);k=rnd.randint(1,R0)
        D=card('D','db',std(R0,'d'),startTypes=['normal']*R0,startRows=R0)
        for i in range(k):tick(D,i,10+i,('d',i))
        D['rows']=[r for r in D['rows'] if r['done'] is not None]
        nopen=max(1,R0-k);S=card('N','bb',[R(f'w{i}') for i in range(nopen)],startRows=nopen,split='D')
        extra=rnd.randint(0,nopen)
        for i in range(extra):tick(S,i,30+i,('n',i))
        L=[D,S];w=rest_target(L)
        frm,to=('D','N') if rnd.random()<.6 or not extra else ('N','D')
        src=D if frm=='D' else S
        pick={r['key'] for r in src['rows'] if r['done'] is not None and rnd.random()<.85}
        if not pick:continue
        out=move(L,frm,pick,to)
        cnt+=1;e=[]
        tot=sum(isW(r) for c in out for r in c['rows']);doneN=k+extra
        if tot!=max(R0,doneN) and tot!=R0 and not(frm=='N'):e.append(f'rows {tot} of {R0}')
        if w and w[0]==to:
            T=next(c for c in out if c['key']==to)
            here=[r for r in T['rows'] if r['key']==w[1]];op=[r for r in T['rows'] if r['done'] is None]
            if not here and op:e.append('watch row gone while a set is open')
            if not here and w[1] not in T['gone']:e.append('watch row unknown')
        if len(out)==1 and out[0]['startRows']!=R0:e.append('startRows')
        if e:
            bad+=1
            if bad<6:print('BAD',e,'R',R0,'ticks',k,'+',extra,frm,'->',to,show(L),'=>',show(out))
    print('random swap',cnt,'bad',bad)
    # two swaps in a row, any direction
    bad=0;cnt=0
    for n in range(N):
        R0=rnd.randint(3,6);k1=rnd.randint(1,R0-2);k2=rnd.randint(1,R0-k1-1);k3=rnd.randint(0,R0-k1-k2)
        A=card('A','a',[R(f'a{i}',done=10+i,num=('a',i)) for i in range(k1)],startTypes=['normal']*R0,startRows=R0,note='note A')
        B=card('B','b',[R(f'b{i}',done=20+i,num=('b',i)) for i in range(k2)],startRows=R0-k1,split='A')
        o=R0-k1-k2;C=card('C','c',[R(f'c{i}',done=30+i if i<k3 else None,num=('c',i) if i<k3 else None) for i in range(o)],startRows=o,split='B')
        L=[A,B,C];frm=rnd.choice(L);to=rnd.choice([c for c in L if c is not frm]);pick={r['key'] for r in frm['rows'] if r['done'] is not None and rnd.random()<.9}
        if not pick:continue
        w=rest_target(L);out=move(L,frm['key'],pick,to['key']);cnt+=1;e=[]
        if sum(isW(r) for c in out for r in c['rows'])!=R0:e.append('rows')
        ks={c['key'] for c in out}
        if any(c['split'] and c['split'] not in ks for c in out):e.append('link to a card that left')
        f=[c for c in out if not c['split']]
        if len(f)!=1 or f[0]['startRows']!=R0:e.append('first card')
        if 'note A' not in ''.join(c['note'] or '' for c in out):e.append('note')
        if w and w[0]==to['key'] and not any(r['key']==w[1] for c in out for r in c['rows']) and any(r['done'] is None for c in out if c['key']==w[0] for r in c['rows']):e.append('watch row')
        if e:
            bad+=1
            if bad<5:print('BAD',e,R0,frm['key'],'->',to['key'],show(L),'=>',show(out),[(c['key'],c['split'],c['startRows']) for c in out])
    print('random two swaps',cnt,'bad',bad)
