# DESIGN.md: Money Moves

These are the rules for every UI change in this repo. Read this file before writing or restyling any screen. If a rule here conflicts with a request, ask the user before breaking it.

---

## 0. What the audit found (2026-12-30)

| Item | Reality in repo | Consequence |
|---|---|---|
| Stack | React 19 + Vite 8 + react-router 7, **plain JSX (no TypeScript)**, Recharts 3, Firebase | Components are `.jsx`. No TS types. |
| Tailwind | **v4**, CSS-first. There is **no `tailwind.config.*`**; tokens live in `@theme` in `src/index.css` | All tokens go into `src/index.css`. Do not create a `tailwind.config.js`. |
| `globals.css` | **Does not exist.** The global stylesheet is `src/index.css` (imported in `src/main.jsx`) | Every place this doc says "globals" means `src/index.css`. |
| shadcn/ui | Was not installed. **Set up on 2026-12-30.** | See §5. |
| Fonts | Was `Inter` + system stack. **Replaced on 2026-12-30** with self-hosted fonts | §1 |
| Colors | slate-900 `#0f172a` (header, splash, login, icon, `theme-color`), emerald `#34d399` (icon), plus `--color-income #10b981`, `--color-expense #f43f5e`, `--color-forecast #6366f1` (**indigo**) | Three extra hues break the one-dominant, one-accent rule. Merge them (§2). |
| Shadows | `StatCard` uses `shadow-sm` + `ring-1`; the Login button uses `shadow` | Breaks §6. |
| Layout | `Login.jsx` is a centered-everything hero; `EmptyState` is a centered dashed box | Breaks §6 / needs redesign. |
| Spacing | Mostly 4px-multiple utilities: `gap-3` (12px), `h-9` (36px), `mt-1` (4px) | Move to the 8px rhythm (§3). |

---

## 1. Fonts

| Role | Family | Weights used | Where |
|---|---|---|---|
| **Display** | **Bricolage Grotesque** (variable, 200–800) | **200** and **800** only | Page titles, section headings, the hero balance label, empty-state headlines |
| **Body** | **Instrument Sans** (variable, 400–700) | 400, 600 | Paragraphs, buttons, form fields, nav labels |
| **Mono** | **JetBrains Mono** (variable, 100–800) | **200** and **800** | **Every money amount**, dates in tables, percentages, any figure that needs to line up (always `tabular-nums`) |

Loading: use self-hosted `@fontsource-variable/*` packages so the PWA works offline. Do not use the Google Fonts CDN.

```
npm i @fontsource-variable/bricolage-grotesque @fontsource-variable/instrument-sans @fontsource-variable/jetbrains-mono
```
*(Installed on 2026-12-30 and imported in `src/main.jsx`.)*

**NEVER use:** `Inter`, `Roboto`, `Open Sans`, `Arial`, `system-ui`. Also never use the system font stack (`-apple-system`, `Segoe UI`, `Helvetica`, `ui-sans-serif`), not even as the visible fallback. A fallback stack may only end in the bare generic keywords `sans-serif` / `monospace`.

---

## 2. Color: one dominant, one accent

| Token | Value | Role |
|---|---|---|
| `--ink` | `#0f172a` | **Dominant.** The brand's navy-black. Text, header, splash, nav, chart lines, the big surfaces. It is already the icon and `theme-color`. |
| `--accent` | `#34d399` | **Accent.** The emerald from the icon. Use it only on `--ink` surfaces: positive amounts, the active nav item, the primary action, the "up" chart series. |
| `--accent-ink` | `#047857` | The same hue, darker, for accent **text on paper** (`#34d399` on light only reaches ~1.9:1 contrast, below WCAG). It is not a second accent. |
| `--negative` | `#f87171` | **Status color, not a brand color.** Expenses and negative amounts on `--ink` surfaces (~6.4:1 contrast) |
| `--negative-ink` | `#b42318` | The same red, darker, for expense **text on paper** (~6:1). Also used for form errors. |
| `--paper` | `#f5f4ef` | Page background (warm off-white, not pure white) |
| `--ink-2` | `color-mix(in oklab, var(--ink) 65%, var(--paper))` | Secondary text |
| `--ink-3` | `color-mix(in oklab, var(--ink) 35%, var(--paper))` | Tertiary text, hairline rules |
| `--line` | `color-mix(in oklab, var(--ink) 12%, var(--paper))` | Borders, dividers |

