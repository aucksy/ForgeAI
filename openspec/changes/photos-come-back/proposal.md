# photos-come-back: your photos come back after you install the app again (F327, R-1150)

## Owner summary

**Your words (tracker F327, 5 Dec 2026, "backlog, top priority next sprint"):** "Workout photos, your own exercise photos and videos, and food photos are lost when you install the app again." You want them in a backup that the member already has, the member told what comes back and what does not, and proof with a reinstall on the cloud phone.

**My view**
1. Build it. It is half built already, but no member can reach the switch: it left the Backup page on 4 November.
2. Use the phone's own backup (Google on Android, iCloud on iPhone). It costs nothing, and MettleUp never gets a photo of anybody's body.
3. Do not put photos on our server now. The storage is cheap. The duty to protect body photos is not.

**Two faults I found on the way have their own small changes, with no question for you:**
- **Card R-1152 (`photo-addresses`):** an iPhone can move the app's folder at an update or on a new iPhone. The photos are still there, but the app cannot find them.
- **Card R-1153 (`file-fills-photos`):** "Restore from a backup" skips the photos in the member's own file after a reinstall.

This change needs both of them first. It is the part with something to see and your answer below.

**What changes**

| Photo or video | Today, app removed and installed again on Android | After this change |
|---|---|---|
| Workout photos | Lost. Empty squares stay | The newest come back as smaller copies |
| Progress photos | Lost, unless an old switch was on | The newest come back as smaller copies |
| Photo of your own exercise | Lost. An empty square stays | Comes back as a smaller copy |
| Video of your own exercise | Lost | Still lost: a video is too big for Google's 25 MB. The app says so, and the member's own file keeps it |
| Profile photo | Comes back (built 5 December) | The same |
| Food photos | No member can take one: the food log is switched off | Not in this change |

About 60 to 150 photos fit. The newest go first.

| Move | What comes back after this change |
|---|---|
| Android to a new Android by cable or Wi-Fi ("Copy apps and data", Android 12 or newer) | All photos and videos, full size |
| New iPhone set up from its iCloud Backup | All photos and videos, full size |
| iPhone: app deleted and installed again | No photos. Apple gives nothing back in this case. The app says so, and the member's own file works |
| New phone, only the MettleUp account | Workouts, no photos. The app says so |
| The member's own file ("Download my data") | All photos and videos, full size |

**Who sees what**

| Who | Sees | Can do |
|---|---|---|
| Member, Android | A "Photos" card on "Backup and restore" with a switch and "Ready for your phone’s backup: 12 photos (1.8 MB)." | Switch it off, or save one file with everything |
| Member, iPhone | The same card with no switch: iPhone settings decide | Save one file with everything |
| Member with a photo that did not come back | A grey square that says "Not here", and one line | Open "Restore from a backup" |
| Member under 18, or with no age in the profile | The switch is off | Switch it on |
| Gym owner, trainer, HQ | Nothing. They never see these photos | Nothing |

**Other side:** nobody else must know. No photo reaches a gym, HQ or our server.

**Cost:** ₹0. No new tool, no server.

### One question for you

Today the app copies body photos to the member's Google backup only after the member turns on a switch. You decided that earlier (decision D11), and nobody can reach the switch now. Should the app make the small copies for every member by itself?

- **A. On for every member, with a switch to turn it off (my pick).** Photos really come back, because most people never open a backup page. The copies go to the member's own Google account, where MettleUp and the gym cannot see them. iPhone does the same today. What's new and the privacy notice say it. Two groups start with it off: members under 18, and members with no age in their profile. Cost: ₹0. Two risks: a member who does not read the news has body photos in their own Google backup; and when a family shares one Google account, a person who sets up a phone with that account can get the copies.
- **B. Off until the member turns it on.** No body photo goes anywhere without a tap. Cost: ₹0, but most members still lose their photos, so your wish is kept only for the few who find the switch.

**Decided for you by the manager, 25 Dec 2026: A.** Copies are on at first, with a switch. They are off at first for a member under 18 and for a member with no age in the profile. The real pictures go to you before the real build; your own yes is still open (see the Gate).

The card on the Backup page also needs your design yes. You get real pictures of it from the cloud phones first.

## Mentor view

- **Right problem?** Yes. A lost photo can never be taken again. Workouts already come back; photos are what is left.
- **How many members?** Not known. The app does not count photos, and I did not read the live data.
- **The ways, compared**

