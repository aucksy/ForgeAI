# Design: watch-small-faults-3
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`, WEARRES = `apps/mobile/android/wear/src/main/res/drawable`, JS = `apps/mobile/src/tracker/services`.

**Base.** Line numbers are of fd1d5a83d (branch `watch-small-faults-3` in `D:/Apps/ForgeAI/wt-watch-small`; all three older watch batches are in it). Sizes in px are of the design of 456 px; on the smallest watch (384 px, 192 dp) 1 px is 0.42 dp, on the watch of 450 px 0.49 dp.

**Nothing was built or run for this plan.** Text widths were measured with the app's own font files and a script; places on the page were summed from the code. The pictures of task 6.1 show whether the sums are right.

## 1. The causes, in the code
1. **"Not now" for ever.** `refreshAsks` (WEAR/MainActivity.kt:1214-1221) shows a question only while its key is not saved; `answered`, `skipAlerts` and `stepsAnswered` save it for good, and no other page opens `PermissionScreen`. With notifications off the watch has no rest card, no "Workout started" card and no "Rest over" card; without heart rate the rest has no number. `NothingOpenScreen` (WEAR/WatchScreens.kt:922) has free room under its two texts.
2. **The third question borrows the second.** `PermissionScreen` (WEAR/WatchScreens.kt:1153-1162): `alarmOnly` changes only the reason and the word on the button; title and bell are those of the alerts.
3. **Finger areas.** Both buttons are 52 px high with 24 px between (WEAR/WatchScreens.kt:1189-1210): 21.9 dp and 10.1 dp on the smallest watch. Android makes each finger area 48 dp by itself, equally up and down, so they lie about 16 dp over each other, and the nearer button wins only by a rule that nobody sees.
4. **Long name in the rest.** `RestScreen` (WEAR/LogScreens.kt:877-880): `maxWidth = 280f, maxLines = 1, minSize = 16f`. Of the 401 names of the library 5 are wider than 280 px at 16 px: Single-Arm Overhead Dumbbell Extension (318), Single-Arm Overhead Cable Extension, Seated Overhead Dumbbell Extension, Single-Arm Lying Dumbbell Extension, Standing Barbell Overhead Extension (282 to 290); plus the member's own long names.
5. **"Saved" on the set page.** `SavedChip` (WEAR/LogScreens.kt:532-547) has one text for two pages. On the rest page it stands over a countdown, on the set page over the numbers of the next set.
6. **"New exercise" when dim.** WEAR/LogScreens.kt:671: `if (ambient) ink.grey else ink.acc`; "Drop set" gets `ink.ink`.
7. **Rest card.** WEAR/RestAlerts.kt:236-238: `R.drawable.ic_stat_forge` for all three actions, "+15 s" where the rest page says "+15s" (`WatchCopy.PLUS_15`). **The one second:** the rest page rounds up (`RestText.secondsLeft`, WEAR/RestText.kt:11-15): with 83,500 ms left it shows 1:24. The card and the chip only give the end to Android (`setWhen(r.endsAt)`, :228) and to Google's library (`Status.TimerPart(zero)`, :244). If they cut the part of a second they show 1:23 in the same moment. That cut is in their code, not in ours, and there is no source of it on this laptop. So it is **not proven, and not changed**. A cheap proof for another day: one test that calls `TimerPart.getText` with 83,500 ms; if it says 1:23, the card gets an end that is 999 ms after the real one.
8. **The empty box (a wrong weight is saved).** JS/restDone.ts:371: for a Done under 10 minutes old `hint` is the hint of now (`fillFor`). When the watch sent no weight, `watchFill` (:103-112) returns that hint whole. The case: an assisted pull-up, 5 kg of help in the workout before, all sets at the top; the target is now no help (rule `A2zero`, src/tracker/engine/progression.ts:966-974). `shownValues` (JS/setEntry.ts:69-74) shows no box for 0 on an assisted or weighted exercise, so the watch shows an empty box and sends no weight. MettleUp starts on the phone, the targets are not back yet, the hint of now is the 5 kg of the workout before, and 5 kg of help is saved. The same for a weighted pull-up whose new target is 0. Checked and right today: the app open for a while (hint of now = the target), the app closed (`decideQueuedTick` uses the numbers of the card), a late Done (`fillFromSignature`).
9. **Tests that are missing.** `BootReceiver.onReceive` is called by no test (only `WatchState.recover` behind it, WatchLinkTest R5 to R7). The rule of the two empty checks stands inside `checkPhone` (WEAR/MainActivity.kt:1270-1285), where no test reaches it.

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
      .padding(horizontal = px.dp(24f))
      .testTag("offer"),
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
```
- New functions after `skipAlerts`:
```kotlin
  /** R-1274: what the calm page may offer: off, and its first question is answered (or Android never had one). */
  private fun refreshOffers() {
    val now = mutableSetOf<WatchAsks.Offer>()
    if (!notificationsOn() && !needNotifAsk()) now += WatchAsks.Offer.ALERTS
    if (!hasHeartPermission() && asked(KEY_ASKED_HR) && packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_HEART_RATE)) {
      now += WatchAsks.Offer.HEART_RATE
    }
    if (!exactAllowed && !needExactAsk()) now += WatchAsks.Offer.ALARMS
    if (!hasStepsPermission() && stepsAsked() && stepsCan == true) now += WatchAsks.Offer.STEPS
    off = now
    if (offered?.let { it !in now } == true) offered = null // it is on now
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

  /** "Not now" on that page, or "no" in the watch's own box: back to the calm page, with the next thing or none. */
  private fun skipOffer() {
    val what = offered ?: return
    later = WatchAsks.putOff(later, what)
    offered = null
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

  /** The watch's own box answered. Android showed none ([WatchAsks.noBox]): the page stays and says "Open settings". */
  private fun offerAnswered(on: Boolean) {
    if (offered == null) return
    when {
      on -> offered = null
      WatchAsks.noBox(SystemClock.elapsedRealtime() - boxAt) -> offerSettings = true
      else -> skipOffer()
    }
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
    skipOffer() // never a button that does nothing
  }
```
- `refreshOffers()` is called at the end of `refreshAsks()` (:1221), at the end of `stepsAnswered()` (:1391), at the end of `onStepsLost()` (:1415), and in `onCan` of `StepCount`: `onCan = { stepsCan = it; refreshOffers() }`.
- `mayOpenBox()` sets `boxAt = SystemClock.elapsedRealtime()` before its `return true`.
- `private fun askNotifications(): Boolean`: the inner part of `allowNotifications` (:1476-1484) moves here: `if (!mayOpenBox()) return true`, the launch and `return true`, and in the catch `boxOpen = false`, the log line, `return false`. `allowNotifications` then says `if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !prefs().getBoolean("notifBlocked", false) && askNotifications()) return`. It does what it did.
- In the `catch` of `requestAll` and of `allowSteps`, as the last line: `if (offered != null) offerSettings = true`.
- The three answers (:251-287), as their last line: `offerAnswered(hrAllowed)`, `offerAnswered(notificationsOn())`, `offerAnswered(stepsAllowed)`. In `askStepsPermission` before `stepsAnswered()`: `if (!stepsAllowed) prefs().edit().putBoolean("stepsBlocked", !shouldShowRequestPermissionRationale(Manifest.permission.ACTIVITY_RECOGNITION)).apply()`.
- In `setContent`, after `askNow` (:409):
```kotlin
      // R-1274: the calm page's one offer. Never beside a question that still comes by itself in this opening.
      val stepsSoon = !asksHere && stepsCan == true && !stepsAllowed && !stepsAsked()
      val offer = if (!calm || askHeartRate || askAlerts || stepsSoon) null else WatchAsks.offer(off, later)
      val openedOffer = offered.takeIf { calm }
      val hrAsk = (askHeartRate && askNow) || openedOffer == WatchAsks.Offer.HEART_RATE
      val alertsAsk = (askAlerts && askNow) || openedOffer == WatchAsks.Offer.ALERTS || openedOffer == WatchAsks.Offer.ALARMS
      val stepsAsk = (askSteps && !asksHere) || openedOffer == WatchAsks.Offer.STEPS
      val alarmOnly = if (openedOffer != null) openedOffer == WatchAsks.Offer.ALARMS else alertsAlarmOnly
      LaunchedEffect(calm) {
        if (!calm && !boxOpen) {
          offered = null
          later = emptySet()
        }
      }
```
 The three old lines `hrAsk`, `alertsAsk`, `stepsAsk` go.
