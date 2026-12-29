"""Sharp muscle shapes for the "muscle" look (24 Dec 2026), drawn by us from anatomy knowledge, no picture used.

Each shape is a closed curve on a flat chart of the skin; every face of the body gets its place on that chart from the
REST pose (a UV map), so the shapes have clean edges, lie on the skin and move with it. Two charts, both for the left
half and mirrored (a third one, LEG, for the thigh: only with env FA_LEG): TRUNK (x = angle round the trunk from the spine, y = height) and ARM (x = along the upper arm,
y = angle round it). Plain numpy: the same file runs in Blender and in a quick test without Blender.
Picture channels: R = main muscle, G = helping muscle, B = lines (1 = border of a muscle, about 0.5 = fibre)."""
import json, os
import numpy as np

MM = 0.0005                       # metres per picture point
RT, YC = 0.13, -0.03              # trunk: nominal radius, depth of its middle line
TR = (-0.03, 0.42, 0.98, 1.62)    # trunk chart: x from, to (m of arc), z from, to
RA = 0.055                        # arm: nominal radius
AR = (-0.20, 0.32, -0.14, 0.46)   # arm chart: along (m), round (m of arc; angle 0 = front, + = outward and back)
FRONT = os.environ.get("FA_FRONT", "0") == "1"   # recipe env FA_FRONT "1": chest and front shoulder, seen flat from the front (25 Dec 2026)
FH = (-0.18, -0.80)               # their place on the arm chart: x + FH[0], z + FH[1]; only then the chart is taller
if FRONT: AR = AR[:3] + (0.78,)
SIDE = os.environ.get("FA_SIDE", "0") == "1"     # recipe env FA_SIDE "1": the front and side shoulder on one round cap, and the upper traps (25 Dec 2026, raises and presses)
CAP, TOP, RC = (-0.02, 1.00), (0.10, 1.00), 0.07   # their places on the arm chart (cap: its middle), the cap's nominal radius
if SIDE: AR = AR[:3] + (1.24,)
FULL = SIDE and os.environ.get("FA_CAP", "0") == "1"   # recipe env FA_CAP "1" (with FA_SIDE): the whole round of the shoulder, collarbone to a third of the upper arm; for presses, where the chest is not lit (25 Dec 2026)
if FULL: TOP = (0.17, 1.00)      # the bigger cap needs more room on the chart
TRAPS = os.environ.get("FA_TRAPS", "0") == "1"   # recipe env FA_TRAPS "1": the whole upper traps, neck to shoulder tip to between the shoulder blades, on a chart seen from behind and TV degrees above (26 Dec 2026, shrugs)
TV = np.radians(50); TP = (-0.16, AR[3] - 0.76)   # its place on the arm chart, above everything else
if TRAPS: AR = AR[:3] + (AR[3] + 0.34,)
LEG = os.environ.get("FA_LEG", "0") == "1"       # recipe env FA_LEG "1": a third chart for the thigh, and the trunk chart reaches down over the buttocks (25 Dec 2026)
if LEG: TR = TR[:2] + (0.80,) + TR[3:]
RL = 0.08                         # thigh: nominal radius
LG = (-0.08, 0.50, -0.254, 0.254) # leg chart: along the thigh (m), round it (m of arc; angle 0 = front, + = outward), seam at the back
HAM = LEG and os.environ.get("FA_HAM", "0") == "1"   # recipe env FA_HAM "1": the back of the thigh too; the chart's seam moves from the back to the outside (97 deg), so the muscle lies in one piece (25 Dec 2026, deadlifts)
if HAM: LG = LG[:2] + (np.radians(-276) * RL, np.radians(104) * RL)
FORE = os.environ.get("FA_FORE", "0") == "1"     # recipe env FA_FORE "1": a chart for the forearm (25 Dec 2026, curls)
RF = 0.045                        # forearm: nominal radius
FR = (-0.04, 0.30, np.radians(-212) * RF, np.radians(152) * RF)   # forearm chart: along it from the elbow (m), round it (m of arc; angle 0 = palm side, - = thumb side), seam along the ulna
CALF = os.environ.get("FA_CALF", "0") == "1"     # recipe env FA_CALF "1": a chart for the lower leg (26 Dec 2026, calf raises)
RK = 0.05                         # lower leg: nominal radius
CF = (-0.04, 0.46, 0., 2 * np.pi * RK)   # its chart: along it from the knee joint (m), round it (m of arc; angle 90 = outside, 180 = back, 270 = inside), seam along the shin
SH = (-0.20, -1.10)               # the rear shoulder, seen flat from behind, has its own place above it: x + SH[0], z + SH[1]
TRI = os.environ.get("FA_TRI", "0") == "1"       # recipe env FA_TRI "1": the full triceps, up to the lower border of the rear shoulder; for clips where it is the main muscle (25 Dec 2026)
REAR = os.environ.get("FA_REAR", "0" if TRI else "1") == "1"     # recipe env FA_REAR "0": the rear shoulder is not drawn, so its flat chart does not cut the top off the triceps (25 Dec 2026, pushdowns)
BLANK = (0.002, 0.002)

