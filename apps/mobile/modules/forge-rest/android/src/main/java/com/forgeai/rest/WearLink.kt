package com.forgeai.rest

import android.content.Context
import android.util.Log
import java.io.File
import java.util.UUID

/**
 * R-1161 (watch-and-phone-agree, spec watch-phone-link): the counter of the watch link. Every item to the watch
 * carries `seq` (the watch drops an item that is not newer) and `link` (a random text made once for each
 * install of the phone app).
 *
 * Before, `seq` was the phone's clock and lived only in memory: after the clock moved back and Android
 * restarted the app, every new item looked old, and the watch dropped the phone's news until the clock caught up.
 * Now the last `seq` is saved, so it always rises, and a new install shows itself by its new `link`.
 *
 * Both live in one small file in Android's no-backup folder: a backup or a move to a new phone never brings
 * an old `link` along. The file is written whole beside the old one and then renamed over it.
 */
internal object WearLink {
  /** What one item carries: the install's [id] (`link`) and its own [seq]. */
  class Stamp(val id: String, val seq: Long)

  private const val TAG = "ForgeWear"
  private const val FILE = "forgeai_wear_link.json"

  private val counter = Counter(info = { Log.i(TAG, it) }, warn = { what, e -> Log.w(TAG, what, e) })

  /** The stamp of the next item; it is saved before the item goes. Never throws. */
  @Synchronized
  fun next(ctx: Context): Stamp {
    val app = ctx.applicationContext
    return counter.next(
      saved = { File(app.noBackupFilesDir, FILE) },
      beside = {
        val dir = app.noBackupFilesDir
        File(dir, "$FILE.tmp")
      },
    )
  }

  /** The id and the `seq` of one process, with their file. No Context in here, so a JVM test runs it (WearLinkTest). */
  class Counter(
    private val clock: () -> Long = { System.currentTimeMillis() },
    private val info: (String) -> Unit,
    private val warn: (String, Exception?) -> Unit,
  ) {
    /** "" = not read yet in this process. */
    private var id = ""
    private var seq = 0L

    /** [saved]: the file; [beside]: the new text is written there and then renamed over [saved]. */
    fun next(saved: () -> File, beside: () -> File): Stamp {
      if (id.isEmpty()) load(saved)
      seq = WearWire.nextSeq(seq, clock())
      save(saved, beside)
      return Stamp(id, seq)
    }

    private fun load(file: () -> File) {
      val saved = try {
        val f = file()
        if (f.exists()) WearWire.readLink(f.readText(Charsets.UTF_8)) else null
      } catch (e: Exception) {
        warn("watch link not read", e)
        null
      }
      if (saved == null) {
        info("watch link: new id")
        id = UUID.randomUUID().toString()
        seq = 0L
      } else {
        id = saved.first
        seq = saved.second
      }
    }

    /** A write that fails is only logged: the value in memory still counts for this process. */
    private fun save(file: () -> File, beside: () -> File) {
      try {
        val tmp = beside()
        tmp.writeText(WearWire.linkText(id, seq), Charsets.UTF_8)
        if (!tmp.renameTo(file())) warn("watch link not saved: rename refused", null)
      } catch (e: Exception) {
        warn("watch link not saved", e)
      }
    }
  }
}
