"""Which muscles a recipe works, on the bare grey body (FA_STYLE=anatomy): the drawn look of the app has no muscle
colour (the tank top covers the back). blender ... --python lever_muscles.py -- <spec> <out dir>"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from forgeanim import character, look, rig as R, animate as A, render as RD
a = sys.argv[sys.argv.index("--") + 1:]
spec = json.load(open(a[0], encoding="utf-8")); os.makedirs(a[1], exist_ok=True)
spec["timing"]["fps"] = 10
ch = character.build_character(); clip = A.Clip(spec, ch, R.setup(ch["rig"])); clip.build_props(); clip.highlight(); clip.bake()
sc = bpy.context.scene; look.setup_world_and_render(sc, res=560, samples=24)
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); sc.collection.objects.link(cam); sc.camera = cam
objs = [ch["body"], ch["shorts"]] + list(clip.lever_ob.children) + clip.machine_objs; c = spec["camera"]
for yaw in (c["yaw"], 170):
    ctr, _ = RD.frame_camera(sc, cam, objs, yaw, c["pitch"], 90, 0.9, sample_frames=[0, 11])
    look.setup_lights(sc, ctr, yaw)
    for f, t in ((0, "start"), (11, "end")):
        sc.frame_set(f); sc.render.filepath = os.path.join(a[1], f"muscles_{yaw}_{t}.png"); bpy.ops.render.render(write_still=True)
