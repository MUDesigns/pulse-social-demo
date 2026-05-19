import { Navigate, createFileRoute } from '@tanstack/react-router'
import { Provider } from '@supabase/supabase-js'
import { useMutation } from '@tanstack/react-query'
import { FormEvent, useMemo, useState } from 'react'
import { FaDiscord, FaGithub, FaGoogle } from 'react-icons/fa'
import { useAuth } from '../components/auth-provider'
import {
  signInWithOAuth,
  signInWithPassword,
  signUpWithPassword,
} from '../lib/auth'

export const Route = createFileRoute('/')({
  component: HomeComponent,
})

function HomeComponent() {
  const { session, loading } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMessage, setAuthMessage] = useState<string | null>(null)

  const providers: {
    label: string
    provider: Provider
    icon: typeof FaGoogle
  }[] = [
    { label: 'Google', provider: 'google', icon: FaGoogle },
    { label: 'Discord', provider: 'discord', icon: FaDiscord },
    { label: 'GitHub', provider: 'github', icon: FaGithub },
  ]

  const passwordAuthMutation = useMutation({
    mutationFn: async () => {
      if (mode === 'signin') {
        await signInWithPassword(email.trim(), password)
        return 'Signed in successfully.'
      }

      await signUpWithPassword(email.trim(), password)
      return 'Account created. Check your email for verification if required.'
    },
    onSuccess: (message) => {
      setAuthMessage(message)
    },
    onError: (error: Error) => {
      setAuthMessage(error.message)
    },
    meta: {
      successMessage: mode === 'signin' ? 'Signed in successfully.' : 'Account created.',
      errorMessage: 'Authentication failed.',
    },
  })

  const authModeLabel = useMemo(
    () => (mode === 'signin' ? 'Sign in with email' : 'Create account'),
    [mode],
  )

  if (loading) {
    return <div className="center-state">Loading...</div>
  }

  if (session) {
    return <Navigate to="/feed" />
  }

  const onPasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthMessage(null)

    if (!email.trim() || !password.trim()) {
      setAuthMessage('Email and password are required.')
      return
    }

    passwordAuthMutation.mutate()
  }

  return (
    <div className="landing">
      <section className="hero-card">
        <p className="eyebrow">Social Starter</p>
        <h2>Build communities with a modern social backbone.</h2>
        <p>
          Sign in with your preferred provider and start with profiles,
          friendships, feed, comments, reactions, and layered privacy controls.
        </p>

        <form className="auth-form" onSubmit={onPasswordSubmit}>
          <h3>{authModeLabel}</h3>
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <input
            className="input"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="Enter password"
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <div className="row-wrap">
            <button className="primary-button" type="submit" disabled={passwordAuthMutation.isPending}>
              {mode === 'signin' ? 'Sign In' : 'Sign Up'}
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setMode((current) => (current === 'signin' ? 'signup' : 'signin'))
                setAuthMessage(null)
              }}
            >
              {mode === 'signin' ? 'Need an account?' : 'Already have an account?'}
            </button>
          </div>
          {authMessage ? <p className="muted">{authMessage}</p> : null}
        </form>

        <p className="muted">or continue with</p>
        <div className="provider-list">
          {providers.map((item) => (
            <button
              key={item.provider}
              className="oauth-icon-button"
              onClick={() => void signInWithOAuth(item.provider)}
              type="button"
              title={`Continue with ${item.label}`}
            >
              <item.icon size={22} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
