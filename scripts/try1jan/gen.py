# Makes look-<file>.sql from the picture of the database before and after a file. gen.py <name> <before.tsv> <after.tsv> <out.sql>
import sys
name, b, a, out = sys.argv[1:]
rd = lambda f: dict(l.rstrip('\n').split('\t') for l in open(f, encoding='utf8') if '\t' in l)
b, a = rd(b), rd(a)
q = lambda s: "'" + s.replace("'", "''") + "'"
rows = [(k, b.get(k, ''), a.get(k, '')) for k in sorted(set(a) | set(b)) if a.get(k) != b.get(k)]
assert rows, name + ' changes nothing'
open(out, 'w', encoding='utf8', newline='\n').write(
  f"-- Look of {name}. It only reads names and marks of functions and tables, no row of a member.\n" + open('snap.sql', encoding='utf8').read().rstrip()
  + ", want(obj, bef, aft) as (values\n" + ',\n'.join(f"  ({q(k)}, {q(x)}, {q(y)})" for k, x, y in rows)
  + "\n), got as (select w.*, coalesce(s.mark, '') as now_ from want w left join snap s on s.obj = w.obj)\n"
  + ", sum_ as (select count(*) as n, count(*) filter (where now_ = bef) as b, count(*) filter (where now_ = aft) as a from got)\n"
  + f"select '{name}: ' || case when a = n then 'AFTER, all right' when b = n then 'BEFORE, ready' else 'STOP' end || ' (' || n || ' things; before: ' || b || ', after: ' || a || ')' as look from sum_\n"
  + "union all (select 'other: ' || obj || ' | now: ' || coalesce(nullif(now_, ''), 'not there') || ' | before: ' || coalesce(nullif(bef, ''), 'not there') || ' | after: ' || coalesce(nullif(aft, ''), 'not there')\n"
  + "  from got, sum_ where a < n and b < n and now_ <> case when a > b then aft else bef end order by obj limit 15);\n")
print(name, len(rows), 'things')
