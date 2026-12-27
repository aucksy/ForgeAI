# Design: watch-small-faults-3
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`, WEARRES = `apps/mobile/android/wear/src/main/res/drawable`, JS = `apps/mobile/src/tracker/services`.

**Base.** Line numbers are of fd1d5a83d (branch `watch-small-faults-3` in `D:/Apps/ForgeAI/wt-watch-small`; all three older watch batches are in it). Sizes in px are of the design of 456 px; on the smallest watch (384 px, 192 dp) 1 px is 0.42 dp, on the watch of 450 px 0.49 dp.

**Nothing was built or run for this plan.** Text widths were measured with the app's own font files and a script; places on the page were summed from the code. The pictures of task 6.1 show whether the sums are right.

## 1. The causes, in the code
1. **"Not now" for ever.** `refreshAsks` (WEAR/MainActivity.kt:1214-1221) shows a question only while its key is not saved; `answered`, `skipAlerts` and `stepsAnswered` save it for good, and no other page opens `PermissionScreen`. With notifications off the watch posts no card of its own: the member sees only the phone's copy of the rest card, and nothing when the phone is away. Without heart rate the rest has no number. `NothingOpenScreen` (WEAR/WatchScreens.kt:922) has free room under its two texts.
2. **The third question borrows the second.** `PermissionScreen` (WEAR/WatchScreens.kt:1153-1162): `alarmOnly` changes only the reason and the word on the button; title and bell are those of the alerts.
3. **Finger areas.** Both buttons are 52 px high with 24 px between (WEAR/WatchScreens.kt:1189-1210): 21.9 dp and 10.1 dp on the smallest watch. Android makes each finger area 48 dp by itself, equally up and down, so they lie about 16 dp over each other, and the nearer button wins only by a rule that nobody sees.
4. **Long name in the rest.** `RestScreen` (WEAR/LogScreens.kt:877-880): `maxWidth = 280f, maxLines = 1, minSize = 16f`. Of the 401 names of the library 5 are wider than 280 px at 16 px: Single-Arm Overhead Dumbbell Extension (318), Single-Arm Overhead Cable Extension, Seated Overhead Dumbbell Extension, Single-Arm Lying Dumbbell Extension, Standing Barbell Overhead Extension (282 to 290); plus the member's own long names.
5. **"Saved" on the set page.** `SavedChip` (WEAR/LogScreens.kt:532-547) has one text for two pages. On the rest page it stands over a countdown, on the set page over the numbers of the next set.
6. **"New exercise" when dim.** WEAR/LogScreens.kt:671: `if (ambient) ink.grey else ink.acc`; "Drop set" gets `ink.ink`.
7. **Rest card.** WEAR/RestAlerts.kt:236-238: `R.drawable.ic_stat_forge` for all three actions, "+15 s" where the rest page says "+15s" (`WatchCopy.PLUS_15`). **The one second:** the rest page rounds up (`RestText.secondsLeft`, WEAR/RestText.kt:11-15): with 83,500 ms left it shows 1:24. The card and the chip only give the end to Android (`setWhen(r.endsAt)`, :228) and to Google's library (`Status.TimerPart(zero)`, :244). If they cut the part of a second they show 1:23 in the same moment. That cut is in their code, not in ours, and there is no source of it on this laptop. So it is **not proven, and not changed**. A cheap proof for another day: one test that calls `TimerPart.getText` with 83,500 ms; if it says 1:23, the card gets an end that is 999 ms after the real one.
8. **The empty box (a wrong weight is saved).** JS/restDone.ts:371: for a Done under 10 minutes old `hint` is the hint of now (`fillFor`). When the watch sent no weight, `watchFill` (:103-112) returns that hint whole. The case: an assisted pull-up, 5 kg of help in the workout before, all sets at the top; the target is now no help (rule `A2zero`, src/tracker/engine/progression.ts:966-974). `shownValues` (JS/setEntry.ts:69-74) shows no box for 0 on an assisted or weighted exercise, so the watch shows an empty box and sends no weight. MettleUp starts on the phone, the targets are not back yet, the hint of now is the 5 kg of the workout before, and 5 kg of help is saved. The same for a weighted pull-up whose new target is 0. Checked and right today: the app open for a while (hint of now = the target), the app closed (`decideQueuedTick` uses the numbers of the card), a late Done (`fillFromSignature`).
9. **Tests that are missing.** `BootReceiver.onReceive` is called by no test (only `WatchState.recover` behind it, WatchLinkTest R5 to R7). The rule of the two empty checks stands inside `checkPhone` (WEAR/MainActivity.kt:1270-1285), where no test reaches it.

10. **A turned number is lost (point J, proven by reading).** `LogFlow.fromPhone` (WEAR/WatchLog.kt:386-398, called in `onSnapshot`, WEAR/MainActivity.kt:965) gives a box the phone's number whenever that number is another one than before, also for a box that the member turned. It takes each new number for one that was typed on the phone (R-689). But the phone also changes numbers by itself: while MettleUp is closed there, the row comes from the set above (`OfflinePlan.kt`); when it opens, `workoutPresence.ts` posts the row at once with the hint of the workout before, and again when the targets are back. The member turned 8 reps to 10, opens MettleUp on the phone, and the watch shows 9.

## 2. The change
### 2.1 The calm page offers what is off (point A)
**WEAR/WatchAsks.kt**, new at the end of the object:
```kotlin
  /** R-1274: what the calm page can open again, in the order of what its loss costs in a rest. */
  enum class Offer { ALERTS, HEART_RATE, ALARMS, STEPS }

  /** The one offer of the calm page: the first that is [off] and not put off in this opening ([later]). PURE. */
  fun offer(off: Set<Offer>, later: Set<Offer>): Offer? = Offer.values().firstOrNull { it in off && it !in later }

  /** "Not now" on a page that they opened again: [what] waits for the next opening. Alerts take the alarms with them, as on the first day. PURE. */
  fun putOff(later: Set<Offer>, what: Offer): Set<Offer> = if (what == Offer.ALERTS) later + Offer.ALERTS + Offer.ALARMS else later + what

  /** A "no" [ms] after the question went to Android: faster than a finger, so Android showed no box. PURE. */
  fun noBox(ms: Long): Boolean = ms in 0L until NO_BOX_MS

  const val NO_BOX_MS = 1_000L

  /** How long the button for heart rate or steps rests after "Not now" on a page that they opened by it. */
  const val OFFER_REST_MS = 30L * 24 * 60 * 60 * 1000

  /** Where the date of that "Not now" stands; null = this button does not rest: a rest with no alert is the biggest loss. PURE. */
  fun restKey(what: Offer): String? = when (what) {
    Offer.HEART_RATE -> "offerRestHr"
    Offer.STEPS -> "offerRestSteps"
    Offer.ALERTS, Offer.ALARMS -> null
  }

  /** Does a button that was put off at [putOffAt] still rest [now]? 0 = never put off. A clock that went back ends the rest. PURE. */
  fun rests(putOffAt: Long, now: Long): Boolean = putOffAt > 0L && now - putOffAt in 0L until OFFER_REST_MS

  /** How long the button waits for the watch's word whether it can count steps. */
  const val STEPS_WORD_MS = 3_000L

  /**
   * May the button be drawn? Its place is kept before that, so no text moves and nothing flashes up. [waited]: the waiting time of
   * the first questions is over. [stepsDone]: the question about steps cannot come in this opening. [stepsCan]: can this watch
   * count steps, null = no word yet ([stepsWaited]: for [STEPS_WORD_MS]). PURE.
   */
  fun offerReady(waited: Boolean, what: Offer?, stepsDone: Boolean, stepsCan: Boolean?, stepsWaited: Boolean): Boolean = when {
    !waited || what == null -> false
    what == Offer.STEPS -> stepsCan == true
    stepsDone -> true
    else -> stepsCan == false || (stepsCan == null && stepsWaited)
  }
