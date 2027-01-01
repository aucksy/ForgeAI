# Proof (R-1348 the site, R-1295 the app)

## Section 1, the site
| Task | Proof | When |
|---|---|---|
| 1.1 | `test_clips_site.py`: 69 tests, 68 green, 1 skipped (the app copy comes with the app part). 19 wrong changes of the tool tried; each is caught now (16 by a fresh reviewer, who found 6 that no test caught; 9 tried again after the repair) | 1 Jan 2027 |
| 1.2 | `deploy/clips/list-1.json`: 402 rows, rev 1000, films 103,118,186 bytes, still pictures 8,105,468 bytes; 12 still pictures read by eye | 1 Jan 2027 |
| 1.3 | Release `exercise-films`: 804 files. All loaded back: 402 films have the sha256 of `reviewed.json`, 402 still pictures the one of the list. "Latest" is still v0.89.0 | 1 Jan 2027, about 13:55 |
| Review | Fresh reviewer of commit fff0d9036: 9 finds (2 serious: the cloud build missed a folder; a wrong film could come back with an older list). All repaired | 1 Jan 2027 |
