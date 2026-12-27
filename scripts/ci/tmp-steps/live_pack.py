# Never lands. On the throw-away cloud database: gives each new step alone, notes which functions it changes (md5 of the
# text before and after), writes an undo file from the texts of before, and proves that the undo gives the old texts back.
import hashlib, json, os, subprocess, sys
DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
SRC, OUT = sys.argv[1], sys.argv[2]
STEPS = sys.argv[3].split(',')
os.makedirs(OUT, exist_ok=True)
EXTRA = {
    '0224': ['drop trigger if exists crm_records_offer_day_goes on public.crm_records;'],
}
NOTE = {
    '0210': 'The table gym_paid_waiting stays, closed for everybody.',
    '0223': 'The wider rule of gym_challenges.measure and the index stay: they do no harm, and a saved visit challenge stays readable.',
}

def run(args, text=None):
    p = subprocess.run(['psql', DB, '-X', '-q', '-v', 'ON_ERROR_STOP=1'] + args, input=text, capture_output=True, text=True, encoding='utf-8')
    if p.returncode:
        print('ERROR: psql', args, p.stderr[-1500:]); raise SystemExit(1)
    return p.stdout

def look():
    q = """select coalesce(json_agg(json_build_object('sig', p.oid::regprocedure::text, 'src', p.prosrc, 'def', pg_get_functiondef(p.oid),
      'anon', has_function_privilege('anon', p.oid, 'execute'), 'auth', has_function_privilege('authenticated', p.oid, 'execute'))), '[]')
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')"""
    return {r['sig']: r for r in json.loads(run(['-At', '-c', q]))}

md = lambda s: hashlib.md5(s.replace('\r', '').encode()).hexdigest()
full = lambda s: s if s.startswith('public.') else 'public.' + s
rows, undo, bad = [], {}, 0
files = {f[:4]: f for f in os.listdir(SRC)}
first = now = look()
for s in STEPS:
    f = os.path.join(SRC, files[s])
    run(['-f', f])
    new = look()
    # A second time changes nothing: a step that is given two times by mistake must be safe.
    try:
        run(['-f', f]); twice = look()
        print(s, 'two times:', 'the same' if {k: md(v['src']) for k, v in twice.items()} == {k: md(v['src']) for k, v in new.items()} else 'OTHER')
    except SystemExit:
        print(s, 'two times: it stops (see above)')
    L = []
    for sig in sorted(new):
        a, b = now.get(sig), new[sig]
        if a and md(a['src']) == md(b['src']) and a['anon'] == b['anon'] and a['def'] == b['def']:
            continue
        rows.append([s, full(sig), md(a['src']) if a else 'not there', md(b['src']), b['anon']])
        L.append((sig, a))
    gone = [k for k in now if k not in new]
    print(s, 'changes', len(L), 'functions', 'GONE ' + str(gone) if gone else '')
    b = [f'-- UNDO of {s}. It needs Aakash\'s own yes. Safe to run two times. It changes no row.']
    if s in NOTE: b.append('-- ' + NOTE[s])
    b += ['begin;', "set local lock_timeout = '3s';"] + EXTRA.get(s, [])
    for sig, a in L:
        if a: b.append(a['def'].replace('\r', '').rstrip() + ';')
    for sig, a in L:
        if not a: b.append(f'drop function if exists {full(sig)};')
    b += ["notify pgrst, 'reload schema';", 'commit;']
    undo[s] = '\n'.join(b) + '\n'
    open(os.path.join(OUT, f'undo-{s}.sql'), 'w', encoding='utf-8', newline='\n').write(undo[s])
    now = new
for s in reversed(STEPS):
    for n in (1, 2): run(['-f', os.path.join(OUT, f'undo-{s}.sql')])
last = look()
diff = [k for k in set(first) | set(last) if k not in first or k not in last or first[k]['def'] != last[k]['def'] or first[k]['anon'] != last[k]['anon'] or first[k]['auth'] != last[k]['auth']]
print('RESULT', 'PASS the undo files give every function back' if not diff else 'FAIL: ' + str(diff))
json.dump(rows, open(os.path.join(OUT, 'rows.json'), 'w'), indent=0)
sys.exit(1 if diff else 0)
