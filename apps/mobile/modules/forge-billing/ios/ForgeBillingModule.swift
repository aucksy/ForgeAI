import ExpoModulesCore
import StoreKit
import UIKit

/**
 * R-899 (docs/designs/R-899.md, implementation step 2): MettleUp Plus bought on iPhone with Apple's in-app purchase,
 * StoreKit 2. The iPhone twin of android/.../ForgeBillingModule.kt: the same module name ("ForgeBilling"), the same
 * function names and the same event, so playBilling.ts asks one module on both phones. Every answer is a plain
 * string (JSON where it is a list), so the JS side checks it like any other outside answer, as on Android.
 *
 * TEST MODE: JS only calls this while IPHONE_PAYMENTS_LIVE is on (@forgeai/theme), or in the iPhone simulator test
 * run (EXPO_PUBLIC_IPHONE_STOREKIT_TEST=1, set only by .github/workflows/ios.yml), where the local StoreKit test
 * store (apps/mobile/ios-storekit/MettleUp.storekit) answers: no Apple ID, no money.
 *
 * Products (App Store Connect): subscription group "MettleUp Plus" with mettleup_plus_yearly (level 1) and
 * mettleup_plus_monthly (level 2), and the non-consumable mettleup_plus_lifetime.
 *
 * Proof, phone side (design section 6): ONLY transactions StoreKit marks verified are ever reported as bought or
 * listed in ownedTokens; an unverified one is refused (logged, never counted). A verified transaction is NOT
 * finished here: JS calls finish(transactionId) once our server or the phone has recorded it, so nothing is lost
 * if the app dies in between (an unfinished transaction comes back through Transaction.updates).
 *
 * JS functions (all async, all answer a string):
 *  Calls take the same arguments as the Android twin (playBilling.ts NativeBilling; R-899 G5: the shapes must match).
 *  - prices(sub, monthlyId, yearlyId, lifetimeId) -> JSON {"monthly"|"yearly"|"lifetime": "<Apple's own price words>"}
 *    (sub is unused on iPhone); "" when Apple was not reached.
 *  - buy(option, sub, productId, lifetimeId, account) -> "bought" | "pending" (Ask to Buy: a parent must approve) | "cancelled" | "owned" |
 *    "unclear" (the connection broke while paying: money may have moved, JS checks again) | "unverified" |
 *    "unavailable" | "failed". R-870: account = the random code that stands for the MettleUp account ("" = none); Apple
 *    signs it into the transaction (appAccountToken), so our server knows who paid.
 *  - ownedTokens(sub, lifetimeId) -> JSON [{kind: "subscription"|"lifetime", product, token: <signed transaction, JWS>,
 *    state: "purchased", transactionId, originalTransactionId, expires: <ms>|null, test: bool}] from
 *    Transaction.currentEntitlements, verified and not revoked only; "" when StoreKit could not be read.
 *  - owned() -> JSON ["lifetime"] / ["subscription"] / [] (the Android twin's older check; verified only).
 *  - finish(transactionId) -> "finished" | "notFound".
 *  - restore() -> "restored" | "cancelled" | "failed" (AppStore.sync; JS then asks ownedTokens).
 *  - event "onPurchase" {state: "bought" | "other", product, transactionId} from Transaction.updates (an Ask to Buy
 *    approved later, a renewal, a purchase made on another device, a refund or revocation = "other").
 */
public class ForgeBillingModule: Module {
  private var updatesTask: Task<Void, Never>?
  private let lock = NSLock()
  /** One Apple purchase sheet at a time (a second tap meanwhile gets "failed"). Read and changed under [lock]. */
  private var buying = false

