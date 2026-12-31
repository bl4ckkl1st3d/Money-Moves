# Money Moves

Mobile-first money tracker for income, spending, and forecasts.

**Stack:** React 19 · Vite · Tailwind CSS v4 · React Router · Recharts · Firebase (Auth + Firestore) · deployed on Vercel

## Firebase setup (one time)

1. Create a project at <https://console.firebase.google.com>.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
3. **Build → Firestore Database → Create database** (production mode, pick a region near you).
4. **Firestore → Rules:** paste the contents of `firestore.rules` and publish
   (or `npx firebase-tools deploy --only firestore:rules` after `firebase login` / `firebase use <project-id>`).
5. **Project settings → General → Your apps → Add app → Web.** Copy the config values into `.env.local`
   (start from `.env.example`).
6. **Authentication → Settings → Authorized domains:** add your Vercel domain (e.g. `money-moves.vercel.app`).
   `localhost` is there by default.

Data lives at `users/{uid}/transactions/{id}`. Only the signed-in user can read or write their own data.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the Firebase values
npm run dev        # http://localhost:5173
npm run dev:host   # also exposes it on your LAN so you can open it on your phone
```

## Scripts

| Command           | What it does                    |
| ----------------- | ------------------------------- |
| `npm run dev`     | Start the dev server            |
| `npm run build`   | Production build to `dist/`     |
| `npm run preview` | Serve the production build      |
| `npm run lint`    | Lint with ESLint                |

## Project structure

```
src/
  components/   Layout, BottomNav, StatCard, EmptyState, Splash
  context/      AuthProvider (Google sign-in), TransactionsProvider (live Firestore sync)
  hooks/        useAuth, useTransactions
  lib/          firebase init, formatting helpers
  pages/        Login, Dashboard, Income, Spending, Forecast, SetupNotice
  config.js     currency, locale, categories
```

## Deploying to Vercel

1. Push this folder to a GitHub repo.
2. In Vercel, **Add New → Project**, import the repo. The Vite preset is detected automatically.
3. Under **Settings → Environment Variables**, add every `VITE_FIREBASE_*` value from `.env.local`.
4. Deploy. `vercel.json` rewrites all routes to `index.html` so deep links like `/income` work.

Or with the CLI: `npx vercel` (preview) / `npx vercel --prod`.
