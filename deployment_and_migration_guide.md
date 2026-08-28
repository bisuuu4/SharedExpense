# CozyLedger 2.0 — Vercel Hosting, Mobile PWA & Android Data Migration Guide

This guide covers:
1. **How to host CozyLedger 2.0 on Vercel for FREE**
2. **How to run and install CozyLedger 2.0 on Android / iPhone**
3. **Backward Compatibility & Data Migration from the previous Android RoomLedger APK**

---

## 1. Hosting CozyLedger 2.0 on Vercel

Vercel provides free static & PWA web hosting with automatic HTTPS and instant updates.

### Method A: Deploy directly via Vercel CLI (Fastest — 1 Minute)

1. Open PowerShell or Terminal in your project directory:
   ```powershell
   cd "d:\Visual Studio Codes\Shared Expense\Web App"
   ```

2. Run Vercel deploy command:
   ```bash
   npx vercel
   ```

3. Follow the quick terminal prompts:
   - **Set up and deploy?** → `y`
   - **Which scope?** → Select your Vercel account
   - **Link to existing project?** → `N`
   - **What's your project's name?** → `cozyledger` (or press Enter)
   - **In which directory is your code located?** → `./` (press Enter)
   - **Want to modify build settings?** → `N` (Vercel automatically detects Vite + React)

4. Once finished, Vercel gives you your live URL, e.g.:
   `https://cozyledger.vercel.app`

---

### Method B: Deploy via GitHub Repository

1. Push your repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new).
3. Import your GitHub repository.
4. Set **Root Directory** to `Web App`.
5. Click **Deploy**. Vercel will build and deploy automatically on every git push.

---

## 2. Installing & Running CozyLedger on Your Phone

CozyLedger 2.0 is built as an **Offline-First PWA (Progressive Web App)**. Once opened on your phone browser, you can install it to your home screen. **It will work 100% offline without internet or needing a laptop!**

### Android Phone (Chrome)
1. Open Chrome on your Android phone and visit your Vercel URL (e.g., `https://cozyledger.vercel.app`).
2. Tap the **Menu icon (⋮)** in the top right.
3. Tap **"Add to Home Screen"** or **"Install App"**.
4. Confirm installation. CozyLedger 2.0 now appears on your Android app drawer with its native icon!

### iPhone / iOS (Safari)
1. Open Safari on your iPhone and visit your Vercel URL.
2. Tap the **Share button** (square with up arrow at bottom).
3. Scroll down and tap **"Add to Home Screen"**.
4. Tap **Add**.

---

## 3. Backward Compatibility & Data Migration from Android RoomLedger APK

### Is CozyLedger 2.0 Backward Compatible?
**YES, 100% COMPATIBLE!**

The database schema, integer paise currency handling, transaction types, split group structures, line items, and JSON backup specifications in CozyLedger 2.0 Web were engineered to be **100% identical** to the previous Android RoomLedger APK backup format.

### Step-by-Step Data Migration Guide

#### Step 1: Export Backup from your Old Android App
1. Open the existing **RoomLedger Android App** on your phone.
2. Go to **Settings** → **Backup & Data**.
3. Tap **Export Backup**.
4. A JSON file will be saved to your phone (e.g., `roomledger_backup_2026-xx-xx.json`).

#### Step 2: Import Backup into CozyLedger 2.0 Web App
1. Open **CozyLedger 2.0** on your phone (or browser).
2. Go to **Settings** → **BACKUP & RESTORE**.
3. Tap **Select File** under **Import Backup**.
4. Choose the `roomledger_backup_2026-xx-xx.json` file exported from your Android app.
5. CozyLedger 2.0 will validate the file and show a **BACKUP PREVIEW**:
   - Number of People
   - Number of Transactions
   - Number of Split Bills
6. Tap **Restore Backup**.

#### What Gets Restored?
- ✅ **User Profile**: Display name and avatar color
- ✅ **All Roommates**: Names, nicknames, colors, UPI IDs, archive statuses
- ✅ **All Transactions**: Single expenses, settlements, dates, categories
- ✅ **All Split Bills**: Equal & Custom split groups, participant shares
- ✅ **All Itemized Lists**: Detailed line items (Meal, Coke, Smoke, etc.) per person
- ✅ **Calculated Balances**: All "YOU OWE", "OWES YOU", and "SETTLED" balances recalculate dynamically with 100% precision.

---

## Summary Cheat Sheet

| Action | Command / Location |
|---|---|
| **Deploy to Vercel** | `cd "Web App" && npx vercel` |
| **PWA Install** | Phone Browser → Menu → *Add to Home Screen* |
| **Android Export** | Old App → Settings → Export Backup |
| **Web Import** | CozyLedger 2.0 → Settings → Import Backup |
| **Offline Support** | Automatic via IndexedDB & PWA Service Worker |
