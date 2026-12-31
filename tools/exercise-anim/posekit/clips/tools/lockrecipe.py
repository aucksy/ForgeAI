"""lockrecipe.py: recipes that are right as they are (their film passed the readers) while the drawing tool has other numbers (31 Dec 2026, row 7.25: 247 recipes built again in the cloud and compared, relcheck.py). A tool does not write over them; the word "force" on the command line does it, and then the film must be drawn and looked at again."""
HELD = {"deadlift": "0.15 degrees of lean", "dumbbell_romanian_deadlift": "plate and hand 3.6 cm", "good_morning": "plates 4 cm smaller", "rack_pull": "trunk 10 degrees lower at the start (Starting Strength)", "two_arm_dumbbell_kickback": "trunk 7 degrees",
        "dumbbell_triceps_kickback": "effort of each side", "air_bike": "pedals 3 cm", "belt_squat": "elbow direction", "heel_touch": "side bend 8 degrees", "plate_reverse_curl": "hand direction", "stability_ball_knee_tuck": "elbow direction"}
# 1 Jan 2027: five more tools compared (run 53021437456, A/plan7/relatives-31dec-night.txt). The finished recipe of these comes from a later tool or a later repair; the older tool named here must not write over it. (hinge.py and hipthrust.py write only the first half of the Smith films; smith.py adds the machine.)
HELD_BY = {"hinge": "smith_machine_good_morning",   # the body differs too: bar line 5.5 cm (found by the plan check of 1 Jan 2027)
           "pulleys": "behind_the_back_cable_curl cable_chest_press cable_fly cable_triceps_kickback cross_body_cable_extension flat_bench_cable_fly incline_cable_fly kneeling_cable_pulldown kneeling_cable_triceps_extension low_to_high_cable_fly lying_rope_triceps_extension seated_cable_rear_delt_fly single_arm_cable_fly single_arm_cable_hammer_curl single_arm_cable_lateral_raise single_arm_cable_preacher_curl single_arm_cable_row single_arm_high_cable_curl single_arm_lat_pulldown single_arm_reverse_grip_pushdown",
           "presses": "dumbbell_floor_press jm_press single_arm_overhead_dumbbell_extension",
           "shoulders": "dumbbell_front_raise",
           "smith": "smith_machine_decline_press smith_machine_hip_thrust"}
def held(k, argv):
    import os, sys; t = os.path.basename(sys.argv[0])[:-3]
    if k in HELD_BY.get(t, "").split() and "force" not in argv: print("NOT WRITTEN:", k, "has a finished recipe that", t + ".py did not make as it is now (say force to write)"); return True
    if k in HELD and "force" not in argv: print("NOT WRITTEN:", k, "has a finished recipe that differs from this tool:", HELD[k], "(say force to write)"); return True
    return False
