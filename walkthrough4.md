# 🏡 Cozy Ledger — Product Roadmap, UX Improvements & Feature Walkthrough

> **App Version:** v3.3.0  
> **Target Goal:** Transform Cozy Ledger into the ultimate, frictionless, offline-first roommate expense manager that solves real-world shared living friction.

---

## Executive Summary & Current Architecture State

Cozy Ledger is currently a high-performance, privacy-focused, offline-first Progressive Web App built with **Vite, React, TypeScript, Dexie (IndexedDB), and Vanilla CSS (Neon Glassmorphic Design System)**.

### Core Strengths Already Implemented
1. **Precision Balance Engine**: Pairwise debt graph reduction (`YOU_OWE` / `OWES_YOU` / `SETTLED`).
2. **Smart Split Engine**: Equal split, custom itemized split, auto-balancing unlocked shares, paise-precision remainder allocation.
3. **Inline Math Evaluator**: Native expression parsing (`183+347`, `50*3`, `(100-20)/4`) directly inside amount fields without `eval()`.
4. **Quick Cart Catalog**: Pre-seeded & customizable micro-items (Milk, Water, Eggs, Snacks) with 1-tap stepper chips and auto-grouped descriptions (`5x Milk, 1x Water`).
5. **WhatsApp Reminders**: Sanitized 10-digit phone number support with pre-filled polite Hinglish payment reminder links (`wa.me/91XXXXXXXXXX`).
6. **Digital Receipt & Edit/Delete**: Comprehensive digital bill modal with edit mode, line item breakdown, and instant balance recalculation.

---

## 🌟 8 Strategic Features & Improvements to Solve Real-World Roommate Problems

---

### 1. 📲 Direct UPI Intent App Switching (`upi://pay`)
* **Real-World Problem**: Copying a UPI ID, leaving Cozy Ledger, opening PhonePe or Google Pay manually, and typing the amount takes 5-6 tedious steps.
* **Proposed Solution**:
  - Implement direct UPI Intent URIs: `upi://pay?pa=bisu@upi&pn=Bisu&am=250&cu=INR&tn=CozyLedgerSettlement`.
  - On mobile devices, tapping **"Pay via GPay / PhonePe"** directly launches the installed UPI app with pre-filled recipient and exact settlement amount!
  - Provide fallback UPI QR code generation and 1-tap copy UPI ID for desktop browsers.
* **UX Impact**: Reduces settlement friction from 6 steps down to **1 tap**.

---

### 2. 🔄 Recurring Monthly Bills & Flat Subscriptions Engine
* **Real-World Problem**: Fixed expenses like Rent (₹15,000), Wi-Fi (₹799), Maid Salary (₹3,000), and Cook (₹4,000) repeat every month. Manually re-entering them every month is tedious.
* **Proposed Solution**:
  - Add a **"Recurring Bills"** tab in Settings or a toggle in Add Expense ("Repeat Monthly").
  - On the 1st of every month (or custom due date), show a sleek **"1-Tap Generate Monthly Rent & Bills"** notification banner on the Home Screen.
  - Clicking banner pre-fills all recurring bills and splits them among active roommates with a single confirmation tap.
* **UX Impact**: Saves 10-15 minutes of manual data entry every single month.

---

### 3. 📷 Receipt & Bill Photo Attachments (Offline Compression)
* **Real-World Problem**: Roommates buy groceries, vegetables, or hardware supplies and lose paper receipts. Disputes arise later over exact prices or item inclusions.
* **Proposed Solution**:
  - Add a camera / file upload input inside `AddExpenseModal` ("Attach Receipt Photo").
  - Compress uploaded images client-side (HTML5 Canvas to WebP under 150KB) and store as Base64/Blob inside IndexedDB.
  - Display full-screen receipt preview inside `DigitalBillModal` with zoom and download features.
* **UX Impact**: Complete proof of purchase, zero roommate arguments over lost bills.

---

### 4. 📊 Monthly Analytics & Category Budget Insights
* **Real-World Problem**: Flatmates want to know where their money went this month—how much was spent on Groceries vs Food vs Electricity vs Entertainment.
* **Proposed Solution**:
  - Add an **"Analytics"** section under History or Home screen.
  - Visual category breakdown progress bars with neon color accents:
    - 🍕 **Food & Groceries**: ₹8,450 (45%)
    - ⚡ **Room & Utilities**: ₹6,200 (33%)
    - 🍿 **Entertainment**: ₹4,100 (22%)
  - Show individual contribution percentages (e.g. Bisu paid 55% of total flat bills this month).
