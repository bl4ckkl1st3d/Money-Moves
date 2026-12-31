# DATABASE.md: Money Moves data architecture (v2, draft)

Status (2026-12-30): **implemented:** user doc, accounts (stored `balance`), two-level categories, transactions incl. **transfers** and `time`, v1 migration, Wallet CSV import, Recalculate balances, security rules. **Implemented 2026-12-31:** budgets, goals, recurring (Plan page; `src/data/plans.js` validation, `src/lib/budgets.js` / `goals.js` / `recurring.js` math, rules `validBudget` / `validGoal` / `validRecurring`; **re-publish `firestore.rules`** before switching to Firestore). **Not yet:** the composite indexes in §7 (no current query needs them).

**Testing mode (2026-12-30, user request):** Firestore reads and writes are switched off by default. `DATA_BACKEND` in `src/config.js` reads `VITE_DATA_BACKEND` and defaults to `'local'`, which uses `LocalDataProvider` → `src/data/useLocalStore.js`: the same data shape and the same `DataContext` API, held in memory and saved to **localStorage** under `money-moves:v2:{uid}`. localStorage is used instead of cookies, because cookies hold about 4KB and the imported records alone are tens of KB. Data stays in that one browser. Put `VITE_DATA_BACKEND=firestore` in `.env.local` and restart the dev server to use Firestore again. Back up first from **Imports → Export all records**, then import that CSV once you're on Firestore; record IDs are deterministic, so nothing duplicates.

Code: `src/data/` (`firestore.js` = every read/write, `ledger.js` = balance math + validation, `seed.js`, `importWallet.js`, `csv.js`), `src/context/DataProvider.jsx`, `src/hooks/useData.js` + `usePeriodTransactions.js`.

## 0. Decisions this is built on (user, 2026-12-30)

| Question | Answer | Consequence |
|---|---|---|
| Database | **Cloud Firestore** (Standard edition, `(default)` database) | Realtime Database is not used |
| Features | Accounts + transfers, budgets, savings goals, recurring records, custom categories | §2 |
| Users | **Just me**: every Google account has its own private data | All data lives under `users/{uid}`. No sharing layer. |
| Currency | **One currency: PHP** | No exchange rates. `config.js` becomes `PHP` / `en-PH`. |
| Plan | Firebase **Spark (free)** | **No Cloud Functions** (they need Blaze). All logic runs in the client and is enforced by security rules. |
| Statistics | **No stored monthly totals.** Calculated from that period's transactions. | §3. Only account `balance` and goal `saved` are stored. |
| Accounts | Start with **one** renamable account. Unlimited accounts and free-text types. | §2 accounts |

---

## 1. Principles

1. **Everything is under `users/{uid}/…`.** One rule (`isOwner`) isolates every user.
2. **Money is an integer number of centavos.** `₱1,234.50` is stored as `123450`. Never use floats for money, because `0.1 + 0.2 ≠ 0.3`.
3. **Dates are `'YYYY-MM-DD'` strings** in the user's local calendar (as today). They sort and range-query correctly and never shift a day because of time zones. Timestamps (`createdAt`, `updatedAt`) are for auditing only.
4. **Refer to things by ID, not by name.** Records store `categoryId` and `accountId`, so renaming "Food" to "Groceries" changes nothing else.
5. **Store only the totals needed on every screen.** That's account `balance` and goal `saved` (§4). Everything else (income, spending, categories, budgets, trends) is calculated from the transactions of the period being viewed. Reading a month is about 150 reads and a year about 1,800, well inside the free 50,000 a day. The app never reads your whole history just to show a balance.
6. **Every write goes through one data module** (`src/data/`). That module updates the record *and* its totals in one atomic `writeBatch`. Components never call Firestore directly.
7. **It must work offline.** `writeBatch` + `increment()` work offline and merge safely when back online. `runTransaction` does **not** work offline, so it is only used where noted.

---

## 2. Collections

```
users/{uid}                          profile + settings (1 doc)
 ├─ accounts/{accountId}             Cash, BDO Savings, GCash, Credit card…
 ├─ categories/{categoryId}          Food, Salary… (seeded, user-editable)
 ├─ transactions/{txId}              every income / expense / transfer
 ├─ budgets/{categoryId}             monthly limit per expense category
 ├─ goals/{goalId}                   savings targets
 └─ recurring/{ruleId}               repeating records (salary, rent, Netflix)
```

### `users/{uid}`
| Field | Type | Notes |
|---|---|---|
| `displayName` | string | Copied from Google on first sign-in |
| `currency` | `'PHP'` | Fixed for now. Kept so multi-currency stays possible later. |
| `locale` | `'en-PH'` | |
| `weekStartsOn` | `0` \| `1` | Sunday / Monday, for the calendar |
| `schemaVersion` | number | `2`. Used to run migrations (§9). |
| `createdAt` | timestamp | |