# (x, z) = a point of the back as seen from behind in the rest pose; ("a", degrees from the spine, z) = by angle
SHAPES = {
    "mid_back": ("trunk", [(-.03, 1.535), (.03, 1.533), (.08, 1.526), (.13, 1.515), (.165, 1.497), (.135, 1.476), (.10, 1.462), (.104, 1.42),
                           (.103, 1.38), (.088, 1.347), (.062, 1.335), (.0, 1.33), (-.03, 1.33)],
                 [[(.012, 1.50), (.07, 1.495), (.13, 1.492)], [(.012, 1.462), (.05, 1.468), (.09, 1.474)]]),
    "lats": ("trunk", [(.012, 1.255), (.035, 1.300), (.058, 1.333), (.10, 1.343), (.145, 1.362), ("a", 98, 1.415), ("a", 112, 1.40), ("a", 112, 1.35),
                       ("a", 106, 1.29), ("a", 98, 1.22), ("a", 84, 1.15), ("a", 66, 1.10), (.075, 1.098), (.052, 1.145), (.028, 1.20)],
             [[(.04, 1.262), (.10, 1.303), ("a", 88, 1.375)], [(.045, 1.215), (.10, 1.262), ("a", 98, 1.355)], [(.072, 1.155), (.108, 1.205), ("a", 98, 1.30)]]),
    "lower_traps": ("trunk", [(-.03, 1.412), (.012, 1.417), (.05, 1.440), (.094, 1.463), (.085, 1.415), (.064, 1.350), (.040, 1.288), (.016, 1.225), (-.004, 1.185), (-.03, 1.18)],
                    [[(.012, 1.365), (.04, 1.402), (.07, 1.437)], [(.012, 1.295), (.038, 1.35), (.066, 1.408)]]),
    "rear_delts": ("shoulder", [(.105, 1.472), (.150, 1.494), (.195, 1.507), (.235, 1.490), (.272, 1.445), (.300, 1.395), (.285, 1.388), (.250, 1.408), (.205, 1.425), (.150, 1.448)],
                   [[(.14, 1.473), (.205, 1.470), (.275, 1.415)]]),
    "biceps": ("arm", [("p", .30, 8), ("p", .42, 40), ("p", .60, 50), ("p", .78, 42), ("p", .93, 12), ("p", .95, -5), ("p", .80, -45), ("p", .60, -55), ("p", .42, -42), ("p", .31, -10)],
               [[("p", .40, 0), ("p", .62, 3), ("p", .88, 0)]]),
    # (x, z) as seen from the front in the rest pose (FA_FRONT)
    "chest": ("front", [(.007, 1.488), (.045, 1.503), (.095, 1.512), (.140, 1.508), (.168, 1.486), (.192, 1.458), (.207, 1.432), (.199, 1.413), (.174, 1.386), (.150, 1.359),
                        (.122, 1.340), (.080, 1.333), (.040, 1.338), (.012, 1.358), (.006, 1.42)],
              [[(.03, 1.478), (.095, 1.480), (.160, 1.462)], [(.02, 1.432), (.095, 1.443), (.175, 1.436)], [(.025, 1.385), (.095, 1.400), (.175, 1.420)], [(.075, 1.352), (.122, 1.372), (.166, 1.403)]]),
    "front_delts": ("front", [(.156, 1.518), (.190, 1.527), (.228, 1.522), (.255, 1.497), (.276, 1.460), (.296, 1.418), (.308, 1.378), (.290, 1.388), (.262, 1.410), (.232, 1.432), (.205, 1.460), (.182, 1.490)],
                    [[(.195, 1.508), (.232, 1.470), (.285, 1.408)]]),
    "triceps": ("arm", [("p", .30, 145), ("p", .27, 178), ("p", .32, 204), ("p", .50, 209), ("p", .70, 206), ("p", .86, 194), ("p", .95, 178), ("p", .86, 158), ("p", .74, 126), ("p", .56, 104), ("p", .40, 112)],
                [[("p", .50, 170), ("p", .70, 172), ("p", .90, 177)], [("p", .42, 134), ("p", .58, 134), ("p", .76, 150)]]),
    # the belly (27 Dec 2026), by angle round the trunk: 180 = its middle line in front; the shorts begin at 1.103
    "abs": ("trunk", [("a", 178.5, 1.318), ("a", 168, 1.330), ("a", 154, 1.322), ("a", 147, 1.285), ("a", 145, 1.22), ("a", 147, 1.15), ("a", 151, 1.085), ("a", 178.5, 1.07)],
            [[("a", 176, 1.278), ("a", 162, 1.272), ("a", 150, 1.276)], [("a", 176, 1.226), ("a", 162, 1.220), ("a", 149, 1.223)], [("a", 176, 1.172), ("a", 162, 1.166), ("a", 150, 1.168)]]),
    "obliques": ("trunk", [("a", 141, 1.300), ("a", 128, 1.332), ("a", 113, 1.318), ("a", 103, 1.262), ("a", 97, 1.190), ("a", 97, 1.130), ("a", 108, 1.088), ("a", 130, 1.075), ("a", 144, 1.090), ("a", 141, 1.150), ("a", 139, 1.225)],
                 [[("a", 118, 1.300), ("a", 127, 1.262), ("a", 137, 1.232)], [("a", 107, 1.255), ("a", 121, 1.205), ("a", 137, 1.165)], [("a", 101, 1.190), ("a", 117, 1.145), ("a", 137, 1.105)]]),
    "abductors": ("trunk", [("a", 52, 1.066), ("a", 74, 1.084), ("a", 97, 1.066), ("a", 105, 1.012), ("a", 98, .958), ("a", 82, .940), ("a", 66, .972)],
                  [[("a", 66, 1.058), ("a", 78, 1.010), ("a", 86, .962)], [("a", 88, 1.060), ("a", 91, 1.010), ("a", 90, .962)]]),
    # FA_LEG: ("p", share of the way from the hip joint to the knee joint, degrees round the thigh)
    "quads": ("leg", [("p", .14, 5), ("p", .16, 45), ("p", .26, 78), ("p", .42, 92), ("p", .60, 92), ("p", .75, 80), ("p", .87, 58), ("p", .905, 30), ("p", .895, 5),
                      ("p", .915, -22), ("p", .935, -48), ("p", .87, -68), ("p", .76, -72), ("p", .62, -60), ("p", .46, -44), ("p", .30, -30), ("p", .19, -18)],
              [[("p", .22, 34), ("p", .50, 38), ("p", .72, 34), ("p", .87, 22)], [("p", .40, -18), ("p", .62, -26), ("p", .78, -26), ("p", .88, -14)], [("p", .36, 64), ("p", .56, 66), ("p", .78, 55)], [("p", .68, -50), ("p", .79, -54), ("p", .89, -48)]]),
    "adductors": ("leg", [("p", .06, -62), ("p", .20, -56), ("p", .36, -64), ("p", .50, -76), ("p", .62, -92), ("p", .68, -106), ("p", .58, -116), ("p", .40, -124), ("p", .20, -130), ("p", .06, -128)],
                  [[("p", .20, -82), ("p", .38, -88), ("p", .58, -101)], [("p", .20, -106), ("p", .36, -106), ("p", .52, -108)]]),
    # FA_HAM: the back of the thigh, from under the buttock to the two tendons beside the hollow of the knee; -180 = the middle of the back
    "hamstrings": ("leg", [("p", .10, -180), ("p", .10, -212), ("p", .17, -236), ("p", .32, -246), ("p", .50, -248), ("p", .68, -246), ("p", .82, -243), ("p", .93, -240), ("p", .935, -228), ("p", .85, -214), ("p", .76, -194), ("p", .735, -180),
                           ("p", .76, -168), ("p", .85, -152), ("p", .935, -140), ("p", .93, -128), ("p", .82, -126), ("p", .68, -128), ("p", .50, -134), ("p", .32, -138), ("p", .17, -146), ("p", .10, -156)],
                   [[("p", .13, -183), ("p", .40, -186), ("p", .71, -181)], [("p", .24, -220), ("p", .48, -222), ("p", .76, -224)], [("p", .26, -156), ("p", .50, -156), ("p", .78, -146)]]),
    # FA_FORE: ("p", share of the way from the elbow joint to the wrist joint, degrees round the forearm). One muscle mass that wraps the
    # thumb side, the palm side and the back; bare: the hollow of the elbow, the ridge of the ulna, the tendons before the wrist
    "forearms": ("fore", [("p", .15, 0), ("p", .08, 38), ("p", .06, 78), ("p", .12, 108), ("p", .28, 116), ("p", .44, 106), ("p", .57, 84), ("p", .64, 54), ("p", .60, 26), ("p", .60, 2),
                          ("p", .68, -26), ("p", .73, -54), ("p", .69, -86), ("p", .66, -120), ("p", .60, -152), ("p", .42, -176), ("p", .22, -182), ("p", .09, -164), ("p", .03, -124), ("p", .02, -84), ("p", .08, -36)],
                 [[("p", .19, -8), ("p", .38, -22), ("p", .57, -14)], [("p", .10, -100), ("p", .34, -102), ("p", .62, -98)], [("p", .14, 52), ("p", .34, 50), ("p", .58, 48)], [("p", .14, -145), ("p", .34, -144), ("p", .56, -136)]]),
    # FA_CALF: ("p", share of the way from the knee joint to the ankle joint, degrees round the lower leg). The two heads under the hollow of the knee (the inner one
    # reaches lower), below and beside them the flat muscle, down to the tendon of the heel; bare: the shin, the tendon, the ankle
    "calves": ("calf", [("p", .075, 180), ("p", .03, 158), ("p", .05, 132), ("p", .14, 110), ("p", .28, 99), ("p", .42, 101), ("p", .54, 111), ("p", .64, 132), ("p", .71, 160), ("p", .73, 180),
                        ("p", .71, 202), ("p", .64, 230), ("p", .55, 250), ("p", .42, 261), ("p", .28, 263), ("p", .14, 252), ("p", .05, 230), ("p", .03, 204)],
               [[("p", .10, 180), ("p", .28, 180), ("p", .47, 182)], [("p", .30, 106), ("p", .43, 124), ("p", .485, 150), ("p", .43, 178)], [("p", .34, 256), ("p", .49, 236), ("p", .545, 209), ("p", .47, 184)]]),
    "glutes": ("trunk", [("a", 5, 1.045), ("a", 14, 1.072), ("a", 32, 1.082), ("a", 52, 1.070), ("a", 72, 1.035), ("a", 86, .985), ("a", 88, .940), ("a", 76, .905), ("a", 56, .888), ("a", 34, .882), ("a", 14, .892), ("a", 5, .925), ("a", 4, .985)],
               [[("a", 14, 1.040), ("a", 40, .995), ("a", 72, .945)], [("a", 28, 1.060), ("a", 52, 1.025), ("a", 78, .975)], [("a", 12, .985), ("a", 34, .945), ("a", 58, .912)]]),
    "lower_back": ("trunk", [(.006, 1.125), (.030, 1.122), (.052, 1.130), (.060, 1.170), (.058, 1.220), (.050, 1.270), (.036, 1.315), (.020, 1.335), (.008, 1.315), (.006, 1.22)],
                   [[(.026, 1.145), (.032, 1.215), (.024, 1.300)], [(.045, 1.150), (.046, 1.210), (.038, 1.270)]]),
}
if os.environ.get("FA_FORE_TOP") in ("flat", "low"):   # no V of the forearm in the hollow of the elbow: seen near by, the end of the biceps and that V made a black zigzag (29 Dec 2026, preacher curls)
    _f = {("p", .15, 0): ("p", .175, 0), ("p", .08, 38): ("p", .165, 38), ("p", .06, 78): ("p", .13, 78), ("p", .08, -36): ("p", .155, -36), ("p", .02, -84): ("p", .06, -84)}
    if os.environ["FA_FORE_TOP"] == "low":   # still lower, for the curls whose biceps ends right above it
        _f = {("p", .15, 0): ("p", .25, 0), ("p", .08, 38): ("p", .24, 38), ("p", .06, 78): ("p", .19, 78), ("p", .12, 108): ("p", .17, 108), ("p", .08, -36): ("p", .24, -36), ("p", .02, -84): ("p", .16, -84), ("p", .03, -124): ("p", .08, -124)}
    SHAPES["forearms"] = ("fore", [_f.get(q, q) for q in SHAPES["forearms"][1]], SHAPES["forearms"][2])
