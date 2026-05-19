import { PropsWithChildren, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Bell, CheckCheck, Home, Settings, Users, UserRound } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  dismissNotification,
  getMyProfile,
  getNotificationUnreadSummary,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  respondToFriendRequest,
} from '../lib/social-api'
import { signOut } from '../lib/auth'
import { useAuth } from './auth-provider'
import { ProfileWidgetTrigger } from './profile-widget-trigger'
import { subscribeToSocialRealtime } from '../lib/realtime'
import { AppNotification } from '../lib/types'

export function AppShell({ children }: Readonly<PropsWithChildren>) {
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const notificationWrapRef = useRef<HTMLDivElement | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { session } = useAuth()

  useEffect(() => {
    if (!session?.user.id) {
      return
    }

    const channel = subscribeToSocialRealtime(queryClient, session.user.id)

    return () => {
      void channel.unsubscribe()
    }
  }, [queryClient, session?.user.id])

  useEffect(() => {
    if (!notificationsOpen) {
      return
    }

    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!notificationWrapRef.current?.contains(target)) {
        setNotificationsOpen(false)
      }
    }

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false)
      }
    }

    document.addEventListener('mousedown', onDocumentClick)
    document.addEventListener('keydown', onEscape)

    return () => {
      document.removeEventListener('mousedown', onDocumentClick)
      document.removeEventListener('keydown', onEscape)
    }
  }, [notificationsOpen])

  const profileQuery = useQuery({
    queryKey: ['my-profile'],
    queryFn: getMyProfile,
  })

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
  })

  const unreadSummaryQuery = useQuery({
    queryKey: ['notification-unread-summary'],
    queryFn: getNotificationUnreadSummary,
  })

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notification-unread-summary'] }),
      ])
    },
    meta: {
      successMessage: 'Notifications marked as read.',
      errorMessage: 'Failed to update notifications.',
    },
  })

  const markSingleMutation = useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notification-unread-summary'] }),
      ])
    },
    meta: {
      errorMessage: 'Failed to mark notification as read.',
    },
  })

  const requestActionMutation = useMutation({
    mutationFn: ({
      requestId,
      action,
    }: {
      requestId: string
      action: 'accepted' | 'rejected'
    }) => respondToFriendRequest(requestId, action),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['friends'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notification-unread-summary'] }),
      ])
    },
    meta: {
      successMessage: 'Friend request updated.',
      errorMessage: 'Unable to update friend request.',
    },
  })

  const dismissMutation = useMutation({
    mutationFn: (notificationId: string) => dismissNotification(notificationId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['notification-unread-summary'] }),
      ])
    },
    meta: {
      successMessage: 'Notification dismissed.',
      errorMessage: 'Failed to dismiss notification.',
    },
  })

  const profile = profileQuery.data
  const unreadSummary = unreadSummaryQuery.data

  const unreadCount = unreadSummary?.total ?? 0

  const notificationSummary = useMemo(() => {
    return {
      requests: unreadSummary?.requests ?? 0,
      comments: unreadSummary?.comments ?? 0,
      reactions: unreadSummary?.reactions ?? 0,
    }
  }, [unreadSummary])

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div>
          <p className="sidebar-kicker">Pulse Social</p>
          <h1 className="sidebar-title">Your circle, your signal.</h1>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          <Link to="/feed" className="nav-item" activeProps={{ className: 'nav-item nav-item-active' }}>
            <Home size={18} />
            Feed
          </Link>
          <Link to="/friends" className="nav-item" activeProps={{ className: 'nav-item nav-item-active' }}>
            <Users size={18} />
            Friends
          </Link>
          {profile && (
            <Link
              to="/profile/$username"
              params={{ username: profile.username }}
              className="nav-item"
              activeProps={{ className: 'nav-item nav-item-active' }}
            >
              <UserRound size={18} />
              Profile
            </Link>
          )}
          <Link to="/settings" className="nav-item" activeProps={{ className: 'nav-item nav-item-active' }}>
            <Settings size={18} />
            Settings
          </Link>
          <div className="notification-wrap" ref={notificationWrapRef}>
            <button
              className="nav-item nav-button"
              onClick={() => setNotificationsOpen((value) => !value)}
              aria-expanded={notificationsOpen}
              aria-controls="notification-popover"
              type="button"
            >
              <Bell size={18} />
              Notifications
              {unreadCount > 0 ? <span className="badge">{unreadCount}</span> : null}
            </button>

            {notificationsOpen ? (
              <section className="notification-panel" id="notification-popover">
                <div className="row-between">
                  <h3>Notifications</h3>
                  <button
                    className="ghost-button"
                    onClick={() => markAllMutation.mutate()}
                    disabled={markAllMutation.isPending || unreadCount === 0}
                    type="button"
                  >
                    <CheckCheck size={16} /> Mark all read
                  </button>
                </div>
                <div className="row-wrap">
                  <span className="pill-label">Requests: {notificationSummary.requests}</span>
                  <span className="pill-label">Comments: {notificationSummary.comments}</span>
                  <span className="pill-label">Reactions: {notificationSummary.reactions}</span>
                </div>
                <div className="stack-xs notification-list">
                  {(notificationsQuery.data ?? []).map((item) => (
                    <NotificationItem
                      key={item.id}
                      item={item}
                      onMarkRead={(id) => markSingleMutation.mutate(id)}
                      onDismiss={(id) => dismissMutation.mutate(id)}
                      onOpen={async (notification) => {
                        markSingleMutation.mutate(notification.id)

                        if (
                          notification.type === 'friend_request' ||
                          notification.type === 'friend_request_accepted'
                        ) {
                          await navigate({ to: '/friends' })
                        } else {
                          await navigate({ to: '/feed' })
                        }

                        setNotificationsOpen(false)
                      }}
                      onRespondRequest={async (notification, action) => {
                        if (!notification.friend_request_id) {
                          await navigate({ to: '/friends' })
                          setNotificationsOpen(false)
                          return
                        }

                        requestActionMutation.mutate({
                          requestId: notification.friend_request_id,
                          action,
                        })
                        markSingleMutation.mutate(notification.id)

                        await navigate({ to: '/friends' })
                        setNotificationsOpen(false)
                      }}
                    />
                  ))}
                  {notificationsQuery.data?.length === 0 ? (
                    <p className="muted">No notifications yet.</p>
                  ) : null}
                </div>
              </section>
            ) : null}
          </div>
        </nav>

        <div className="profile-chip">
          <div>
            <p className="chip-name">{profile?.display_name ?? 'Loading...'}</p>
            <p className="chip-handle">@{profile?.username ?? '...'}</p>
          </div>
          <button className="ghost-button" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="main-panel">{children}</main>
    </div>
  )
}