Every neutral is mixed from `--ink` and `--paper`. Do not use Tailwind's `slate-*`, `gray-*` or `zinc-*` scales directly.

**Money semantics:**
- Income / positive: `--accent` on ink, `--accent-ink` on paper, weight 800.
- Expense / negative: **red.** Use `--negative` on ink and `--negative-ink` on paper, weight 800, with a true minus sign `−` (never a hyphen) so the meaning doesn't depend on color alone. *(User decision, 2026-12-30.)*
- Red is the **only** status color, and it marks **values only**: amounts, the expense chart series, and form errors (text and the invalid-field border). Never use it for surfaces, backgrounds, buttons or headings.
- Forecast: **dashed** `--ink` line at `--ink-3`, and projected figures set in weight 200. There is no indigo.

**Banned:** purple, violet or indigo anywhere. Gradients on white or paper. Decorative gradients in general. The only allowed gradient is a single-hue fade from `--ink` to transparent under a chart area.

Tokens to put in `src/index.css`:

```css
@theme {
  --font-display: "Bricolage Grotesque Variable", sans-serif;
  --font-sans:    "Instrument Sans Variable", sans-serif;
  --font-mono:    "JetBrains Mono Variable", monospace;

  --color-ink:        #0f172a;
  --color-accent:     #34d399;
  --color-accent-ink: #047857;
  --color-paper:      #f5f4ef;
  --color-ink-2:      color-mix(in oklab, #0f172a 65%, #f5f4ef);
  --color-ink-3:      color-mix(in oklab, #0f172a 35%, #f5f4ef);
  --color-line:       color-mix(in oklab, #0f172a 12%, #f5f4ef);
  --color-negative:     #f87171;
  --color-negative-ink: #b42318;

  --radius-control: 8px;
}
```
Tailwind v4 also exposes these as CSS variables (`var(--color-ink)`), so Recharts props use the variables too: `stroke="var(--color-ink)"`. Never hard-code a hex in a component.

The current `--color-income`, `--color-expense` (`#f43f5e`, which only reaches ~3.5:1 on light) and `--color-forecast` tokens are **removed** when this lands, and `StatCard`'s `tone` map moves onto the tokens above.

---

### Two colour exceptions (user decisions, 2026-12-30)

- **Gauge yellow.** The Overview dials run red → yellow → green, like Wallet's. `--caution` (`#f59e0b` light, `#fbbf24` dark, utility `stroke-caution`) is for that middle band **only**. Don't use it for text, badges or warnings.
- **Category colours.** Expenses Structure colours each category group with Wallet's palette (`CATEGORY_COLORS` and `categoryColor()` in `src/data/seed.js`, e.g. Food & Drinks `#f44336`, Vehicle `#aa00ff`). Use them only where categories are compared side by side (charts and their legends). Everywhere else, red and green still carry the meaning.

### Light and dark themes (user decision, 2026-12-30)

There is a toggle (`ThemeToggle`, `src/hooks/useTheme.js`). It sets the `.dark` class on `<html>` and saves the choice in localStorage under `mm-theme`. The script in `index.html` applies it before first paint. Without a saved choice it follows the system.
- **Components use the theme-aware roles, never the raw palette:** `bg-background`, `bg-surface` (panels), `bg-muted`, `text-foreground`, `text-muted-foreground`, `text-subtle`, `border-border`, `text-up` / `text-down` (money), `bg-accent` (brand emerald, the same in both themes).
- Light: paper background, slightly whiter panels, `up` is `--accent-ink`, `down` is `--negative-ink`.
- Dark: background a little deeper than ink, ink panels, `up` is `--accent`, `down` is `--negative`.
- The raw palette (`ink`, `paper`, `accent-ink`…) is only for fixed-color spots, e.g. `text-ink` on an emerald button.

## 3. Spacing: 8px rhythm

