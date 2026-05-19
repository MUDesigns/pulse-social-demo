import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AppShell } from '../../components/app-shell'
import { AuthGuard } from '../../components/auth-guard'
import { PostCard } from '../../components/post-card'
import {
  canViewProfile,
  getMyProfile,
  getProfileByUsername,
  listPostsByUser,
} from '../../lib/social-api'

export const Route = createFileRoute('/profile/$username')({
  component: ProfilePage,
})

function ProfilePage() {
  const { username } = Route.useParams()

  return (
    <AuthGuard>
      <AppShell>
        <ProfileContent username={username} />
      </AppShell>
    </AuthGuard>
  )
}

function ProfileContent({ username }: Readonly<{ username: string }>) {
  const myProfileQuery = useQuery({
    queryKey: ['my-profile'],
    queryFn: getMyProfile,
  })

  const profileQuery = useQuery({
    queryKey: ['profile', username],
    queryFn: () => getProfileByUsername(username),
  })

  const permissionQuery = useQuery({
    enabled: !!profileQuery.data,
    queryKey: ['profile-permission', profileQuery.data?.id],
    queryFn: async () => {
      if (!profileQuery.data) {
        throw new Error('Profile not loaded')
      }

      return canViewProfile(profileQuery.data)
    },
  })

  const postsQuery = useQuery({
    enabled: !!profileQuery.data && !!permissionQuery.data,
    queryKey: ['profile-posts', profileQuery.data?.id],
    queryFn: async () => {
      if (!profileQuery.data) {
        throw new Error('Profile not loaded')
      }

      return listPostsByUser(profileQuery.data.id)
    },
  })

  if (myProfileQuery.isLoading || profileQuery.isLoading || permissionQuery.isLoading) {
    return <div className="center-state">Loading profile...</div>
  }

  if (!profileQuery.data) {
    return <div className="card">Profile not found.</div>
  }

  if (!permissionQuery.data) {
    return (
      <div className="card">
        This profile is private. You can only view details if the profile owner adds
        you as a friend.
      </div>
    )
  }

  return (
    <section className="stack-lg">
      <header className="card">
        {profileQuery.data.avatar_url ? (
          <img
            src={profileQuery.data.avatar_url}
            alt={`${profileQuery.data.display_name} avatar`}
            className="avatar avatar-large"
          />
        ) : null}
        <h2>{profileQuery.data.display_name}</h2>
        <p className="muted">@{profileQuery.data.username}</p>
        <p>{profileQuery.data.bio ?? 'No bio yet.'}</p>
        <span className="pill-label">Profile visibility: {profileQuery.data.visibility}</span>
      </header>

      <section className="stack-sm">
        {postsQuery.data?.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            currentUserId={myProfileQuery.data?.id}
            refreshQueryKeys={[
              ['feed-posts'],
              ['profile-posts', profileQuery.data?.id],
            ]}
          />
        ))}
        {!postsQuery.data?.length && <div className="card">No posts from this user yet.</div>}
      </section>
    </section>
  )
}
