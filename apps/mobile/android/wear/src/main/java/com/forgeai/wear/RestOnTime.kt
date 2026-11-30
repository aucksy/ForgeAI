package com.forgeai.wear

/**
 * R-775 (D-66, tracker T125): who makes a rest's end buzz come on time. Pure, so the JVM tests pin it.
 *
 * With "Alarms & reminders" off, the watch's end alarm is inexact and can come minutes late with the
 * screen off or another watch app up (only MettleUp's own screen, when it is up, buzzed on time).
 *  - [Plan.ALARM]: exact alarms allowed: the alarm clock alarm, as before.
 *  - [Plan.SERVICE]: no exact alarms, but the workout's foreground service runs: the service times the
 *    rest itself (a short wake lock for the rest's length + 5 s), with the inexact alarm as a backup.
 *  - [Plan.BRIDGE]: neither: the phone's own "Rest is over" is let through to the watch as the on-time
 *    buzz ([Bridging.excludedTags]), and this app's late alarm then only posts its card, without a
 *    second buzz ([buzzOwn]).
 */
object RestOnTime {
  enum class Plan { ALARM, SERVICE, BRIDGE }

  /** An own end this late, in the BRIDGE plan, posts without a buzz: the phone's copy buzzed already. */
  const val LATE_MS = 10_000L

  fun plan(exact: Boolean, serviceRunning: Boolean): Plan = when {
    exact -> Plan.ALARM
    serviceRunning -> Plan.SERVICE
    else -> Plan.BRIDGE
  }

  /** The watch buzzes on time by itself in this plan (so the phone's copy stays off). */
  fun ownOnTime(plan: Plan): Boolean = plan != Plan.BRIDGE

  /** Does this app's own end buzz, [lateMs] after the rest's end? */
  fun buzzOwn(plan: Plan, lateMs: Long): Boolean = plan != Plan.BRIDGE || lateMs <= LATE_MS

  /**
   * G5 review: when [buzzOwn] says no, the phone's copy is the buzz only if it could reach the watch.
   * Phone out of reach (left on a bench, Bluetooth gone): no copy came, so the late own alarm buzzes.
   * Phone in use (Pixel Watch mutes the copy): the phone itself shows and sounds it in the member's hand.
   */
  fun buzzLate(phoneConnected: Boolean): Boolean = !phoneConnected
}