if SIDE:   # ("p", share of the upper arm, degrees round it, 90 = outward and up); ("f", x, z) on the skin seen from the front; ("t", x, y) seen from above
    _E = [("p", -.02, 68), ("p", .10, 66), ("p", .24, 68), ("p", .38, 75)]   # the border both heads share
    SHAPES["side_delts"] = ("cap", [("t", .191, -.013)] + _E + [("p", .53, 88), ("p", .56, 97), ("p", .50, 108), ("p", .36, 128), ("p", .20, 142), ("p", .05, 146), ("t", .195, .040), ("t", .190, .008)],
                            [[("p", .04, 84), ("p", .22, 80), ("p", .42, 87)], [("p", .04, 110), ("p", .22, 108), ("p", .42, 102)]])
    SHAPES["front_delts"] = ("cap", [("f", .158, 1.518), ("t", .175, -.035), ("t", .191, -.013)] + _E + [("p", .52, 82), ("p", .48, 66), ("p", .36, 36), ("p", .23, 17), ("p", .11, 13), ("f", .203, 1.478), ("f", .180, 1.500)],
                             [[("f", .192, 1.505), ("p", .12, 34), ("p", .34, 50)]])
    if FULL:
        _E = [("p", -.04, 62), ("p", .10, 58), ("p", .24, 60), ("p", .38, 68)]
        SHAPES["side_delts"] = ("cap", [("t", .186, -.013)] + _E + [("p", .56, 86), ("p", .60, 97), ("p", .54, 112), ("p", .38, 134), ("p", .20, 150), ("p", .05, 152), ("t", .190, .045), ("t", .183, .012)],
                                [[("p", .04, 82), ("p", .22, 78), ("p", .44, 85)], [("p", .04, 112), ("p", .22, 110), ("p", .44, 104)]])
        SHAPES["front_delts"] = ("cap", [("f", .138, 1.522), ("t", .160, -.035), ("t", .186, -.013)] + _E + [("p", .55, 80), ("p", .51, 50), ("p", .42, 14), ("p", .30, -14), ("p", .16, -21), ("f", .180, 1.466), ("f", .150, 1.492)],
                                 [[("f", .178, 1.508), ("p", .12, 34), ("p", .40, 55)], [("f", .172, 1.490), ("p", .14, 8), ("p", .36, 32)]])
    SHAPES["traps"] = ("top", [("t", .058, -.012), ("t", .085, -.034), ("t", .120, -.038), ("t", .146, -.028), ("t", .162, -.004), ("t", .158, .030), ("t", .125, .052), ("t", .085, .062), ("t", .055, .050)],
                       [[("t", .075, .010), ("t", .115, .004), ("t", .158, .006)]])