  public func definition() -> ModuleDefinition {
    Name("ForgeBilling")
    Events("onPurchase")

    OnCreate {
      self.listenForUpdates()
    }

    OnDestroy {
      self.updatesTask?.cancel()
      self.updatesTask = nil
    }

    AsyncFunction("prices") { (_: String, monthly: String, yearly: String, lifetime: String) async -> String in
      do {
        let option = [monthly: "monthly", yearly: "yearly", lifetime: "lifetime"]
        let products = try await Product.products(for: [monthly, yearly, lifetime].filter { !$0.isEmpty })
        var out: [String: String] = [:]
        for p in products {
          if let o = option[p.id] { out[o] = p.displayPrice }
        }
        return Self.json(out) ?? ""
      } catch {
        NSLog("[ForgeBilling] prices not read: \(error)")
        return ""
      }
    }

    AsyncFunction("buy") { (_: String, _: String, productId: String, _: String, account: String) async -> String in
      let busy: Bool = self.lock.withLock {
        if self.buying { return true }
        self.buying = true
        return false
      }
      if busy { return "failed" }
      defer { self.lock.withLock { self.buying = false } }
      return await self.purchase(productId, UUID(uuidString: account))
    }

    AsyncFunction("ownedTokens") { (_: String, _: String) async -> String in
      var out: [[String: Any]] = []
      for await r in StoreKit.Transaction.currentEntitlements {
        guard case .verified(let t) = r else {
          if case .unverified(let t, let why) = r {
            NSLog("[ForgeBilling] unverified entitlement refused: \(t.productID) \(why)")
          }
          continue
        }
        if t.revocationDate != nil { continue }
        let kind: String
        switch t.productType {
        case .autoRenewable: kind = "subscription"
        case .nonConsumable: kind = "lifetime"
        default: continue
        }
        var expires: Any = NSNull()
        if let e = t.expirationDate { expires = Int64(e.timeIntervalSince1970 * 1000) }
        out.append([
          "kind": kind,
          "product": t.productID,
          "token": r.jwsRepresentation,
          "state": "purchased",
          "transactionId": String(t.id),
          "originalTransactionId": String(t.originalID),
          "expires": expires,
          "test": t.environment != .production,
        ])
      }
      NSLog("[ForgeBilling] owned check: \(out.count) purchase(s)")
      return Self.json(out) ?? ""
    }

    // The Android twin's older check, kept for parity: JSON ["lifetime"] / ["subscription"] / [] (verified only).
    AsyncFunction("owned") { () async -> String in
      var kinds: [String] = []
      for await r in StoreKit.Transaction.currentEntitlements {
        guard case .verified(let t) = r, t.revocationDate == nil else { continue }
        if t.productType == .autoRenewable, !kinds.contains("subscription") { kinds.append("subscription") }
        if t.productType == .nonConsumable, !kinds.contains("lifetime") { kinds.append("lifetime") }
      }
      return Self.json(kinds) ?? ""
    }

    AsyncFunction("finish") { (transactionId: String) async -> String in
      guard let id = UInt64(transactionId) else { return "notFound" }
      for await r in StoreKit.Transaction.unfinished {
        let t: StoreKit.Transaction
        switch r {
        case .verified(let v): t = v
        case .unverified(let v, _): t = v
        }
        if t.id == id {
          await t.finish()
          return "finished"
        }
      }
      return "notFound"
    }

    AsyncFunction("restore") { () async -> String in
      do {
        try await AppStore.sync()
        return "restored"
      } catch StoreKitError.userCancelled {
        return "cancelled"
      } catch {
        NSLog("[ForgeBilling] restore failed: \(error)")
        return "failed"
      }
    }

    // R-899 G4 (iPhone run 47325152822): the simulator test build turns Apple buying on ONLY for the Plus flows,
    // which launch the app with the argument forgeStoreKitTest (Maestro launchApp arguments). Every other flow
    // sees the app as before. JS asks this only when EXPO_PUBLIC_IPHONE_STOREKIT_TEST=1 (never in a store build).
    Function("storeKitTestLaunch") { () -> Bool in
      let args = ProcessInfo.processInfo.arguments
      return args.contains("forgeStoreKitTest") || args.contains("-forgeStoreKitTest")
        || UserDefaults.standard.bool(forKey: "forgeStoreKitTest")
    }
  }