```
**WEAR/WatchLayout.kt**, `WatchCopy`:
```kotlin
  /** R-1274: the button on the calm page. */
  fun offer(what: WatchAsks.Offer): String = when (what) {
    WatchAsks.Offer.ALERTS -> "Turn on rest alerts"
    WatchAsks.Offer.HEART_RATE -> "Turn on heart rate"
    WatchAsks.Offer.ALARMS -> "Get alerts on time"
    WatchAsks.Offer.STEPS -> "Turn on steps"
  }
```
No word begins with "Turn on Alarms": scripts/ci/watch_feel.sh:1510 knows the third question by that beginning.

**Why this look and these words** (the brief leaves them to the plan, because one more button in a style that the watch has is no major change): it is the outlined pill of "Not now" (R-1179), in the place where "Get MettleUp on your phone" has its button. It is quieter than the title, so the page still says first "Start a workout on your phone". The words name the thing, not a permission, and begin with what happens. The button is there as soon as the last first question is answered, so a wrong tap on "Not now" can be put right at once.

**WEAR/WatchScreens.kt** (new imports for 2.1 to 2.4: `androidx.compose.ui.draw.alpha`, `androidx.compose.ui.semantics.Role`, `androidx.compose.ui.layout.layout`, `androidx.compose.ui.unit.offset`)
- `private const val PILL_H = 56f` beside `Pill` (:163).
- `NothingOpenScreen(ambient, px, offer: WatchAsks.Offer? = null, offerReady: Boolean = false, onOffer: () -> Unit = {})`. As the last part of its Column: `if (offer != null) OfferPill(WatchCopy.offer(offer), ambient, px, offerReady, onOffer)`. With `offer == null` the page is drawn exactly as today.
```kotlin
/**
 * R-1274: one thing that is off, on the calm page: the quiet outline of "Not now". Until [ready] its place is kept and nothing
 * is drawn, so no text moves when it comes, and it never flashes up before a first set.
 */
@Composable
private fun OfferPill(text: String, ambient: Boolean, px: Px, ready: Boolean, onTap: () -> Unit) {
  val pal = palette(ambient)
  Box(
    Modifier
      .padding(top = px.dp(4f))
      .then(if (ready) Modifier else Modifier.alpha(0f).clearAndSetSemantics {})
      .height(px.dp(PILL_H))
      .widthIn(min = px.dp(184f))
      .clip(Pill)
      .border(px.dp(2f), pal.done, Pill)
      .then(if (ambient || !ready) Modifier else Modifier.clickable(role = Role.Button, onClick = onTap))
      .testTag("offer")
      .padding(horizontal = px.dp(24f)),
    contentAlignment = Alignment.Center,
  ) {
    Line(text, px, 20f, FontWeight.SemiBold, pal.text, tag = if (ready) "offerText" else "")
  }
}
```
 It is alone, so Android's own 48 dp finger area is enough. The widest text is 175 px, the pill 223 px; the page goes from 96 to 361 px, the clock ends at 63 px.
- `WatchScreen(…)` gets four parameters at its end: `offer: WatchAsks.Offer? = null, offerReady: Boolean = false, onOffer: () -> Unit = {}, toSettings: Boolean = false`. `WatchScreenKind.NOTHING_OPEN -> NothingOpenScreen(ambient, px, offer, offerReady, onOffer)`; the three `PermissionScreen` calls get `toSettings = toSettings`.
- `PermissionScreen` gets `toSettings: Boolean = false`; the first button says `if (toSettings || (alarmOnly && !heartRate)) WatchCopy.OPEN_SETTINGS else WatchCopy.ALLOW`.

**WEAR/MainActivity.kt**
- State beside `askStep` (:78):
```kotlin
  /** R-1274: what is off and was answered before; the page they opened again (null = none); what they put off in this opening. */
  private var off by mutableStateOf<Set<WatchAsks.Offer>>(emptySet())
  private var offered by mutableStateOf<WatchAsks.Offer?>(null)
  private var later by mutableStateOf<Set<WatchAsks.Offer>>(emptySet())

  /** That page says "Open settings": Android shows no box for it any more. */
  private var offerSettings by mutableStateOf(false)

  /** When the watch's own box was asked for (time since start-up). */
  private var boxAt = 0L

  /** Was a workout open before? true at the start, so an app that starts straight into a workout loses no touch. */
  private var workoutWasOpen = true
```
- New functions after `skipAlerts`:
```kotlin
  /** R-1274: what the calm page may offer: off, its first question is answered (or Android never had one), and it does not rest. */
  private fun refreshOffers() {
    val now = mutableSetOf<WatchAsks.Offer>()
    if (!notificationsOn() && !needNotifAsk()) now += WatchAsks.Offer.ALERTS
    if (hasHeartPermission()) {
      forgetRest(WatchAsks.Offer.HEART_RATE)
    } else if (asked(KEY_ASKED_HR) && packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_HEART_RATE)) {
      now += WatchAsks.Offer.HEART_RATE
    }
    if (!exactAllowed && !needExactAsk()) now += WatchAsks.Offer.ALARMS
    if (hasStepsPermission()) {
      forgetRest(WatchAsks.Offer.STEPS)
    } else if (stepsAsked() && stepsCan != false) {
      now += WatchAsks.Offer.STEPS // its question only ever came on a watch that can count, so its place is kept from the first drawing
    }
    if (offered?.let { it !in now } == true) offered = null // it is on now
    off = now.filterNot { offerRests(it) }.toSet()
  }

  private fun offerRests(what: WatchAsks.Offer): Boolean =
    WatchAsks.restKey(what)?.let { WatchAsks.rests(prefs().getLong(it, 0L), System.currentTimeMillis()) } == true

  /** The thing is on: an old "Not now" does not count when it goes off again. */
  private fun forgetRest(what: WatchAsks.Offer) {
    WatchAsks.restKey(what)?.let { if (prefs().contains(it)) prefs().edit().remove(it).apply() }
  }

  private fun openOffer(what: WatchAsks.Offer) {
    offerSettings = when (what) {
      WatchAsks.Offer.ALERTS -> Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || prefs().getBoolean("notifBlocked", false)
      WatchAsks.Offer.HEART_RATE -> prefs().getBoolean("hrBlocked", false)
      WatchAsks.Offer.ALARMS -> true
      WatchAsks.Offer.STEPS -> prefs().getBoolean("stepsBlocked", false)
    }
    offered = what
  }

  /** "Not now" on that page, or "no" in the watch's own box: back to the calm page, with the next thing or none. Heart rate and steps rest from now on. */
  private fun skipOffer() {
    val what = offered ?: return
    WatchAsks.restKey(what)?.let { prefs().edit().putLong(it, System.currentTimeMillis()).apply() }
    later = WatchAsks.putOff(later, what)
    offered = null
    refreshOffers()
  }

  private fun allowOffer() {
    val what = offered ?: return
    when {
      offerSettings -> openOfferSettings(what)
      what == WatchAsks.Offer.HEART_RATE -> requestAll(heartPermissions())
      what == WatchAsks.Offer.STEPS -> allowSteps()
      what == WatchAsks.Offer.ALERTS && askNotifications() -> Unit
      else -> openOfferSettings(what)
    }
  }

  /**
   * The watch's own box answered. Android showed none ([WatchAsks.noBox]) and will show none any more ([blockedKey] is saved now): that
   * was no "Not now", so the page closes, the button stays, and its next tap shows the page with "Open settings" ([openOffer]).
   */
  private fun offerAnswered(on: Boolean, blockedKey: String) {
    if (offered == null) return
    val noBox = WatchAsks.noBox(SystemClock.elapsedRealtime() - boxAt) && prefs().getBoolean(blockedKey, false)
    if (on || noBox) offered = null else skipOffer()
  }

  /** The switch of [what] in the watch's settings, else MettleUp's own page there. Nothing is saved: the watch itself says what is on. */
  private fun openOfferSettings(what: WatchAsks.Offer) {
    val app = Uri.parse("package:$packageName")
    val page = when (what) {
      WatchAsks.Offer.ALERTS -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
      WatchAsks.Offer.ALARMS -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app)
      else -> null
    }
    for (i in listOfNotNull(page, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app))) {
      try {
        startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return
      } catch (e: Exception) {
        Log.w("ForgeWear", "settings for $what did not open", e)
      }
    }
    // No such page on this watch: never a button that does nothing. It was no "Not now", so nothing rests.
    later = WatchAsks.putOff(later, what)
    offered = null
  }