- Every margin, padding, gap, width and height is a multiple of **8px**. In Tailwind's 4px scale that means **even steps only**: `2, 4, 6, 8, 10, 12, 16, 20, 24…` (8, 16, 24, 32, 40, 48, 64, 80, 96 px).
- **One exception is the 4px half-step** (`1`): only between an icon and its label, or between a label and the value directly under it.
- Odd steps (`3`, `5`, `7`, `9`, `11`) are banned. Known fixes: `gap-3` becomes `gap-2` or `gap-4`, the avatar `h-9 w-9` becomes `h-10 w-10`, and `mt-1` stays only where it falls under the half-step exception.
- Line heights snap to the grid: 16, 24, 48, 144 px.
- Page gutter is `px-4` (16px) on mobile and `px-8` (32px) at `md`. Sections are separated by `space-y-12` (48px) or more, not `space-y-4`.

---

## 4. Type scale: extremes, not steps

Sizes jump about **3x** and weights use the extremes, **200 or 800**. There are no in-between sizes like 18/20/24/30 and no `font-medium` or `font-semibold` for hierarchy.

| Token | Size / line height | Weight | Font | Use |
|---|---|---|---|---|
| `label` | 12 / 16 | 800, uppercase, `tracking-[0.12em]` | body | Labels above figures, nav, table headers |
| `body` | 16 / 24 | 400 (600 for buttons) | body | All running text and inputs (16px also stops iOS zoom) |
| `display` | 48 / 48 | 200 **or** 800 | display | Page titles, section openers, secondary figures |
| `hero` | `clamp(48px, 24vw, 144px)` / 1 | 800 (forecast at 200) | mono | **One per screen**: the main number (balance, monthly total) |

The 12-to-16 step is the only small jump, because it is a utility tier. Every hierarchy step above body is 16 → 48 → 144. Pair the weights in one lockup: for example `Spending` set at 200 directly above `−$1,240` set at 800 in `--negative-ink`.

---

## 5. Components: reuse before you write

### Already in the repo (import paths are relative; there is no alias)