- `LaunchedEffect(snap.workoutActive)` (:392): when true also `offered = null` and `later = emptySet()`. `onStop` (:832): `if (!boxOpen) { offered = null; later = emptySet() }`.
- `DisposableEffect(question, alarmOnly, openedOffer, offerSettings)`: also when the page changes to "Open settings" no touch counts for half a second.
- **The button stands where Done comes.** It is drawn from 304 to 361 px, and Done of the set page begins at 304 px (`LogLayout.BUTTON_TOP`). A finger on its way to the button must not log the first set. So after the effect above:
```kotlin
      // R-1274: the calm page's button stands where Done comes: for a moment after it goes, no new touch counts.
      val offerShows = offer != null && askNow && openedOffer == null
      DisposableEffect(offerShows) { onDispose { if (offerShows) dropTouches() } }
```
- `WatchScreen(…)`: `alertsAlarmOnly = alarmOnly`, `askStep = if (openedOffer != null) null else askStep`, `offer = offer`, `offerReady = askNow`, `onOffer = { offer?.let(::openOffer) }`, `toSettings = openedOffer != null && offerSettings`; the six answers: `onAllowHeartRate = if (openedOffer != null) ::allowOffer else ::allowHeartRate`, the same for alerts and steps, and `::skipOffer` for the three "Not now".

