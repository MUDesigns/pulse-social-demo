import { QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { useMemo, useState } from 'react'
import { FaShareAlt } from 'react-icons/fa'
import { HiOutlineDotsHorizontal } from 'react-icons/hi'
import { ConfirmDialog } from './confirm-dialog'
import { ProfileWidgetTrigger } from './profile-widget-trigger'
import {
  createComment,
  deleteComment,
  deletePost,
  listComments,
  reactToComment,
  reactToPost,
  updateComment,
  updatePost,
} from '../lib/social-api'
import { Comment, Post, ReactionType } from '../lib/types'

const reactionOptions: { type: ReactionType; emoji: string; label: string }[] = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'love', emoji: '❤️', label: 'Love' },
  { type: 'insightful', emoji: '💡', label: 'Insightful' },
  { type: 'laugh', emoji: '😂', label: 'Laugh' },
]

const extractUrls = (value: string) =>
  Array.from(new Set(value.match(/https?:\/\/[^\s)]+/gi) ?? []))

const toEmbedUrl = (rawUrl: string) => {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()

    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1)
      return id ? `https://www.youtube.com/embed/${id}` : null
    }

    if (host === 'youtube.com') {
      const id = parsed.searchParams.get('v')
      return id ? `https://www.youtube.com/embed/${id}` : null
    }

    if (host === 'vimeo.com') {
      const id = parsed.pathname.split('/').filter(Boolean)[0]
      return id ? `https://player.vimeo.com/video/${id}` : null
    }

    return null
  } catch {
    return null
  }
}

const getPostShareUrl = (postId: string) =>
  `${globalThis.location.origin}/feed?post=${encodeURIComponent(postId)}`

const defaultRefreshKeys: QueryKey[] = [['feed-posts']]

type PostCardProps = {
  post: Post
  currentUserId?: string
  refreshQueryKeys?: QueryKey[]
}