function NotificationItem({
  item,
  onDismiss,
  onOpen,
  onMarkRead,
  onRespondRequest,
}: Readonly<{
  item: AppNotification
  onDismiss: (notificationId: string) => void
  onOpen: (notification: AppNotification) => Promise<void>
  onMarkRead: (notificationId: string) => void
  onRespondRequest: (
    notification: AppNotification,
    action: 'accepted' | 'rejected',
  ) => Promise<void>
}>) {
  const actorName = item.actor_profile?.display_name ?? 'Someone'
  let message = `${actorName} reacted to your comment.`

  if (item.type === 'friend_request') {
    message = `${actorName} sent you a friend request.`
  } else if (item.type === 'friend_request_accepted') {
    message = `${actorName} accepted your friend request.`
  } else if (item.type === 'comment') {
    message = `${actorName} commented on your post.`
  } else if (item.type === 'reaction_post') {
    message = `${actorName} reacted to your post.`
  }

  return (
    <article className={item.read_at ? 'notification-item' : 'notification-item notification-item-unread'}>
      {item.actor_profile ? (
        <ProfileWidgetTrigger
          profile={item.actor_profile}
          refreshQueryKeys={[['notifications'], ['notification-unread-summary']]}
          compact
        />
      ) : null}
      <p className="title-xs">{message}</p>
      <p className="muted">{new Date(item.created_at).toLocaleString()}</p>
      <div className="row-wrap">
        <button className="secondary-button" type="button" onClick={() => void onOpen(item)}>
          Open
        </button>
        {item.type === 'friend_request' ? (
          <>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void onRespondRequest(item, 'accepted')}
            >
              Accept
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => void onRespondRequest(item, 'rejected')}
            >
              Reject
            </button>
          </>
        ) : null}
        {!item.read_at ? (
          <button className="ghost-button" type="button" onClick={() => onMarkRead(item.id)}>
            Mark read
          </button>
        ) : null}
        <button className="ghost-button" type="button" onClick={() => onDismiss(item.id)}>
          Dismiss
        </button>
      </div>
    </article>
  )
}
