import { QueryClient } from '@tanstack/react-query'
import { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

export const subscribeToSocialRealtime = (
  queryClient: QueryClient,
  userId: string,
): RealtimeChannel => {
  const channel = supabase.channel(`social-realtime-${userId}`)

  const refreshSocialQueries = () => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['feed-posts'] }),
      queryClient.invalidateQueries({ queryKey: ['comments'] }),
      queryClient.invalidateQueries({ queryKey: ['friends'] }),
      queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notification-unread-summary'] }),
    ])
  }

  channel
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'posts' },
      refreshSocialQueries,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'comments' },
      refreshSocialQueries,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'reactions' },
      refreshSocialQueries,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'friend_requests' },
      refreshSocialQueries,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'friendships' },
      refreshSocialQueries,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications' },
      refreshSocialQueries,
    )

  channel.subscribe()
  return channel
}
