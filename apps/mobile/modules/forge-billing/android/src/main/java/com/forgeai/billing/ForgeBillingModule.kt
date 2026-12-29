package com.forgeai.billing

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

/**
 * F56 MettleUp Plus (R-461): Google Play Billing for the member app (JS: src/plan/playBilling.ts).
 * TEST MODE: JS only calls this while MEMBER_PAYMENTS_LIVE is true (@forgeai/theme), which the owner's
 * "payments live" turns on. Nothing secret lives here: Play knows the app by its signature.
 *
 * Products (Play Console): a subscription with two base plans (monthly, yearly) and a one-time, not consumable
 * product for life. Every answer is a plain string so the JS side checks it like any other outside answer.
 *
 * A purchase made in the app is ACKNOWLEDGED as soon as Play reports it: Google refunds any purchase left
 * unacknowledged for 3 days (VastuFirst lesson). R-633: our server (plus-check) acknowledges it too; twice is harmless
 * (only logged). R-870: a purchase that ownedTokens finds waits for JS (acknowledgeOwned, after our server answered):
 * Google takes the account code of a plan started again in the Play Store away at that moment.
 *
 * R-633 (29 Nov 2026):
 *  - buy answers "owned" for "you already have it" (never "bought": the plan tapped may not be the plan owned),
 *    and "unclear" when the connection broke while paying (money may have moved: JS checks again, never says
 *    "Nothing was charged").
 *  - a late answer from Play (a slow UPI payment approved while the app was in the background, or after the
 *    purchase screen already had its answer) is no longer dropped: it is sent to JS (R-870: JS confirms it) as the
 *    event "onPurchase" {state: "bought" | "pending" | "other"}.
 *  - ownedTokens: every purchase of the two products with its token, so the server can check it with Google.
 *  - every wait for the Play connection is answered exactly once, also when the service drops during setup.
 */
class ForgeBillingModule : Module() {
  private val ctx: Context?
    get() = appContext.reactContext?.applicationContext

  private val main = Handler(Looper.getMainLooper())
  private val lock = Any()

  private var client: BillingClient? = null
  /** The purchase screen waiting for Play's answer (one at a time). Read and changed only under [lock]. */
  private var waiting: Promise? = null
  private var waitingOption: String = ""

  /** R-633: everyone waiting for the Play connection to be set up; all answered together, once. Under [lock]. */
  private val readyWaiters = mutableListOf<(BillingClient?) -> Unit>()
  private var connecting = false
  /** Which setup round is running; a late answer (or timeout) of an older round changes nothing. Under [lock]. */
  private var setupRound = 0

  /** R-870: the paid purchases of the newest ownedTokens answer that nobody confirmed yet. Under [lock]. */
  private var unconfirmed: List<Purchase> = emptyList()

  /** The waiting purchase screen, taken (so it is answered once). */
  private fun takeWaiting(): Pair<Promise?, String> = synchronized(lock) {
    val p = waiting
    waiting = null
    Pair(p, waitingOption)
  }

  /** Takes [p] only if it is still the one waiting (the listener may have answered it already). */
  private fun takeWaitingIf(p: Promise): Boolean = synchronized(lock) {
    if (waiting === p) {
      waiting = null
      true
    } else {
      false
    }
  }

  /**
   * R-633: Play's answer code -> the string JS reads. "unclear" = the connection broke while paying, so money
   * may have moved (FN-L5-phone-native-01): JS checks again with Google Play and our server. "owned" = this
   * Google account already has it (FN-L5-phone-lib-core-01): JS asks which plan it really is.
   */
  private fun answerFor(code: Int, list: List<Purchase>): String = when (code) {
    BillingClient.BillingResponseCode.OK -> when {
      list.any { it.purchaseState == Purchase.PurchaseState.PURCHASED } -> "bought"
      list.any { it.purchaseState == Purchase.PurchaseState.PENDING } -> "pending"
      else -> "cancelled"
    }
    BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> "owned"
    BillingClient.BillingResponseCode.USER_CANCELED -> "cancelled"
    BillingClient.BillingResponseCode.NETWORK_ERROR,
    BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
    BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE,
    SERVICE_TIMEOUT_CODE,
    BillingClient.BillingResponseCode.ERROR -> "unclear"
    BillingClient.BillingResponseCode.BILLING_UNAVAILABLE,
    BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED -> "unavailable"
    else -> "failed"
  }

