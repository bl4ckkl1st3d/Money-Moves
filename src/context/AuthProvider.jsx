import { useEffect, useMemo, useState } from 'react'
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { AuthContext } from './auth-context.js'
import { auth, googleProvider } from '../lib/firebase.js'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u)
        setLoading(false)
      }),
    [],
  )

  const value = useMemo(() => {
    const signInWithGoogle = async () => {
      try {
        await signInWithPopup(auth, googleProvider)
      } catch (err) {
        // Some mobile browsers / in-app webviews block popups – fall back to a full-page redirect.
        if (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, googleProvider)
        } else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
          throw err
        }
      }
    }

    return { user, loading, signInWithGoogle, signOut: () => signOut(auth) }
  }, [user, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