export function PostCard({
  post,
  currentUserId,
  refreshQueryKeys = defaultRefreshKeys,
}: Readonly<PostCardProps>) {
  const queryClient = useQueryClient()
  const [commentInput, setCommentInput] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editingContent, setEditingContent] = useState(post.content)
  const [shareStatus, setShareStatus] = useState<string | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const canManagePost = currentUserId === post.author_id

  const contentUrls = useMemo(() => extractUrls(post.content), [post.content])

  const invalidateRefreshKeys = async (extraKeys: QueryKey[] = []) => {
    const allKeys = [...refreshQueryKeys, ...extraKeys]
    await Promise.all(
      allKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    )
  }

  const commentsQuery = useQuery({
    queryKey: ['comments', post.id],
    queryFn: () => listComments(post.id),
  })

  const postReactionMutation = useMutation({
    mutationFn: (reactionType: ReactionType) => reactToPost(post.id, reactionType),
    onSuccess: async () => {
      await invalidateRefreshKeys()
    },
  })

  const updatePostMutation = useMutation({
    mutationFn: (value: string) => updatePost(post.id, value),
    onSuccess: async () => {
      setIsEditing(false)
      setMenuOpen(false)
      await invalidateRefreshKeys()
    },
    meta: {
      successMessage: 'Post updated.',
      errorMessage: 'Failed to update post.',
    },
  })

  const deletePostMutation = useMutation({
    mutationFn: () => deletePost(post.id),
    onSuccess: async () => {
      await invalidateRefreshKeys()
    },
    meta: {
      successMessage: 'Post deleted.',
      errorMessage: 'Failed to delete post.',
    },
  })

  const commentMutation = useMutation({
    mutationFn: (value: string) => createComment(post.id, value),
    onSuccess: async () => {
      setCommentInput('')
      await invalidateRefreshKeys([['comments', post.id]])
    },
    meta: {
      successMessage: 'Comment posted.',
      errorMessage: 'Failed to post comment.',
    },
  })

  const sharePost = async () => {
    const shareUrl = getPostShareUrl(post.id)

    try {
      if ('share' in navigator && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Post by ${post.author_profile?.display_name ?? 'a user'}`,
          text: post.content.slice(0, 120),
          url: shareUrl,
        })
        setShareStatus('Shared successfully.')
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
        setShareStatus('Post link copied.')
      } else {
        setShareStatus(shareUrl)
      }
    } catch {
      setShareStatus('Share cancelled.')
    }
  }

  return (
    <article className="card stack-sm">
      <div className="row-between">
        {post.author_profile ? (
          <ProfileWidgetTrigger
            profile={post.author_profile}
            currentUserId={currentUserId}
            refreshQueryKeys={refreshQueryKeys}
          />
        ) : null}
        <div className="post-header-actions">
          <p className="muted">
            {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
          </p>
          {canManagePost ? (
            <div className="menu-wrap">
              <button
                className="ghost-icon-button"
                type="button"
                onClick={() => setMenuOpen((value) => !value)}
                aria-label="Post options"
              >
                <HiOutlineDotsHorizontal />
              </button>
              {menuOpen ? (
                <div className="menu-popover">
                  <button
                    className="menu-item"
                    type="button"
                    onClick={() => {
                      setIsEditing(true)
                      setMenuOpen(false)
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="menu-item menu-item-danger"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      setConfirmDeleteOpen(true)
                    }}
                  >
                    Delete
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {isEditing ? (
        <form
          className="stack-xs"
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = editingContent.trim()
            if (!trimmed) {
              return
            }
            updatePostMutation.mutate(trimmed)
          }}
        >
          <textarea
            className="input textarea"
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
            maxLength={800}
          />
          <div className="row-wrap">
            <button
              className="secondary-button"
              type="submit"
              disabled={updatePostMutation.isPending}
            >
              Save
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setIsEditing(false)
                setEditingContent(post.content)
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p>{post.content}</p>
      )}

      {contentUrls.length ? <PostEmbeds urls={contentUrls} /> : null}
      {post.media_url ? <PostMedia mediaUrl={post.media_url} /> : null}

      <div className="row-wrap">
        {reactionOptions.map((option) => (
          <button
            key={option.type}
            className={
              post.user_reaction === option.type
                ? 'pill-button pill-button-active'
                : 'pill-button'
            }
            onClick={() => postReactionMutation.mutate(option.type)}
            type="button"
            aria-label={option.label}
            title={option.label}
          >
            {option.emoji}
          </button>
        ))}
        <button
          className="ghost-icon-button"
          type="button"
          onClick={() => void sharePost()}
          aria-label="Share post"
          title="Share"
        >
          <FaShareAlt />
        </button>
        <span className="muted">{post.reactions_count ?? 0} reactions</span>
        <span className="muted">{post.comments_count ?? 0} comments</span>
      </div>
      {shareStatus ? <p className="muted">{shareStatus}</p> : null}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!commentInput.trim()) {
            return
          }

          commentMutation.mutate(commentInput.trim())
        }}
        className="row-gap-sm"
      >
        <input
          className="input"
          value={commentInput}
          onChange={(event) => setCommentInput(event.target.value)}
          placeholder="Add a comment"
          maxLength={400}
        />
        <button className="secondary-button" type="submit" disabled={commentMutation.isPending}>
          Comment
        </button>
      </form>

      <div className="stack-xs">
        {(commentsQuery.data ?? []).map((comment) => (
          <CommentItem
            key={comment.id}
            comment={comment}
            postId={post.id}
            currentUserId={currentUserId}
            refreshQueryKeys={refreshQueryKeys}
          />
        ))}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete post"
        description="Delete this post? This cannot be undone."
        confirmLabel="Delete"
        destructive
        busy={deletePostMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          deletePostMutation.mutate(undefined, {
            onSuccess: () => setConfirmDeleteOpen(false),
          })
        }}
      />
    </article>
  )
}

function PostMedia({ mediaUrl }: Readonly<{ mediaUrl: string }>) {
  const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(mediaUrl)

  if (isVideo) {
    return (
      <video className="post-media" controls preload="metadata">
        <source src={mediaUrl} />
        <track kind="captions" srcLang="en" label="English captions" />
      </video>
    )
  }

  return <img className="post-media" src={mediaUrl} alt="Post attachment" />
}

function CommentItem({
  comment,
  postId,
  currentUserId,
  refreshQueryKeys,
}: Readonly<{
  comment: Comment
  postId: string
  currentUserId?: string
  refreshQueryKeys: QueryKey[]
}>) {
  const queryClient = useQueryClient()
  const [menuOpen, setMenuOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editingContent, setEditingContent] = useState(comment.content)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const canManageComment = currentUserId === comment.author_id

  const invalidateKeys = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['comments', postId] }),
      ...refreshQueryKeys.map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    ])
  }

  const reactionMutation = useMutation({
    mutationFn: (reactionType: ReactionType) => reactToComment(comment.id, reactionType),
    onSuccess: async () => {
      await invalidateKeys()
    },
  })

  const updateCommentMutation = useMutation({
    mutationFn: (value: string) => updateComment(comment.id, value),
    onSuccess: async () => {
      setMenuOpen(false)
      setIsEditing(false)
      await invalidateKeys()
    },
    meta: {
      successMessage: 'Comment updated.',
      errorMessage: 'Failed to update comment.',
    },
  })

  const deleteCommentMutation = useMutation({
    mutationFn: () => deleteComment(comment.id),
    onSuccess: async () => {
      setMenuOpen(false)
      await invalidateKeys()
    },
    meta: {
      successMessage: 'Comment deleted.',
      errorMessage: 'Failed to delete comment.',
    },
  })

  return (
    <div className="comment-box">
      <div className="row-between">
        <div className="row-wrap">
          {comment.author_profile ? (
            <ProfileWidgetTrigger
              profile={comment.author_profile}
              currentUserId={currentUserId}
              refreshQueryKeys={refreshQueryKeys}
              showUsername={false}
              compact
            />
          ) : null}
          <p className="muted">
            {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
          </p>
        </div>
        {canManageComment ? (
          <div className="menu-wrap">
            <button
              className="ghost-icon-button"
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="Comment options"
            >
              <HiOutlineDotsHorizontal />
            </button>
            {menuOpen ? (
              <div className="menu-popover">
                <button
                  className="menu-item"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setIsEditing(true)
                  }}
                >
                  Edit
                </button>
                <button
                  className="menu-item menu-item-danger"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setConfirmDeleteOpen(true)
                  }}
                >
                  Delete
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {isEditing ? (
        <form
          className="stack-xs"
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = editingContent.trim()

            if (!trimmed) {
              return
            }

            updateCommentMutation.mutate(trimmed)
          }}
        >
          <textarea
            className="input textarea"
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
            maxLength={400}
          />
          <div className="row-wrap">
            <button
              className="secondary-button"
              type="submit"
              disabled={updateCommentMutation.isPending}
            >
              Save
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => {
                setIsEditing(false)
                setEditingContent(comment.content)
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p>{comment.content}</p>
      )}

      <div className="row-wrap">
        {reactionOptions.map((option) => (
          <button
            key={option.type}
            className={
              comment.user_reaction === option.type
                ? 'pill-button pill-button-active'
                : 'pill-button'
            }
            onClick={() => reactionMutation.mutate(option.type)}
            type="button"
            aria-label={option.label}
            title={option.label}
          >
            {option.emoji}
          </button>
        ))}
        <span className="muted">{comment.reactions_count ?? 0} reactions</span>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete comment"
        description="Delete this comment? This cannot be undone."
        confirmLabel="Delete"
        destructive
        busy={deleteCommentMutation.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          deleteCommentMutation.mutate(undefined, {
            onSuccess: () => setConfirmDeleteOpen(false),
          })
        }}
      />
    </div>
  )
}

function PostEmbeds({ urls }: Readonly<{ urls: string[] }>) {
  return (
    <div className="stack-xs">
      {urls.map((url) => {
        const embedUrl = toEmbedUrl(url)

        if (embedUrl) {
          return (
            <div key={url} className="embed-card">
              <iframe
                src={embedUrl}
                title="Embedded content"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          )
        }

        return (
          <a key={url} className="embed-link" href={url} target="_blank" rel="noreferrer">
            {url}
          </a>
        )
      })}
    </div>
  )
}