  private val listener = PurchasesUpdatedListener { result, purchases ->
    val list = purchases.orEmpty()
    val (p, option) = takeWaiting()
    if (p != null) {
      list.forEach { acknowledge(it) }
      val answer = answerFor(result.responseCode, list)
      Log.i(TAG, "purchase answer $answer (${result.responseCode}) for $option")
      try {
        p.resolve(answer)
      } catch (e: Exception) {
        Log.w(TAG, "purchase answer not passed on", e)
      }
      return@PurchasesUpdatedListener
    }
    // R-633 (FN-L5-phone-screens-1-02): nobody is waiting (a slow payment approved later, or Play answered again
    // after the purchase screen had its answer). JS is told, so Plus opens now.
    // R-870: not confirmed here. The check that follows asks our server first and then confirms (acknowledgeOwned): Google
    // takes the code of the plan before away at the confirmation.
    val state = when {
      list.any { it.purchaseState == Purchase.PurchaseState.PURCHASED } -> "bought"
      list.any { it.purchaseState == Purchase.PurchaseState.PENDING } -> "pending"
      else -> "other"
    }
    Log.i(TAG, "late purchase answer $state (${result.responseCode})")
    try {
      sendEvent("onPurchase", mapOf("state" to state))
    } catch (e: Exception) {
      // JS went away meanwhile; it asks ownedTokens when it comes back to the front.
      Log.w(TAG, "late purchase answer not passed on", e)
    }
  }

  private fun billing(c: Context): BillingClient {
    synchronized(lock) {
      val had = client
      if (had != null) return had
      val b = BillingClient.newBuilder(c)
        .setListener(listener)
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        // Billing 8: reconnects by itself after Play's service drops.
        .enableAutoServiceReconnection()
        .build()
      client = b
      return b
    }
  }

  /**
   * [then] gets the ready client, or null when Play could not be reached. R-633: always called exactly once:
   * a second caller during a setup waits for the same setup, and a service drop during setup, an exception, or
   * no answer within [SETUP_TIMEOUT_MS] answers everyone waiting with null.
   */
  private fun ready(c: Context, then: (BillingClient?) -> Unit) {
    val b = billing(c)
    if (b.isReady) {
      then(b)
      return
    }
    // 0 = a setup is already running: [then] waits for its answer.
    val round = synchronized(lock) {
      readyWaiters.add(then)
      if (connecting) {
        0
      } else {
        connecting = true
        setupRound += 1
        setupRound
      }
    }
    if (round == 0) return
    main.postDelayed({ finishSetup(round, null, "setup timed out") }, SETUP_TIMEOUT_MS)
    try {
      b.startConnection(object : BillingClientStateListener {
        override fun onBillingSetupFinished(result: BillingResult) {
          val ok = result.responseCode == BillingClient.BillingResponseCode.OK
          finishSetup(round, if (ok) b else null, "setup answered ${result.responseCode}")
        }

        override fun onBillingServiceDisconnected() {
          // After a good setup a drop is normal and Billing 8 reconnects by itself (that round is over, so this
          // changes nothing). During the setup it answers everyone waiting, so no promise is left hanging.
          finishSetup(round, null, "service dropped during setup")
        }
      })
    } catch (e: Exception) {
      Log.w(TAG, "Google Play not reached", e)
      finishSetup(round, null, "setup threw")
    }
  }

  /** Answers everyone waiting for setup [round], once; a later call for the same or an older round does nothing. */
  private fun finishSetup(round: Int, b: BillingClient?, why: String) {
    val list: List<(BillingClient?) -> Unit> = synchronized(lock) {
      if (!connecting || round != setupRound) {
        null
      } else {
        connecting = false
        val all = readyWaiters.toList()
        readyWaiters.clear()
        all
      }
    } ?: return
    if (b == null) Log.w(TAG, "Google Play not ready: $why")
    list.forEach {
      try {
        it(b)
      } catch (e: Exception) {
        Log.w(TAG, "Google Play answer not passed on", e)
      }
    }
  }

