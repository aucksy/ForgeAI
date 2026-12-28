# clips.mettleup.fit: the exercise clips (files only, no program)

- `list-1.json` says which clips are live. Films are not in git: they are on the GitHub release `exercise-films`.
- New clip (laptop): `python scripts/clips_site.py add <file.mp4> <key> <n>` (the film of the woman: `--woman` at the end), then `upload`, then `app`; commit and push.
- A changed clip always gets a higher number. Never replace or delete a file of the release: older phones ask for it.
- Build (GitHub Actions, by hand): the workflow `clips-site`, on main. It keeps the folder as the artifact `clips-site`.
- Publish (the Websites chat): empty `deploy/clips/public`, unpack the artifact of the newest main there, then run
  `npx wrangler deploy` in `deploy/clips`. It stops when the folder is not exactly the site of your commit.
- Look after it: open https://clips.mettleup.fit/list-1.json and one film.
- Way back for one clip: take its row out of `list-1.json`, `rev` + 1, `app`, push, build, publish. Phones follow in 24 hours.
- Way back for the site: put the older list back in git with `rev` + 1 (higher than ever), `app`, push, build, publish. A clip whose number
  went up since then keeps the higher number: `add` its old film once more with a new number.
