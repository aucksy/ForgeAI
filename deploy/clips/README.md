# clips.mettleup.fit: the exercise clips (files only, no program)

- `list-1.json` says which clips are live. Films are not in git: they are on the GitHub release `exercise-films`.
- `reviewed.json` says which films a reader who did not draw them has passed: key, number, sha256, verdict. No row with
  "OK" for exactly this file = the tool refuses it. Rows are only added, one for each key and number.
- New clip (laptop): its row in `reviewed.json`, then `python scripts/clips_site.py add <file.mp4> <key> <n>`, then `upload`,
  then `app`; commit and push. A whole folder at once: `fill <folder>` in the place of `add`.
- Which step for a corrected film:
  - the film is nicer now: `add`. Phones play the old one until the new one is there.
  - the old film was WRONG and the new one is good: `add ... --stop-old` (or `stop-old <key>` later). The old one never plays again.
  - the film is WRONG and there is no new one: take its row out of the list ("Way back for one clip").
- A film is at most 1.5 MB. The release has room for 73 corrected films (2 files each); then `upload` stops at 950 files,
  because GitHub takes at most 1,000, and a second release is needed.
- A changed clip always gets a higher number. Never replace or delete a file of the release: older phones ask for it.
- Build (GitHub Actions, by hand): the workflow `clips-site`, on main. It keeps the folder as the artifact `clips-site`.
- Publish (the Websites chat): empty `deploy/clips/public`, unpack the artifact of the newest main there, then run
  `npx wrangler deploy` in `deploy/clips`. It stops when the folder is not exactly the site of your commit.
- Look after it: open https://clips.mettleup.fit/list-1.json and one film.
- Way back for one clip: take its row out of `list-1.json`, `rev` + 1, `app`, push, build, publish. Phones follow in 24 hours.
- Way back for the site (leave out each clip that was taken away because it was wrong; the tool refuses it): put the older list back in git with `rev` + 1 (higher than ever), `app`, push, build, publish. A clip whose number
  went up since then keeps the higher number: `add` its old film once more with a new number.
