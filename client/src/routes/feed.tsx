import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppShell } from '../components/app-shell'
import { AuthGuard } from '../components/auth-guard'
import { PostCard } from '../components/post-card'
import {
  createPost,
  getFeedPosts,
  getMyProfile,
  getUserSettings,
} from '../lib/social-api'

export const Route = createFileRoute('/feed')({
  component: FeedPage,
})

function FeedPage() {
  return (
    <AuthGuard>
      <AppShell>
        <FeedContent />
      </AppShell>
    </AuthGuard>
  )
}

function FeedContent() {
  const queryClient = useQueryClient()
  const [content, setContent] = useState('')
  const [mediaFile, setMediaFile] = useState<File | null>(null)
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null)

  const profileQuery = useQuery({ queryKey: ['my-profile'], queryFn: getMyProfile })
  const settingsQuery = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettings,
  })
  const feedQuery = useQuery({ queryKey: ['feed-posts'], queryFn: getFeedPosts })

  const createPostMutation = useMutation({
    mutationFn: (payload: {
      content: string
      visibility: 'public' | 'friends' | 'private'
      mediaFile: File | null
    }) => createPost(payload.content, payload.visibility, payload.mediaFile),
    onSuccess: async () => {
      setContent('')
      setMediaFile(null)
      setMediaPreviewUrl(null)
      await queryClient.invalidateQueries({ queryKey: ['feed-posts'] })
    },
    meta: {
      successMessage: 'Post published.',
      errorMessage: 'Failed to publish post.',
    },
  })

  useEffect(() => {
    if (!mediaFile) {
      setMediaPreviewUrl(null)
      return
    }

    const objectUrl = URL.createObjectURL(mediaFile)
    setMediaPreviewUrl(objectUrl)

    return () => {
      URL.revokeObjectURL(objectUrl)
    }
  }, [mediaFile])

  if (feedQuery.isLoading || profileQuery.isLoading) {
    return <div className="center-state">Loading your feed...</div>
  }

  return (
    <section className="stack-lg">
      <header className="card">
        <h2>Community Feed</h2>
        <p>Post updates and react to your network in real-time.</p>
      </header>

      <form
        className="card stack-sm"
        onSubmit={(event) => {
          event.preventDefault()
          if (!content.trim()) {
            return
          }

          createPostMutation.mutate({
            content: content.trim(),
            visibility: settingsQuery.data?.default_post_visibility ?? 'public',
            mediaFile,
          })
        }}
      >
        <label htmlFor="post-content">Share something</label>
        <textarea
          id="post-content"
          className="input textarea"
          placeholder="What are you building today?"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={800}
        />
        <label htmlFor="post-media">Optional image/video</label>
        <input
          id="post-media"
          type="file"
          accept="image/*,video/*"
          className="input"
          onChange={(event) => setMediaFile(event.target.files?.[0] ?? null)}
        />
        {mediaFile ? <span className="muted">Selected: {mediaFile.name}</span> : null}
        {mediaPreviewUrl ? (
          <div className="stack-xs">
            <MediaPreview file={mediaFile} src={mediaPreviewUrl} />
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setMediaFile(null)
                setMediaPreviewUrl(null)
              }}
            >
              Remove media
            </button>
          </div>
        ) : null}
        <div className="row-between">
          <span className="muted">
            Default privacy: {settingsQuery.data?.default_post_visibility ?? 'public'}
          </span>
          <button className="primary-button" type="submit" disabled={createPostMutation.isPending}>
            {createPostMutation.isPending ? 'Posting...' : 'Post'}
          </button>
        </div>
      </form>

      <div className="stack-sm">
        {(feedQuery.data ?? []).map((post) => (
          <PostCard key={post.id} post={post} currentUserId={profileQuery.data?.id} />
        ))}
        {!feedQuery.data?.length && (
          <div className="card">No posts yet. Be the first one to start the conversation.</div>
        )}
      </div>
    </section>
  )
}

function MediaPreview({
  file,
  src,
}: Readonly<{ file: File | null; src: string }>) {
  const isVideo = file?.type.startsWith('video/') ?? false

  if (isVideo) {
    return (
      <video className="post-media" controls preload="metadata">
        <source src={src} type={file?.type} />
      </video>
    )
  }

  return <img className="post-media" src={src} alt="Selected upload preview" />
}