if TRAPS:   # ("b", x, z) = on the skin seen from behind; ("t", x, y) = seen from above
    SHAPES["traps"] = ("trap", [("b", .005, 1.560), ("b", .005, 1.625), ("b", .010, 1.642), ("b", .030, 1.638), ("b", .044, 1.612), ("b", .056, 1.588), ("t", .088, -.004), ("t", .125, -.010), ("t", .165, -.008), ("t", .194, -.002), ("t", .200, .015),
                                ("t", .175, .040), ("b", .135, 1.500), ("b", .098, 1.478), ("b", .066, 1.440), ("b", .038, 1.395), ("b", .016, 1.350), ("b", .005, 1.335), ("b", .005, 1.400), ("b", .005, 1.480)],
                       [[("b", .022, 1.610), ("t", .080, .012), ("t", .180, .004)], [("b", .018, 1.555), ("b", .070, 1.540), ("t", .160, .036)], [("b", .016, 1.500), ("b", .055, 1.500), ("b", .105, 1.500)], [("b", .014, 1.440), ("b", .040, 1.450), ("b", .072, 1.470)]])
if os.environ.get("FA_RDELT", "0") == "1":   # recipe env FA_RDELT "1": the full rear shoulder, higher up on the round of the shoulder and lower to the armpit; for clips where it is the main muscle (26 Dec 2026, rear delt flies)
    SHAPES["rear_delts"] = ("shoulder", [(.100, 1.474), (.148, 1.504), (.195, 1.523), (.240, 1.510), (.282, 1.458), (.309, 1.395), (.288, 1.376), (.248, 1.390), (.200, 1.404), (.146, 1.436)],
                            [[(.150, 1.482), (.205, 1.492), (.262, 1.450)], [(.150, 1.458), (.205, 1.452), (.272, 1.412)]])
if TRI:   # long head on the inside reaches highest, outer head slopes along the shoulder's border; both narrow to the flat tendon above the elbow
    SHAPES["triceps"] = ("arm", [("p", .15, 191), ("p", .15, 178), ("p", .175, 162), ("p", .215, 145), ("p", .28, 128), ("p", .38, 112), ("p", .50, 104), ("p", .60, 104), ("p", .71, 114), ("p", .81, 136), ("p", .89, 159), ("p", .97, 170),
                                 ("p", .985, 178), ("p", .97, 186), ("p", .89, 193), ("p", .79, 202), ("p", .64, 208), ("p", .46, 209), ("p", .30, 207), ("p", .20, 202)],
                         [[("p", .27, 170), ("p", .48, 170), ("p", .68, 174)], [("p", .43, 136), ("p", .59, 132), ("p", .76, 149)], [("p", .33, 194), ("p", .54, 196), ("p", .75, 190)]])