* **UX Impact**: Complete financial transparency and effortless flat budgeting.

---

### 5. 📄 1-Tap PDF & CSV Flat Statement Export
* **Real-World Problem**: At the end of the month, roommates need a clean statement to share in their flat WhatsApp group or send to the landlord.
* **Proposed Solution**:
  - Add an **"Export Statement"** button in History screen.
  - Generate a beautifully styled, printable **Monthly PDF Ledger Statement** containing:
    - Flat Summary (Total Flat Spend, Paid for Others, Net Settlement Totals).
    - Roommate Balance Table (`Rahul: OWES YOU ₹450`).
    - Itemized Transaction List for the selected month.
  - Provide a raw **CSV Export** for spreadsheet enthusiasts.
* **UX Impact**: Professional, shareable monthly report for WhatsApp groups with 1 click.

---

### 6. 🔍 Advanced History Search & Multi-Filter System
* **Real-World Problem**: As transaction history grows to hundreds of entries, finding a specific past bill (e.g., "Wi-Fi bill from July") becomes difficult.
* **Proposed Solution**:
  - Add a sticky search & filter bar at the top of `HistoryScreen`:
    - 🔍 **Search Input**: Live filtering by description or item name.
    - 👤 **Filter by Roommate**: Show transactions involving a specific person.
    - 📁 **Filter by Category**: Food, Drinks, Groceries, Room, etc.
    - 📅 **Date Range Filter**: This Month, Last Month, Custom Range.
* **UX Impact**: Instantly locate any past bill in under 2 seconds.

---

### 7. 🌴 Multi-Group / Trip Expenses Separation
* **Real-World Problem**: Users split apartment expenses with Flatmates, but also go on weekend trips or outings with different groups of friends. Combining all debts into one list creates confusion.
* **Proposed Solution**:
  - Add **Group Management** (e.g. "Flat 302", "Goa Trip 2026", "Office Lunch").
  - Switch between active groups seamlessly via a top group selector dropdown.
  - Balance calculations and settlement summaries remain strictly isolated per group.
* **UX Impact**: Allows managing multiple independent roommate sets or vacation trips in one app.

---

### 8. 📲 Offline QR-Code Ledger Data Sync (Peer-to-Peer)
* **Real-World Problem**: Offline PWA apps cannot sync with other roommates' phones without a central cloud server.
* **Proposed Solution**:
  - Roommate A taps **"Share Ledger State"** -> Generates a compressed QR Code or short JSON token.
  - Roommate B opens Cozy Ledger, taps **"Scan / Import Sync QR"**, and scans A's screen with their mobile camera.
  - Instantly merges transactions and updates both phones offline without needing backend servers!
* **UX Impact**: Pure offline PWA convenience with zero backend server maintenance costs.

---

## 🛠️ Proposed Step-by-Step Implementation Strategy

```mermaid
flowchart TD
    Phase1["Phase 1: High-Impact UX (Direct UPI Intent & Recurring Bills)"] --> Phase2["Phase 2: Receipts & Search (Bill Image Attachments & History Filters)"]
    Phase2 --> Phase3["Phase 3: Insights & Reports (Monthly Analytics & PDF/CSV Export)"]
    Phase3 --> Phase4["Phase 4: Advanced Features (Multi-Group & P2P QR Sync)"]
```

| Phase | Core Deliverable | Difficulty | Impact |
| :--- | :--- | :---: | :---: |
| **Phase 1** | Direct `upi://pay` App Launcher + Recurring Monthly Bills Banner | Low | 🌟🌟🌟🌟🌟 |
| **Phase 2** | Receipt Photo Attachment (IndexedDB Blob) + History Multi-Filter | Medium | 🌟🌟🌟🌟 |
| **Phase 3** | Category Spend Analytics + 1-Tap PDF/CSV Statement Export | Medium | 🌟🌟🌟🌟 |
| **Phase 4** | Multi-Group / Trip Manager + Offline P2P QR Code Sync | High | 🌟🌟🌟🌟🌟 |

---

## Conclusion

By implementing these 8 targeted features, **Cozy Ledger** will evolve from a single-flat debt calculator into a comprehensive, world-class expense platform that eliminates every point of friction in shared living.
