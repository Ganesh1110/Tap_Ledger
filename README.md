<div align="center">
  <img src="docs/images/tapledger_banner.jpg" alt="TapLedger Banner" width="100%" />

  <h1>TapLedger</h1>
  <p><strong>Privacy-First Android Personal Finance, Envelope Budgeting &amp; On-Device AI Ledger</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Kotlin-2.0.21-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin" />
    <img src="https://img.shields.io/badge/Jetpack_Compose-Material_3-4285F4?style=for-the-badge&logo=jetpackcompose&logoColor=white" alt="Jetpack Compose" />
    <img src="https://img.shields.io/badge/Room-SQLite_2.6.1-0F9D58?style=for-the-badge&logo=sqlite&logoColor=white" alt="Room" />
    <img src="https://img.shields.io/badge/LiteRT--LM-Gemma_4_On--Device-10B981?style=for-the-badge&logo=google&logoColor=white" alt="LiteRT-LM" />
    <img src="https://img.shields.io/badge/Min_SDK-29%20%7C%20Target_35-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android SDK" />
  </p>
</div>

---

**TapLedger** is a personal, privacy-first Android monthly budget and expense tracking application designed for single-user financial management. It automatically captures bank and UPI payment alerts, classifies spending with smart merchant rules, imports historical PDF/CSV bank statements completely offline, tracks account balances independently from budget envelopes, and runs local LLM inference via Google's **LiteRT-LM** runtime.

## App Screenshots

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="docs/images/screen_dashboard.png" alt="Dashboard &amp; 50/30/20 Budget Buckets" width="250" /><br />
        <sub><strong>Dashboard &amp; Safe Daily Spend</strong></sub>
      </td>
      <td align="center">
        <img src="docs/images/screen_transactions.png" alt="Transactions &amp; Spending Calendar" width="250" /><br />
        <sub><strong>Transactions &amp; Spending Heatmap</strong></sub>
      </td>
      <td align="center">
        <img src="docs/images/screen_settings_tools.png" alt="Settings &amp; Tools" width="250" /><br />
        <sub><strong>Smart Rules, PDF Importer &amp; Local AI</strong></sub>
      </td>
    </tr>
  </table>
</div>

---

## Key Architectural Principles

1. **Transaction = Financial Fact**  
   Represents where real money actually moved (e.g., HDFC debit ₹850, SBI credit ₹10,000, card bill payment ₹5,000). Categories belong in `transaction_allocations`, not on `transactions`.
2. **Paise-Only Integer Arithmetic (Zero-Float)**  
   All monetary values are stored and computed strictly as signed `Long` in paise (`₹1,234.56` = `123456L`). Floating-point arithmetic (`Double`, `Float`) is strictly prohibited across financial logic and enforced by `ZeroFloatScannerTest`.
3. **Account Balance Calculation**  
   Tracks real money movements: `opening_balance + all valid incoming - all valid outgoing`. Includes `PENDING` and `CATEGORIZED`; excludes `IGNORED` and `VOIDED`.
4. **Asia/Kolkata Display & Budget Boundaries**  
   Budget months and half-open `[start_at, end_at)` boundaries are calculated deterministically in `Asia/Kolkata` epoch milliseconds.
5. **Credit Card Sign Convention**  
   - **Asset accounts** (Bank, Cash): positive = money owned.
   - **Credit cards**: negative = liability owed (`-₹8,000`). Purchases increase liability (`-₹9,000`); bill payments decrease liability (`-₹4,000`).
6. **Monthly Category Snapshots**  
   Category configurations are snapshotted in `budget_allocations` per period so edits never distort historical months.
7. **Privacy-Preserved Data Processing**  
   All parsing (SMS/notifications, PDF/CSV statements, merchant rules, and local LLM inference) executes 100% locally on your device. `INTERNET` permission is used strictly for user-initiated `.litertlm` model downloads from Hugging Face.
8. **Safe Encrypted Database Backups**  
   Backups use SQLite `VACUUM INTO` snapshots with `PRAGMA integrity_check`, optional silent auto-backup, and notification spooling during restores.

---

## System Dataflow

```mermaid
flowchart LR
    A["Bank / UPI Alerts<br/>(NotificationListener)"] --> P["FinancialNotificationParser<br/>(Regex + Dedup)"]
    B["Bank Statements<br/>(PDFBox / CSV / TSV)"] --> S["StatementParser<br/>(Balance Delta + Clean Merchant)"]
    P --> M["MerchantRepository<br/>(Integer Confidence >= 80%)"]
    S --> M
    M --> R["Room Ledger<br/>(Long Paise + Allocations)"]
    R --> D["Dashboard &amp; Canvas Charts<br/>Widgets &amp; Month Close"]
    L["LiteRT-LM Engine<br/>(Gemma 4 / Qwen / SmolLM2)"] -. "On-Device Inference" .-> M
```