if LEG and os.environ.get("FA_INNER", "0") == "1":   # recipe env FA_INNER "1" (with FA_LEG): the inner thigh as it is seen from the front: in the upper half everything inside the tailor's muscle, up to the quads (which lie on top); for clips where it is a main muscle (26 Dec 2026, sumo squat)
    SHAPES["adductors"] = ("leg", [("p", .06, -10), ("p", .20, 6), ("p", .30, -2), ("p", .46, -18), ("p", .58, -38), ("p", .68, -62), ("p", .74, -86), ("p", .72, -106), ("p", .58, -116), ("p", .40, -124), ("p", .20, -130), ("p", .06, -128)],
                           [[("p", .20, -34), ("p", .38, -50), ("p", .60, -78)], [("p", .20, -66), ("p", .38, -78), ("p", .60, -96)], [("p", .20, -100), ("p", .36, -104), ("p", .52, -108)]])
    q_ = SHAPES["quads"]; SHAPES["quads"] = ("leg", q_[1][:13] + [("p", .62, -50), ("p", .46, -27), ("p", .30, -12), ("p", .19, -4)], [q_[2][0], [("p", .44, -8), ("p", .62, -22), ("p", .78, -26), ("p", .88, -14)], *q_[2][2:]])
if LEG:   # with FA_LEG the trunk chart is painted on the shorts too (for the buttocks): the belly ends at the waistband (28 Dec 2026, side plank, side bend)
    for n_ in ("abs", "obliques"):
        c_, o_, l_ = SHAPES[n_]; SHAPES[n_] = (c_, [(*p_[:-1], max(p_[-1], 1.106)) for p_ in o_], [[(*p_[:-1], max(p_[-1], 1.108)) for p_ in f_] for f_ in l_])
SHAPES.update(json.loads(os.environ.get("FA_SHAPES", "{}")))   # try-out shapes of one run
ORDER = ("obliques", "abs", "abductors", "mid_back", "lats", "lower_traps", "biceps", "rear_delts", "chest", "triceps", "front_delts", "lower_back", "glutes", "adductors", "hamstrings", "quads", "forearms", "calves", "traps", "side_delts")   # later ones lie on top
MUSCLE_OF = {"abs": "abs", "obliques": "obliques", "abductors": "abductors", "upper_back": "mid_back", "lats": "lats", "lower_traps": "lower_traps", "rear_delts": "rear_delts", "biceps": "biceps",
             "chest": "chest", "front_delts": "front_delts", "triceps": "triceps", **({k: k for k in ("quads", "adductors", "glutes", "lower_back")} if LEG else {}), **({"hamstrings": "hamstrings"} if HAM else {}), **({"forearms": "forearms"} if FORE else {}), **({"calves": "calves"} if CALF else {}), **({"side_delts": "side_delts", "traps": "traps"} if SIDE else {}), **({"traps": "traps"} if TRAPS else {})}


def size(chart):
    B = {"trunk": TR, "leg": LG, "fore": FR, "calf": CF}.get(chart, AR)
    return len(np.arange(B[2], B[3], MM)), len(np.arange(B[0], B[1], MM))


def trunk_xy(P):
    return np.column_stack([RT * np.arctan2(np.abs(P[:, 0]), P[:, 1] - YC), P[:, 2]])


def arm_frame(S, E):
    ax = E - S; L = np.linalg.norm(ax); ax = ax / L
    f = np.array([0., -1., 0.]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f)
    o = np.array([.6, 0., .8]); o = o - ax * o.dot(ax) - f * o.dot(f); o /= np.linalg.norm(o)
    return ax, L, f, o


def arm_xy(P, S, E):
    ax, L, f, o = arm_frame(S, E); d = np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]]) - S; al = d @ ax
    a = np.degrees(np.arctan2(d @ o, d @ f)); a = np.where(a < -145, a + 360, a)          # the seam runs along the armpit side
    return np.column_stack([al, np.radians(a) * RA]), np.linalg.norm(d - np.outer(al, ax), axis=1)


def cap_xy(P, S, E):
    """the round of the shoulder: seen from a point inside the upper arm, the way out from the middle (outward and up) is the angle"""
    ax, L, f, o = arm_frame(S, E); d = np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]]) - S - .15 * L * ax
    d = d / np.linalg.norm(d, axis=1, keepdims=True); p, q = d @ f, -(d @ ax); k = np.arccos(np.clip(d @ o, -1, 1)) * RC / np.maximum(np.hypot(p, q), 1e-9)
    return np.column_stack([p * k + CAP[0], q * k + CAP[1]])


def top_xy(P):
    """the slope between neck and shoulder, seen from above and outside"""
    return np.column_stack([np.abs(P[:, 0]) * .86 - (P[:, 2] - 1.55) * .5 + TOP[0], P[:, 1] + TOP[1]])


def trap_xy(P):
    """seen from behind and TV above"""
    return np.column_stack([np.abs(P[:, 0]) + TP[0], P[:, 2] * np.cos(TV) - P[:, 1] * np.sin(TV) + TP[1]])


def leg_xy(P, H, K):
    """thigh chart; its middle line starts 3 cm inside the hip joint, because the joint lies far out in the thigh"""
    H = H + np.array([-.03, 0, 0]); ax = K - H; L = np.linalg.norm(ax); ax = ax / L
    f = np.array([0., -1., 0.]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); o = np.array([1., 0., 0.]); o = o - ax * o.dot(ax) - f * o.dot(f); o /= np.linalg.norm(o)
    d = np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]]) - H
    a = np.arctan2(d @ o, d @ f)
    if HAM: a = np.where(a > np.radians(97), a - 2 * np.pi, a)
    return np.column_stack([d @ ax, a * RL]), L


def fore_xy(P, E, W):
    """forearm chart: along elbow - wrist, angle from the palm side; far = distance from that line"""
    ax = W - E; L = np.linalg.norm(ax); ax = ax / L; f = np.array([-.845, -.288, -.450]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); o = np.cross(ax, f)
    d = np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]]) - E; al = d @ ax; a = np.degrees(np.arctan2(d @ o, d @ f)); a = np.where(a > 150, a - 360, a)
    return np.column_stack([al, np.radians(a) * RF]), L, np.linalg.norm(d - np.outer(al, ax), axis=1)


