import { QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { getProfileWidgetData, removeFriend, sendFriendRequest } from '../lib/social-api'
import { Profile } from '../lib/types'
import { usePresence } from './presence-provider'

type ProfileWidgetTriggerProps = {
  profile: Profile
  currentUserId?: string
  refreshQueryKeys?: QueryKey[]
  showUsername?: boolean
  compact?: boolean
}

export function ProfileWidgetTrigger({
  profile,
  currentUserId,
  refreshQueryKeys = [],
  showUsername = true,
  compact = false,
}: Readonly<ProfileWidgetTriggerProps>) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const widgetRef = useRef<HTMLDivElement | null>(null)
    // Close widget on outside click
    useEffect(() => {
      if (!open) return
      function handleClick(e: MouseEvent) {
        const target = e.target as Node
        if (
          !triggerRef.current?.contains(target) &&
          !widgetRef.current?.contains(target)
        ) {
          setOpen(false)
        }
      }
      document.addEventListener('mousedown', handleClick)
      return () => document.removeEventListener('mousedown', handleClick)
    }, [open])
  const { isUserOnline } = usePresence()

  const widgetQuery = useQuery({
    queryKey: ['profile-widget', profile.id],
    queryFn: () => getProfileWidgetData(profile.id),
    enabled: open,
  })

  const sendRequestMutation = useMutation({
    mutationFn: () => sendFriendRequest(profile.username),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile-widget', profile.id] }),
        queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
      ])
    },
    meta: {
      successMessage: 'Friend request sent.',
      errorMessage: 'Unable to send friend request.',
    },
  })

  const removeFriendMutation = useMutation({
    mutationFn: () => removeFriend(profile.id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile-widget', profile.id] }),
        queryClient.invalidateQueries({ queryKey: ['friends'] }),
        ...refreshQueryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ])
    },
    meta: {
      successMessage: 'Friend removed.',
      errorMessage: 'Unable to remove friend.',
    },
  })

  const widgetData = widgetQuery.data
  const onlineStatus = isUserOnline(profile.id)

  useEffect(() => {
    if (!open) {
      setOpenUpward(false)
      return
    }

    const updatePlacement = () => {
      const triggerRect = triggerRef.current?.getBoundingClientRect()

      if (!triggerRect) {
        return
      }

      const widgetHeight = widgetRef.current?.offsetHeight ?? 300
      const spacing = 12
      const spaceBelow = window.innerHeight - triggerRect.bottom
      const spaceAbove = triggerRect.top
      const shouldOpenUpward =
        spaceBelow < widgetHeight + spacing && spaceAbove > spaceBelow

      setOpenUpward(shouldOpenUpward)
    }

    updatePlacement()
    window.addEventListener('resize', updatePlacement)
    window.addEventListener('scroll', updatePlacement, true)

    return () => {
      window.removeEventListener('resize', updatePlacement)
      window.removeEventListener('scroll', updatePlacement, true)
    }
  }, [open])

  const renderFriendAction = () => {
    const relation = widgetData?.relation

    if (relation === 'self') {
      return <span className="muted">This is your profile.</span>
    }

    if (relation === 'friends') {
      return (
        <button
          className="ghost-button"
          type="button"
          onClick={() => removeFriendMutation.mutate()}
          disabled={removeFriendMutation.isPending}
        >
          {removeFriendMutation.isPending ? 'Removing...' : 'Remove friend'}
        </button>
      )
    }

    if (relation === 'outgoing_pending') {
      return <span className="muted">Friend request sent.</span>
    }

    if (relation === 'incoming_pending') {
      return <span className="muted">They sent you a request.</span>
    }

    return (
      <button
        className="secondary-button"
        type="button"
        onClick={() => sendRequestMutation.mutate()}
        disabled={sendRequestMutation.isPending || currentUserId === profile.id}
      >
        {sendRequestMutation.isPending ? 'Sending...' : 'Add friend'}
      </button>
    )
  }

  return (
    <div className="profile-trigger-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="profile-combined-trigger row-wrap"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Open ${profile.display_name} profile preview`}
      >
        <span className="avatar-button">
          <span className="avatar-shell">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={`${profile.display_name} avatar`}
                className="avatar"
              />
            ) : (
              <span className="avatar avatar-fallback">
                {profile.display_name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span
              className={
                onlineStatus
                  ? 'avatar-presence avatar-presence-online'
                  : 'avatar-presence'
              }
            />
          </span>
          </span>

          <span className="profile-name-trigger">
          <p className={compact ? 'title-xs text-left' : 'title-sm text-left'}>{profile.display_name}</p>
          {showUsername ? <p className="muted text-left">@{profile.username}</p> : null}
          </span>
        </button>

      {open ? (
        <div
          ref={widgetRef}
          className={openUpward ? 'profile-widget profile-widget-upward' : 'profile-widget'}
        >
          <div className="profile-widget-banner" />

          <div className="profile-widget-body">
            <div className="row-between">
              <div className="row-wrap">
                <span className="avatar-shell profile-widget-avatar">
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={`${profile.display_name} avatar`}
                      className="avatar avatar-large"
                    />
                  ) : (
                    <span className="avatar avatar-large avatar-fallback">
                      {profile.display_name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span
                    className={
                      onlineStatus
                        ? 'avatar-presence avatar-presence-online'
                        : 'avatar-presence'
                    }
                  />
                </span>
                <div>
                  <p className="title-sm">{profile.display_name}</p>
                  <p className="muted">@{profile.username}</p>
                </div>
              </div>
              <button className="ghost-icon-button" type="button" onClick={() => setOpen(false)}>
                x
              </button>
            </div>

            <div className="profile-widget-stats">
              <div className="profile-widget-stat">
                <p className="muted">Posts</p>
                <p className="title-sm">{widgetData?.posts_count ?? '-'}</p>
              </div>
              <div className="profile-widget-stat">
                <p className="muted">Status</p>
                <p className={onlineStatus ? 'title-sm text-aquamarine-200' : 'title-sm text-pitch-black-200'}>
                  {onlineStatus ? 'Online' : 'Offline'}
                </p>
              </div>
            </div>

            <div className="row-wrap">
              <Link
                to="/profile/$username"
                params={{ username: profile.username }}
                className="ghost-button"
                onClick={() => setOpen(false)}
              >
                View profile
              </Link>
              {renderFriendAction()}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
