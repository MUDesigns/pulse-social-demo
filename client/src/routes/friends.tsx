import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppShell } from '../components/app-shell'
import { AuthGuard } from '../components/auth-guard'
import { ProfileWidgetTrigger } from '../components/profile-widget-trigger'
import {
  getMyProfile,
  listFriendRequests,
  listFriends,
  respondToFriendRequest,
  sendFriendRequest,
} from '../lib/social-api'

export const Route = createFileRoute('/friends')({
  component: FriendsPage,
})

function FriendsPage() {
  return (
    <AuthGuard>
      <AppShell>
        <FriendsContent />
      </AppShell>
    </AuthGuard>
  )
}

function FriendsContent() {
  const queryClient = useQueryClient()
  const [username, setUsername] = useState('')

  const friendsQuery = useQuery({ queryKey: ['friends'], queryFn: listFriends })
  const meQuery = useQuery({ queryKey: ['my-profile'], queryFn: getMyProfile })
  const requestsQuery = useQuery({
    queryKey: ['friend-requests'],
    queryFn: listFriendRequests,
  })

  const sendRequestMutation = useMutation({
    mutationFn: (targetUsername: string) => sendFriendRequest(targetUsername),
    onSuccess: async () => {
      setUsername('')
      await queryClient.invalidateQueries({ queryKey: ['friend-requests'] })
    },
    meta: {
      successMessage: 'Friend request sent.',
      errorMessage: 'Unable to send friend request.',
    },
  })

  const responseMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'accepted' | 'rejected' }) =>
      respondToFriendRequest(id, action),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['friend-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['friends'] }),
      ])
    },
    meta: {
      successMessage: 'Friend request updated.',
      errorMessage: 'Unable to update request.',
    },
  })

  const incomingRequests = (requestsQuery.data ?? []).filter(
    (request) => request.receiver_id === meQuery.data?.id,
  )
  const outgoingRequests = (requestsQuery.data ?? []).filter(
    (request) => request.sender_id === meQuery.data?.id,
  )

  return (
    <section className="stack-lg">
      <header className="card">
        <h2>Friends & Requests</h2>
        <p>Manage your network and incoming collaboration invites.</p>
      </header>

      <form
        className="card row-gap-sm"
        onSubmit={(event) => {
          event.preventDefault()
          if (!username.trim()) {
            return
          }

          sendRequestMutation.mutate(username.trim().toLowerCase())
        }}
      >
        <label htmlFor="friend-username">Send friend request by username</label>
        <div className="row-gap-sm">
          <input
            id="friend-username"
            className="input"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="example_username"
          />
          <button className="primary-button" type="submit" disabled={sendRequestMutation.isPending}>
            Send Request
          </button>
        </div>
      </form>

      <section className="card stack-sm">
        <h3>Incoming Requests</h3>
        {incomingRequests.map((request) => (
          <div key={request.id} className="row-between border-top">
            {request.sender_profile ? (
              <ProfileWidgetTrigger
                profile={request.sender_profile}
                currentUserId={meQuery.data?.id}
                refreshQueryKeys={[['friend-requests'], ['friends']]}
              />
            ) : null}
            <div className="row-wrap">
              <button
                className="secondary-button"
                type="button"
                onClick={() => responseMutation.mutate({ id: request.id, action: 'accepted' })}
              >
                Accept
              </button>
              <button
                className="ghost-button"
                type="button"
                onClick={() => responseMutation.mutate({ id: request.id, action: 'rejected' })}
              >
                Reject
              </button>
            </div>
          </div>
        ))}
        {!incomingRequests.length && <p className="muted">No incoming requests.</p>}
      </section>

      <section className="card stack-sm">
        <h3>Outgoing Requests</h3>
        {outgoingRequests.map((request) => (
          <div key={request.id} className="row-between border-top">
            {request.receiver_profile ? (
              <ProfileWidgetTrigger
                profile={request.receiver_profile}
                currentUserId={meQuery.data?.id}
                refreshQueryKeys={[['friend-requests'], ['friends']]}
              />
            ) : null}
            <span className="pill-label">Pending</span>
          </div>
        ))}
        {!outgoingRequests.length && <p className="muted">No outgoing requests.</p>}
      </section>

      <section className="card stack-sm">
        <h3>Friends</h3>
        {(friendsQuery.data ?? []).map((friendship) => (
          <div key={friendship.id} className="row-between border-top">
            {friendship.friend_profile ? (
              <ProfileWidgetTrigger
                profile={friendship.friend_profile}
                currentUserId={meQuery.data?.id}
                refreshQueryKeys={[['friend-requests'], ['friends']]}
              />
            ) : null}
            <span className="pill-label">Connected</span>
          </div>
        ))}
        {!friendsQuery.data?.length && <p className="muted">No friends yet.</p>}
      </section>
    </section>
  )
}