def calf_xy(P, K, A):
    """lower leg chart: along knee - ankle, angle from the shin over the outside to the back"""
    ax = A - K; L = np.linalg.norm(ax); ax = ax / L; f = np.array([0., -1., 0.]); f = f - ax * f.dot(ax); f /= np.linalg.norm(f); o = np.array([1., 0., 0.]); o = o - ax * o.dot(ax) - f * o.dot(f); o /= np.linalg.norm(o)
    d = np.column_stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]]) - K; a = np.arctan2(d @ o, d @ f)
    return np.column_stack([d @ ax, np.where(a < 0, a + 2 * np.pi, a) * RK]), L


def _curve(pts, closed, n=14):
    p = np.array(pts, float); N = len(p); out = []
    for i in range(N if closed else N - 1):
        g = (lambda k: p[k % N]) if closed else (lambda k: p[min(max(k, 0), N - 1)])
        a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for u in np.arange(n) / n:
            out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out if closed else out + [p[-1]])


def _dist(X, Y, c, closed):
    """distance to the curve; signed (inside = +) when it is closed"""
    d = np.full(X.shape, 9.); inside = np.zeros(X.shape, bool); q = np.roll(c, -1, 0) if closed else c[1:]
    for (ax, ay), (bx, by) in zip(c, q):
        ex, ey = bx - ax, by - ay; t = np.clip(((X - ax) * ex + (Y - ay) * ey) / max(1e-12, ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, np.hypot(X - ax - t * ex, Y - ay - t * ey))
        if closed and ay != by:
            inside ^= ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / (by - ay) + ax)
    return np.where(inside, d, -d) if closed else d


def resolve(pts, chart, P, N, S, E):
    """control points -> chart coordinates"""
    out = []; back = np.where((N[:, 1] > 0) & (P[:, 0] > -.004))[0]
    for q in pts:
        if chart == "trap":   # find the place on the skin (without MakeHuman's helper points), then its place on the chart
            V, M = P[:13380], N[:13380]; own = V[:, 0] > -.004
            d = np.hypot(V[:, 0] - q[1], V[:, 2] - q[2]) + 9. * (~own | (M[:, 1] < .05)) if q[0] == "b" else np.hypot(V[:, 0] - q[1], V[:, 1] - q[2]) + 9. * (~own | (M[:, 2] < .15) | (V[:, 2] < 1.48) | (V[:, 2] > 1.63))
            i = np.argsort(d)[:4]; w = 1 / (d[i] + 1e-4); c = trap_xy(V[i]); p = (c * w[:, None]).sum(0) / w.sum(); out.append((q[1] + TP[0], p[1])); continue
        if chart in ("cap", "top"):   # find the place on the skin (MakeHuman's helper points come after it), then its place on the chart
            P, N = P[:13380], N[:13380]
            ax, L, f, o = arm_frame(S, E); own = P[:, 0] > 0
            if q[0] == "p":
                a, r = arm_xy(P, S, E); g = np.radians(q[2]); d = np.hypot(a[:, 0] - q[1] * L, a[:, 1] - g * RA) + 9. * (~own | (r > .11))
            elif q[0] == "f": d = np.hypot(P[:, 0] - q[1], P[:, 2] - q[2]) + 9. * (~own | (N[:, 1] > -.05))
            else: d = np.hypot(P[:, 0] - q[1], P[:, 1] - q[2]) + 9. * (~own | (N[:, 2] < .15) | (P[:, 2] < 1.48) | (P[:, 2] > 1.63))
            i = np.argsort(d)[:4]; w = 1 / (d[i] + 1e-4); c = cap_xy(P[i], S, E) if chart == "cap" else top_xy(P[i]); out.append(tuple((c * w[:, None]).sum(0) / w.sum())); continue
        if q[0] == "a": out.append((np.radians(q[1]) * RT, q[2])); continue
        if chart == "leg": out.append((q[1] * leg_xy(P[:1], S, E)[1], np.radians(q[2]) * RL)); continue   # S, E = hip and knee here
        if chart == "fore": out.append((q[1] * np.linalg.norm(E - S), np.radians(q[2]) * RF)); continue   # S, E = elbow and wrist here
        if chart == "calf": out.append((q[1] * np.linalg.norm(E - S), np.radians(q[2]) * RK)); continue   # S, E = knee and ankle here
        if q[0] == "p": out.append((q[1] * np.linalg.norm(E - S), np.radians(q[2]) * RA)); continue
        if chart == "front": out.append((q[0] + FH[0], q[1] + FH[1])); continue
        d = np.hypot(P[back, 0] - q[0], P[back, 2] - q[1]); i = back[np.argsort(d)[:4]]; w = 1 / (np.sort(d)[:4] + 1e-4); y = (P[i, 1] * w).sum() / w.sum()
        p = np.array([[max(q[0], 0), y, q[1]]]); c = trunk_xy(p)[0] if chart == "trunk" else arm_xy(p, S, E)[0][0]
        if chart == 'shoulder': c = (q[0] + SH[0], q[1] + SH[1])
        if q[0] < 0: c = np.array([q[0], q[1]])
        out.append(tuple(c))
    return out


def pictures(primary, secondary, P, N, S, E, border=float(os.environ.get("FA_BORDER", .0018)), fibre=float(os.environ.get("FA_FIBRE", .0008))):
    """(trunk picture, arm picture), float (h, w, 3), first row = lowest y"""
    return _draw((("trunk", TR), ("arm", AR)), primary, secondary, P, N, S, E, border, fibre)