`WatchAsks.answered` counts only keys that are new, so an answer on such a page changes no number and no saved answer.

### 2.2 The third question (point I)
WEAR/WatchLayout.kt: `const val TITLE_ALARMS = "Alerts on time"`; `REASON_ALARMS = "Turn on Alarms & reminders so the buzz is not late."` (two lines, 320 of 328 px). WEAR/WatchScreens.kt, `PermissionScreen`: `alarmOnly -> WatchCopy.TITLE_ALARMS` before `else`, and before the bell `else if (alarmOnly) StrokeIcon(px.dp(34f), "clockIcon", "clock", pal.accent) { strokeIcon(listOf(IconPath(CLOCK_FACE, pal.accent), IconPath(CLOCK_HANDS, pal.accent)), 1.7f, StrokeCap.Round, StrokeJoin.Round) }` with `private const val CLOCK_FACE = "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0 -18z"` and `CLOCK_HANDS = "M12 7.5V12l3 2"` beside `BELL_BODY` (:888).

### 2.3 Two finger areas that never meet (point F)
Both buttons get `PILL_H` (56 px). The free space between them stays 24 px. Each finger area is 48 dp: Allow's goes up, "Not now"'s goes down, and they meet in the middle of the free space.
```kotlin
/** R-1274: the finger area goes [up] and [down] past the drawn button; the place on the page stays that of the button. Put `clickable` right after it and `padding(top = up, bottom = down)` after that. */
private fun Modifier.fingerArea(up: Dp, down: Dp): Modifier = layout { inner, limits ->
  val u = up.roundToPx()
  val d = down.roundToPx()
  val p = inner.measure(limits.offset(vertical = u + d))
  layout(p.width, (p.height - u - d).coerceAtLeast(0)) { p.place(0, -u) }
}
```
In `PermissionScreen`: `val half = px.dp(12f)`, `val reach = (48.dp - px.dp(PILL_H) - half).coerceAtLeast(0.dp)`. The Column gets `spacedBy(px.dp(24f))` in place of 8. Allow: `Modifier.padding(top = px.dp(8f)).fingerArea(reach, half).fillMaxWidth().then(click).padding(top = reach, bottom = half)`; "Not now": `Modifier.fingerArea(half, reach).fillMaxWidth().then(click).padding(top = half, bottom = reach)` (its `padding(top = 16)` goes). Inside each stands the drawn button as today, without its `clickable`: `Box(Modifier.height(px.dp(PILL_H)).widthIn(min = px.dp(184f)).fillMaxWidth().clip(Pill)…testTag("allow"))`. The dim page has no `clickable`.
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
WEAR/LogScreens.kt, `RestScreen` (:877-881): `val one = fitsOneLine(top, px, 16f, FontWeight.Bold, -0.01f, 280f)`. When `one`: exactly the line of today. Otherwise `Centered(px, LogLayout.REST_NAME_TWO_TOP)` with `Line(top, px, 17f, <the same weight and ink>, spacing = -0.01f, lineHeight = 1.1f, maxWidth = 248f, maxLines = 2, balanced = true, tag = "restExercise", minSize = 16f)`; `const val REST_NAME_TWO_TOP = 97.7f` in `LogLayout`, with the comment "the first capitals stand where those of one line stand". The second line's letters end at about 138 px, the digits begin at about 152 px and −15s/+15s at 137 px, outside of the 248 px in the middle. A name of up to about 60 letters is whole.
The older rest page (`RestTimerScreen`, for old phone apps) does not change.

