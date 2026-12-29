#!/usr/bin/env python3
"""R-1416: the weekly look for libraries of ours with a known security hole.

Reads package-lock.json (what the apps, the panel and HQ really use; developer packages and build tools are left out) and the Gradle files, and
asks the public list api.osv.dev about each name and version. HIGH and CRITICAL count, and a package that a stranger took over (MAL-...).

  python scripts/ci/library_look.py            at home: every name, its version and the repaired version
  python scripts/ci/library_look.py --count    in the cloud: only how many, because this repository is public

Ends with 0 = nothing to do, 3 = something needs a look, 2 = the look itself did not work (the list did not answer).
docs/release/library-accepted.json holds the ones that we read and that cannot reach a user: { "<id>": { "why": "...", "until": "YYYY-MM-DD" } }.
After "until" the id counts again.
"""
import datetime
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
ACCEPTED = ROOT / 'docs' / 'release' / 'library-accepted.json'
API = 'https://api.osv.dev/v1'
BAD = ('HIGH', 'CRITICAL')
# Tools that make the app in the cloud. They are listed as normal dependencies of expo and react-native, but they are not in the app.
BUILD_TOOL = re.compile(
    r'^(@expo/(cli|config|config-plugins|metro|metro-config|prebuild-config|fingerprint|package-manager|devcert|osascript|local-build-cache-provider|devtools|plist|spawn-async)'
    r'|@react-native/(codegen|community-cli-plugin|dev-middleware|debugger-frontend|debugger-shell|gradle-plugin|babel-.*|metro-.*)'
    r'|metro(-.*)?|babel-.*|@babel/(?!runtime$).*|react-devtools-core|jest.*|postcss|lightningcss|browserslist)$')
GRADLE = re.compile(r"""^\s*(?:implementation|api|runtimeOnly)\s*\(?\s*(?:platform\()?["']([\w.\-]+):([\w.\-]+):([\w.\-]+)["']""", re.M)


def npm_packages(lock):
    """{(name, version)} of what our own code and its libraries bring in, without the developer packages and the build tools."""
    packages = lock.get('packages', {})
    out, seen = set(), set()
    todo = [(path, set(p.get('dependencies') or {})) for path, p in packages.items() if 'node_modules/' not in path]
    while todo:
        at, wants = todo.pop()
        for name in sorted(wants):
            if BUILD_TOOL.match(name):
                continue
            # As Node finds it: the nearest node_modules folder, going up.
            place = at
            while True:
                path = f'{place}/node_modules/{name}' if place else f'node_modules/{name}'
                if path in packages or not place:
                    break
                place = place.rpartition('/node_modules/')[0] if '/node_modules/' in place else ''
            p = packages.get(path)
            if p is None or p.get('link') or path in seen:
                continue
            seen.add(path)
            out.add((p.get('name') or name, p['version']))
            todo.append((path, set(p.get('dependencies') or {}) | set(p.get('optionalDependencies') or {})))
    return out


def gradle_packages(text):
    """{('group:name', version)} with the version written in full."""
    return {(f'{g}:{n}', v) for g, n, v in GRADLE.findall(text)}


def open_ids(found, accepted, today):
    """The holes that need a look: HIGH or CRITICAL (a package that was taken over has no such word), not withdrawn, and not accepted until a day that is still to come."""
    out = []
    for f in found:
        ok = accepted.get(f['id'])
        if (f['severity'] in BAD or f['id'].startswith('MAL-')) and not f['withdrawn'] and not (ok and ok.get('why') and ok.get('until', '') >= today):
            out.append(f)
    return out


def ask(path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def repaired(vuln, name):
    return sorted({e['fixed'] for a in vuln.get('affected', []) if a.get('package', {}).get('name') == name
                   for r in a.get('ranges', []) for e in r.get('events', []) if 'fixed' in e})


def look(packages, ask=ask):
    """[{ id, severity, withdrawn, name, version, repaired, words }] for [(ecosystem, name, version)]."""
    hits = []
    for i in range(0, len(packages), 500):
        part = packages[i:i + 500]
        res = ask('/querybatch', {'queries': [{'package': {'ecosystem': e, 'name': n}, 'version': v} for e, n, v in part]})['results']
        if len(res) != len(part):
            raise ValueError('the list gave fewer answers than questions')
        hits += [(p, v['id']) for p, r in zip(part, res) for v in (r.get('vulns') or [])]
    known = {}
    out = []
    for (_, name, version), vid in hits:
        if vid not in known:
            known[vid] = ask(f'/vulns/{vid}')
        v = known[vid]
        out.append({'id': vid, 'severity': str((v.get('database_specific') or {}).get('severity') or '').upper(),
                    'withdrawn': bool(v.get('withdrawn')), 'name': name, 'version': version, 'repaired': repaired(v, name),
                    'words': v.get('summary', '')})
    return out


def packages_of(root=ROOT):
    lock = json.loads((root / 'package-lock.json').read_text(encoding='utf-8'))
    out = [('npm', n, v) for n, v in npm_packages(lock)]
    mobile = root / 'apps' / 'mobile'
    for f in [*(mobile / 'android').glob('*/build.gradle'), *(mobile / 'modules').glob('*/android/build.gradle')]:
        out += [('Maven', n, v) for n, v in gradle_packages(f.read_text(encoding='utf-8'))]
    return sorted(set(out))


def main(argv, ask=ask):
    try:
        packages = packages_of()
        if len(packages) < 100:
            raise ValueError(f'only {len(packages)} packages read')
        found = look(packages, ask)
    except Exception as e:  # noqa: BLE001 - every fault here means the same: nobody looked
        print(f'The look did not work: {type(e).__name__}')
        return 2
    accepted = json.loads(ACCEPTED.read_text(encoding='utf-8')) if ACCEPTED.exists() else {}
    todo = open_ids(found, accepted, datetime.date.today().isoformat())
    names = sorted({f['name'] for f in todo})
    if '--count' in argv:
        print(f'{len(packages)} packages read. {len(names)} need a look.')
    else:
        for f in sorted(todo, key=lambda x: (x['name'], x['id'])):
            print(f"{f['severity']:8} {f['name']} {f['version']} -> {', '.join(f['repaired']) or 'no repair yet'} | {f['id']} | {f['words']}")
        print(f'{len(packages)} packages read. {len(names)} need a look. {len(found)} notes in all.')
    return 3 if todo else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
