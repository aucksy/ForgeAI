# Proof (R-1348 the site, R-1295 the app)

## Section 1, the site
| Task | Proof | When |
|---|---|---|
| 1.1 | `test_clips_site.py`: 69 tests, 68 green, 1 skipped (the app copy comes with the app part). 19 wrong changes of the tool tried; each is caught now (16 by a fresh reviewer, who found 6 that no test caught; 9 tried again after the repair) | 1 Jan 2027 |
| 1.2 | `deploy/clips/list-1.json`: 402 rows, rev 1000, films 103,118,186 bytes, still pictures 8,105,468 bytes; 12 still pictures read by eye | 1 Jan 2027 |
| 1.3 | Release `exercise-films`: 804 files. All loaded back: 402 films have the sha256 of `reviewed.json`, 402 still pictures the one of the list. "Latest" is still v0.89.0 | 1 Jan 2027, about 13:55 |
| Review | Fresh reviewer of commit fff0d9036: 9 finds (2 serious: the cloud build missed a folder; a wrong film could come back with an older list). All repaired | 1 Jan 2027 |
| 1.5 | `land/clips-site-r1348` on main as d2fdc59f4 (the first run 53115308399 was red for a true reason: the data list did not name the site). Site build 53121173668: 804 files, 111.2 MB, `verify` green | 1 Jan 2027, 15:16 |
| 1.6 | Live 15:31 (Websites, tag `deploy-clips-20270101T100027Z`). Read from outside by two chats: list 200, rev 1000, 402 rows, `max-age=3600`, the same as git; 804 of 804 files answer 200 with the right size; 8 films and 8 still pictures have the right sha256, `video/mp4`, `immutable`; a wrong `.mp4` address 404. The panel's call count was NOT read | 1 Jan 2027, 15:32 and 15:36 |

## Speed of the live site (his laptop, one open connection, one file after the other, as the app loads)
| | First time in the region | After that |
|---|---|---|
| A still picture | 0.5 to 0.8 s | 0.2 to 0.45 s |
| A film (136 to 299 KB) | 1.2 to 2.0 s | 0.2 to 0.8 s |
| Turkish get-up (1.3 MB) | 2.9 s | 0.7 s |
| 8 still pictures and 8 films | 18 s | 6 s |

The answers come from Singapore (`SIN`), also for an address with a new `?t=`: the second answer is a `HIT`. Phones and mobile lines: task 4.1.