---

## Core Features & Modules

### 1. Automated Financial Notification Ingestion
- **Listener Service**: `FinancialNotificationListenerService` captures bank and UPI payment alerts in real time.
- **Regex Parser Engine**: Anonymized regex parsers for major Indian banks and UPI apps (HDFC, SBI, ICICI, Axis, GPay, PhonePe, Paytm).
- **Smart Filtering & Deduplication**: Filters out OTPs and promotional messages with multi-level fingerprint deduplication.
- **OEM Reliability**: `NotificationListenerLivenessWorker` and 1-tap `requestRebind` recovery for Xiaomi/HyperOS and background-restricted devices.

### 2. Smart Merchant Auto-Categorization Rules
- **Adaptive Integer Confidence Scoring**: Automatically suggests a category when `(times_confirmed * 100) >= 80 * (times_confirmed + times_overridden)` and `times_confirmed >= 2`.
- **P2P Exclusion Guard**: Ignores personal phone numbers and individual VPAs to avoid polluting merchant rules.
- **1-Tap Inbox Auto-Confirm**: Batch-confirm all matched pending transactions in a single tap, or manage custom keyword rules in **Smart Merchant Rules**.

### 3. 100% Offline Bank Statement Importer (PDF, CSV, TSV)
- **PDF & CSV/TSV Support**: Parses digital bank statements via `pdfbox-android` (including password-protected bank PDFs with an in-memory password prompt) and standard CSV/TSV exports.
- **Bank Format Auto-Detection**: Supports HDFC (`Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance`), SBI, ICICI, Axis, Kotak, IndusInd, PNB, and generic formats.
- **Exact Balance Delta Classification**: Uses `Long` paise running-balance deltas (`previousBalance ± amount`) to accurately distinguish debits from credits even when PDF columns collapse.
- **Duplicate & Rule Matching**: Automatically flags duplicates against existing account transactions and applies Smart Merchant Rules on import.

### 4. On-Device AI Engine (LiteRT-LM / Gemma 4)
- **In-App Model Manager**: Download quantized `.litertlm` models (**SmolLM2 360M**, **Qwen 2.5 1.5B**, **Gemma 4 E2B IT**) directly inside the app with live MB progress, or import a local `.litertlm` file from device storage.
- **Local Inference Runtime**: Powered by Google's `litertlm-android` SDK (`com.google.ai.edge.litertlm`), running prompts locally on device.

### 5. Smart Fintech & Insights Suite
- **Glance Privacy / Incognito Mode**: Mask sensitive balances across the dashboard and widgets with one tap.
- **"Can I Afford It?" Simulator**: Simulates large purchases against remaining monthly budget, net worth, and safe daily spend.
- **Micro-Leak Detector**: Highlights small recurring spends under ₹150 that silently erode monthly budgets.
- **Subscriptions & Stealth Price-Hike Detector**: Tracks upcoming recurring bills and flags price increases over previous billing cycles.
- **Bill Split & Reimbursement (IOU) Tracker**: Track shared expenses and pending reimbursements.
- **"Worth It vs Impulse" Rating**: Tag discretionary purchases to spot impulse spending patterns.

### 6. Home Screen Widgets
- **Overview & Safe Spend Widget**: Live Safe Daily Spend, Remaining Budget, and Net Worth right on your home screen.
- **Upcoming Bills & Dues Widget**: Displays upcoming subscriptions and due dates without opening the app.

### 7. Custom Compose Canvas Chart Engine
- Pure Jetpack Compose `Canvas` visualizations with zero external charting dependencies:
  - Burn-Up / Projection Line Charts (`DashboardBurnUpCard`)
  - Six-Period Bar Trend Charts (`DashboardSixPeriodTrendCard`)
  - Donut & Ring Charts (`DashboardBucketRingsCard`, `CategoryDonutCard`)
  - Daily Spending Heatmaps (`SpendingHeatmapCard`)
  - Accessibility tooltips (`ChartTooltip`) & pattern overlays (`ChartPatternLegendSheet`).

### 8. App Security, Dual-Mode & Encrypted Backup
- **Argon2id MPIN Lock**: Key derivation via BouncyCastle (`bcprov-jdk18on`) + Android KeyStore (`AndroidMpinKeystore`) with configurable inactivity lock and step-up authentication.
- **Manager / Saving Dual-Mode**: Dedicated `SavingNavGraph` isolation for savings goals, emergency fund gauge, FD/SIP/RD tracking, and Dip Guard protection.
- **Silent Encrypted Auto-Backup**: Automated local snapshots using `VACUUM INTO` and `PRAGMA integrity_check`.