| Way | Limit | Cost for 1,000 members | Good | Bad |
|---|---|---|---|---|
| (a) The phone's own backup | Android: 25 MB for the whole app; over it, nothing is backed up, not even the workouts. iPhone: everything, inside the member's iCloud space (5 GB free) | ₹0 | Works alone each night. Half built. Private | Android: small copies, newest first, no videos |
| (b) A file in Google Drive or iCloud Drive | The member's own space | ₹0 | Everything, full size | By hand. You ended automatic Drive backup on 4 Nov 2026 ("Backups - Lets go with A") |
| (c) Our server | None that matters | Small copies: ₹0 more inside a paid Supabase plan (38 GB of 100 GB), about ₹2,250 a month if we are not on that plan. Full size with videos: about ₹1,300 a month more | Works on every phone, also after an iPhone reinstall | Body photos on our server: new notice, new store answers, deletes, a security review. More than one release |
| (d) Only tell the member | None | ₹0 | Honest, fast | Photos are still lost |

  How the rupees were made: a guess of 190 photos and 5 videos per member in a year; 0.2 MB for a small copy, 3 MB for a full photo, 40 MB for a video; $0.0213 per GB a month over 100 GB; $25 a month for the plan; ₹90 for a dollar.
- **Google's bigger backup** has no 25 MB limit, but Google gives it by approval, typically to apps with 100 million monthly users. Not for us now.
- **My pick:** (a), made to work, plus the honest words of (d) and the existing file of (b). It is the smallest thing that keeps your wish.
- **Do not build:** server photos, automatic Drive backup, videos in Google's backup, a count of photos that stayed on another phone.
- **When to look at (c) again:** when members ask for photos after moving from Android to iPhone, or after an iPhone reinstall.

Sources: developer.android.com/identity/data/autobackup, developer.android.com/identity/data/large-backups, support.apple.com/en-us/108770, support.apple.com/en-in/108047, supabase.com/docs/guides/storage/pricing, developer.apple.com/forums/thread/741964 (read 24 Dec 2026).

## What changes

- New spec `photos`: what the app keeps, copies, brings back and says about each photo.
- Android: small copies of workout photos and own exercise photos join the progress photos in the phone's backup. On without a tap (option A).
- Android phone-to-phone copy: workout photos, own exercise photos and videos, and the full profile photo join.
- The "Photos" card on "Backup and restore", a "Not here" square, and true words in the six places where the app now says that photos stay on this phone.
- Privacy notice (English and Hindi), data list, help article, What's new.

**Goes away:** the switch name "Include photos in my backup" and the words "They stay on this phone". No feature goes away.

**Out of scope:** the photo addresses (R-1152), the member's own file (R-1153), food photos (switched off), photos on our server, watch (it has no photos), gym panel, HQ.

## Root cause

Not a gap from your test: I found F327 while planning R-917. The two faults above have their own cards. Gap type: "a list is trusted without looking whether the thing is there". Task 7.3 writes the register row.

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | "Add them to a backup the member already has (Google Drive backup F35, or the phone's automatic backup within its size limit), and tell the member what comes back and what does not. Prove it with a reinstall on the cloud phone." | Tracker F327 | All requirements |
| L2 | Copies of photos are off until the member turns them on | D11, audit PG-17 | Changed only with your answer A. With B it stays |
| L2b | "We decided against keeping google Drive so back up my photos switch goes away" (3 Dec 2026, 10:09 IST, about card R-793, audit A-26: the switch that no member can find) | R-793 | Older than his F327 words of 5 Dec, and against this change: here the switch comes back on a new "Photos" card. Nobody told him that until 27 Dec. His own yes to A or B must name it. With "no" to this change, the switch and the copies go away instead (R-793) |
| L3 | "Backups - Lets go with A": one backup, the MettleUp account; no Drive backup | R-320, 4 Nov 2026 | No Drive in this change |
| L4 | The profile photo comes back after a reinstall | R-917, F325 | still works: profile photo |
| L5 | The workouts must never fall out of Google's backup because of photos: 22 MB for all, 15 MB for photos | D11, R-947 | Copies never push out the workouts |
| L6 | Nothing of a member under 18 goes to MettleUp's server | F237 | No photo reaches MettleUp |
| L7 | Workout photos: up to 4, private | 15 Oct 2026 | still works: workout photos |
| L8 | Erase removes every photo from the phone | R-632 | still works: erase |

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (F327, 5 Dec 2026)
- Critic review: review.md, 24 Dec 2026: a fresh critic read the plan and the code; each line has its answer there
- Preview: yes: the change alters what a member sees on the Backup page and on photos
- Design board: not made yet; real cloud pictures from lab/r1150-design (tasks 1.1 to 1.3)
- Owner yes: not given yet
