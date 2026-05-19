import { AuthError, Provider } from '@supabase/supabase-js'
import { supabase } from './supabase'

export const signInWithOAuth = async (provider: Provider) => {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${globalThis.location.origin}/feed`,
    },
  })

  if (error) {
    throw new AuthError(error.message, error.status)
  }
}

export const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  if (error) {
    throw new AuthError(error.message, error.status)
  }
}

export const signInWithPassword = async (email: string, password: string) => {
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    throw new AuthError(error.message, error.status)
  }
}

export const signUpWithPassword = async (email: string, password: string) => {
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${globalThis.location.origin}/feed`,
    },
  })

  if (error) {
    throw new AuthError(error.message, error.status)
  }
}