---

## Tech Stack & Core Libraries

| Area | Technology |
| :--- | :--- |
| **Language** | Kotlin 2.0.21 |
| **UI Framework** | Jetpack Compose + Material 3 |
| **Architecture** | MVVM + Clean Repository Pattern |
| **Database** | Room 2.6.1 + SQLite (KSP schema export & migrations) |
| **Dependency Injection** | Hilt 2.52 |
| **On-Device AI** | Google LiteRT-LM (`litertlm-android:0.9.0`) |
| **PDF Parsing** | `pdfbox-android:2.0.27.0` (100% offline) |
| **Cryptography** | Argon2id (BouncyCastle `bcprov-jdk18on`) + Android KeyStore |
| **Async & Background** | Kotlin Coroutines 1.9.0, Flow, WorkManager 2.10.0 |
| **Min / Target SDK** | 29 / 35 |
| **Timezone & Currency** | `Asia/Kolkata` / `Long` paise arithmetic |

---

## Directory Structure

```text
TapLedger/
├── .github/workflows/
│   └── android.yml                # CI unit tests and build verification
├── docs/images/                   # README visual assets
├── app/
│   ├── src/main/java/com/tapledger/
│   │   ├── core/
│   │   │   ├── ai/                # DeviceHardwareDetector & LocalLlmEngine (LiteRT-LM)
│   │   │   ├── database/          # TapLedgerDatabase, Entities, DAOs, Migrations
│   │   │   ├── model/             # Enums, MoneyFormatter (paise & lakh formatting)
│   │   │   ├── preferences/       # AiPreferences & app settings
│   │   │   ├── security/          # Argon2id MPIN Hasher, KeyStore, Lock Policy, PrivacyMode
│   │   │   └── util/              # DateTimeUtils (Asia/Kolkata), PermissionUtils
│   │   ├── data/
│   │   │   ├── backup/            # BackupManager (VACUUM INTO), RestoreNotificationBuffer
│   │   │   └── repository/        # Account, Budget, Merchant, Transaction, TransferPlan
│   │   ├── di/                    # Hilt Dependency Injection Modules
│   │   ├── domain/                # Calculators, MonthCloseEngine, SmartFintechFeatures, Validators
│   │   ├── parser/                # FinancialNotificationParser & StatementParser (PDF/CSV)
│   │   ├── service/               # FinancialNotificationListenerService & Workers
│   │   ├── widget/                # Overview & Upcoming Bills Home Screen Widgets
│   │   └── ui/
│   │       ├── charts/            # Custom Compose Canvas Charts & Tooltips
│   │       ├── components/        # Reusable Cards, MoneyText, StatusBadges
│   │       ├── navigation/        # TapLedgerNavGraph, SavingNavGraph, MainScaffold
│   │       ├── screens/           # Dashboard, Pending Inbox, Transactions, Accounts,
│   │       │                      # StatementImport, MerchantRules, AiSettings, Saving, Backup
│   │       └── theme/             # Material 3 Color, Type, Spacing, Motion
│   └── src/test/java/com/tapledger/# Unit test suite (Parsers, Calculators, Security, ZeroFloat)
├── decisions.md                   # Architectural decision log (D001–D015)
└── build.gradle.kts / settings.gradle.kts
```

---

## Testing & Developer Commands

### 1. Run Unit Tests
```bash
./gradlew testDebugUnitTest
```

### 2. Build Signed Release APK
```bash
./gradlew assembleRelease
```

### 3. Install & Simulate Financial Notifications via ADB
```bash
# Install release APK preserving local data
adb install -r app/build/outputs/apk/release/app-release.apk

# HDFC Bank UPI Debit
adb shell 'cmd notification post -t "HDFC Bank" tag "Sent Rs. 850.00 from HDFC Bank A/C **1234 to SWIGGY on 08-10-26 via UPI Ref 428192837482. Avl Bal: Rs 49,150.00"'

# SBI UPI Debit
adb shell 'cmd notification post -t "SBI" tag "Dear UPI user A/C 5678 debited by 1,200.00 on 08Oct26 tran id 429182374928"'

# Google Pay Payment
adb shell 'cmd notification post -t "Google Pay" tag "Paid ₹850 to Swiggy"'

# OTP / Non-Financial Notification (Filtered Out)
adb shell 'cmd notification post -t "HDFC Bank" tag "123456 is your secret OTP for transaction of Rs. 500.00. Do not share."'
```