| Component / helper | Import | Use it for | Debt to fix when touched |
|---|---|---|---|
| `Layout` | `./components/Layout.jsx` | App shell: top bar (desktop nav, Record, theme, account), `<Outlet context={{ openRecord }}/>`, bottom nav, toaster, record sheet. Every authed page renders inside it. | |
| `BottomNav` | `./components/BottomNav.jsx` | Phone nav (`md:hidden`). To add a tab, add it to `nav-items.js`. | |
| `RecordSheet` | `./components/RecordSheet.jsx` | Add / edit / delete an expense, income or **transfer**. Open with `useOutletContext().openRecord(record?)`. | |
| `AccountDialog` | `./components/AccountDialog.jsx` | Create, rename, retype, opening balance, archive | |
| `PeriodPicker` | `./components/PeriodPicker.jsx` | ‹ label › with a popover: Custom range / Weeks / Months / Years. Props `period`, `onChange`. Used by Dashboard and Records. | |
| `CategoryIcon` | `./components/CategoryIcon.jsx` | Round category icon (income emerald, expense red, ⇄ for transfers) | |
| Records page | `./pages/Records.jsx` | Wallet-style list: filter sidebar (sheet on phones), records grouped by day with day totals, click a row to edit | |
| Imports page | `./pages/Imports.jsx` | CSV import, CSV export/backup (`./data/exportCsv.js`, same columns as the importer), local-mode reset | |
| Forecast page | `./pages/Forecast.jsx` + `./lib/forecast.js` | Projected balance, this month vs a normal month, category pace. Averages of the last ≤6 complete months; shares account selection with the Dashboard (`./hooks/useAccountSelection.js`). | |
| Plan page | `./pages/Plan.jsx` + `./components/plan/{Budgets,Recurring,Goals}.jsx` | Tabs (`?tab=budgets|recurring|goals`): monthly budgets with an even-pace marker and suggestions from the last 3 months; recurring records (auto-add or ask first, posted by `useRecurringPoster` in `Layout`); savings goals as earmarks. Shared hooks in `./hooks/usePlans.js`, bar in `./components/plan/ProgressBar.jsx`. | |
| Budgets / Upcoming / Savings goals cards | `./components/dashboard/PlanWidgets.jsx` | Dashboard cards for the Plan page. They always show this month / today, not the dashboard period. | |
| `NatureWidget` | `./components/dashboard/NatureWidget.jsx` + `./lib/nature.js` | Dashboard "Nature of Spending": Must/Need/Want stacked bars per month, top categories; own range (rolling 3/6/12 months, this year). Must/Need/Want defaults live in `natureOf()` in `./data/seed.js`. | |
| `EditableGrid` + `useDashboardLayout` | `./components/dashboard/EditableGrid.jsx`, `./hooks/useDashboardLayout.js` | Dashboard "Customize dashboard" mode: drag (@dnd-kit), ← →, hide/show, reset; saved under `mm-dashboard-layout`. To add a card: add it to `CARDS` in `Dashboard.jsx` (new ids appear automatically for everyone). From `md` up the grid is a masonry (8px rows, each card spans its own height), so short cards stack instead of leaving gaps; phones stay one column. | |
| `AppRoutes` | `./routes.jsx` | The one route list, shared by `App.jsx` and the preview. Add pages here and to `nav-items.js`. | |
| `useData`, `usePeriodTransactions` | `./hooks/…` | **All data access.** Accounts, categories, balance, actions; live transactions for a period. Never import `firebase/firestore` in components. | |
| `describeRecord` | `./lib/records.js` | "Food · Jabee" / "Transfer · Cash → Bybit" | |
| `ThemeToggle`, `AccountMenu` | `./components/…` | Top bar controls | |
| `Widget`, `WidgetSkeleton`, `WidgetEmpty` | `./components/dashboard/Widget.jsx` | Dashboard panel shell (24px padding, title + hairline) with loading and empty variants | |
| `Gauge` | `./components/dashboard/Gauge.jsx` | 240° dial, value 0–1 | |
| `periodFor`, `makePeriod`, `shiftPeriod` | `./lib/period.js` | Week/month/year/custom period bounds, label, chart buckets | |
| `summarize`, `dashboardStats` | `./lib/transactions.js` | All totals and derived stats. Don't recompute in components. | |
| `formatSigned`, `formatBalance`, `formatCompactMoney` | `./lib/format.js` | Money with a true minus sign `−` | |
| `Splash` | `./components/Splash.jsx` | Auth-loading screen | OK |
| `useAuth` | `./hooks/useAuth.js` | `{ user, loading, signInWithGoogle, signOut }` | |
| `formatMoney`, `formatSigned`, `toCentavos`, `formatDate`, `todayISO` | `./lib/format.js` | **All** money and date display. Money is **integer centavos** everywhere. Never call `Intl` or `toLocaleString` inline. | |
| `pt-safe`, `pb-safe` | utilities in `src/index.css` | Notch and home-indicator padding on full-bleed screens | |

(Paths are shown from `src/`. From `src/pages/*`, use `../components/…`.)

### shadcn/ui primitives: installed (2026-12-30)

Do not hand-roll a dialog, select, sheet or toast. Use these. They use the `new-york` style on Radix, are plain JSX (`tsx: false`), and live in `src/components/ui/`. The `@/` alias points to `src/` (`vite.config.js` + `jsconfig.json`), and `cn()` is in `@/lib/utils`. Their theme names (`background`, `primary`, `muted`, `border`, `ring`, `destructive`, `chart-1…5`) are mapped onto the §2 tokens in `src/index.css`.

**Adding another primitive:** run `npx shadcn@latest add <name>`, then check the new file for these two problems:
1. **The CLI can write `import { cn } from "cn"` and install a stray `cn` npm package.** Change the import to `"@/lib/utils"` and run `npm uninstall cn`.
2. **The name `accent` clashes.** In this repo `accent` means emerald. Replace shadcn's `bg-accent` / `bg-accent/50` with `bg-muted`, and `text-accent-foreground` with `text-foreground`.

Also check that it didn't downgrade `recharts` or add `next-themes` (there's no dark mode; `sonner.jsx` is fixed to `theme="light"`).

`card.jsx` came in as a dependency of `calendar`. **Do not use `Card` to box figures or build tile grids** (§6).

