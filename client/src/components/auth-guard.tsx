import { PropsWithChildren } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useAuth } from './auth-provider'

export function AuthGuard({ children }: Readonly<PropsWithChildren>) {
  const { session, loading } = useAuth()

  if (loading) {
    return <div className="center-state">Checking session...</div>
  }

  if (!session) {
    return <Navigate to="/" />
  }

  return children
}
