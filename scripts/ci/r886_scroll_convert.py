# R-886 one-off converter (kept so the last flows can be done the same way). Run from the repo root.
"""R-886 converter: every bare gated check in the named flows -> helper, or '# in-view: <reason>' for pinned things.
Usage (from the repo root): python convert.py FLOW... ; prints what it did per check."""
import re, sys, json
from pathlib import Path
sys.path.insert(0, 'scripts/ci')
import flow_scroll_lint as L

POP = "a confirm pop-up over the page; it does not scroll"
SHEET = "a sheet opens over the page; its own lines do not scroll with the page"
FINISH = "the finish sheet opens over the workout; it does not scroll"
TOAST = "a short note that floats over the page and goes in seconds; no time to scroll"
BANNER = "the save-problem banner floats over every screen at the top (SaveProblemBanner)"
SYSTEM = "Android's own share sheet or dialog, not the app's page"
MENU = "the workout's menu sheet opens over the page"

IN_VIEW = {
    r"Finish workout\?": FINISH,
    r"Keep going": FINISH,
    r"Discard workout\?": POP, r"Discard changes\?": POP, r"Discard this workout\?": POP,
    r"Cancel this order\?": POP, r"Load demo data\?": POP, r"Erase all data\?": POP,
    r"Saved as a routine": POP, r"Start records fresh\?": POP, r"Count all records again\?": POP,
    r"Remove the demo\?": POP, r"Delete this workout\?": POP,
    r"Remove MettleUp's access to Health Connect\?": POP,
    r"Removed\. MettleUp can no longer use Health Connect\..*": POP,
    r"Your order isn't cancelled yet": POP, r"Routines added": POP,
    r"Remove set": SHEET, r"How hard was it\? \(RPE\)": SHEET, r"Save name": SHEET, r"Rename folder": SHEET,
    r".*Past workouts keep theirs.*": SHEET, r"Fix this weigh-in": SHEET, r"Fix this waist entry": SHEET,
    r"Where should the routine go\?": SHEET, r"Send as text": SHEET, r"Send as a file": SHEET,
    r"Photo date": SHEET, r"Chart shows": SHEET,
    r"Edit workout": MENU,
    r"New record.*": TOAST, r"Set removed": TOAST, r"Copied to 1 set below": TOAST,
    r"Couldn.t finish your workout\. It.s still open — tap Finish again\.": BANNER,
    r"Couldn.t finish your workout — your phone.s storage may be full\. It.s still open: free some space, then tap Finish again\.": BANNER,
    r"(Copy|Nearby|Sharing text|Here is my workout from MettleUp.*)": SYSTEM,
    r"(?i)^(nearby share|quick share|bluetooth|print|copy)$|(?i).*sharing.*": SYSTEM,
    r"(?i).*(add to home screen|add automatically|^add$).*": SYSTEM,
}
EXTRA = json.loads(Path(__file__).with_name('r886_inview_extra.json').read_text(encoding='utf-8')) if Path(__file__).with_name('r886_inview_extra.json').is_file() else {}
IN_VIEW.update(EXTRA)
SEE_AFTER = L.SEE_AFTER


def q(t):
    return "'" + t.replace("'", "''") + "'"


def helper(ind, kind, t, eol):
    f = "sub-see-id.yaml" if kind == "id" else "sub-see.yaml"
    return [f"{ind}- runFlow:{eol}", f"{ind}    file: {f}{eol}", f"{ind}    env:{eol}", f"{ind}      FIND: {q(t)}{eol}"]


def convert(path: Path, findings, log):
    raw = path.read_bytes().decode('utf-8')
    eol = '\r\n' if '\r\n' in raw else '\n'
    lines = raw.splitlines(keepends=True)
    for f in sorted(findings, key=lambda f: -f.line):
        if not f.cmd.startswith(L.GATED):
            continue
        i = f.line - 1
        ind = ' ' * max(f.indent - 2, 0)
        end = f.block_end
        while end > i + 1 and (not lines[end - 1].strip() or lines[end - 1].strip().startswith('#')):
            end -= 1
        block = lines[i:end]
        assert block[0].lstrip().startswith('- ' + f.cmd.split('(')[0]), (path.name, f.line, block[0])
        if f.target in IN_VIEW:
            lines[i:i] = [f"{ind}# in-view: {IN_VIEW[f.target]}{eol}"]
            log.append(f"{path.name}:{f.line} in-view {f.target!r}")
            continue
        body = ''.join(block)
        kind = 'id' if re.search(r"^\s*id:", body, re.M) and f.target not in re.findall(r"text:\s*['\"]?(.*?)['\"]?\s*$", body, re.M) else 'text'
        h = helper(ind, kind, f.target, eol)
        if f.cmd == 'assertVisible':
            if len(block) == 1 and f.plain:
                lines[i:end] = h
                log.append(f"{path.name}:{f.line} assert->see {f.target!r}")
            else:
                lines[i:i] = h
                log.append(f"{path.name}:{f.line} see-before-assert {f.target!r}")
        else:  # extendedWaitUntil
            if any(b.strip().startswith('optional:') for b in block):
                raise SystemExit(f"{path.name}:{f.line} already has optional")
            sub = ' ' * (f.indent + 2)
            new = block + [f"{sub}optional: true  {SEE_AFTER}{eol}"] + h
            # A wait on more than the bare text (index, enabled, ...) keeps that check after the helper.
            import yaml
            import textwrap; vis = (yaml.safe_load(textwrap.dedent(body))[0] or {})['extendedWaitUntil']['visible']
            extra = isinstance(vis, dict) and set(vis) - {'text'} - ({'id'} if kind == 'id' else set())
            if extra:
                def flow(v):
                    if isinstance(v, dict):
                        return '{' + ', '.join(f"{k}: {flow(x)}" for k, x in v.items()) + '}'
                    if isinstance(v, bool):
                        return 'true' if v else 'false'
                    if isinstance(v, int):
                        return str(v)
                    return q(str(v))
                new += [f"{ind}- assertVisible: {flow(vis)}{eol}"]
                log.append(f"{path.name}:{f.line} wait->opt+see+assert(extra) {f.target!r}")
            else:
                log.append(f"{path.name}:{f.line} wait->opt+see {f.target!r}")
            lines[i:end] = new
    path.write_bytes(''.join(lines).encode('utf-8'))


if __name__ == '__main__':
    names = sys.argv[1:]
    per = L.all_findings()
    log = []
    for n in names:
        convert(L.QA / n, per.get(n, []), log)
    print('\n'.join(log))