def leg_picture(primary, secondary, P, N, H, K, border=float(os.environ.get("FA_BORDER", .0018)), fibre=float(os.environ.get("FA_FIBRE", .0008))):
    """the thigh's picture (FA_LEG); H, K = hip and knee joint"""
    return _draw((("leg", LG),), primary, secondary, P, N, H, K, border, fibre)[0]


def fore_picture(primary, secondary, P, N, E, W, border=float(os.environ.get("FA_BORDER", .0018)), fibre=float(os.environ.get("FA_FIBRE", .0008))):
    """the forearm's picture (FA_FORE); E, W = elbow and wrist joint"""
    return _draw((("fore", FR),), primary, secondary, P, N, E, W, border, fibre)[0]


def calf_picture(primary, secondary, P, N, K, A, border=float(os.environ.get("FA_BORDER", .0018)), fibre=float(os.environ.get("FA_FIBRE", .0008))):
    """the lower leg's picture (FA_CALF); K, A = knee and ankle joint"""
    return _draw((("calf", CF),), primary, secondary, P, N, K, A, border, fibre)[0]


def _draw(charts, primary, secondary, P, N, S, E, border, fibre):
    lit = {MUSCLE_OF[k]: c for c, ks in ((0, primary), (1, secondary)) for k in ks if k in MUSCLE_OF}; res = []; LIT.clear(); LIT.update(lit)
    for chart, B in charts:
        X, Y = np.meshgrid(np.arange(B[0], B[1], MM) + MM / 2, np.arange(B[2], B[3], MM) + MM / 2); im = np.zeros(X.shape + (3,))
        for nm in ORDER:
            if nm not in lit or (SHAPES[nm][0] if SHAPES[nm][0] in ('trunk', 'leg', 'fore', 'calf') else 'arm') != chart: continue
            c = _curve(resolve(SHAPES[nm][1], SHAPES[nm][0], P, N, S, E), True)
            k = np.s_[max(0, int((c[:, 1].min() - B[2]) / MM) - 9):int((c[:, 1].max() - B[2]) / MM) + 9, max(0, int((c[:, 0].min() - B[0]) / MM) - 9):int((c[:, 0].max() - B[0]) / MM) + 9]
            x, y = X[k], Y[k]; sd = _dist(x, y, c, True); a = np.clip(sd / MM + .5, 0, 1)
            col = np.zeros(3); col[lit[nm]] = 1; im[k] = im[k] * (1 - a[..., None]) + col * a[..., None]
            bw = border * np.clip(1.35 - 5 * np.hypot(x - CAP[0], y - CAP[1]), .5, 1) if FULL and SHAPES[nm][0] == 'cap' else border   # far from the cap's middle the chart is smaller than the skin
            ln = np.clip((bw - np.abs(sd)) / MM + .5, 0, 1)
            for f in SHAPES[nm][2]:
                fc = _curve(resolve(f, SHAPES[nm][0], P, N, S, E), False); g = _dist(x, y, fc, False); al = np.linspace(0, 1, len(fc))
                near = np.argmin(np.stack([np.hypot(x - q[0], y - q[1]) for q in fc]), 0); w = fibre * np.sqrt(np.clip(4 * al * (1 - al), 0, 1))[near]   # pointed ends
                ln = np.maximum(ln, .5 * np.clip((w - g) / MM + .5, 0, 1) * (sd > 0) * (w > MM * .3))
            im[k][..., 2] = np.maximum(im[k][..., 2], ln)
        res.append(im)
    return res


def _seat(P, N, f):
    """a face of the buttocks under the trunk chart's usual end: it looks away from the body's middle line (not the insides of the legs)"""
    c = P[f].mean(0); d = np.array([c[0], c[1] - YC]); n = N[f].mean(0)
    return c[2] > TR[2] + .02 and n[:2] @ d > .25 * np.linalg.norm(d)


def leg_loops(P, faces, leg_w, H, K):
    """per face corner: thigh chart uv, 0..1; leg_w = share of the leg bones per point (upper leg faces between hip and knee count)"""
    q, L = leg_xy(P, H, K); full = np.radians(360) * RL / (LG[3] - LG[2]); out = []
    uv = np.column_stack([(q[:, 0] - LG[0]) / (LG[1] - LG[0]), (q[:, 1] - LG[2]) / (LG[3] - LG[2])])
    for f in faces:
        f = list(f)
        if leg_w[f].mean() < .3 or q[f][:, 0].min() < LG[0] or q[f][:, 0].max() > LG[1]:
            out += [BLANK] * len(f); continue
        v = uv[f].copy(); v[:, 1] -= full * ((v[:, 1] - v[:, 1].min()) > full / 2); out += [tuple(x) for x in np.clip(v, 0, 1)]
    return np.array(out)


def fore_loops(P, faces, arm_w, E, W):
    """per face corner: forearm chart uv, 0..1; arm_w = share of the arm bones per point (the upper arm behind the elbow is cut off by its place)"""
    q, _, far = fore_xy(P, E, W); full = np.radians(360) * RF / (FR[3] - FR[2]); out = []
    uv = np.column_stack([(q[:, 0] - FR[0]) / (FR[1] - FR[0]), (q[:, 1] - FR[2]) / (FR[3] - FR[2])])
    for f in faces:
        f = list(f)
        if arm_w[f].mean() < .5 or q[f][:, 0].min() < FR[0] or q[f][:, 0].max() > FR[1] or far[f].max() > .075:
            out += [BLANK] * len(f); continue
        v = uv[f].copy(); v[:, 1] -= full * ((v[:, 1] - v[:, 1].min()) > full / 2); out += [tuple(x) for x in np.clip(v, 0, 1)]
    return np.array(out)


