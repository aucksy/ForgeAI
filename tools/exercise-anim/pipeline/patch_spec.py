"""patch_spec.py <recipe.json> '{"poses.end.lever.deg": 23}': change numbers of a recipe for one run (24 Dec 2026)."""
import sys, json
s = json.load(open(sys.argv[1], encoding="utf-8"))
for path, val in json.loads(sys.argv[2]).items():
    keys = path.split("."); o = s
    step = lambda o, k: o[int(k)] if isinstance(o, list) else o[k]
    # bone names carry a dot ("clavicle.L"): join two parts when the first alone is not there
    i = 0
    while i < len(keys) - 1:
        if isinstance(o, dict) and keys[i] not in o and i + 1 < len(keys) and keys[i] + "." + keys[i + 1] in o:
            keys[i:i + 2] = [keys[i] + "." + keys[i + 1]]
            continue
        o = step(o, keys[i]); i += 1
    k = int(keys[-1]) if isinstance(o, list) else keys[-1]
    print("recipe:", path, o.get(k) if isinstance(o, dict) else o[k], "->", val); o[k] = val
json.dump(s, open(sys.argv[1], "w", encoding="utf-8"), indent=1)
