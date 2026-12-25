# clips.mettleup.fit: the exercise clips (files only, no program)

- `list-1.json` says which clips are live. Films are not in git: they are on the GitHub release `exercise-films`.
- New clip (laptop): `python scripts/clips_site.py add <file.mp4> <key> <n>`, then `upload`, then `app`; commit and push.
- A changed clip always gets a higher number. Never replace or delete a file of the release: older phones ask for it.
- Build (GitHub Actions, by hand): the workflow `clips-site`, on main. It keeps the folder as the artifact `clips-site`.
- Publish (the Websites chat): empty `deploy/clips/public`, unpack the artifact of the newest main there, then run
  `npx wrangler deploy` in `deploy/clips`.
- Look after it: open https://clips.mettleup.fit/list-1.json and one film.
- Way back for one clip: take its row out of `list-1.json`, `rev` + 1, `app`, push, build, publish. Phones follow in 24 hours.
- Way back for the site: publish the artifact of the last good build again.