```
- `refreshOffers()` is called at the end of `refreshAsks()` (:1221), at the end of `stepsAnswered()` (:1391), at the end of `onStepsLost()` (:1415), and in `onCan` of `StepCount`: `onCan = { stepsCan = it; refreshOffers() }`.
- `mayOpenBox()` (:1360): its first two lines stay (watchContract.test.ts reads them). The line `if (!WatchState.workoutOpen(this)) return true` becomes
```kotlin
    if (!WatchState.workoutOpen(this)) {
      boxAt = SystemClock.elapsedRealtime()
      return true
    }
```
- `private fun askNotifications(): Boolean`: the inner part of `allowNotifications` (:1476-1484) moves here: `if (!mayOpenBox()) return true`, the launch and `return true`, and in the catch `boxOpen = false`, the log line, `return false`. `allowNotifications` then says `if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !prefs().getBoolean("notifBlocked", false) && askNotifications()) return`. It does what it did. watchContract.test.ts knows by name which function opens which box (`ALLOW_BOXES`, :763-767), so in the same commit its row `['allowNotifications', 'askNotif.launch(']` becomes `['askNotifications', 'askNotif.launch(']`; nothing else in that test changes. MainActivity.kt keeps exactly three `.launch(`.
- In the `catch` of `requestAll`, as the last lines: `if (offered != null) { prefs().edit().putBoolean("hrBlocked", true).apply(); offered = null }`; in the `catch` of `allowSteps` the same with `"stepsBlocked"`. The button stays, and its next tap says "Open settings".
- The three answers (:251-287), as their last line: `offerAnswered(hrAllowed, "hrBlocked")`, `offerAnswered(notificationsOn(), "notifBlocked")`, `offerAnswered(stepsAllowed, "stepsBlocked")`. In `askStepsPermission` before `stepsAnswered()`: `prefs().edit().putBoolean("stepsBlocked", !stepsAllowed && !shouldShowRequestPermissionRationale(Manifest.permission.ACTIVITY_RECOGNITION)).apply()`.
- In `setContent` the lines 410, 411 and 413 stay word for word (`val hrAsk = askHeartRate && askNow`, `val alertsAsk = askAlerts && askNow`, `val stepsAsk = askSteps && !asksHere`): watchContract.test.ts reads the first two. New after the effect that sets `askSteps` (:420):
```kotlin
      // R-1274: the calm page's one offer. Never beside a question that still comes by itself in this opening: then only its place is kept.
      var stepsWaited by remember { mutableStateOf(false) }
      LaunchedEffect(frontAt) {
        stepsWaited = false
        delay(WatchAsks.STEPS_WORD_MS)
        stepsWaited = true
      }
      val offer = if (!calm || askHeartRate || askAlerts) null else WatchAsks.offer(off, later)
      val offerReady = WatchAsks.offerReady(askNow, offer, asksHere || stepsAllowed || stepsAsked(), stepsCan, stepsWaited)
      val openedOffer = offered.takeIf { calm }
      // The page to draw: a first question, or the one that they opened again.
      val hrPage = hrAsk || openedOffer == WatchAsks.Offer.HEART_RATE
      val alertsPage = alertsAsk || openedOffer == WatchAsks.Offer.ALERTS || openedOffer == WatchAsks.Offer.ALARMS
      val stepsPage = stepsAsk || openedOffer == WatchAsks.Offer.STEPS
      val alarmOnly = if (openedOffer != null) openedOffer == WatchAsks.Offer.ALARMS else alertsAlarmOnly
      LaunchedEffect(calm) {
        if (!calm && !boxOpen) {
          offered = null
          later = emptySet()
        }
      }
```
 `hrPage`, `alertsPage` and `stepsPage` take the place of `hrAsk`, `alertsAsk` and `stepsAsk` in the call of `ScreenSelector.select` for `question` (:581) and in the call of `WatchScreen` (:603, :604, :624), and nowhere else. The text `askNow = true` stands one time in this file, and stays so: not in a comment either.
- `LaunchedEffect(snap.workoutActive)` (:392): when true also `offered = null` and `later = emptySet()`. `onStop` (:832): `if (!boxOpen) { offered = null; later = emptySet() }`.
- `DisposableEffect(question, alertsAlarmOnly)` (:585) stays word for word: StepsPrivateTest reads it. An opened page always comes from the calm page and goes back to it, so `question` changes each time, and no touch counts for half a second. The two new effects below stand after it. `offerSettings` is set only in `openOffer`, so no page changes its button under a finger.
- **The button stands where Done comes.** It is drawn from 304 to 361 px, and Done of the set page begins at 304 px (`LogLayout.BUTTON_TOP`). A finger on its way to the button must not log the first set. So after the effect of :585:
```kotlin
      // R-1274: the calm page's button stands where Done comes: for a moment after it goes, no new touch counts.
      val offerShows = offerReady && openedOffer == null
      DisposableEffect(offerShows) { onDispose { if (offerShows) dropTouches() } }
      // The same when a workout opens, whatever page it takes the place of. Not when MettleUp starts with one open.
      DisposableEffect(snap.workoutActive) {
        if (snap.workoutActive && !workoutWasOpen) dropTouches()
        workoutWasOpen = snap.workoutActive
        onDispose { }
      }
```
- `WatchScreen(…)` (:589): `askHeartRate = hrPage`, `askAlerts = alertsPage`, `askSteps = stepsPage`, `alertsAlarmOnly = alarmOnly`, `askStep = if (openedOffer != null) null else askStep`, `offer = offer`, `offerReady = offerReady`, `onOffer = { offer?.let(::openOffer) }`, `toSettings = openedOffer != null && offerSettings`; the six answers: `onAllowHeartRate = if (openedOffer != null) ::allowOffer else ::allowHeartRate`, the same for alerts and steps, and `::skipOffer` for the three "Not now".

`WatchAsks.answered` counts only keys that are new, so an answer on such a page changes no number and no saved answer.

**"Not now" on a page that they opened by the button** (point 9 of the critic): the button for heart rate and the one for steps rest for 30 days, then they are there again. The button for rest alerts never rests: in this opening it is away, at the next opening it is back. "Get alerts on time" belongs to the rest alerts and does the same. "Not now" on a first question starts no rest: the button is there at once.

### 2.2 The third question (point I)
WEAR/WatchLayout.kt: `const val TITLE_ALARMS = "Alerts on time"`; `REASON_ALARMS = "Turn on Alarms & reminders so the buzz is not late."` (two lines, 320 of 328 px). WEAR/WatchScreens.kt, `PermissionScreen`: `alarmOnly -> WatchCopy.TITLE_ALARMS` before `else`, and before the bell `else if (alarmOnly) StrokeIcon(px.dp(34f), "clockIcon", "clock", pal.accent) { strokeIcon(listOf(IconPath(CLOCK_FACE, pal.accent), IconPath(CLOCK_HANDS, pal.accent)), 1.7f, StrokeCap.Round, StrokeJoin.Round) }` with `private const val CLOCK_FACE = "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0 -18z"` and `CLOCK_HANDS = "M12 7.5V12l3 2"` beside `BELL_BODY` (:888).

### 2.3 Two finger areas that do not overlap (point F)
Both buttons get `PILL_H` (56 px). The free space between them stays 24 px. Each finger area is 48 dp: Allow's goes up, "Not now"'s goes down. They do not overlap: the line between them is the middle of the free space.
```kotlin
/** R-1274: the finger area goes [up] and [down] past the drawn button; the place on the page stays that of the button. Put `clickable` right after it and `padding(top = up, bottom = down)` after that. */
private fun Modifier.fingerArea(up: Dp, down: Dp): Modifier = layout { inner, limits ->
  val u = up.roundToPx()
  val d = down.roundToPx()
  val p = inner.measure(limits.offset(vertical = u + d))
  layout(p.width, (p.height - u - d).coerceAtLeast(0)) { p.place(0, -u) }
}
```
In `PermissionScreen`: `val half = px.dp(12f)`, `val reach = (48.dp - px.dp(PILL_H) - half).coerceAtLeast(0.dp)`. The Column gets `spacedBy(px.dp(24f))` in place of 8. Allow: `Modifier.padding(top = px.dp(8f)).fingerArea(reach, half).fillMaxWidth().then(click).padding(top = reach, bottom = half)`; "Not now": `Modifier.fingerArea(half, reach).fillMaxWidth().then(click).padding(top = half, bottom = reach)` (its `padding(top = 16)` goes). Inside each stands the drawn button as today, without its `clickable`: `Box(Modifier.height(px.dp(PILL_H)).widthIn(min = px.dp(184f)).fillMaxWidth().clip(Pill).indication(press, LocalIndication.current).testTag("allow").padding(horizontal = …))`, with the tag before the inner padding: only then it has the bounds of the whole drawn button, which `allowAndNotNowStandApart` measures. The dim page has no `clickable`.
Each button has one `val press = remember { MutableInteractionSource() }` for both parts: `click` of the finger area is `Modifier.clickable(interactionSource = press, indication = null, role = Role.Button, onClick = …)`, so the press is drawn on the round button inside and never as a square around it (imports `androidx.compose.foundation.indication`, `androidx.compose.foundation.LocalIndication`, `androidx.compose.foundation.interaction.MutableInteractionSource`).
On the smallest watch: Allow drawn 258 to 314 px, finger area 212 to 326; "Not now" drawn 338 to 394, finger area 326 to 440. The page goes from 74 to 394 px (78 to 390 today) and stays 11 px under the clock. 60 px high was looked at: the page then comes too near to the clock.

### 2.4 The name in the rest (point B)
WEAR/WatchScreens.kt, after `Line`:
```kotlin
/** R-1274: does [text] fit in one line of [room] px at [size]? Ask with the weight in which it is widest, so bright and dim agree. */
@Composable
internal fun fitsOneLine(text: String, px: Px, size: Float, weight: FontWeight, spacing: Float, room: Float): Boolean {
  val measurer = rememberTextMeasurer()
  val density = LocalDensity.current
  return remember(text, px, size, weight, spacing, room, density) {
    val style = TextStyle(fontSize = px.sp(size), fontWeight = weight, fontFamily = Manrope, letterSpacing = spacing.em)
    measurer.measure(text, style, softWrap = false, maxLines = 1).size.width <= with(density) { px.dp(room).toPx() }
  }
}
```
WEAR/LogScreens.kt, `RestScreen` (:877-881): `val one = fitsOneLine(top, px, 16f, FontWeight.Bold, -0.01f, 280f)`. When `one`: exactly the line of today. Otherwise `Centered(px, LogLayout.REST_NAME_TWO_TOP)` with `Line(top, px, 17f, <the same weight and ink>, spacing = -0.01f, lineHeight = 1.1f, maxWidth = 248f, maxLines = 2, balanced = true, tag = "restExercise", minSize = 16f)`; `const val REST_NAME_TWO_TOP = 97.7f` in `LogLayout`, with the comment "the first capitals stand where those of one line stand". The second line's letters end at about 138 px, the digits begin at about 152 px and −15s/+15s at 137 px, outside of the 248 px in the middle. A name of up to about 60 letters is whole, for example "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)" with 62. An own name of as many wide letters can end in "…", but it never touches the countdown.
The older rest page (`RestTimerScreen`, for old phone apps) does not change.

### 2.5 "Saved · Next set" and "New exercise" (points G and H)
- Changed after the picture review (25 Dec 2026, find 1): under a long name of another exercise the chip says `WatchCopy.SAVED_NEW` = "Saved · New exercise" (the same `waits`). "Next set" there read as one more set of the exercise that is new. `d_is` in watch_feel.sh knows both lines.
- WEAR/WatchLayout.kt: `const val SAVED_NEXT = "Saved · Next set"` under `SAVED`.
- WEAR/LogScreens.kt: `SavedChip(px, ink, text, k, height, tag)`; the set page gives `WatchCopy.SAVED_NEXT`, the rest page `WatchCopy.SAVED`. The chip is 209 px wide on the set page.
- scripts/ci/watch_feel.sh:602, `d_is`: any text with "Next set" counts as the rest page there, so the new chip would make the cloud check read a set page as a rest. New line before it: `*"Saved · Next set"*) echo set ;;`. Tried on a small file: without it `rest`, with it `set`.
- `NextSetScreen`, after `val saved`: `val waits = saved && isNew && !fitsOneLine(card.exercise, px, 22f * k, FontWeight.ExtraBold, -0.01f, 300f)`. The `KindLine` call (:671) becomes `if (waits && kind.isEmpty()) EmptyLine(px, small, lh) else KindLine(px, isNew && !waits, kind, small, lh, if (ambient) ink.ink else ink.acc, ink.ink, ink.grey)`. So with a name of two lines "New exercise" waits for 2 seconds, in a line of the same height; `rows` does not change, and nothing moves. With a name of one line both show, as today.
- The same call holds point H: dim "New exercise" gets `ink.ink` (BDBDBD, was 7A7A7A), as "Drop set".

### 2.6 The rest card (point C)
Three new files in WEARRES, white, 24 dp, viewport 24, in the form of `ic_stat_forge.xml`: `ic_card_done.xml` `M9,16.17 L4.83,12 L3.41,13.41 L9,19 L21,7 L19.59,5.59 Z`; `ic_card_plus.xml` `M19,13 L13,13 L13,19 L11,19 L11,13 L5,13 L5,11 L11,11 L11,5 L13,5 L13,11 L19,11 Z`; `ic_card_skip.xml` `M6,18 L14.5,12 L6,6 Z M16,6 L18,6 L18,18 L16,18 Z`. WEAR/RestAlerts.kt:236-238 uses them, with the words `RestText.COMPLETE_SET`, `WatchCopy.PLUS_15`, `WatchCopy.SKIP`. The small picture of the card and of the chip stays the MettleUp mark. The phone's own card keeps "+15 s" and "−15 s".

### 2.7 The empty box (point D)
JS/restDone.ts:370-373 becomes:
```ts
    const shown = fillFromSignature(req.values);
    // R-1274: a box that the watch showed empty stays empty (`none` is a word too). Help and added weight may be empty, so there the hint of now
    // never counts, also not for an open row, which carries no hint. A normal exercise needs a weight: with no word about it the hint of now counts.
    // Late: only the numbers that the watch showed, as for a queued tick; the hint of now can be another one.
    const mayBeEmpty = lt === 'assisted' || lt === 'weighted';
    const hint = late || mayBeEmpty || req.values != null ? shown : fillFor(ex, s.key);
    // R-1179: the box was made from the hint that the card carried; after a cold start the hint of now is last session's.
    const kg = rowKg(s, req.values != null ? shown : hint, lt);