### `accounts/{accountId}`
| Field | Type | Notes |
|---|---|---|
| `name` | string ≤ 40 | "GCash", "BPI Savings". Renamable at any time. |
| `type` | string ≤ 30 | **Free label the user picks or types.** The UI suggests Cash, Bank, E-wallet, Credit card, Savings, but any text is allowed. Only used for grouping and the icon. |
| `openingBalance` | int (centavos, may be negative) | Balance on `openingDate`, before any records |
| `openingDate` | `'YYYY-MM-DD'` | |
| `balance` | int (centavos) | **Stored total** = opening + all records touching this account (§4) |
| `icon` | string | lucide icon name |
| `order` | int | Display order |
| `archived` | bool | Accounts with history are archived, never deleted. **At least one account must stay active.** |
| `createdAt`, `updatedAt` | timestamp | |

**Accounts start at one.** First sign-in creates a single account, `name: "Cash", type: "Cash"`, which can be renamed. After that the user adds as many accounts as they want, of any type. There is no limit on how many accounts or types there are. Balances may go negative (e.g. a credit card), and no type gets special treatment.

### `categories/{categoryId}`
| Field | Type | Notes |
|---|---|---|
| `name` | string ≤ 40 | |
| `parentId` | string \| null | **Two levels:** `null` = a top-level group (Vehicle), otherwise the group it belongs to (Vehicle › Fuel). A group can be used on records itself, e.g. a record filed simply under "Vehicle". No deeper nesting. |
| `kind` | `'income'` \| `'expense'` | Decides which picker it appears in. Subcategories inherit their group's kind. |
| `icon` | string | lucide icon name |
| `order` | int | |
| `archived` | bool | Hidden from pickers but old records still show it |

