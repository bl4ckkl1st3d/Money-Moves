import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { isFirebaseConfigured } from './lib/firebase.js'
import AuthProvider from './context/AuthProvider.jsx'
import DataProvider from './context/DataProvider.jsx'
import LocalDataProvider from './context/LocalDataProvider.jsx'
import { DATA_BACKEND } from './config.js'
import useAuth from './hooks/useAuth.js'
import Splash from './components/Splash.jsx'
import SetupNotice from './pages/SetupNotice.jsx'
import { AppRoutes } from './routes.jsx'
import Login from './pages/Login.jsx'

function AuthGate() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  if (!user) return <Login />

  const Provider = DATA_BACKEND === 'firestore' ? DataProvider : LocalDataProvider

  return (
    <Provider key={user.uid}>
      <Routes>
        {AppRoutes}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Provider>
  )
}

// Dev-only state gallery (?preview=populated|empty|loading|error|local). Stripped from production builds.
const Preview = import.meta.env.DEV ? lazy(() => import('./dev/Preview.jsx')) : null
const previewMode = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('preview') : null

export default function App() {
  if (Preview && previewMode) {
    return (
      <Suspense fallback={<Splash />}>
        <Preview mode={previewMode} />
      </Suspense>
    )
  }
  if (!isFirebaseConfigured) return <SetupNotice />

  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  )
}