```
A number that the member typed in the row on the phone still wins (`tickValues`). The rule asks for the card, not for the result: `none` (the card had no hint) also means "the box was empty". So an assisted exercise with `none` is saved with no help, and `weight_reps` with an empty box and `none` still opens the row ("weight missing") and never saves 0 kg.
One old test has to change its data: `watchLogging.test.ts:123` ("reps only from the watch and no weight anywhere is never saved as 0 kg") sends the hint `62.5|8` and says "no weight anywhere". With the new rule the 62.5 kg of the card counts, as it does today for a late Done. Its request gets `values: 'none'`, which is what its name says; its three expectations stay.

### 2.8 The two rules that had no test (point E)
- New WEARTEST/BootReceiverTest.kt, no app code.
- WEAR/WatchLayout.kt, `PhoneApp`: `/** R-1274: is the phone there after one more answer? One empty answer changes nothing. PURE. */ fun connected(before: Boolean, empty: Int): Boolean = empty == 0 || (before && empty < 2)`. `checkPhone`: `emptyChecks = PhoneApp.emptyInARow(emptyChecks, nodes.isNotEmpty())`, `phoneConnected = PhoneApp.connected(phoneConnected, emptyChecks)`, `if (nodes.isNotEmpty()) checkPhoneApp()`. The same answers as today.
- **Left out of FN-A8-watch-app-2-06:** "the phone comes back while a new set arrives". It needs a real Data Layer with two devices, which the cloud watch does not have.

### 2.9 A number that they turned stays (point J)
**The rule, as on the Apple Watch:** a number that the member turned on the watch stays until that set is done. A number that they did not touch follows the phone. One thing still wins over a turned number: a number that they type on the phone for the same set (agreed in R-689, scenario "the phone changes a number" of the Apple plan).

**How the watch knows that a number was typed:** the row of the phone carries `values`, the grey hint alone (`hintSignature`). A number in the box that is not that hint was typed.
WEAR/WatchLog.kt, before `object LogMath`:
```kotlin
/** R-1274: which of the two numbers of a row the member typed on the phone for this set ([LogMath.typedOnPhone]). */
data class Typed(val weight: Boolean = false, val reps: Boolean = false)
```
In `LogMath`, after `workoutOf`:
```kotlin
  private val VALUES = Regex("\"values\"\\s*:\\s*\"([^\"]*)\"")
  private const val KG_PER_LB = 0.45359237

  /**
   * R-1274: the numbers of [e] that were typed on the phone: they differ from the grey hint that [row] carries ("62.5|8||" in kg,
   * "none" = no hint). An open row carries no hint: with all its numbers the closed phone app made it from the set above, so
   * nothing was typed; with one missing, the number in it was typed. PURE.
   */
  fun typedOnPhone(row: String, e: SetEntry): Typed {
    val hint = VALUES.find(row)?.groupValues?.get(1)
    if (hint == null) {
      if (missing(e, e.w, e.r) == null) return Typed()
      return Typed(weight = e.wOn && e.w != null, reps = e.rOn && e.r != null)
    }
    val part = hint.split('|')
    val kg = part[0].toDoubleOrNull() ?: 0.0
    val reps = part.getOrNull(1)?.toDoubleOrNull()?.toInt() ?: 0
    val lb = e.unit == "lb"
    // The box is the hint in the member's unit, rounded: 0.01 kg or 0.1 lb.
    val same = abs((e.w ?: 0.0) - (if (lb) kg / KG_PER_LB else kg)) < (if (lb) 0.06 else 0.006)
    return Typed(weight = e.wOn && !same, reps = e.rOn && (e.r ?: 0) != reps)
  }