Seeded on first sign-in with the **Wallet-style tree** below (the user's existing categories, from the Wallet import), not the flat list in `config.js`:

| Group (kind) | Subcategories |
|---|---|
| Food & Drinks | Bar, cafe · Restaurant, fast-food · Groceries |
| Shopping | Stationery, tools · Electronics, accessories · Clothes & Footwear |
| Housing | Energy, utilities |
| Transportation | Public transport |
| Vehicle | Vehicle maintenance · Parking · Fuel |
| Life & Entertainment | Alcohol, tobacco · Charity, gifts · Holiday, trips, hotels · Books, audio, subscriptions · Hobbies · Active sport, fitness · Wellness, beauty · Health care, doctor |
| Communication, PC | Software, apps, games · Internet |
| Financial expenses | Charges, Fees · Loans, interests |
| Investments | Financial investments |
| Income *(income)* | Gifts · Refunds (tax, purchase) · Wage, invoices |
| Others | Missing |
| Unknown | Unknown expense |

Stats roll up: spending in "Fuel" also counts toward "Vehicle", so a budget set on the Vehicle group covers all its subcategories. Colors are **not** stored per category, because `DESIGN.md` allows only one hue plus red. Charts shade by rank.

### `transactions/{txId}`
| Field | Type | Required for | Notes |
|---|---|---|---|
| `type` | `'income'` \| `'expense'` \| `'transfer'` | all | |
| `amount` | int > 0 (centavos) | all | Always positive. `type` gives the direction. |
| `date` | `'YYYY-MM-DD'` | all | |
| `time` | `'HH:MM'` (24h) \| null | – | Orders records within a day. Imported from Wallet. |
| `accountId` | string | all | Where money goes *in* (income) or comes *out of* (expense, transfer) |
| `toAccountId` | string | transfer only | Must differ from `accountId` |
| `categoryId` | string | income, expense | `null` on transfers. Transfers are never income or spending. |
| `note` | string ≤ 500 | – | |
| `goalId` | string | – | Set on transfers that fund a goal (§2 goals) |
| `recurringId` | string | – | Set when created by a recurring rule |
| `createdAt`, `updatedAt` | timestamp | | |

- **`type` is the money direction, not the category's kind.** A refund filed under Fuel is `income` in an expense category, and that's allowed.
- **A transfer is one document, not two.** Paying a credit card is a transfer from your bank account to the card account. Topping up GCash is a transfer from your bank account to GCash.
- Records created by a recurring rule use a **fixed ID: `{ruleId}_{YYYY-MM-DD}`**, so the same occurrence can't be posted twice (§5).

### `budgets/{categoryId}`
The document ID **is** the expense category's ID, so each category has at most one budget.

| Field | Type | Notes |
|---|---|---|
| `limit` | int > 0 (centavos) | Per calendar month |
| `startMonth` | `'YYYY-MM'` | Budget applies from this month |
| `rollover` | bool | Unspent amount carries into next month (v2.1, optional) |

Spending against the budget is the sum of this month's expense transactions in that category. The dashboard already loads this month's transactions, so it costs **no extra reads**.

### `goals/{goalId}`
| Field | Type | Notes |
|---|---|---|
| `name` | string ≤ 60 | "Emergency fund" |
| `target` | int > 0 (centavos) | |
| `targetDate` | `'YYYY-MM-DD'` \| null | |
| `accountId` | string | The account the money sits in (usually `savings`) |
| `saved` | int | **Stored total** of contributions |
| `status` | `'active'` \| `'achieved'` \| `'archived'` | |

**As built (2026-12-31): goals are earmarks.** "Add money" / "Take out" changes `saved` and appends `{ id, date, amount, note }` to a `log` array on the goal (max 300); it does not create a transaction. `accountId` is optional and only says where the money is kept, so the Plan page warns when that account's balance is below its goals' `saved`. Reaching `target` sets `status: 'achieved'`. The transfer design below is kept for a later version.

**Original design:** contributing is a *transfer into the goal's account* tagged with `goalId`, e.g. ₱2,000 from BPI to Savings for "Emergency fund". It adds to `saved`. A transfer *out of* that account tagged with the goal subtracts. Several goals can share one savings account.

### `recurring/{ruleId}`
| Field | Type | Notes |
|---|---|---|
| `template` | map | `{ type, amount, accountId, toAccountId?, categoryId?, note }`, the same shape as a transaction |
| `freq` | `'daily'` \| `'weekly'` \| `'monthly'` \| `'yearly'` | |
| `interval` | int ≥ 1 | Every *n* periods |
| `dayOfMonth` | 1–31 | Monthly. 31 means the last day in shorter months. |
| `startDate`, `endDate` | `'YYYY-MM-DD'` / null | |
| `nextDate` | `'YYYY-MM-DD'` | Next occurrence not yet posted |
| `autoPost` | bool | `true`: posted automatically. `false`: shows as "due, confirm?" |

As built: `freq` is `weekly` / `monthly` / `yearly` (no daily). Monthly repeats on `startDate`'s day, and a 31st falls on the last day of shorter months, so there is no separate `dayOfMonth`. `nextDate` is set to the first occurrence **on or after today** when a rule is saved: a start date in the past only anchors the schedule, so a rule never back-fills over imported history. `nextDate: null` with `active: false` means the rule has ended.
| `active` | bool | |

---

## 3. What each screen reads

| Screen | Reads | Approx. documents (≈5 records/day) |
|---|---|---|
| App start (live listeners) | `users/{uid}`, `accounts`, `categories`, `budgets`, `goals`, `recurring` | ~50, and doesn't grow with history |
| Dashboard, this month | `transactions where date >= monthStart` (live) | ~150 |
| Dashboard, a past month | `transactions where date >= thatMonthStart` (one query up to today, see Balance Trend) | ~150 × months back |
| Dashboard, a year | `transactions where date in year` | ~1,800 |
| Account detail | `transactions where accountId == X order by date desc limit 50` (paged) | 50 per page |
| Forecast | `recurring` + account balances (already loaded), plus the last 3 months of transactions for average spending | ~450 |

The current v1 code reads **every transaction ever** on each start. v2 reads only the period on screen. The Firestore offline cache also saves reads when you return to a period within the same session.

### How the dashboard is computed in v2
- **Balance tile / gauge:** sum of `accounts[].balance` (stored).
- **Period income/expense, Cash flow, Expenses Structure, Spending calendar, Last records:** added up in the app from the period's transactions. Transfers are excluded.
- **Balance Trend:** works **backwards from today's stored balance**: balance at the end of any day = Σ `accounts.balance` − net of every transaction *after* that day. For the current period that's exactly the transactions already loaded. For a past period the query runs from that period's start to today.
- **Budgets:** `budgets` + this month's transactions (already loaded).
- **vs previous period:** one extra query for the previous period's transactions (≈150 reads for a month).

If multi-year charts are ever wanted, monthly totals can be added later and backfilled from transactions by the repair tool.

---

## 4. Keeping the stored totals correct

All in `src/data/transactions.js`, one `writeBatch` per user action:

| Action | Writes in the same batch |
|---|---|
| **Add** | set `transactions/{id}`; `increment` the balance of the account(s) it touches; `increment` `goals/{goalId}.saved` if tagged |
| **Edit** | Apply the *reverse* of the old record and then the new one, using the old record already loaded in memory. This works even if the amount, account or goal changed. |
| **Delete** | delete the doc and apply the reverse effects |

`increment()` merges correctly when edits made offline sync later. If the totals ever drift (for example after a bug), **Settings → Recalculate totals** (`src/data/repair.js`) rebuilds every account `balance` and goal `saved` from the transactions. It reads all of them, once.

---

## 5. Recurring records (no server)

On app start, and once a day while open, the client checks each `active && autoPost` rule with `nextDate <= today`. For each due occurrence it:
1. Creates `transactions/{ruleId}_{date}` with the batch from §4.
2. Moves `nextDate` forward in the same batch.

The fixed ID stops the same occurrence being posted twice: if a second device tries, the record already exists. **Known gap:** two devices that are *both offline* could double-count that occurrence's totals. Recalculate totals fixes it, and for one person this is rare. Rules with `autoPost: false` only show a "Due: confirm" prompt.

---

## 6. Security rules (outline, the real file comes with implementation)

- `isOwner(uid)`: `request.auth.uid == uid`, applied to every path under `users/{uid}`. Everything else is denied.
- **transactions:**
  - `type` must be one of the 3 allowed values, and `amount` a positive whole number, at most ₱1 billion.
  - `date` must match `YYYY-MM-DD`, and `note` can be at most 500 characters.
  - A transfer must have a `toAccountId` that differs from `accountId`, and no `categoryId`. Income and expense must have a `categoryId` and no `toAccountId`.
  - No unknown fields are allowed (`keys().hasOnly([...])`).
- **accounts / categories / budgets / goals / recurring:** the shape is checked the same way, using `hasOnly` and type checks.
- **Stored totals** (`accounts.balance`, `goals.saved`) must be whole numbers. Rules can't verify they're correct, which is why the repair tool exists.
- **Limits:** none on accounts or categories (user decision). Rules still cap field lengths.

## 7. Indexes (`firestore.indexes.json`)

Single-field date range queries need no index. Composite indexes:
- `transactions`: `accountId ASC, date DESC` (account detail page)
- `transactions`: `toAccountId ASC, date DESC` (transfers *into* an account)
- `transactions`: `categoryId ASC, date DESC` (category drill-down)
- `transactions`: `goalId ASC, date DESC` (goal history)
- `transactions`: `type ASC, date DESC` (income-only / spending-only pages)

`firebase.json` gets `"indexes": "firestore.indexes.json"`, so `firebase deploy --only firestore` publishes rules and indexes together.

## 8. Code layout

```
src/data/
  paths.js          collection/doc refs for users/{uid}/...
  money.js          toCentavos('1,234.50') → 123450, fromCentavos, formatPHP
  transactions.js   add / update / remove (batched totals, §4)
  accounts.js       create / rename / archive, opening balance
  categories.js     seed defaults, CRUD, archive
  budgets.js, goals.js, recurring.js (+ posting job §5)
  repair.js         Recalculate totals
  migrate.js        v1 → v2 (§9)
src/context/
  DataProvider.jsx  live listeners for the small collections;
                    replaces TransactionsProvider
src/hooks/
  useAccounts, useCategories, useBudgets, useGoals,
  usePeriodTransactions(start, end)   live query for the period on screen
src/lib/transactions.js              pure stats from a transaction list (exists today)
```

## 9. Migration from v1 (current code)

v1 shape: `users/{uid}/transactions/{id}` = `{ type, amount (float pesos), category (name), note, date, createdAt }`. There's no user doc, no account or category documents, and no stored totals.

On sign-in, if `users/{uid}.schemaVersion` is missing or below 2, `migrate.js` does the following once:
1. Creates the user doc, seeds categories, and creates the single starting **"Cash"** account (renamable) with `openingBalance 0`.
2. Rewrites each transaction: `amount × 100 → int`, `category` name → `categoryId` (creating a category if the name is unknown), `accountId = cash`.
3. Runs Recalculate totals (account balances), then sets `schemaVersion: 2`.

Your project is new, so this probably runs on zero or only a few records.

## 9b. Importing from Wallet by BudgetBakers

A one-time import from `records.csv` (made from a saved Wallet Records page with `python -I tools/wallet_to_csv.py <saved.htm> <out_dir>`). Columns: `date, time, type, amount, account, to_account, parent_category, category, note`. Amounts are positive pesos with 2 decimals, and `type` gives the direction.
- Accounts named in the CSV are created if missing (`Cash`, `Bybit`, `BPI Banko`), with `openingBalance 0`. Wallet's opening balances aren't in the export, so compare balances afterwards and fix them by editing each account's opening balance.
- Category names are matched to the seeded tree by (group, name), and any unknown ones are created.
- Wallet's paired "Transfer, withdraw" rows have already been merged into single `transfer` records.
- Import runs as batched writes of 400 records at most each (Firestore's limit is 500 per batch), then Recalculate totals.

## 10. Not in v2 (deliberately)
Multi-currency, shared households, investments, bank imports, attachments/receipts. The `currency` field and the `users/{uid}` root leave room for them later.