def calf_loops(P, faces, leg_w, K, A):
    """per face corner: lower leg chart uv, 0..1; leg_w = share of the leg bones per point (thigh and foot are cut off by their place)"""
    q, L = calf_xy(P, K, A); out = []; uv = np.column_stack([(q[:, 0] - CF[0]) / (CF[1] - CF[0]), q[:, 1] / CF[3]])
    for f in faces:
        f = list(f)
        if leg_w[f].mean() < .5 or q[f][:, 0].min() < CF[0] or q[f][:, 0].max() > CF[1]:
            out += [BLANK] * len(f); continue
        v = uv[f].copy(); v[:, 1] -= (v[:, 1] - v[:, 1].min()) > .5; out += [tuple(x) for x in np.clip(v, 0, 1)]
    return np.array(out)


LIT = {MUSCLE_OF[k] for k in os.environ.get("FA_LIT", "").split(",") if k in MUSCLE_OF}   # the worked shapes: from the recipe (FA_LIT), or from the last call of pictures()


def loops(P, N, faces, arm_w, S, E):
    """per face corner: (trunk uv, arm uv), 0..1, for faces = list of index lists; arm_w = share of arm bones per point"""
    t = trunk_xy(P); a, r = arm_xy(P, S, E); ut = []; ua = []
    n = lambda q, B: ((q[:, 0] - B[0]) / (B[1] - B[0]), (q[:, 1] - B[2]) / (B[3] - B[2]))
    tu, au = np.clip(np.column_stack(n(t, TR)), 0, 1), np.column_stack(n(a, AR)); full = np.radians(360) * RA / (AR[3] - AR[2])
    if SIDE:   # these two charts own the faces under and just round their shapes
        depth = lambda k, q: _dist(q[:, 0], q[:, 1], _curve(resolve(SHAPES[k][1], SHAPES[k][0], P, N, S, E), True), True)   # inside = +
        cxy, txy = cap_xy(P, S, E), top_xy(P); near = np.linalg.norm(np.column_stack([np.abs(P[:, 0]), P[:, 1:]]) - S, axis=1) < .22
        oncap = np.where(near, np.maximum(depth("side_delts", cxy), depth("front_delts", cxy)), -9.); ontop = np.where((not TRAPS) & (P[:, 2] > 1.47) & (N[:, 2] > -.2) & (np.abs(P[:, 0]) < .21), depth("traps", txy), -9.)
        q = np.column_stack([np.abs(P[:, 0]), P[:, 2]]); c = _curve([v for v in SHAPES["chest"][1]], True); chest = np.where(N[:, 1] < -.05, _dist(q[:, 0], q[:, 1], c, True), -9.)
        if FULL: chest = np.full(len(P), -9.); oncap = np.where(np.abs(P[:, 0]) > .10, oncap, -9.)   # not the neck, which lies behind the shoulder on this chart
        cuv, tuv = np.column_stack(n(cxy, AR)), np.column_stack(n(txy, AR))
        onarm = np.max([_dist(a[:, 0], a[:, 1] + k * 2 * np.pi * RA, _curve(resolve(SHAPES[m][1], "arm", P, N, S, E), True), True) for m in ("biceps", "triceps") if m in LIT for k in (-1, 0, 1)] + [np.full(len(P), -9.)], 0)   # worked biceps and triceps: the cap must not take a strip off them (27 Dec 2026)
    if TRAPS:   # the faces under this shape and just round it
        kxy = trap_xy(P); kuv = np.column_stack(n(kxy, AR)); look = N[:, 1] * np.cos(TV) + N[:, 2] * np.sin(TV)
        onback = np.where((P[:, 2] > 1.31) & (P[:, 2] < 1.70) & (look > -.05) & (P[:, 1] > -.055) & (np.abs(P[:, 0]) < .24), _dist(kxy[:, 0], kxy[:, 1], _curve(resolve(SHAPES["traps"][1], "trap", P, N, S, E), True), True), -9.)
    for f in faces:
        f = list(f); w = arm_w[f].mean()
        ut += [tuple(tu[i]) for i in f] if w < .5 and (P[f][:, 2].mean() > .95 or LEG and _seat(P, N, f)) else [BLANK] * len(f)
        c = P[f].mean(0)
        if TRAPS and onback[f].max() > -.008 and onback[f].min() > -1:
            ua += [tuple(q) for q in np.clip(kuv[f], 0, 1)]; continue
        mine = SIDE and w > .5 and r[f].max() < .15 and a[f][:, 0].max() < AR[1] - .005 and onarm[f].max() > max(-.004, oncap[f].max(), ontop[f].max())
        if SIDE and not mine and max(oncap[f].max(), ontop[f].max()) > max(-.008, chest[f].max()):   # the nearer shape has the face
            ua += [tuple(q) for q in (cuv if oncap[f].max() >= ontop[f].max() else tuv)[f]]; continue
        if FRONT and not mine:   # the chest has no arm share to cut it off at the armpit, so its faces go by where they look
            if N[f][:, 1].mean() < -.05 and 1.30 < c[2] < 1.56 and abs(c[0]) < (.325 if c[2] > 1.365 else .20):
                ua += [tuple(q) for q in np.column_stack(n(np.column_stack([np.abs(P[f][:, 0]) + FH[0], P[f][:, 2] + FH[1]]), AR))]; continue
        elif REAR and not mine and N[f][:, 1].mean() > -.15 and .085 < abs(c[0]) < .32 and 1.36 < c[2] < 1.55:
            ua += [tuple(q) for q in np.column_stack(n(np.column_stack([np.abs(P[f][:, 0]) + SH[0], P[f][:, 2] + SH[1]]), AR))]; continue
        if w > .5 and r[f].max() < .15 and a[f][:, 0].max() < AR[1] - .005:
            v = au[f].copy(); v[:, 1] -= full * ((v[:, 1] - v[:, 1].min()) > full / 2); v = np.clip(v, 0, 1); ua += [tuple(q) for q in v]
        else:
            ua += [BLANK] * len(f)
    return np.array(ut), np.array(ua)