```
- `LogUi` gets `val mineW: Boolean = false` and `val mineR: Boolean = false` at its end: "R-1274: they turned this number on the watch."
- `own`: a new copy has `mineW = false, mineR = false`. `crown`: a step that changes the weight sets `mineW = true`, one that changes the reps `mineR = true` (a tap alone, or a step at the limit, sets nothing).
- `fromPhone(ui, e, rowKey, typed: Typed)`, with no default value, so that a caller that forgets it does not compile: the two first lines stay, then `val u = inUnit(ui, e)` (below), and `wNew`, `rNew` compare with `u`. In the code `u` stands for `ui` here:
```kotlin
    val wTakes = wNew && (typed.weight || !ui.mineW)
    val rTakes = rNew && (typed.reps || !ui.mineR)
    return ui.copy(
      weight = if (wTakes) e.w else ui.weight,
      reps = if (rTakes) e.r else ui.reps,
      mineW = ui.mineW && !wTakes,
      mineR = ui.mineR && !rTakes,
      baseW = e.w,
      baseR = e.r,
    )
```
 `baseW` and `baseR` always follow the phone, so the same number that comes again changes nothing.
- **Kilos and pounds (code review, find 3):** `LogUi` gets `val unit: String = ""`, the unit of the copy; `own` and `notSaved` set it. `LogMath.otherUnit(ui, e)` is true when the phone uses another unit now. Then `inUnit` (used by `fromPhone` and `own`) takes the phone's weight into `weight` and `baseW` and sets `mineW = false`; the reps keep their number and their mark. `LogMath.weight` shows the phone's weight at once, and `hold` does not count the weight as turned. SetSender.kt, `send`: the set that waits for its answer keeps the entry of Done when the unit changed since, so that "Not saved" knows the unit of its weight. A set that waits or goes keeps its own number with its own unit (`heldNow`, `withLog`), as before.
- `hold`: `wMine = mine && ui.mineW`, `rMine = mine && ui.mineR`. `notSaved` gives them back: `mineW = back.wMine, mineR = back.rMine`. `heldNow` changes only for a box that was empty at Done (design 3).
- WEAR/MainActivity.kt:965: `snap.entry?.let { logUi = LogFlow.fromPhone(logUi, it, LogMath.setKeyOf(snap.row), LogMath.typedOnPhone(snap.row, it)) }`.

**When the phone's plan changes because they typed a number on the phone after the turn:**

| They typed on the phone | The box that they turned on the watch | The other box |
|---|---|---|
| A number for THIS set | Takes the typed number when it is the same box; else keeps theirs | Follows the phone |
| A number for ANOTHER set, so that the plan of this set changes | Keeps theirs | Follows the phone |
| For this set exactly the number of the grey hint | Keeps theirs: the watch cannot tell this one from the hint | Follows the phone |

### 2.10 The help article
deploy/panel/helpArticles.js, the article `watch-widgets-health`. It has 120 words, and helpArticles.test.mjs allows 120, so one more sentence needs shorter ones around it. Its whole new `text` (120 words; the comment about F378 above it stays):
```js
      'Open Profile, Settings, then "Phone and watch". ' +
      '"Your watch": tap "Install on watch", and "Open MettleUp on my watch" for each workout. ' +
      'On the watch, tap a number, turn the crown, then tap "Done". ' +
      'While you rest, it can show your heart rate. ' +
      'No "Skip" button? Tap the bottom line instead. ' +
      'Newer versions show steps too, and with no workout open, one button turns rest alerts, heart rate or steps on. ' +
      '"Widgets": tap "Add Next workout" or "Add This week". ' +
      'Gym members: "Add Gym right now" shows how busy it is. ' +
      '"Health apps": connect Health Connect to send workouts and read weight or steps. ' +
      '"Sleep and workouts" says if you slept under 6 hours. ' +
      'Not every phone has every row.',