| Primitive | Import | Use |
|---|---|---|
| `Button` | `@/components/ui/button` | Every button. It replaces the ad-hoc buttons in `Login.jsx` and `Layout.jsx`. |
| `Input`, `Label` | `@/components/ui/input`, `@/components/ui/label` | Amount, description and date fields |
| `Select` | `@/components/ui/select` | Category pickers |
| `Sheet` | `@/components/ui/sheet` | The add-transaction flow as a bottom sheet on mobile |
| `Dialog` / `AlertDialog` | `@/components/ui/dialog`, `@/components/ui/alert-dialog` | Confirm sign-out (replaces `window.confirm`) and delete |
| `Tabs` | `@/components/ui/tabs` | Period switcher (month / quarter / year) |
| `Calendar` + `Popover` | `@/components/ui/calendar`, `@/components/ui/popover` | Date entry |
| `Sonner` (toast) | `@/components/ui/sonner` | Saved/undo feedback |
| `Skeleton` | `@/components/ui/skeleton` | Loading lists |
| `Chart` | `@/components/ui/chart` | Wraps Recharts (already a dependency), fed with the §2 variables |

App-specific shared components go in `src/components/` as `PascalCase.jsx` with a default export, matching the existing files. Only shadcn files go in `src/components/ui/`.

The global shadow scale is neutralized in `src/index.css`: `shadow-xs`, `shadow-sm` and `shadow` render nothing, and `shadow-md`, `shadow-lg` and `shadow-xl` all map to the single overlay shadow. Type tokens are utilities: `text-label`, `text-body`, `text-display`, `text-hero`. Fonts are `font-display`, `font-sans` and `font-mono`, loaded in `src/main.jsx`.

`--color-income`, `--color-expense` and `--color-forecast` still exist as **deprecated aliases** that point to the new tokens, so `StatCard` keeps working. Remove each one once nothing uses it.

---

### Preview harness (dev only)

`npm run dev`, then open `/?preview=populated|empty|loading|error|local&theme=light|dark` (add a path such as `/records?preview=…` to open a page). `local` starts empty and persists to localStorage under `money-moves:v2:preview`, for testing imports and reloads. It renders the real Layout and pages with mock auth and data from `src/dev/`, with no Firebase needed. It is stripped from production builds. Check all four states in both themes, at 390px and at desktop width, before calling UI work done.

## 6. Forbidden

1. **Three rounded cards in a row.** More broadly: no grid of identical boxed tiles. **Exception (user decision, 2026-12-30): the Dashboard widget grid** (`src/pages/Dashboard.jsx`) follows the user's reference: 3 columns at `xl`, 2 at `md`, 1 on phones. It applies to that grid only. Group related figures in a ruled list (label on the left, mono figure on the right, `--line` hairline between rows) or in one asymmetric hero-plus-list layout.
2. **Centered-everything heroes.** Align headlines, copy and CTAs to the left edge of the gutter. `Login.jsx` gets redone this way: wordmark top-left, display-800 headline, CTA pinned to the bottom of the safe area. Centering is allowed only for a lone icon (`Splash`).
3. **Soft drop shadows on everything** (`shadow`, `shadow-sm`, `shadow-md` and any ~0.1-opacity blur). Separate things by **surface** (ink vs paper) and **hairlines** (`border-line`). The only shadow allowed is on overlay layers (Sheet, Dialog, Popover): one token, `0 24px 48px -16px color-mix(in oklab, var(--color-ink) 40%, transparent)`.
4. Purple, indigo or violet anywhere. Gradients on white or paper (§2).
5. Banned fonts (§1). Weights 300–700 used for hierarchy (§4). Odd spacing steps (§3).
6. Big radii on data. Controls use `--radius-control` (8px), figures and lists are not boxed, and `rounded-full` is only for avatars and pill toggles. No `rounded-2xl` containers.
7. Hard-coded hex values, or `slate-*` / `gray-*` utilities, in components.
8. Emoji used as icons. Icons come from `lucide-react` (installed with shadcn) at 16px or 24px. Nav icons live in `src/components/nav-items.js`.