  private fun acknowledge(p: Purchase) {
    if (p.purchaseState != Purchase.PurchaseState.PURCHASED || p.isAcknowledged) return
    val b = client ?: return
    try {
      b.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) { r ->
        // R-633: the server may have acknowledged it first; any answer here is only logged, never a failure.
        if (r.responseCode != BillingClient.BillingResponseCode.OK) Log.w(TAG, "purchase not acknowledged: ${r.responseCode}")
      }
    } catch (e: Exception) {
      Log.w(TAG, "purchase not acknowledged", e)
    }
  }

  private fun details(b: BillingClient, sub: String, lifetime: String, then: (List<ProductDetails>) -> Unit) {
    // Subscriptions and one-time products are asked separately (Play refuses a mixed list).
    val subs = QueryProductDetailsParams.newBuilder().setProductList(
      listOf(QueryProductDetailsParams.Product.newBuilder().setProductId(sub).setProductType(BillingClient.ProductType.SUBS).build()),
    ).build()
    val once = QueryProductDetailsParams.newBuilder().setProductList(
      listOf(QueryProductDetailsParams.Product.newBuilder().setProductId(lifetime).setProductType(BillingClient.ProductType.INAPP).build()),
    ).build()
    val found = mutableListOf<ProductDetails>()
    try {
      b.queryProductDetailsAsync(subs) { _, r1 ->
        found.addAll(r1.productDetailsList)
        b.queryProductDetailsAsync(once) { _, r2 ->
          found.addAll(r2.productDetailsList)
          then(found)
        }
      }
    } catch (e: Exception) {
      Log.w(TAG, "products not read", e)
      then(found)
    }
  }

  private fun planOffer(d: ProductDetails, plan: String): ProductDetails.SubscriptionOfferDetails? =
    // The base plan itself (no extra offer): the price the member was shown.
    d.subscriptionOfferDetails?.firstOrNull { it.basePlanId == plan && it.offerId == null }
      ?: d.subscriptionOfferDetails?.firstOrNull { it.basePlanId == plan }

  /** R-633: "purchased" | "pending" for a purchase JS may count; null for one Play has no state for. */
  private fun stateWord(p: Purchase): String? = when (p.purchaseState) {
    Purchase.PurchaseState.PURCHASED -> "purchased"
    Purchase.PurchaseState.PENDING -> "pending"
    else -> null
  }

  override fun definition() = ModuleDefinition {
    Name("ForgeBilling")
    // R-633: a late answer from Play: {state: "bought" | "pending" | "other"} (JS: planSync.ts rechecks).
    Events("onPurchase")

    // {monthly, yearly, lifetime} -> Play's own price words; "" when Play cannot be reached.
    AsyncFunction("prices") { sub: String, monthlyPlan: String, yearlyPlan: String, lifetime: String, promise: Promise ->
      val c = ctx ?: return@AsyncFunction promise.resolve("")
      ready(c) { b ->
        if (b == null) return@ready promise.resolve("")
        details(b, sub, lifetime) { list ->
          val out = JSONObject()
          list.firstOrNull { it.productId == sub }?.let { d ->
            planOffer(d, monthlyPlan)?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice?.let { out.put("monthly", it) }
            planOffer(d, yearlyPlan)?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice?.let { out.put("yearly", it) }
          }
          list.firstOrNull { it.productId == lifetime }?.oneTimePurchaseOfferDetails?.formattedPrice?.let { out.put("lifetime", it) }
          promise.resolve(out.toString())
        }
      }
    }

    // Start Play's payment sheet for one option:
    // "bought" | "owned" | "unclear" | "cancelled" | "pending" | "failed" | "unavailable" (R-633: + owned, unclear).
    // R-870: account = the random code that stands for the MettleUp account ("" = none). Google keeps it with the
    // purchase and tells it to our server only; it is no name, number or mail (Google forbids those here).
    AsyncFunction("buy") { option: String, sub: String, plan: String, lifetime: String, account: String, promise: Promise ->
      val c = ctx ?: return@AsyncFunction promise.resolve("unavailable")
      if (synchronized(lock) { waiting != null }) return@AsyncFunction promise.resolve("failed")
      ready(c) { b ->
        if (b == null) return@ready promise.resolve("unavailable")
        details(b, sub, lifetime) { list ->
          val activity = appContext.currentActivity ?: return@details promise.resolve("failed")
          val params = if (option == "lifetime") {
            val d = list.firstOrNull { it.productId == lifetime } ?: return@details promise.resolve("unavailable")
            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build()
          } else {
            val d = list.firstOrNull { it.productId == sub } ?: return@details promise.resolve("unavailable")
            val offer = planOffer(d, plan) ?: return@details promise.resolve("unavailable")
            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).setOfferToken(offer.offerToken).build()
          }
          // One payment sheet at a time (a second tap while Play was being asked gets "failed").
          val busy = synchronized(lock) {
            if (waiting != null) {
              true
            } else {
              waiting = promise
              waitingOption = option
              false
            }
          }
          if (busy) return@details promise.resolve("failed")
          activity.runOnUiThread {
            try {
              val flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(params))
              if (isCode(account)) flow.setObfuscatedAccountId(account)
              val r = b.launchBillingFlow(activity, flow.build())
              if (r.responseCode != BillingClient.BillingResponseCode.OK && takeWaitingIf(promise)) {
                // The sheet did not open. R-633: ITEM_ALREADY_OWNED -> "owned"; a broken connection -> "unclear"
                // (JS checks again; harmless when nothing moved, and never claims "Nothing was charged").
                val answer = answerFor(r.responseCode, emptyList())
                Log.i(TAG, "payment sheet not opened: $answer (${r.responseCode}) for $option")
                promise.resolve(answer)
              }
            } catch (e: Exception) {
              Log.w(TAG, "payment sheet not opened", e)
              if (takeWaitingIf(promise)) promise.resolve("failed")
            }
          }
        }
      }
    }

    // What this Google account owns now: JSON ["lifetime"] / ["subscription"] / []; "" when Play cannot be asked.
    // (Which base plan a subscription is on is not in a Purchase; the app keeps the option it bought.)
    // Kept unchanged for older JS; R-633 JS uses ownedTokens.
    AsyncFunction("owned") { sub: String, _monthlyPlan: String, _yearlyPlan: String, lifetime: String, promise: Promise ->
      val c = ctx ?: return@AsyncFunction promise.resolve("")
      ready(c) { b ->
        if (b == null) return@ready promise.resolve("")
        val out = JSONArray()
        try {
          b.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { r1, subs ->
            if (r1.responseCode != BillingClient.BillingResponseCode.OK) return@queryPurchasesAsync promise.resolve("")
            val mine = subs.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED && it.products.contains(sub) }
            mine.forEach { acknowledge(it) }
            if (mine.isNotEmpty()) out.put("subscription")
            b.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r2, once ->
              if (r2.responseCode != BillingClient.BillingResponseCode.OK) return@queryPurchasesAsync promise.resolve("")
              once.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED && it.products.contains(lifetime) }.forEach {
                acknowledge(it)
                out.put("lifetime")
              }
              promise.resolve(out.toString())
            }
          }
        } catch (e: Exception) {
          Log.w(TAG, "purchases not read", e)
          promise.resolve("")
        }
      }
    }

    // R-633: every purchase this Google account has of the two products, as JSON
    // [{"kind":"subscription"|"lifetime","product":<id>,"token":<purchase token>,"state":"purchased"|"pending"}],
    // or "" when Google Play could not be asked. A waiting payment (slow UPI) is listed too (A10: no second
    // payment). Always answers within [OWNED_TIMEOUT_MS], even when the Play connection never sets up (A5).
    AsyncFunction("ownedTokens") { sub: String, lifetime: String, promise: Promise ->
      val answered = AtomicBoolean(false)
      val answer: (String, String) -> Unit = { v, why ->
        if (answered.compareAndSet(false, true)) {
          if (v.isEmpty()) Log.w(TAG, "owned check: no answer ($why)")
          try {
            promise.resolve(v)
          } catch (e: Exception) {
            Log.w(TAG, "owned check answer not passed on", e)
          }
        }
      }
      main.postDelayed({ answer("", "Google Play did not answer in ${OWNED_TIMEOUT_MS / 1000} s") }, OWNED_TIMEOUT_MS)
      val c = ctx ?: return@AsyncFunction answer("", "no app context")
      ready(c) { b ->
        if (b == null) return@ready answer("", "Google Play not ready")
        val out = JSONArray()
        val open = mutableListOf<Purchase>()
        val add: (String, String, Purchase) -> Unit = { kind, product, p ->
          val state = stateWord(p)
          if (state != null && p.products.contains(product)) {
            if (p.purchaseState == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged) open.add(p)
            out.put(
              JSONObject().put("kind", kind).put("product", product).put("token", p.purchaseToken).put("state", state),
            )
          }
        }
        try {
          b.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { r1, subs ->
            if (r1.responseCode != BillingClient.BillingResponseCode.OK) {
              return@queryPurchasesAsync answer("", "subscriptions not read (${r1.responseCode})")
            }
            try {
              subs.forEach { add("subscription", sub, it) }
              b.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r2, once ->
                if (r2.responseCode != BillingClient.BillingResponseCode.OK) {
                  return@queryPurchasesAsync answer("", "one-time purchases not read (${r2.responseCode})")
                }
                try {
                  once.forEach { add("lifetime", lifetime, it) }
                  synchronized(lock) { unconfirmed = open.toList() }
                  Log.i(TAG, "owned check: ${out.length()} purchase(s), ${open.size} not confirmed")
                  answer(out.toString(), "")
                } catch (e: Exception) {
                  Log.w(TAG, "one-time purchases not read", e)
                  answer("", "one-time purchases threw")
                }
              }
            } catch (e: Exception) {
              Log.w(TAG, "purchases not read", e)
              answer("", "subscriptions threw")
            }
          }
        } catch (e: Exception) {
          Log.w(TAG, "purchases not read", e)
          answer("", "purchases threw")
        }
      }
    }

    // R-870: confirm the purchases that the newest ownedTokens listed. JS asks this at the end of each check: all = true
    // after a good answer of our server; false = only purchases older than a day, so a server that is away never costs a
    // member the plan (Google gives the money back after 3 days). Answers how many were asked for.
    AsyncFunction("acknowledgeOwned") { all: Boolean ->
      val limit = System.currentTimeMillis() - CONFIRM_AFTER_MS
      val now = synchronized(lock) {
        val (go, stay) = unconfirmed.partition { all || it.purchaseTime < limit }
        unconfirmed = stay
        go
      }
      now.forEach { acknowledge(it) }
      now.size
    }
  }

  /** R-870: only a uuid in its own form is ever given to Google as the account code. */
  private fun isCode(s: String): Boolean = try {
    s.length == 36 && UUID.fromString(s).toString() == s.lowercase()
  } catch (e: IllegalArgumentException) {
    false
  }

  companion object {
    private const val TAG = "ForgeBilling"
    /** R-870: with no answer of our server, the phone confirms a purchase once it is this old. */
    private const val CONFIRM_AFTER_MS = 24 * 60 * 60 * 1000L
    /**
     * R-633: Play's old SERVICE_TIMEOUT code (-3). Written as a number: the named constant is deprecated and may
     * be gone from the library, while an old Play Store app can still answer it.
     */
    private const val SERVICE_TIMEOUT_CODE = -3
    /** R-633: no wait for the Play connection may last longer than this (every waiter then gets "not reached"). */
    private const val SETUP_TIMEOUT_MS = 10_000L
    /** R-633 (A5): the "already owned" check answers within this, Play or not. */
    private const val OWNED_TIMEOUT_MS = 8_000L
  }
}
