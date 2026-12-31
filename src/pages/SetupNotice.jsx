// Shown when the VITE_FIREBASE_* env vars are missing, instead of crashing.
export default function SetupNotice() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
      <div className="max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-lg font-semibold">Firebase isn't configured</h1>
        <p className="mt-2 text-sm text-slate-600">
          Copy <code className="rounded bg-slate-100 px-1">.env.example</code> to{' '}
          <code className="rounded bg-slate-100 px-1">.env.local</code>, fill in your Firebase web app config, then
          restart the dev server. On Vercel, add the same variables under Project → Settings → Environment Variables.
        </p>
      </div>
    </div>
  )
}
