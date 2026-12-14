import { useAuth as useCurrentAuth } from '../components/auth/AuthProvider'

export function useAuth() {
  const auth = useCurrentAuth()
  return { user: auth.user, isGuest: false, isAuthenticated: Boolean(auth.user), loading: auth.loading }
}