### 2.5 "Saved · Next set" and "New exercise" (points G and H)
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
    // R-1274: a box that the watch showed empty stays empty; the hint of now counts only when the card carried no numbers.
    // Late: only the numbers that the watch showed, as for a queued tick; the hint of now can be another one.
    const hint = late ? shown : shown ?? fillFor(ex, s.key);
    // R-1179: the box was made from the hint that the card carried; after a cold start the hint of now is last session's.
    const kg = rowKg(s, req.values != null ? shown : hint, lt);
```
A number that the member typed in the row on the phone still wins (`tickValues`). `weight_reps` with an empty box carries `none`, so it still opens the row ("weight missing") and never saves 0 kg.

### 2.8 The two rules that had no test (point E)
- New WEARTEST/BootReceiverTest.kt, no app code.
- WEAR/WatchLayout.kt, `PhoneApp`: `/** R-1274: is the phone there after one more answer? One empty answer changes nothing. PURE. */ fun connected(before: Boolean, empty: Int): Boolean = empty == 0 || (before && empty < 2)`. `checkPhone`: `emptyChecks = PhoneApp.emptyInARow(emptyChecks, nodes.isNotEmpty())`, `phoneConnected = PhoneApp.connected(phoneConnected, emptyChecks)`, `if (nodes.isNotEmpty()) checkPhoneApp()`. The same answers as today.
- **Left out of FN-A8-watch-app-2-06:** "the phone comes back while a new set arrives". It needs a real Data Layer with two devices, which the cloud watch does not have.

## 3. Source of truth and known limits
- **What is on or off** is always read from the watch itself, at each start of the page and after each answer. MettleUp saves no "wants alerts".
- **"Not now" on an opened page** holds until MettleUp leaves the screen. It is not saved.
- **A slow watch:** when Android refuses without a box and needs more than one second for it, the page closes as after "Not now". At the next tap the saved "blocked" word makes the page say "Open settings".
- **Android 12 and older (Wear OS 3):** alerts need no question there; switched off in the settings they are offered with "Open settings".
- **The first question about heart rate** still comes on a watch with no heart sensor, as today; only the offer looks for the sensor.
- **Alarms & reminders off** make a buzz late only when MettleUp is closed and nothing else keeps it awake (R-1171, design 5). So it is offered after alerts and heart rate.
- **The heart sensor** is read from the watch's own list of features. I could not prove that each watch with a sensor names it there; a watch that does not gets no "Turn on heart rate".
- **A name over about 60 letters** can still end in "…" in the rest.

## Who sees what
| Role | What they see | What they do not see |
|---|---|---|
| Member with everything on | The calm page as today; "Saved · Next set"; whole names; new pictures on the rest card | The button |
| Member who said "Not now" or switched something off | One quiet button on the calm page, one thing at a time | A question that comes by itself; a button in a workout |
| New member | The first questions as today, the third with its own title; no button before all of them are answered | |
| Member without MettleUp Plus (locked) | "Needs MettleUp Plus", as today | The button: the locked watch uses none of these things |
| Gym owner, staff, trainer, HQ | Nothing new | |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member turns rest alerts on, on the watch | The phone's rest card | With alerts on, the phone's card is not copied to the watch any more (`Bridging.sync`, called by `afterNotificationChange`) | Android's own copy rule on the watch | At once |
| Member taps Done with an empty weight box | Their phone | The set ticked, with no added weight or help | The Done message of today | 2 seconds |
| New watch app, older phone app | The member | All watch parts work; the empty box is filled as before (that repair is in the phone app) | | |
| Older watch app, new phone app | The member | The empty box is right; the watch looks as before. The older watch sends the same message | | |
| Gym, trainer, HQ | Nobody | Nothing | None: no gym data changes | |

## Impact map
Made by reading the files named here. The main chat runs the impact scan before the build; task 1.2 says what the builder does with its list.

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `refreshAsks`, `allowNotifications`, `mayOpenBox`, the three answers (MainActivity.kt) | The first questions, a workout that closes the box, the question about steps, `Bridging.sync` | still works: the first questions (also a workout that closes the box, the question about steps, and the copy rule of the phone's card, `Bridging.sync`) | WatchAsksTest, BridgingSyncTest; K-ask-first to K-ask-settings on the cloud watch |
| `NothingOpenScreen` | The calm page with nothing off | still works: the calm page with nothing off | WatchScreensRenderTest 07 |
| `ScreenSelector` input (`hrAsk`, `alertsAsk`, `stepsAsk`) | "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone", the lock page | still works: the other pages with no workout open ("Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone", the lock page) | WatchScreensRenderTest 12, 13, 14, 17, 20; WatchLayoutTest |
| `PermissionScreen` | Heart rate, rest alerts, Alarms & reminders, steps | still works: "Not now" as a button (Heart rate, rest alerts, Alarms & reminders, steps) | WatchScreensRenderTest 08, 09, 09b, 21, `allowAndNotNowStandApart` |
| `RestScreen`, the name | Short names, "All sets done", "Saved" in the rest, countdown, −15s/+15s, heart rate and steps | still works: the rest page (short names, "All sets done", "Saved" in the rest, countdown, −15s/+15s, heart rate and steps) | WatchLogRenderTest L07, L21, the F378 cases; RestTapTest |
| `SavedChip`, `KindLine` in `NextSetScreen` | "Saving…", the tip, "Warm-up", "Drop set", "Previous workout …", "Set reps first" | still works: Done with no rest ("Saving…", the tip, "Warm-up", "Drop set", "Previous workout …", "Set reps first") | WatchLogRenderTest L01 to L05, L26, L67 to L73; SetSenderTest |
| The words of the set page | `d_is` in scripts/ci/watch_feel.sh | still works: Done with no rest (`d_is` in scripts/ci/watch_feel.sh) | Task 3.2: the check of `d_is` with a saved page; K-ask-first and part D on the cloud watch |
| `KindLine` | "Rest over" | still works: Done with no rest (also "Rest over") | WatchLogRenderTest L72; its call does not change |
| `showLive` (RestAlerts.kt) | What each button does, the chip on the watch face, the card without "Complete set" | still works: what the buttons of the rest card do (What each button does, the chip on the watch face, the card without "Complete set") | RestCardActionsTest, WatchLinkTest |
| `decideRestDone` (restDone.ts) | Done from the phone's rest card, Done from the watch open, closed or late, pounds, records and the next target | still works: a weight that the watch showed (Done from the phone's rest card, Done from the watch open, closed or late, pounds, records and the next target) | watchLogging.test.ts, restDone.test.ts, firstSetPath.test.ts |
| `checkPhone`, `emptyChecks` | "Phone not connected", the 3-second second look, "Get MettleUp on your phone" | still works: the link to the phone ("Phone not connected", the 3-second second look, "Get MettleUp on your phone") | WatchLayoutTest, WatchLinkTest (the cases of `PhoneApp`), WatchScreensRenderTest 12 |
| The words "Not now", "Open settings" | apps/mobile/qa, .maestro, the website, help articles | still works: "Not now" as a button (apps/mobile/qa, .maestro, the website, help articles) | The words do not change; no phone test reads the watch's page |
| The word "+15 s" | The phone's own card, apps/mobile/qa/notif.py | still works: what the buttons of the rest card do (The phone's own card, apps/mobile/qa/notif.py) | Only the watch's card changes; RestWordsTest unchanged and green |

## Test cases
- **T1 (V1, V2, V3), WatchAsksTest:** `offer` gives alerts, heart rate, alarms, steps in this order; an empty set gives null; what is put off is left out. `putOff` of alerts takes the alarms too, of heart rate only itself. `noBox`: 0 and 999 yes, 1,000 and −1 no. The four texts of `WatchCopy.offer`; none begins with "Turn on Alarms".
- **T2 (V1, V4, V6), WatchScreensRenderTest.offerOnTheCalmPage**, "07b-offer-alerts", "-heart-rate", "-alarms", "-steps", bright and dim, on each size: "offerText" whole, with its exact words, on the glass; the page as high above the middle as under it (1.5 px). **`offerWaitsWithNoJump`:** with `offerReady = false` there is no text and no click of the button, and "title", "reason" and "phoneIcon" stand at the same place as with `true` (0.5 px). **`noOfferNoButton`:** picture 07 has no node "offer", and a locked, saved, not connected, news or missing-app page has none also when `offer` is given. Bright: one node with a click; dim: none.
- **T3 (V2, V3), WatchScreensRenderTest.offeredQuestion:** heart rate, alerts, steps with `askStep = null` and `toSettings = true`: the first button says "Open settings", whole and on the glass, there is no "step"; with `false` it says "Allow".
- **T4 (V1 to V3, V5), the cloud watch:** the new check K-offer (task 4.4).
- **T5 (V7):** WatchLayoutTest:928 with the new line, `TITLE_ALARMS`, both in `bannedMemberWordsNeverShow`; picture 09b: `words` title "Alerts on time" and the reason, whole; node "clockIcon", no "bellIcon"; negative: 09 has "Rest alerts" and "bellIcon".
- **T6 (V8), WatchScreensRenderTest.fingerAreasNeverMeet**, four questions on each size: the merged nodes with a click and the text "Allow" or "Open settings", and "Not now": `touchBoundsInRoot` do not overlap (1 px), each is at least 47.5 dp high, both end on the glass; dim: no click. `allowAndNotNowStandApart` unchanged and green.
- **T7 (V9), WatchLogRenderTest.longNameRest:** `mayCut` goes: the 62-letter name of L21 whole, bright and dim; new "L21-long-name-rest-library" with "Single-Arm Overhead Dumbbell Extension": whole, its letters end at least 8 px over the digits, "countdown", "minus15" and "plus15" stand where L07 has them. Negative: "Dumbbell Romanian Deadlift" is one line at the place and size of today.
- **T8 (V10, V11), WatchLogRenderTest.savedWithNoRest and savedThenTheTip:** "savedLine" is "Saved · Next set", whole and on the glass; in the case "long-name" there is no "newExercise" while it shows, and after 2 seconds it is there; new case "new-short-name" ("Squat", first set after another exercise): both show. On the rest page the chip says "Saved" (tag "savedRest", new).
- **T9 (V12), WatchLogRenderTest.newExerciseIsAsBrightAsDropSet:** dim picture of `newExerciseDropSet`: the brightest point inside "newExercise" is at least 0xB0, as inside "setKind".
- **T10 (V13), RestCardActionsTest:** `buttons` "Complete set", "+15s", "Skip" (and "+15s", "Skip"); a new case: the pictures of the three actions are three different ones and none is `ic_stat_forge`; the small picture of the card is `ic_stat_forge`. A tap on "+15s" sends `/forge/act/add`.
- **T11 (V14), watchLogging.test.ts**, new block "R-1274: a box that was empty on the watch": assisted and weighted, `saved(e, kilos(5), log(null, 'kg'), hintSignature(kilos(0)))` is 0 (old: 5). Through `tickFromWatch` in restDone.test.ts: the stored row has 0. Negative: `values` null gives 5 as before; a weight typed on the phone's row wins; `weight_reps` with `none` and no weight anywhere still opens the row; the same Done 20 minutes later and from the queue give 0, as before.
- **T12 (V15), new BootReceiverTest:** each of the three system messages with a saved rest that still runs: alarm and card are back, no buzz; a rest that ended a minute ago: nothing shows, and it is deleted; another message: nothing changes; a second message right after: still one card.
- **T13 (V16), WatchLayoutTest.oneEmptyAnswerIsNotEnough:** true with one empty answer stays true, with two false; false with one empty answer stays false; one answer with a phone is true at once.

**Red first.** The first commit holds only tests that use names which exist today, so everything compiles and each red has one cause.

| Check | In the first commit |
|---|---|
| ci.yml, job `mobile`, step "Typecheck (mobile)"; the jobs `check`, `panel`, `journeys`, `database`, `razorpay-test-mode` | Green |
| ci.yml, job `mobile`, step "Unit tests (mobile)", and job `mobile-zones` | Red: T11 (two cases of watchLogging.test.ts, one of restDone.test.ts). Its negative cases and all others green |
| ci.yml, job `watch-tests`, and wear-build.yml, job `build` | Red: T5 (the line in WatchLayoutTest as a text, picture 09b), T6, T7, T8 (the text and the long name; not the tag "savedRest"), T9, T10. Green: T12, a guard for code that is right today |
| wear-build.yml, job `uat` | Not started: it needs `build` |

T1, T2, T3, T13, `TITLE_ALARMS` and the tag "savedRest" need new names and come with their code. That today's calm page has no button is shown by picture 07 of wear-build 51692593063.

**User states.**

| State | What happens |
|---|---|
| New member | The first questions as today (V7 for the third). No button before all are answered |
| "Not now" on the first day | V1, V2 |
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

**Pictures that change** (384, 450 and 480 px, bright and dim): 07b new, 08, 09, 09b, 21, 22-apart, L21, L71. Dim only: L69 and each dim page with "New exercise". Pictures that must not change: 07, 12, 13, 14, 17, 20, L07, L72.

**Cloud runs:** wear-build.yml 2 times and ci.yml 2 times (red, then the whole branch), watch-feel.yml 1 time with `part=rest` on the APK of the second wear-build. **Unproven in the cloud:** the look of the rest card on the watch face of a real watch (the drawing is the watch's own), a real wet finger. **His 1-minute check after the release:** say "Not now" on the watch, tap "Turn on rest alerts" on the calm page, and look at the rest card on the watch face.
