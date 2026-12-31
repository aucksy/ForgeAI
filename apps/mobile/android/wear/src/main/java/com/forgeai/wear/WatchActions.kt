package com.forgeai.wear

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.setValue
import com.google.android.gms.wearable.Wearable

/**
 * C5-2 (16 Oct 2026): the watch's own buttons. The watch could tick a set only from the phone's
 * copied rest card, which exists only while resting (its Done ticks the NEXT set, before it is
 * done); after the rest it had no button at all. Now:
 *  - "Complete set" on this app's "Rest is over" card (R-207, 29 Oct 2026: no longer on the app's
 *    screen, which is glance-only);
 *  - Done / +15 s / Skip on this app's own rest countdown (the phone's card is no longer copied
 *    here, C5-3).
 * Each goes to the phone as a Wear message /forge/act/{done|add|skip} (done carries the row exactly
 * as the phone sent it). The phone (WearActionService.kt) handles it as a tap on its own card, with
 * ForgeAI open or closed. The phone's answer (a new rest, the next row) arrives as usual.
 */
object WatchActions {
  private const val TAG = "ForgeWear"
  const val PATH = "/forge/act"
  const val ACTION = "com.forgeai.wear.ACT"
  const val EXTRA_WHAT = "what"
  const val EXTRA_ROW = "row"
  /** U-W3: the phone's answer when it could not use a Done / "Complete set" ([refused]). */
  const val PATH_NACK_DONE = "/forge/nack/done"

  private val main = Handler(Looper.getMainLooper())

  /** A short note on the watch (from any thread: a listener service calls on a worker thread). */
  private fun note(ctx: Context, text: String) {
    val app = ctx.applicationContext
    main.post {
      try {
        Toast.makeText(app, text, Toast.LENGTH_SHORT).show()
      } catch (e: Exception) {
        Log.w(TAG, "no toast", e)
      }
    }
  }

  /**
   * U-W3 (17 Oct 2026): the phone received a Done / "Complete set" but could not use it (it could
   * not read the row). The member is told, instead of believing the set was saved.
   */
  fun refused(ctx: Context) {
    Log.w(TAG, "the phone could not log the set sent from here")
    // Watch logging (3 Nov 2026): a set logged on the watch's own screen gets "Not saved" there.
    if (LogBus.waiting) {
      main.post { LogBus.refusedAt = System.currentTimeMillis() }
      return
    }
    note(ctx, "Not saved. Log this set on your phone")
  }

  /**
   * Watch logging (3 Nov 2026): the set logged on the watch's Done ([row] = the phone's row plus the
   * numbers, [LogMath.withLog]). [onSent] runs on the main thread with false when no phone took the
   * message (the screen then says "Not saved" at once); true only means it reached the phone, which
   * still has to confirm it ([LogMath.confirmed]).
   */
  fun logSet(ctx: Context, row: String, onSent: (Boolean) -> Unit) {
    if (row.isEmpty()) {
      onSent(false)
      return
    }
    send(ctx, "done", row, quiet = true, onResult = { ok -> main.post { onSent(ok) } })
  }

  /** "Complete set" / Done for [row] (the phone's JSON), from a card's button. */
  fun complete(ctx: Context, row: String, onDone: () -> Unit = {}) {
    if (row.isEmpty()) {
      onDone()
      return
    }
    send(ctx, "done", row, onDone)
  }

  /** The member ends the rest on its screen (F378: a tap on the bottom line): it ends here at once, and the phone is told. */
  fun endRest(ctx: Context) {
    WatchState.skipRest(ctx)
    send(ctx, "skip", "", quiet = true)
  }

  /** For tests only: gets each message before the Data Layer; true = the test took it, as a phone that is connected. */
  internal var onSend: (path: String, bytes: ByteArray) -> Boolean = { _, _ -> false }

  /**
   * Sends one message to every connected phone (there is one); [onDone] runs once when all have
   * answered. Nothing connected or a failure: a short note on the watch.
   */
  fun send(
    ctx: Context,
    what: String,
    row: String,
    onDone: () -> Unit = {},
    quiet: Boolean = false,
    onResult: (Boolean) -> Unit = {},
  ) {
    val app = ctx.applicationContext
    val path = "$PATH/$what"
    val bytes = row.toByteArray(Charsets.UTF_8)
    if (onSend(path, bytes)) {
      onResult(true)
      onDone()
      return
    }
    val fail: (String) -> Unit = { why ->
      Log.w(TAG, "$path not sent: $why")
      // Watch logging: the screen says it itself ("Not saved"); no extra note.
      if (!quiet) note(app, "Phone not reachable")
      onResult(false)
      onDone()
    }
    try {
      Wearable.getNodeClient(app).connectedNodes
        .addOnSuccessListener { nodes ->
          if (nodes.isEmpty()) {
            fail("no phone connected")
            return@addOnSuccessListener
          }
          var left = nodes.size
          var sent = false
          for (n in nodes) {
            Wearable.getMessageClient(app).sendMessage(n.id, path, bytes)
              .addOnSuccessListener { sent = true }
              .addOnFailureListener { e -> Log.w(TAG, "$path to ${n.displayName} failed", e) }
              .addOnCompleteListener {
                left -= 1
                if (left == 0) {
                  if (sent) {
                    Log.i(TAG, "$path sent")
                    onResult(true)
                    onDone()
                  } else {
                    fail("every phone refused it")
                  }
                }
              }
          }
        }
        .addOnFailureListener { e -> fail(e.toString()) }
    } catch (e: Exception) {
      fail(e.toString())
    }
  }

  /** A notification button that sends [what] (with [row]) through [WatchActionReceiver]. */
  fun pending(ctx: Context, what: String, row: String, code: Int): PendingIntent {
    val i = Intent(ctx, WatchActionReceiver::class.java)
      .setAction(ACTION)
      .putExtra(EXTRA_WHAT, what)
      .putExtra(EXTRA_ROW, row)
    return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}

/**
 * Watch logging (3 Nov 2026): what the listener service hears for the screen (main thread state).
 * [waiting]: a set logged here waits for the phone; [refusedAt]: the phone's last "could not log".
 */
object LogBus {
  @Volatile var waiting = false
  var refusedAt by mutableLongStateOf(0L)
}

/** A button on this app's countdown or "Rest is over": the message goes to the phone ([WatchActions]). */
class WatchActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != WatchActions.ACTION) return
    val app = context.applicationContext
    val what = intent.getStringExtra(WatchActions.EXTRA_WHAT) ?: return
    val row = intent.getStringExtra(WatchActions.EXTRA_ROW).orEmpty()
    // The tapped card has done its job (the phone's answer brings the next one).
    if (what == "done") RestAlerts.overTapped(app)
    val result = goAsync()
    val finish: () -> Unit = {
      try {
        result.finish()
      } catch (e: Exception) {
        Log.w("ForgeWear", "button broadcast already finished", e)
      }
    }
    if (what == "done") WatchActions.complete(app, row, finish) else WatchActions.send(app, what, "", finish)
  }
}
