"""python3 own.py <work> <part> <parts> <own or own:id,id>   (cloud only, exercise-clips.yml mode films3d)
Builds and checks our own exercises of this part (extra/*.py; an id of the set itself may stand in the list too) with the tools of the set. Writes out/own-<part>.txt and prints the ids that are ready."""
import contextlib, importlib, io, json, os, shutil, subprocess, sys
from pathlib import Path
work, part, parts, keys = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
M = work / 'set/motions'; os.environ['GOOD'] = '1'; os.chdir(work / 'set'); sys.path.insert(0, str(M))
for f in (work / 'extra').glob('*.py'): shutil.copy(f, M / 'sets')
sys.path.insert(1, str(work)); importlib.import_module('fix_set').fix(M)
build = importlib.import_module('build')
ids = [e['id'] for e in build.lib.ALL if e['set'] in ('r_own', 'z_own')]; again = [e['id'] for e in build.lib.ALL if e['spec']['modes'].get('ball')]      # of the set, repaired by fix_set.py
for n, make in build.lib.HELD.items():      # a mesh that only gear.carry uses must be there before the build
    if not (build.DATA / 'equipment' / f'{n}.bin').exists(): make().save(build.DATA / 'equipment', n)
if ':' in keys:
    want = [k.strip() for k in keys.split(':')[1].split(',')]; lost = [k for k in want if k not in {e['id'] for e in build.lib.ALL}]
    if lost: sys.exit(f'not known: {lost}')
else: want = ids
want = want[part::parts]; ids = [i for i in want if i in ids or i in again]; sys.argv = ['build.py', *ids]; text = io.StringIO()      # one of the set needs no build
if ids:
    with contextlib.redirect_stdout(text): build.main()
    text.write('--- check\n' + subprocess.run([sys.executable, str(M / 'check.py'), *ids], capture_output=True, text=True).stdout)
(work / f'out/own-{part}.txt').write_text(text.getvalue()); print(text.getvalue(), file=sys.stderr)
ready = {e['id'] for e in json.loads((work / 'set/data/catalog.json').read_text())}
print(','.join(i for i in want if i in ready))
