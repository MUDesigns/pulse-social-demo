import {
  PropsWithChildren,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from './auth-provider'

type PresenceContextValue = {
  onlineUserIds: Set<string>
  isUserOnline: (userId?: string | null) => boolean
}

const PresenceContext = createContext<PresenceContextValue>({
  onlineUserIds: new Set(),
  isUserOnline: () => false,
})

export function PresenceProvider({ children }: Readonly<PropsWithChildren>) {
  const { session } = useAuth()
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!session?.user.id) {
      setOnlineUserIds(new Set())
      return
    }

    let activeChannel: RealtimeChannel | null = null

    const setupPresence = async () => {
      const channel = supabase.channel('social-presence', {
        config: {
          presence: {
            key: session.user.id,
          },
        },
      })

      activeChannel = channel

      const syncPresence = () => {
        const state = channel.presenceState<Record<string, unknown>[]>()
        setOnlineUserIds(new Set(Object.keys(state)))
      }

      channel
        .on('presence', { event: 'sync' }, syncPresence)
        .on('presence', { event: 'join' }, syncPresence)
        .on('presence', { event: 'leave' }, syncPresence)

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: session.user.id,
            online_at: new Date().toISOString(),
          })
          syncPresence()
        }
      })
    }

    void setupPresence()

    return () => {
      if (!activeChannel) {
        return
      }

      void supabase.removeChannel(activeChannel)
    }
  }, [session?.user.id])

  const value = useMemo(
    () => ({
      onlineUserIds,
      isUserOnline: (userId?: string | null) =>
        typeof userId === 'string' && onlineUserIds.has(userId),
    }),
    [onlineUserIds],
  )

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
}

export const usePresence = () => useContext(PresenceContext)
