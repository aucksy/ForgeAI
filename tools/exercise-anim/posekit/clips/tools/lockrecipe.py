"""lockrecipe.py: recipes that are right as they are (their film passed the readers) while the drawing tool has other numbers (31 Dec 2026, row 7.25: 247 recipes built again in the cloud and compared, relcheck.py). A tool does not write over them; the word "force" on the command line does it, and then the film must be drawn and looked at again."""
HELD = {"deadlift": "0.15 degrees of lean", "dumbbell_romanian_deadlift": "plate and hand 3.6 cm", "good_morning": "plates 4 cm smaller", "rack_pull": "trunk 10 degrees lower at the start (Starting Strength)", "two_arm_dumbbell_kickback": "trunk 7 degrees",
        "dumbbell_triceps_kickback": "effort of each side", "air_bike": "pedals 3 cm", "belt_squat": "elbow direction", "heel_touch": "side bend 8 degrees", "plate_reverse_curl": "hand direction", "stability_ball_knee_tuck": "elbow direction"}
def held(k, argv):
    if k in HELD and "force" not in argv: print("NOT WRITTEN:", k, "has a finished recipe that differs from this tool:", HELD[k], "(say force to write)"); return True
    return False