```
Each fact of today stays in it: installing, opening with the workout, the crown, heart rate and steps in the rest, the end of a rest without "Skip", the three widgets, Health Connect, the sleep row. The panel shows it when it is next deployed; "Newer versions" keeps it true before the watch app is out.

## 3. Source of truth and known limits
- **What is on or off** is always read from the watch itself, at each start of the page and after each answer. MettleUp saves no "wants alerts".
- **"Not now" on an opened page:** for rest alerts and "Get alerts on time" it holds until MettleUp leaves the screen and is not saved. For heart rate and steps its date is saved on the watch, and the button rests for 30 days.
- **"Track RPE" and an empty box** (was left, repaired on 25 Dec 2026 after the check of the 30 scenarios): with "Track RPE" on, the effort question stands up to 4 seconds after Done. When MettleUp opens on the phone in that time, the phone sends the 5 kg of the workout before for the same set. `LogFlow.heldNow` leaves a box empty that was empty at Done, and keeps the row of Done, because the phone reads in the row what the box showed. Only a weight that they typed on the phone fills it (`typedOnPhone`). After "Not saved" the box shows the phone's weight, so that the next Done saves what they see (`notSaved`). When the closed phone app has another plan by then, it refuses the row of Done, and the watch says "Not saved".
- **A number typed on the phone that is the grey hint's own number** looks like the hint: a number that they turned on the watch then stays (2.9).
- **Kilos to pounds with no weight on the phone's row** (known and left): they turned help or added weight on the watch, the phone's row has none, and then the unit changes. The box is then empty and says so, and Done saves the set with no help. The number is not converted.
- **Steps are the only thing that is off, and the watch never says whether it can count** (known and left, code review find 5): the button's place stays empty, so the page stands about 35 px higher than without it. Taking the place away after 3 seconds would move the texts while the member reads them, which V6 forbids.
- **A slow watch:** when Android refuses without a box and needs more than one second for it, the answer counts as "Not now": the button for rest alerts is back at the next opening, the one for heart rate or steps after 30 days. The saved "blocked" word then makes the page say "Open settings".
- **Android 12 and older (Wear OS 3):** alerts need no question there; switched off in the settings they are offered with "Open settings".
- **The first question about heart rate** still comes on a watch with no heart sensor, as today; only the offer looks for the sensor.
- **Alarms & reminders off** make a buzz late only when MettleUp is closed and nothing else keeps it awake (R-1171, design 5). So it is offered after alerts and heart rate.
- **The heart sensor** is read from the watch's own list of features. I could not prove that each watch with a sensor names it there; a watch that does not gets no "Turn on heart rate".
- **A name over about 60 letters**, or of about 60 wide letters, can still end in "…" in the rest.

## Who sees what
| Role | What they see | What they do not see |
|---|---|---|
| Member with everything on | The calm page as today; "Saved · Next set"; whole names; new pictures on the rest card | The button |
| Member who turned a number on the watch and then opens MettleUp on the phone | Their number, until that set is done | The phone's number over it |
| Member who said "Not now" or switched something off | One quiet button on the calm page, one thing at a time | A question that comes by itself; a button in a workout |
| New member | The first questions as today, the third with its own title; no button before all of them are answered | |
| Member without MettleUp Plus (locked) | "Needs MettleUp Plus", as today | The button: the locked watch uses none of these things |
| Gym owner, staff, trainer, HQ | Nothing new | |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member turns rest alerts on, on the watch | The phone's rest card | With alerts on, the phone's card is not copied to the watch any more (`Bridging.sync`, called by `afterNotificationChange`) | Android's own copy rule on the watch | At once |
| Member taps Done with an empty weight box | Their phone | The set ticked, with no added weight or help | The Done message of today | 2 seconds |
| Member turns the reps on the watch, then opens MettleUp on the phone | The member | The watch keeps their number; the phone's row shows its own hint until Done | Done sends the number of the watch, as today | 2 seconds after Done |
| Member types a number on the phone for the set that they turned on the watch | The watch | The typed number in that box, the other box keeps theirs | The row that the phone sends, as today | About 1 second |
| New watch app, older phone app | The member | All watch parts work; the empty box is filled as before (that repair is in the phone app) | | |
| Older watch app, new phone app | The member | The empty box is right; the watch looks as before. The older watch sends the same message | | |
| Gym, trainer, HQ | Nobody | Nothing | None: no gym data changes | |

## Impact map
Made by reading, and by a search on 25 Dec 2026, one folder at a time: `apps/mobile/src`, `apps/mobile/test`, `apps/mobile/qa`, `.maestro`, `apps/mobile/android/wear/src`, `apps/mobile/modules/forge-rest/android/src` and `deploy/panel`. Each place that was found stands in `impact-scan.txt` with "changes" or "still works because …".

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `refreshAsks`, `allowNotifications`, `mayOpenBox`, the three answers (MainActivity.kt) | The first questions, a workout that closes the box, the question about steps, `Bridging.sync` | still works: the first questions (also a workout that closes the box, the question about steps, and the copy rule of the phone's card, `Bridging.sync`) | WatchAsksTest, BridgingSyncTest; K-ask-first to K-ask-settings on the cloud watch |
| `NothingOpenScreen` | The calm page with nothing off | still works: the calm page with nothing off | WatchScreensRenderTest 07 |
| `ScreenSelector` input (`hrPage`, `alertsPage`, `stepsPage`) | "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone", the lock page | still works: the other pages with no workout open ("Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone", the lock page) | WatchScreensRenderTest 12, 13, 14, 17, 20; WatchLayoutTest |
| `PermissionScreen` | Heart rate, rest alerts, Alarms & reminders, steps | still works: "Not now" as a button (Heart rate, rest alerts, Alarms & reminders, steps) | WatchScreensRenderTest 08, 09, 09b, 21, `allowAndNotNowStandApart` |
| `RestScreen`, the name | Short names, "All sets done", "Saved" in the rest, countdown, −15s/+15s, heart rate and steps | still works: the rest page (short names, "All sets done", "Saved" in the rest, countdown, −15s/+15s, heart rate and steps) | WatchLogRenderTest L07, L21, the F378 cases; RestTapTest |
| `SavedChip`, `KindLine` in `NextSetScreen` | "Saving…", the tip, "Warm-up", "Drop set", "Previous workout …", "Set reps first" | still works: Done with no rest ("Saving…", the tip, "Warm-up", "Drop set", "Previous workout …", "Set reps first") | WatchLogRenderTest L01 to L05, L26, L67 to L73; SetSenderTest |
| The words of the set page | `d_is` in scripts/ci/watch_feel.sh | still works: Done with no rest (`d_is` in scripts/ci/watch_feel.sh) | Task 3.2: the check of `d_is` with a saved page; K-ask-first and part D on the cloud watch |
| `KindLine` | "Rest over" | still works: Done with no rest (also "Rest over") | WatchLogRenderTest L72; its call does not change |
| `showLive` (RestAlerts.kt) | What each button does, the chip on the watch face, the card without "Complete set" | still works: what the buttons of the rest card do (What each button does, the chip on the watch face, the card without "Complete set") | RestCardActionsTest, WatchLinkTest |
| `decideRestDone` (restDone.ts) | Done from the phone's rest card, Done from the watch open, closed or late, pounds, records and the next target | still works: a weight that the watch showed (Done from the phone's rest card, Done from the watch open, closed or late, pounds, records and the next target) | watchLogging.test.ts, restDone.test.ts, firstSetPath.test.ts |
| `fromPhone`, `crown`, `hold`, `notSaved` (WatchLog.kt) | A box that they did not touch, "Not saved" and OK, the effort question, a number typed on the phone | still works: a number that they did not touch (A box that they did not touch, "Not saved" and OK, the effort question, a number typed on the phone) | WatchR689Test, SetSenderTest, FirstSetPathTest, WatchLogTest |
| The article `watch-widgets-health` (helpArticles.js) | The AI help of the app and the panel, and two phone tests that read other articles in the same file | none: only the words of this one article change, and every fact of today stays in it | helpArticles.test.mjs: 120 words for one article, 46,500 letters for all; r721Keep.test.ts and f199ProgressInProfile.test.ts unchanged and green |
| `checkPhone`, `emptyChecks` | "Phone not connected", the 3-second second look, "Get MettleUp on your phone" | still works: the link to the phone ("Phone not connected", the 3-second second look, "Get MettleUp on your phone") | WatchLayoutTest, WatchLinkTest (the cases of `PhoneApp`), WatchScreensRenderTest 12 |
| The words "Not now", "Open settings" | apps/mobile/qa, .maestro, the website, help articles | still works: "Not now" as a button (apps/mobile/qa, .maestro, the website, help articles) | The words do not change; no phone test reads the watch's page |
| The word "+15 s" | The phone's own card, apps/mobile/qa/notif.py | still works: what the buttons of the rest card do (The phone's own card, apps/mobile/qa/notif.py) | Only the watch's card changes; RestWordsTest unchanged and green |
| MainActivity.kt, read as text by `watchContract.test.ts` (from the search) | Two taps on Allow, a second opening, the phone's items before a question, a set when the screen goes off, the heart rate, the lines of the diary | still works: the first questions (Two taps on Allow, a second opening, the phone's items before a question, a set when the screen goes off, the heart rate, the lines of the diary) | watchContract.test.ts: one row of `ALLOW_BOXES` gets the new name (2.1); `askFaults`, `againFaults`, `screenFaults`, `heartFaults`, `resumeFaults` and `newDiaryLines` unchanged and green |
| MainActivity.kt, read as text by StepsPrivateTest, SelfDimTest, RestTickTest and `watchBridge.test.ts` (from the search) | The step count is never saved or sent, the dim screen, the waits of a rest, the copy of the phone's card | still works: the first questions (The step count is never saved or sent, the dim screen, the waits of a rest, the copy of the phone's card) | These four unchanged and green: no line that they name changes, and no new line names `daySteps` or `qaSteps` |
| RestAlerts.kt, WatchLayout.kt, WatchLog.kt, read as text by `r910Words.test.ts`, `d66TimedWork.test.ts`, `r638DropSet.test.ts`, `memberWords.test.ts` and `f304SteadyLine.test.ts` (from the search) | "Complete set", the late buzz, "Drop set", the words that a member must not read | still works: what the buttons of the rest card do ("Complete set", the late buzz, "Drop set", the words that a member must not read) | These five unchanged and green; `memberWordsStayPlain` of WatchLogTest gets `WatchCopy.SAVED_NEXT` (task 3.1) |
| `tickFromWatch` and `keepFirst` (JS/restDoneRun.ts) get another `fill` from `decideRestDone` (from the search) | A workout that waited, an idle workout, the set that is kept before the tick, 8 reps typed on the phone and no weight | still works: a weight that the watch showed (A workout that waited, an idle workout, the set that is kept before the tick, 8 reps typed on the phone and no weight) | r731IdleEverywhere.test.ts, r919PausedWords.test.ts, firstSetPath.test.ts (F5 and `repsTyped`), restDone.test.ts: unchanged and green; the new case of T11 |
| `fillFromSignature`, `decideQueuedTick` (JS/restDone.ts) (from the search) | A Done while the phone app is closed | still works: a weight that the watch showed (A Done while the phone app is closed) | offlineTick.test.ts and `savedFromQueue` in watchLogging.test.ts, unchanged and green: this path uses only the numbers of the card already |
| `LogUi`, `crown`, `isUse` (WatchLog.kt) (from the search) | The tip about the crown, the box that stays open for the next turn | still works: a number that they did not touch (The tip about the crown, the box that stays open for the next turn) | WatchLogTest and WatchR674Test unchanged and green: `isUse` looks at `adjust` and `rowKey` only |
| `hold` and the saved `wMine`, `rMine` (SetSender.kt) (from the search) | A set that is sent again after a new start of the watch app | still works: a number that they did not touch (A set that is sent again after a new start of the watch app) | SetSenderTest and FirstSetPathTest: the names on the watch's disk stay, so a set that the older app kept is still read |
| `values` in the row (OfflinePlan.kt, WearWire.kt, RestCard.kt, OfflineTick.kt of forge-rest) (from the search) | The row that the closed phone app makes, and the Done that it keeps | still works: a number that they did not touch (The row that the closed phone app makes, and the Done that it keeps) | Read only, nothing there changes; T15, the open row with all its numbers |
| The new words of the watch (from the search) | apps/mobile/qa, .maestro, the phone app's own words about rest alerts | none: no phone flow reads a word that this change makes or replaces; "Alarms & reminders" in `xc-6-ask-rest.yaml` and the scripts is the phone's own question, and it stays | impact-scan.txt, the last part |

**Read one by one, and nothing in them changes:** `scripts/ci/watch_dim_uat.sh`, `watch_dim_aod_off_uat.sh`, `watch_keep_screen_uat.sh` and `watch_video.sh` allow heart rate, alerts and exact alarms and save the first answers, use the one-line name "Bench Press", and find cards by their number; `watch_lock_watch.sh` reads "Dumbbell Preacher Curl", "Workout saved" and the lock words; `watch_first_open_uat.sh` knows the third question by "Turn on Alarms" and the calm page by "Start a workout", which both stay; `watch_lock_phone.sh` reads the phone only. **Store and website pictures:** no script makes them; they were taken from the pictures L01, L03, L09, L50, L58, L59, L64 and L65 of the render test (task 4.1 of `watch-no-set-number`). None of these eight changes: L58 is the rest page, which still says "Saved", and "Dumbbell Romanian Deadlift" of L59 fits in one line.

## Test cases
- **T1 (V1, V2, V3), WatchAsksTest:** `offer` gives alerts, heart rate, alarms, steps in this order; an empty set gives null; what is put off is left out. `putOff` of alerts takes the alarms too, of heart rate only itself. `noBox`: 0 and 999 yes, 1,000 and −1 no. `offerReady`: false while the first questions wait, and with nothing to offer; false with the steps question still to come (`stepsCan` true, not answered); false with no word about steps, true after 3 seconds of that; true when the watch cannot count; steps themselves only with `stepsCan` true. The four texts of `WatchCopy.offer`; none begins with "Turn on Alarms".
- **T2 (V1, V4, V6), WatchScreensRenderTest.offerOnTheCalmPage**, "07b-offer-alerts", "-heart-rate", "-alarms", "-steps", bright and dim, on each size: "offerText" whole, with its exact words, on the glass; the page as high above the middle as under it (1.5 px). **`offerWaitsWithNoJump`:** with `offerReady = false` there is no text and no click of the button, and "title", "reason" and "phoneIcon" stand at the same place as with `true` (0.5 px). **`noOfferNoButton`:** picture 07 has no node "offer", and a locked, saved, not connected, news or missing-app page has none also when `offer` is given. Bright: one node with a click; dim: none.
- **T3 (V2, V3), WatchScreensRenderTest.offeredQuestion:** heart rate, alerts, steps with `askStep = null` and `toSettings = true`: the first button says "Open settings", whole and on the glass, there is no "step"; with `false` it says "Allow".
- **T4 (V1 to V3, V5), the cloud watch:** the new checks K-offer and K-offer-tap (task 4.4).
- **T5 (V7):** WatchLayoutTest:928 with the new line, `TITLE_ALARMS`, both in `bannedMemberWordsNeverShow`; picture 09b: `words` title "Alerts on time" and the reason, whole; node "clockIcon", no "bellIcon"; negative: 09 has "Rest alerts" and "bellIcon".
- **T6 (V8), WatchScreensRenderTest.fingerAreasDoNotOverlap**, four questions on each size: the merged nodes with a click and the text "Allow" or "Open settings", and "Not now": `touchBoundsInRoot` do not overlap (1 px), each is at least 47.5 dp high, both end on the glass; dim: no click. `allowAndNotNowStandApart` unchanged and green.
- **T7 (V9), WatchLogRenderTest.longNameRest:** `mayCut` goes: "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)" (62 letters) of L21 whole, bright and dim; new "L21-long-name-rest-wide" with "WIDE GRIP MACHINE CHEST PRESS WITH SLOW MOVEMENT AND LONG PAUSE": `mayCut` for this one only, two lines, its letters also end over the digits; new "L21-long-name-rest-library" with "Single-Arm Overhead Dumbbell Extension": whole, its letters end at least 8 px over the digits, "countdown", "minus15" and "plus15" stand where L07 has them. Negative: "Dumbbell Romanian Deadlift" is one line at the place and size of today.
- **T8 (V10, V11), WatchLogRenderTest.savedWithNoRest and savedThenTheTip:** "savedLine" is "Saved · Next set", whole and on the glass; in the case "long-name" there is no "newExercise" while it shows, and after 2 seconds it is there; new case "new-short-name" ("Squat", first set after another exercise): both show. On the rest page the chip says "Saved" (tag "savedRest", new). Line 550 ("L71-saved-tip") gets the new text too. "L73-saving-then-saved" looks for the tag "savedLine" only: its code stays, its picture shows the new text.
- **T9 (V12), WatchLogRenderTest.newExerciseIsAsBrightAsDropSet:** dim picture of `newExerciseDropSet`: the brightest point inside "newExercise" is at least 0xB0, as inside "setKind".
- **T10 (V13), RestCardActionsTest:** `buttons` "Complete set", "+15s", "Skip" (and "+15s", "Skip"); a new case: the pictures of the three actions are three different ones and none is `ic_stat_forge`; the small picture of the card is `ic_stat_forge`. A tap on "+15s" sends `/forge/act/add`.
- **T11 (V14), watchLogging.test.ts**, new block "R-1274: a box that was empty on the watch": assisted and weighted, `saved(e, kilos(5), log(null, 'kg'), hintSignature(kilos(0)))` is 0 (old: 5). The case `none`: assisted, `decideRestDone` with `values: 'none'`, no weight from the watch and the hint of now 5 kg gives `{ do: 'tick', fill: null }` (old: a fill with 5 kg); asked in this way because the helper `saved` answers `undefined` for a null fill. What is stored stands in restDone.test.ts, block "the request kept for the app" (old: 5 two times):
```ts
  it('R-1274: a box of help that was empty on the watch stays empty, not the 5 kg of the workout before', () => {
    for (const values of ['0|8||', 'none']) {
      const pullUp = { ...card('a', 'Assisted Pull-up', [row('s1')], [{ weightKg: 5, reps: 8 }]), logType: 'assisted' as const };
      useActiveWorkout.setState({ hydrated: true, exercises: [pullUp] });
      start();
      pending = { workout: 1_000_000, exKey: 'a', setKey: 's1', endsAt: 0, at: 4_999_000, open: false, label: 'Assisted Pull-up, set 1', values, log: '{"w":null,"r":8,"rpe":null,"unit":"kg"}' };
      doneListener?.({ kind: 'done' });
      stop();
      expect(sets()[0]).toMatchObject({ done: true, weightKg: 0, reps: 8 });
    }
  });