  // ---------------------------------------------------------------- purchase

  private func purchase(_ productId: String, _ account: UUID?) async -> String {
    let product: Product
    do {
      guard let p = try await Product.products(for: [productId]).first else { return "unavailable" }
      product = p
    } catch {
      NSLog("[ForgeBilling] product not read: \(error)")
      return "unavailable"
    }
    // Already has this very product (verified): never a second payment sheet.
    for await r in StoreKit.Transaction.currentEntitlements {
      if case .verified(let t) = r, t.productID == productId, t.revocationDate == nil { return "owned" }
    }
    // R-870: a text that is no uuid gives no option.
    var options: Set<Product.PurchaseOption> = []
    if let account = account { options.insert(.appAccountToken(account)) }
    do {
      let result: Product.PurchaseResult
      if #available(iOS 17.0, *), let scene = await Self.activeScene() {
        result = try await product.purchase(confirmIn: scene, options: options)
      } else {
        result = try await product.purchase(options: options)
      }
      switch result {
      case .success(let v):
        switch v {
        case .verified(let t):
          // Not finished here: JS calls finish(transactionId) after it is recorded (design section 6).
          NSLog("[ForgeBilling] bought \(t.productID) (\(t.id))")
          return "bought"
        case .unverified(let t, let why):
          NSLog("[ForgeBilling] unverified purchase refused: \(t.productID) \(why)")
          return "unverified"
        }
      case .pending:
        // Ask to Buy (a parent approves in Family Sharing) or a payment Apple still checks: the answer comes later
        // through Transaction.updates (onPurchase).
        return "pending"
      case .userCancelled:
        return "cancelled"
      @unknown default:
        return "failed"
      }
    } catch let e as StoreKitError {
      NSLog("[ForgeBilling] purchase error: \(e)")
      switch e {
      case .userCancelled: return "cancelled"
      case .networkError: return "unclear"
      case .notAvailableInStorefront, .notEntitled: return "unavailable"
      default: return "failed"
      }
    } catch let e as Product.PurchaseError {
      NSLog("[ForgeBilling] purchase refused: \(e)")
      switch e {
      case .productUnavailable, .purchaseNotAllowed: return "unavailable"
      default: return "failed"
      }
    } catch {
      NSLog("[ForgeBilling] purchase failed: \(error)")
      return "failed"
    }
  }

  // ---------------------------------------------------------------- late answers

  /** Transaction.updates: answers that come after the purchase sheet closed (Ask to Buy approved, renewals, refunds). */
  private func listenForUpdates() {
    updatesTask?.cancel()
    updatesTask = Task.detached(priority: .background) { [weak self] in
      for await r in StoreKit.Transaction.updates {
        guard let self = self else { return }
        switch r {
        case .verified(let t):
          let state = t.revocationDate == nil ? "bought" : "other"
          NSLog("[ForgeBilling] late answer \(state) for \(t.productID) (\(t.id))")
          self.sendEvent("onPurchase", ["state": state, "product": t.productID, "transactionId": String(t.id)])
        case .unverified(let t, let why):
          // Refused: never counted. JS is told something changed, so it asks ownedTokens (verified only) again.
          NSLog("[ForgeBilling] unverified late answer refused: \(t.productID) \(why)")
          self.sendEvent("onPurchase", ["state": "other", "product": t.productID, "transactionId": String(t.id)])
        }
      }
    }
  }

  // ---------------------------------------------------------------- helpers

  @MainActor
  private static func activeScene() -> UIWindowScene? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
  }

  private static func json(_ v: Any) -> String? {
    guard JSONSerialization.isValidJSONObject(v),
          let d = try? JSONSerialization.data(withJSONObject: v, options: []) else { return nil }
    return String(data: d, encoding: .utf8)
  }
}
