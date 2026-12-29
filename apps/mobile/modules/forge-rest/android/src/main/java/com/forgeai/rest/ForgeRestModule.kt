package com.forgeai.rest

import android.content.Context
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JS side of the rest card (v0.26.1). Sync functions, so calls land in the order JS makes them.
 *  - show(startedAt, endsAt, next) — a rest started or moved in the app;
 *  - clear(dismissOver)            — skipped in the app, or the workout ended;
 *  - getState()                    — the rest as the card knows it ({ endsAt: 0 } = none); first
 *                                    settles a rest that ended while the app was away;
 *  - takeOpenRequest()             — true once if the app was opened from a rest alert.
 * Phase 2, packet D (D8, RT-02, RT-05, RT-08, RT-12):
 *  - canScheduleExact() / openExactAlarmSettings()      — "Alarms & reminders";
 *  - notificationsEnabled() / openNotificationSettings() — ForgeAI's notifications;
 *  - is24Hour(), ringerMode() (0 silent, 1 vibrate, 2 normal), setRingThroughDnd(on).
 *  - ringIfMuted(channelId)        — R-590: play the phone's notification sound for a message just posted
 *                                    when the phone took that channel's sound ([AlertRing]).
 * R-1136 (24 Dec 2026):
 *  - openChannelSettings(id)       — the phone's page of one kind of alert;
 *  - phoneTakesSound()             — OPPO, OnePlus, realme: the app rings for a gym message itself.
 * Phase 6 ("Done" on the card and on "Rest is over"):
 *  - setDoneTarget(workout, exKey, setKey, open, values) — the row the next card's Done ticks
 *                                    (exKey null = no Done) and its grey hint; called just
 *                                    before show();
 *  - takePendingDone()             — the kept Done tap, once ({ workout, exKey, setKey, endsAt,
 *                                    at, open, label, values, log } or null);
 *  - peekPendingDone()             — the same map, only looked at: the tap stays kept (R-1164);
 *  - postDoneNote(title, text)     — a quiet note that opens the app (a tap it could not act on);
 *  - doneSettled()                 — the app acted on the Done tap: its broadcast may end.
 * 13 Oct 2026 (the live workout card, Hevy's):
 *  - showWorkoutCard(title, text, image, done) — post or update it ([WorkoutCard]); `done` is a
 *                                    JSON object { workout, exKey, setKey, open, values, label }
 *                                    for "Complete set", or null (no button);
 *  - hideWorkoutCard(title, text, image, done) — keep its words but take it down: a rest runs
 *                                    (ONE workout notification at a time; it comes back when the
 *                                    rest and "Rest is over" are gone);
 *  - clearWorkoutCard()            — the workout ended (or is being edited).
 * v0.37.1 (notification audit):
 *  - showWorkoutCard / hideWorkoutCard take a 5th argument, `plan` (JSON, livePlan.ts): the sets
 *    ahead, so a tap with the app closed works on the phone ([OfflineTick]);
 *  - peekQueuedTicks()             — those taps' ticks (JSON array), only looked at (R-1175);
 *  - keepQueuedTick(tick)          — a Done that the open app ticks now waits there too, until its save (R-1175);
 *  - forgetQueuedTicks(ticks)      — the app saved these, or will not save them: they go (R-1175);
 *  - setRestAllDone(on)            — the next rest follows the last set (before show());
 *  - dismissRestOver()             — an old "Rest is over" goes, the live card is back;
 *  - setAccent(hex)                — the gym's accent for both cards.
 * R-55 (22 Oct 2026):
 *  - showWorkoutCard / hideWorkoutCard take a 6th argument, `clock` (JSON {base} running or
 *    {paused} ms, liveClock.ts): the workout time in the live card's header;
 *  - setRestSound(id)              — the "Rest is over" sound: "forge" (default), "bell", "beep", "whistle".
 * C5 audit (16 Oct 2026):
 *  - restBell()                    — "native" (the app-open "Rest is over" rings itself, at
 *                                    notification volume), "hold" (Do Not Disturb holds it, and
 *                                    "Ring through" is off) or "app" (the app's own bell, as before).
 * R-1161 (the watch follows the phone):
 *  - setWatchOpen(on)              — "Open MettleUp on my watch"; setWatchWorkout(startedAt) — the live
 *                                    workout's start time, just before showWorkoutCard / hideWorkoutCard.
 * R-1270:
 *  - clearWatch()                  — "Erase all data": the watch forgets its copy too (WearSync.clearWatch).
 * F67 (Install the watch app from the phone), async:
 *  - watchAppState()               — "none" | "installed" | "missing" | "unknown" (WearSync.watchAppState);
 *  - installOnWatch()              — opens the watch's Play Store on MettleUp: "opened" | "installed" |
 *                                    "none" | "failed" | "unknown" (WearSync.installOnWatch).
 * Watch update ready (10 Nov 2026), async:
 *  - watchVersions()               — JSON of every connected watch's app version (WearSync.watchVersions);
 *  - updateOnWatch(nodeId)         — the watch's Play Store on MettleUp ("" = every watch with the app).
 * Events: onRestChange { kind: "add" | "skip" | "end" | "done", endsAt, startedAt }, onOpenWorkout.
 */
class ForgeRestModule : Module() {
  private val ctx: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("ForgeRest")
    Events("onRestChange", "onOpenWorkout")

    OnCreate {
      // C5 review: which watch is there, asked at app start so the first rest's card has the answer.
      ctx?.let { WearSync.probeWatch(it) }
      RestCard.listener = { kind, endsAt, startedAt ->
        try {
          sendEvent("onRestChange", mapOf("kind" to kind, "endsAt" to endsAt.toDouble(), "startedAt" to startedAt.toDouble()))
        } catch (_: Exception) {
          // JS went away meanwhile; it reads getState() when it comes back.
        }
      }
    }

    OnDestroy {
      RestCard.listener = null
    }

    OnNewIntent { intent ->
      // Phase 6: an "open" Done (a row with nothing to save) brought the app up: keep it for JS.
      val c = ctx
      if (c != null && RestCard.captureDoneIntent(c, intent)) {
        try {
          sendEvent("onRestChange", mapOf("kind" to "done", "endsAt" to 0.0, "startedAt" to 0.0))
        } catch (_: Exception) {
          // JS reads it with takePendingDone when it comes back.
        }
      }
      if (intent.getBooleanExtra(RestCard.EXTRA_OPEN, false)) {
        intent.removeExtra(RestCard.EXTRA_OPEN)
        try {
          sendEvent("onOpenWorkout", mapOf<String, Any?>())
        } catch (_: Exception) {
          // ignore
        }
      }
    }

    Function("show") { startedAt: Double, endsAt: Double, next: String? ->
      val c = ctx ?: return@Function false
      RestCard.show(c, startedAt.toLong(), endsAt.toLong(), next)
      true
    }

    Function("setQuiet") { quiet: Boolean ->
      val c = ctx ?: return@Function false
      RestCard.setQuiet(c, quiet)
      true
    }

    Function("clear") { dismissOver: Boolean ->
      val c = ctx ?: return@Function false
      RestCard.clear(c, dismissOver)
      true
    }

    Function("getState") {
      val c = ctx
      // The app is back: a rest that ended while it was away is alerted or settled now (RT-01).
      if (c != null) RestCard.settle(c)
      // ...and a running one's alarm is set again, exact if "Alarms & reminders" was just allowed.
      if (c != null) RestCard.rearm(c)
      // ...and with no rest or "Rest is over" left (tapped, timed out), the live workout card is back.
      if (c != null) WorkoutCard.restore(c)
      // C5-3: which watch is there (the countdown's channel).
      if (c != null) WearSync.probeWatch(c)
      val r =if (c != null) RestCard.load(c) else null
      mapOf(
        "endsAt" to (r?.endsAt ?: 0L).toDouble(),
        "startedAt" to (r?.startedAt ?: 0L).toDouble(),
        "next" to r?.next,
      )
    }

    Function("canScheduleExact") {
      val c = ctx ?: return@Function true
      RestCard.canScheduleExact(c)
    }

    Function("openExactAlarmSettings") {
      val c: Context = appContext.currentActivity ?: ctx ?: return@Function false
      RestCard.openExactAlarmSettings(c)
    }

    Function("notificationsEnabled") {
      val c = ctx ?: return@Function true
      RestCard.notificationsEnabled(c)
    }

    Function("openNotificationSettings") {
      val c: Context = appContext.currentActivity ?: ctx ?: return@Function false
      RestCard.openNotificationSettings(c)
    }

    // Rest-alert audit (11 Oct 2026): what else can keep "Rest is over" quiet (shown only when it does).
    Function("alertChannelState") {
      val c = ctx ?: return@Function "ok"
      RestCard.alertChannelState(c)
    }

    Function("backgroundRestricted") {
      val c = ctx ?: return@Function false
      RestCard.backgroundRestricted(c)
    }

    Function("openAlertChannelSettings") {
      val c: Context = appContext.currentActivity ?: ctx ?: return@Function false
      RestCard.openAlertChannelSettings(c)
    }

    // R-1136: the phone's page of one kind of alert ("gym-messages", "gym-reminders", "workout-reminders").
    Function("openChannelSettings") { id: String ->
      val c: Context = appContext.currentActivity ?: ctx ?: return@Function false
      RestCard.openChannelSettings(c, id)
    }

    Function("openAppSettings") {
      val c: Context = appContext.currentActivity ?: ctx ?: return@Function false
      RestCard.openAppSettings(c)
    }

    Function("is24Hour") {
      val c = ctx ?: return@Function false
      RestCard.is24Hour(c)
    }

    Function("ringerMode") {
      val c = ctx ?: return@Function 2
      RestCard.ringerMode(c)
    }

    // R-590: ring a gym message ourselves when the phone (ColorOS) took its channel's sound ("rang" or why not).
    Function("ringIfMuted") { channelId: String ->
      val c = ctx ?: return@Function "no-context"
      AlertRing.ringIfMuted(c, channelId, askedImportance = AlertRing.askedFor(channelId, Build.MANUFACTURER))
    }

    // R-1136: a phone that takes the sound of an alert away (the Reminders page then says who rings).
    Function("phoneTakesSound") {
      AlertRing.takesSound(Build.MANUFACTURER)
    }

    // C5-4 + C1-10: who rings the end of a rest with the app on screen ("native" | "hold" | "app").
    Function("restBell") {
      val c = ctx ?: return@Function "app"
      RestCard.restBell(c)
    }

    Function("setRingThroughDnd") { on: Boolean ->
      val c = ctx ?: return@Function false
      RestCard.setRingThroughDnd(c, on)
      true
    }

    Function("setDoneTarget") { workout: Double, exKey: String?, setKey: String?, open: Boolean, values: String? ->
      val c = ctx ?: return@Function false
      val t = if (exKey != null && setKey != null && workout > 0.0) {
        RestCard.DoneTarget(workout.toLong(), exKey, setKey, open, values)
      } else {
        null
      }
      RestCard.setDoneTarget(c, t)
      true
    }

    Function("takePendingDone") {
      val c = ctx ?: return@Function null
      // A cold start by an "open" Done: the tap rides on the launch intent.
      RestCard.captureDoneIntent(c, appContext.currentActivity?.intent)
      RestCard.takePending(c)?.toMap()
    }

    // R-1164: the Done that waits, only looked at. It stays for takePendingDone, and the launch intent is not read.
    Function("peekPendingDone") {
      val c = ctx ?: return@Function null
      RestCard.peekPending(c)?.toMap()
    }

    Function("doneSettled") {
      RestCard.releaseDone()
      true
    }

    Function("postDoneNote") { title: String, text: String ->
      val c = ctx ?: return@Function false
      RestCard.postNote(c, title, text)
      true
    }

    Function("showWorkoutCard") { title: String, text: String, image: String?, done: String?, plan: String?, clock: String? ->
      val c = ctx ?: return@Function false
      val shown = WorkoutCard.show(c, title, text, image, done, plan, clock)
      OfflineTick.forgetTaken(c, plan) // after the lock of WorkoutCard: OfflineTick.run takes the two locks in the other order
      RestCard.followApp(c, done) // R-1172: the button of a rest that began with the app closed
      shown
    }

    Function("hideWorkoutCard") { title: String, text: String, image: String?, done: String?, plan: String?, clock: String? ->
      val c = ctx ?: return@Function false
      WorkoutCard.hide(c, title, text, image, done, plan, clock)
      OfflineTick.forgetTaken(c, plan) // after the lock of WorkoutCard, as in showWorkoutCard
      RestCard.followApp(c, done) // R-1172, as in showWorkoutCard
      true
    }

    // R-55: the member's rest-over sound ("forge", "bell", "beep", "whistle"); unknown = the chime.
    Function("setRestSound") { id: String ->
      val c = ctx ?: return@Function false
      RestCard.setSound(c, id)
      true
    }

    // v0.37.1 (C1): the ticks a "Complete set" / Done made while ForgeAI was closed (JSON array).
    // R-1175: only looked at; they go with forgetQueuedTicks, after the app has saved them.
    Function("peekQueuedTicks") {
      val c = ctx ?: return@Function null
      OfflineTick.peek(c)
    }

    // R-1175: a Done with the app open waits in the same list until the app has saved it.
    Function("keepQueuedTick") { tick: String ->
      val c = ctx ?: return@Function false
      OfflineTick.keep(c, tick)
    }

    Function("forgetQueuedTicks") { ticks: String ->
      val c = ctx ?: return@Function false
      OfflineTick.forget(c, ticks)
    }

    // v0.37.1 (C9): the next rest follows the workout's last set.
    Function("setRestAllDone") { on: Boolean ->
      val c = ctx ?: return@Function false
      RestCard.setAllDone(c, on)
      true
    }

    // v0.37.1 (C2): the app came to the front / a set was ticked with no rest: "Rest is over" goes.
    Function("dismissRestOver") {
      val c = ctx ?: return@Function false
      RestCard.dismissOver(c)
      true
    }

    // D5 (gym branding): the accent both cards are tinted with ("#RRGGBB"; null = ForgeAI orange).
    Function("setAccent") { hex: String? ->
      val c = ctx ?: return@Function false
      RestCard.setAccent(c, hex)
      true
    }

    // 29 Oct 2026: the gym's colour for the watch app ("#RRGGBB"; null = no gym, MettleUp orange).
    Function("setWatchAccent") { hex: String? ->
      val c = ctx ?: return@Function false
      WearSync.setAccent(c, hex)
      true
    }

    // F56 MettleUp Plus (R-461): on the free part the watch shows these words instead of the workout (WearSync.setLock).
    Function("setWatchLock") { title: String?, text: String? ->
      val c = ctx ?: return@Function false
      WearSync.setLock(c, title, text)
      // R-633 (A7): the watch switches between its locked screen and the workout at once, not at the next set.
      WearSync.resendWorkout(c)
      true
    }

    // R-1161: "Open MettleUp on my watch" (Settings): the watch keeps it as its own setting (WearSync.settings).
    Function("setWatchOpen") { on: Boolean ->
      val c = ctx ?: return@Function false
      WearSync.setOpenOnWatch(c, on)
      true
    }

    // R-1161: the live workout's start time, called just before its card is posted (WearSync.settings).
    Function("setWatchWorkout") { startedAt: Double ->
      val c = ctx ?: return@Function false
      WearSync.setWorkoutStart(c, startedAt.toLong())
      true
    }

    // R-1270: the data on this phone was erased, and the rest and the workout are gone: the watch forgets its copy.
    Function("clearWatch") {
      val c = ctx ?: return@Function false
      WearSync.clearWatch(c)
      true
    }

    // 29 Oct 2026: a workout was just STARTED (never a resume): open the watch app (WearSync.openWatch).
    Function("openWatch") { startedAt: Double ->
      val c = ctx ?: return@Function false
      WearSync.openWatch(c, startedAt.toLong())
      true
    }

    // F67 ("Install the watch app from the phone"): "none" | "installed" | "missing" | "unknown".
    AsyncFunction("watchAppState") { promise: Promise ->
      val c = ctx
      if (c == null) {
        promise.resolve(WearSync.WATCH_UNKNOWN)
        return@AsyncFunction
      }
      WearSync.watchAppState(c) { s -> promise.resolve(s) }
    }

    // F67: open the watch's Play Store on MettleUp: "opened" | "installed" | "none" | "failed" | "unknown".
    AsyncFunction("installOnWatch") { promise: Promise ->
      val c = ctx
      if (c == null) {
        promise.resolve(WearSync.INSTALL_FAILED)
        return@AsyncFunction
      }
      WearSync.installOnWatch(c) { s -> promise.resolve(s) }
    }

    // Watch update ready (10 Nov 2026): every connected watch and its app version, as JSON
    // {"ok":bool,"nodes":[{nodeId,displayName,hasApp,versionName|null,versionCode|null}]} (watchUpdate.ts).
    AsyncFunction("watchVersions") { promise: Promise ->
      val c = ctx
      if (c == null) {
        promise.resolve(WearWire.WATCH_VERSIONS_UNKNOWN)
        return@AsyncFunction
      }
      WearSync.watchVersions(c) { s -> promise.resolve(s) }
    }

    // Watch update ready: open the watch's Play Store on MettleUp for an update ("" = every watch with
    // the app): "opened" | "none" | "missing" | "failed" | "unknown".
    AsyncFunction("updateOnWatch") { nodeId: String, promise: Promise ->
      val c = ctx
      if (c == null) {
        promise.resolve(WearSync.INSTALL_FAILED)
        return@AsyncFunction
      }
      WearSync.updateOnWatch(c, nodeId.ifEmpty { null }) { s -> promise.resolve(s) }
    }

    // R-441: every watch's screen diary, as JSON {"ok":bool,"watches":[{at,log}]} (lib/watchDiag.ts).
    AsyncFunction("watchDiag") { promise: Promise ->
      val c = ctx
      if (c == null) {
        promise.resolve(WearWire.WATCH_DIAG_UNKNOWN)
        return@AsyncFunction
      }
      WearSync.watchDiag(c) { s -> promise.resolve(s) }
    }

    Function("clearWorkoutCard") {
      val c = ctx ?: return@Function false
      WorkoutCard.clear(c)
      true
    }

    // R-269: the same, after Finish saved the workout: the watch shows "Workout saved" for ~4 s.
    Function("clearWorkoutCardSaved") {
      val c = ctx ?: return@Function false
      WorkoutCard.clear(c, saved = true)
      true
    }

    Function("takeOpenRequest") {
      val intent = appContext.currentActivity?.intent ?: return@Function false
      if (!intent.getBooleanExtra(RestCard.EXTRA_OPEN, false)) return@Function false
      intent.removeExtra(RestCard.EXTRA_OPEN)
      true
    }
  }
}
