# 🔧 UPI "Pay via UPI App" — Debug Walkthrough

## Problem

When tapping **"Pay via UPI App"** in the Settle Up modal, all UPI apps fail:

| App | Error |
|---|---|
| PhonePe | *"You can pay up to ₹2,000 with QR codes via gallery."* |
| Google Pay | *"You've exceeded the bank limit for this payment."* |
| WhatsApp Pay | *"Your money wasn't transferred."* |

Happens even for **₹50** — so it's not a bank limit issue.

---

## Root Cause Analysis

**3 issues found** in [SettlementModal.tsx](file:///d:/Visual%20Studio%20Codes/Shared%20Expense/src/components/settlement/SettlementModal.tsx):

### Issue 1: `encodeURIComponent()` encodes `@` to `%40` in UPI ID
- `pa=biswa%40ybl` instead of `pa=biswa@ybl`
- Some UPI apps can't parse the encoded `@`, causing silent failures

### Issue 2: Fake `tr` parameter triggers merchant validation
- `tr=TXN1725623180000` looks like a merchant transaction reference
- NPCI validates `tr` against merchant registry — fails for P2P transfers

### Issue 3: `window.location.href = "upi://..."` from web browser
- Chrome converts `upi://` navigation into an Android Intent
- UPI apps detect the caller is `com.android.chrome` (web browser)
- They classify it as a **"Gallery QR / Unverified Deep Link"** payment
- This applies stricter limits and fraud filters — often blocks the payment entirely
- PhonePe's "QR codes via gallery" message confirms this classification

---

## Fix Round 1 — URI Cleanup

**File:** [SettlementModal.tsx](file:///d:/Visual%20Studio%20Codes/Shared%20Expense/src/components/settlement/SettlementModal.tsx)

```diff
- const txnRef = `TXN${Date.now()}`;
- const upiPayload = targetUpiId
-   ? `upi://pay?pa=${encodeURIComponent(targetUpiId)}&pn=${encodeURIComponent(targetName)}&am=${activeSettlementAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Settlement via Cozy Ledger')}&tr=${txnRef}`
-   : '';

+ const upiPayload = targetUpiId
+   ? `upi://pay?pa=${targetUpiId}&pn=${encodeURIComponent(targetName)}&am=${activeSettlementAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Settlement via Cozy Ledger')}`
+   : '';
```

**Changes:**
1. ✅ Removed `encodeURIComponent` from UPI ID — `@` stays as `@`
2. ✅ Removed `tr` parameter entirely

**Test Result:** ❌ UPI app opens with correct prefilled details, but **same error persists**. Confirms Issue 3 (browser source classification) is the primary blocker.

---

## Fix Round 2 — Android Intent Scheme

**File:** [SettlementModal.tsx](file:///d:/Visual%20Studio%20Codes/Shared%20Expense/src/components/settlement/SettlementModal.tsx)

```diff
  const handleLaunchUPIApp = () => {
    if (!upiPayload) return;
-   window.location.href = upiPayload;
+   const isAndroid = /android/i.test(navigator.userAgent);
+   const launchUrl = isAndroid
+     ? `intent://pay?pa=${targetUpiId}&pn=${encodeURIComponent(targetName)}&am=${activeSettlementAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Settlement via Cozy Ledger')}#Intent;scheme=upi;action=android.intent.action.VIEW;end`
+     : upiPayload;
+   const link = document.createElement('a');
+   link.href = launchUrl;
+   link.style.display = 'none';
+   document.body.appendChild(link);
+   link.click();
+   document.body.removeChild(link);
  };
```

**Changes:**
1. ✅ Use `intent://` URI scheme on Android — tells Chrome to dispatch a proper Android Intent instead of treating it as web navigation
2. ✅ Use dynamic anchor `<a>` click instead of `window.location.href` — better intent handling
3. ✅ Falls back to `upi://` on iOS

**Test Result:** ⏳ Pending — pushed to git, awaiting phone test.

---

## If It Still Doesn't Work

> [!IMPORTANT]
> If the `intent://` scheme also fails, then UPI apps are **blocking all web-originated payment intents** regardless of how they're dispatched. This is an industry-wide security restriction — even Splitwise and other major apps face this on their web versions.

### What you can still try later:

| # | Approach | Effort |
|---|---|---|
| 1 | **Try adding `S.browser_fallback_url`** to the intent URL — provides a fallback if the intent fails | Small tweak |
| 2 | **Try specific app packages** — e.g., `package=com.phonepe.app` or `package=com.google.android.apps.nbu.paisa.user` to target one app directly | Small tweak |
| 3 | **Build an Android TWA (Trusted Web Activity)** — wraps your Vercel PWA in an Android app shell, so intents come from a verified package instead of Chrome | Medium effort |
| 4 | **Accept the limitation** — the "Copy UPI ID" button already works perfectly. It's 2 taps (copy → paste in UPI app) and is the most reliable method | No effort |

### Recommended Fallback (Option 4)

The **"Copy UPI ID"** flow already exists and works 100%. The current UI already has it right below the "Pay via UPI" button. Users just need to:
1. Tap "Copy UPI ID" → copies `biswa@ybl` to clipboard
2. Open their UPI app manually
3. Paste the UPI ID → enter amount → pay

This is what Splitwise, Google Pay web, and other major platforms do.

---

## Summary of All Changes Made

| File | What Changed |
|---|---|
| [SettlementModal.tsx](file:///d:/Visual%20Studio%20Codes/Shared%20Expense/src/components/settlement/SettlementModal.tsx) | Fixed UPI URI: raw `@` in UPI ID, removed `tr` param, switched to `intent://` scheme on Android with anchor click |

**No UI changes were made.** All fixes are in the payment launch logic only.