```
  An open row (`values` null, no hint in the row) with an empty box of help or added weight is a tick with no fill (old: 5). `SetSenderTest`: `anEmptyBoxAtDoneIsNeverFilledByThePhone` (the row of Done with `0|8||`, and an open row; the phone then sends 5 kg) and the guard `helpTypedOnThePhoneDuringTheQuestionFillsTheEmptyBox`.
  Negative: `values` null of a normal exercise takes the hint as before; a weight typed on the phone's row wins; `weight_reps` with `none` and no weight anywhere still opens the row; the same Done 20 minutes later and from the queue give 0, as before.
- **T12 (V15), new BootReceiverTest:** each of the three system messages with a saved rest that still runs: alarm and card are back, no buzz; a rest that ended a minute ago: nothing shows, and it is deleted; another message: nothing changes; a second message right after: still one card.
- **T13 (V16), WatchLayoutTest.oneEmptyAnswerIsNotEnough:** true with one empty answer stays true, with two false; false with one empty answer stays false; one answer with a phone is true at once.

- **T14 (V17), WatchAsksTest.aButtonThatRests:** put off on day 0: after 29 days `rests` is true, after 31 days false, at exactly 30 days false; 0 (never put off) false; a clock that stands before the "Not now" false. `restKey` is null for alerts and alarms, and two different names for heart rate and steps. `theDateOfNotNowIsSavedReadAndForgotten`: the same with what the watch saves (`startRest`, `offerRests`, `forgetRest`), read again as after a new start.
- **T17 (V2, V3), WatchAsksTest.whenAndroidShowsNoBoxAnyMoreThePageLeadsToTheSettings:** `boxSaidNo` and `needsSettings` for alerts, heart rate and steps, before and after Android's last box; the alarms always, and alerts before Android 13, lead to the settings.
- **T15 (V18, V19), WatchR689Test, SetSenderTest:** `aTurnedNumberStaysWhenThePhoneSendsAnother` (WatchR689Test): 15 reps turned to 17, the phone sends 12 and then 14: 17 stays; the weight, not touched, follows from 20 to 25; a tap with no turn follows too. `aTurnedNumberIsSentAfterTheAppOpened` (SetSenderTest, with FakePhone): "bench-2" is 60 kg × 8, `dial(60.0, 10)`, the phone names it with 9 reps: the boxes say 60 × 10, and Done sends 60 × 10. `typedOnPhone` (new name, WatchR689Test): hint "22.5|8||" with 22.5 kg, and with 49.6 lb: nothing typed; with 50 lb: the weight; with 9 reps: the reps; "none" with 60 × 8: both; "0|8||" with an empty box: nothing; an open row with all its numbers, or a row with no `values`: nothing; an open row with a weight and no reps: the weight; a set with no weight box: never the weight.
 From the code review: `aTurnedWeightStaysWhenThePhoneSendsAnother` (a turned weight, kilos and pounds), `typedRepsWinOverTurnedReps`, `anotherUnitOnThePhoneTakesThePhonesWeight` (kilos to pounds and back) in WatchR689Test, and `aChangeToPoundsDuringTheQuestionNeverMakesPoundsOfKilos` in SetSenderTest. Every call of `fromPhone` in WatchR689Test names its fourth argument.
 The old case `thePhonesLaterChangeToTheSameBoxWins` keeps its expectations; its call gets the fourth argument `LogMath.typedOnPhone("{\"setKey\":\"set-2\",\"values\":\"20|15||\"}", e.copy(w = 25.0))`. The other cases of WatchR689Test keep their expectations. In `phoneSpoke` of SetSenderTest.kt:963 and FirstSetPathTest.kt:249 the call gets `LogMath.typedOnPhone(s.row, it)`, as in MainActivity.
- **T16 (task 6.4), helpArticles.test.mjs,** new test 'R-1274: the watch article says where rest alerts, heart rate and steps are turned on again': the text has 'one button turns rest alerts, heart rate or steps on', '"Skip"', '"Add Gym right now"', 'Health Connect' and '"Sleep and workouts"'.

**Red first.** The first commit holds only tests that use names which exist today, so everything compiles and each red has one cause.

| Check | In the first commit |
|---|---|
| ci.yml, job `mobile`, step "Typecheck (mobile)"; the jobs `check`, `panel`, `journeys`, `database`, `razorpay-test-mode` | Green |
| ci.yml, job `mobile`, step "Unit tests (mobile)", and job `mobile-zones` | Red: T11 (three cases of watchLogging.test.ts, one of restDone.test.ts). Its negative cases and all others green |
| ci.yml, job `watch-tests`, and wear-build.yml, job `build` | Red: T5 (the line in WatchLayoutTest as a text, picture 09b), T6, T7, T8 (the text and the long name; not the tag "savedRest"), T9, T10, T15 (the two cases about a turned number). Green: T12, a guard for code that is right today |
| wear-build.yml, job `uat` | Not started: it needs `build` |

T1, T2, T3, T13, T14, `typedOnPhone` of T15, `TITLE_ALARMS` and the tag "savedRest" need new names, so they come with their code; T16 comes with its article. That today's calm page has no button is shown by picture 07 of wear-build 51692593063.

**User states.**

| State | What happens |
|---|---|
| New member | The first questions as today (V7 for the third). No button before all are answered |
| "Not now" on the first day | V1, V2 |
| "Not now" on a page that the button opened | V2, V17 |
| A number turned on the watch, then MettleUp opens on the phone (its row changes one or two times) | V18 |
| A number typed on the phone after the turn | V19 |
| The phone changes between kilos and pounds after the turn | V20 |
| Refused two times in the watch's box | The page says "Open settings" (V3) |
| Switched off later in the watch's settings | V1, V3 |
| Everything allowed; no heart sensor; a watch that cannot count steps | V4 |
| Watch away from the phone; no MettleUp on the phone | "Phone not connected" and "Get MettleUp on your phone" as today, no button; still works: the other pages with no workout open |
| A workout is open, or opens now | V5 |
| Locked member (no Plus), or the newest workout was locked | No button (V4) |
| Dim screen | V6, V12 |
| kg and lb; app open, closed, just started, late | V14 |
| The watch restarts in a rest | V15 |
| Signed out, no gym, plan expired, slow network | The same pages: nothing here goes over the internet |

**Pictures that change** (384, 450 and 480 px, bright and dim): 07b new, 08, 09, 09b, 21, 22-apart, L21 (also the wide name), L71, L73-saving-then-saved. Dim only: L69 and each dim page with "New exercise". Pictures that must not change: 07, 12, 13, 14, 17, 20, L07, L72.

**Cloud runs:** wear-build.yml 2 times and ci.yml 2 times (red, then the whole branch), watch-feel.yml 1 time with `part=rest` on the APK of the second wear-build. **Unproven in the cloud:** the look of the rest card on the watch face of a real watch (the drawing is the watch's own), a real wet finger. **His 1-minute check after the release:** say "Not now" on the watch, tap "Turn on rest alerts" on the calm page, and look at the rest card on the watch face.
