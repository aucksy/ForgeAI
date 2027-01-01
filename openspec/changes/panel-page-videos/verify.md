# Verify: help video button in the gym panel (F685)

A fresh helper proved each scenario on 1 January 2027, on the build 45b51ca98 and the pictures of cloud run 53160533904. Line numbers are those of that build. The helper's finds and their answers stand in review.md.
"Round 4" = quick cloud check 53165901600 on 9ab7e3c45, green: 13 browser tests of this change, all unit tests of the panel, its server and HQ. It proves the repairs and the two new scenarios. The pictures at 1280 px and those of the AI Assistant were read from round 3 (the screen code is the same). All links in the browser tests are made up.

31 scenarios: 31 PASS, 0 FAIL. The live reads after the deploy (task 3.7) are still open.

"Whole round" = CI 53170753976 on 0716105f1, 1 January 2027, green: 1,388 browser tests passed and 1 was skipped; also the unit tests of the panel, the servers, the database and the member app. The phone rounds of the same commit are green too: Android 53170855544, owner phone 53170858195, iPhone 53170860594, 53170872590 and 53170874949.

Short names: UAT = apps/dashboard/e2e/page-videos-uat.spec.mjs; UNIT = apps/dashboard/test/crm/pageVideos.test.ts; PV = deploy/panel/panelVideos.test.mjs; HOSTS = deploy/panel/hosts.test.mjs. Pictures are in uat2/.

## One address gives the videos
| Scenario | Result | Proof |
| --- | --- | --- |
| Videos are ready | PASS | PV:45 checks every field and "noindex"; HOSTS:307 asks with no sign-in |
| Entry with no link or a wrong link | PASS | PV:38 (left out, others stay); PV:14 goes red on a wrong link |
| Another way to ask | PASS | PV:57 and HOSTS:307 expect 405 |

## The button beside the title
| Scenario | Result | Proof |
| --- | --- | --- |
| Owner, page with videos | PASS | UAT:96-105; computer-list.png, narrow-members.png |
| Page with no video | PASS | UAT:150; kit.tsx:202-210 draws the title alone |
| Another address of the same page | PASS | UNIT pageKey table (line 15 on); UAT:155-158 |
| Front desk | PASS | UAT:226-235; UNIT:60 |
| The AI Assistant page | PASS | round 4: the button on the line of the title at 360 and 1280 px; assistant-360.png, assistant-1280.png read. The side panel: code only (`!panel`) |
| A page this person cannot open | PASS | UNIT:60; round 4: the desk on /expenses, with a video for Expenses in the list: no button |
| Nothing moves | PASS | round 4: Today and Members at 320, 360, 1000, 1180 and 1280 px; one member with a long name at 1000, 1180 and 1280 px |
| Narrow phone | PASS | UAT:185; narrow-today.png shows title, button and date on one line (the test does not check the date) |
| Demo gym | PASS | UAT:248 (not asked, nothing refused); CrmApp passes enabled={!demo} |

## The list
| Scenario | Result | Proof |
| --- | --- | --- |
| Open and watch | PASS | UAT:105-119; phone-list.png |
| One video | PASS | UAT:144; round 4: the words "Help video", "Help video for this page" and the line for one video, English and Hinglish |
| See all | PASS | round 4: a tap at 360 and at 1280 px opens the card, 7 videos open, its title and the first video on the screen; see-all-360.png, see-all-1280.png read |
| Close | PASS | UAT:122-130 |
| Another page | PASS | UAT:146-153; PageVideos.tsx:21-23 |
| Hinglish | PASS | UAT:314-317; hinglish.png. The offline line in Hinglish is proven by code only (hinglish.ts) |

## Bad network
| Scenario | Result | Proof |
| --- | --- | --- |
| Slow answer | PASS | UAT:176 (answer held, page works, no button); UAT:262-267 (errors, then asks again). The 20 second give-up is code only |
| No internet at the start | PASS | UAT:276-282 |
| Internet lost later | PASS | UAT:287; offline.png |
| YouTube is blocked | PASS | UAT:107; PageVideos.tsx:78; phone-list.png |
| New video while the panel stays open | PASS | UAT:296-305 |

## Help and feedback
| Scenario | Result | Proof |
| --- | --- | --- |
| All videos | PASS | UAT:335-339 (with 7, not 12); all-open.png |
| Three or fewer | PASS | UAT:347-348 |
| None | PASS | UAT:353 |

## The neighbours
| Scenario | Result | Proof |
| --- | --- | --- |
| A page title with its buttons | PASS | Code: with no video and no dot, kit.tsx draws the same title as before. The old browser tests are green in the whole round |
| The dot of a new feature | PASS | UAT:384-387; dot.png. newdots-uat: 6 tests green in the whole round |
| The two member videos | PASS | HOSTS test "/api/videos" ok 339 in the run; helpVideos.js is not changed. help-videos-uat: 9 tests green in the whole round |
| A quiet panel | PASS | UAT:300; no repeating timer in pageVideos.ts; requestBudget.test.ts passed in this run (6 tests) |
| Asking for help | PASS | feedback.spec (written, sent, thanked; offline keeps the message) is green in the whole round. The change in Feedback.tsx only adds the new card |

## Live reads (task 3.7)
Open. After his yes and the deploy.
