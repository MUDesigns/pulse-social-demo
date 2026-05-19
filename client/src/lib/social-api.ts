import { User } from '@supabase/supabase-js'
import {
  AppNotification,
  Comment,
  FriendRequest,
  Friendship,
  NotificationUnreadSummary,
  Post,
  PrivacyLevel,
  Profile,
  ProfileWidgetData,
  ReactionType,
  UserSettings,
} from './types'
import { supabase } from './supabase'

const sortProfileMap = (profiles: Profile[]) =>
  profiles.reduce<Record<string, Profile>>((acc, profile) => {
    acc[profile.id] = profile
    return acc
  }, {})

const sanitizeFilename = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9._-]/g, '_')

const createNotification = async (payload: {
  recipient_id: string
  actor_id: string
  type: AppNotification['type']
  post_id?: string | null
  comment_id?: string | null
  friend_request_id?: string | null
}) => {
  if (payload.recipient_id === payload.actor_id) {
    return
  }

  await supabase.from('notifications').insert({
    recipient_id: payload.recipient_id,
    actor_id: payload.actor_id,
    type: payload.type,
    post_id: payload.post_id ?? null,
    comment_id: payload.comment_id ?? null,
    friend_request_id: payload.friend_request_id ?? null,
  })
}

export const getCurrentUser = async (): Promise<User | null> => {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) {
    throw error
  }

  return user
}

export const ensureProfile = async (user: User): Promise<Profile> => {
  const { data: existing, error: readError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle<Profile>()

  if (readError) {
    throw readError
  }

  if (existing) {
    return existing
  }

  const fallbackName =
    (user.user_metadata?.preferred_username as string | undefined) ||
    (user.email?.split('@')[0] ?? `user_${user.id.slice(0, 8)}`)

  const payload = {
    id: user.id,
    username: fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
    display_name: user.user_metadata?.full_name || fallbackName,
    avatar_url: user.user_metadata?.avatar_url || null,
    bio: null,
    visibility: 'public' as PrivacyLevel,
  }

  const { data: inserted, error: insertError } = await supabase
    .from('profiles')
    .insert(payload)
    .select('*')
    .single<Profile>()

  if (insertError) {
    throw insertError
  }

  await supabase.from('user_settings').upsert({
    user_id: user.id,
    email_notifications: true,
    push_notifications: true,
    default_post_visibility: 'public',
  })

  return inserted
}

export const getMyProfile = async (): Promise<Profile> => {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('Not authenticated')
  }

  return ensureProfile(user)
}

export const getUserSettings = async (): Promise<UserSettings> => {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('Not authenticated')
  }

  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle<UserSettings>()

  if (error) {
    throw error
  }

  if (data) {
    return data
  }

  const fallback: UserSettings = {
    user_id: user.id,
    email_notifications: true,
    push_notifications: true,
    default_post_visibility: 'public',
  }

  const { data: inserted, error: insertError } = await supabase
    .from('user_settings')
    .insert(fallback)
    .select('*')
    .single<UserSettings>()

  if (insertError) {
    throw insertError
  }

  return inserted
}

export const updateProfile = async (payload: Partial<Profile>) => {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('Not authenticated')
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', user.id)
    .select('*')
    .single<Profile>()

  if (error) {
    throw error
  }

  return data
}

export const uploadAvatar = async (file: File) => {
  const me = await getMyProfile()
  const extension = file.name.split('.').pop() || 'png'
  const path = `${me.id}/avatar-${Date.now()}.${sanitizeFilename(extension)}`

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true })

  if (uploadError) {
    throw uploadError
  }

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)

  const updatedProfile = await updateProfile({ avatar_url: data.publicUrl })
  return updatedProfile
}

const uploadPostMedia = async (file: File, userId: string) => {
  const extension = file.name.split('.').pop() || 'bin'
  const sanitizedName = sanitizeFilename(file.name.replace(/\.[^.]+$/, ''))
  const path = `${userId}/${Date.now()}-${sanitizedName}.${sanitizeFilename(extension)}`

  const { error: uploadError } = await supabase.storage
    .from('post-media')
    .upload(path, file)

  if (uploadError) {
    throw uploadError
  }

  const { data } = supabase.storage.from('post-media').getPublicUrl(path)
  return data.publicUrl
}

export const updateUserSettings = async (payload: Partial<UserSettings>) => {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('Not authenticated')
  }

  const { data, error } = await supabase
    .from('user_settings')
    .update(payload)
    .eq('user_id', user.id)
    .select('*')
    .single<UserSettings>()

  if (error) {
    throw error
  }

  return data
}

const getMyFriendIds = async (userId: string) => {
  const { data, error } = await supabase
    .from('friendships')
    .select('user_low_id,user_high_id')
    .or(`user_low_id.eq.${userId},user_high_id.eq.${userId}`)

  if (error) {
    throw error
  }

  return (data ?? []).map((item) =>
    item.user_low_id === userId ? item.user_high_id : item.user_low_id,
  )
}

export const listFriends = async (): Promise<Friendship[]> => {
  const me = await getMyProfile()

  const { data: rows, error } = await supabase
    .from('friendships')
    .select('*')
    .or(`user_low_id.eq.${me.id},user_high_id.eq.${me.id}`)
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  const friendIds = (rows ?? []).map((row) =>
    row.user_low_id === me.id ? row.user_high_id : row.user_low_id,
  )

  if (!friendIds.length) {
    return []
  }

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', friendIds)

  if (profileError) {
    throw profileError
  }

  const profileMap = sortProfileMap((profiles ?? []) as Profile[])

  return (rows ?? []).map((row) => ({
    ...row,
    friend_profile:
      profileMap[row.user_low_id === me.id ? row.user_high_id : row.user_low_id],
  })) as Friendship[]
}

export const listFriendRequests = async (): Promise<FriendRequest[]> => {
  const me = await getMyProfile()

  const { data: rows, error } = await supabase
    .from('friend_requests')
    .select('*')
    .or(`sender_id.eq.${me.id},receiver_id.eq.${me.id}`)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  const userIds = Array.from(
    new Set(
      (rows ?? []).flatMap((r) => [r.sender_id, r.receiver_id]),
    ),
  )

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', userIds)

  if (profileError) {
    throw profileError
  }

  const profileMap = sortProfileMap((profiles ?? []) as Profile[])

  return (rows ?? []).map((row) => ({
    ...row,
    sender_profile: profileMap[row.sender_id],
    receiver_profile: profileMap[row.receiver_id],
  })) as FriendRequest[]
}

export const sendFriendRequest = async (username: string) => {
  const me = await getMyProfile()

  const { data: target, error: targetError } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .single<Profile>()

  if (targetError) {
    throw targetError
  }

  if (target.id === me.id) {
    throw new Error('You cannot friend yourself.')
  }

  const [low, high] = [me.id, target.id].sort((a, b) =>
    a.localeCompare(b),
  )

  const { data: existingFriendship } = await supabase
    .from('friendships')
    .select('id')
    .eq('user_low_id', low)
    .eq('user_high_id', high)
    .maybeSingle()

  if (existingFriendship) {
    throw new Error('You are already friends.')
  }

  const { data: existingRequest } = await supabase
    .from('friend_requests')
    .select('id')
    .or(
      `and(sender_id.eq.${me.id},receiver_id.eq.${target.id}),and(sender_id.eq.${target.id},receiver_id.eq.${me.id})`,
    )
    .eq('status', 'pending')
    .maybeSingle()

  if (existingRequest) {
    throw new Error('A pending request already exists.')
  }

  const { data: insertedRequest, error } = await supabase.from('friend_requests').insert({
    sender_id: me.id,
    receiver_id: target.id,
    status: 'pending',
  }).select('*').single<FriendRequest>()

  if (error) {
    throw error
  }

  await createNotification({
    recipient_id: target.id,
    actor_id: me.id,
    type: 'friend_request',
    friend_request_id: insertedRequest.id,
  })
}

export const respondToFriendRequest = async (
  requestId: string,
  action: 'accepted' | 'rejected',
) => {
  const me = await getMyProfile()

  const { data: request, error: requestError } = await supabase
    .from('friend_requests')
    .select('*')
    .eq('id', requestId)
    .single<FriendRequest>()

  if (requestError) {
    throw requestError
  }

  if (request.receiver_id !== me.id) {
    throw new Error('Only the receiver can respond to this request.')
  }

  const { error: updateError } = await supabase
    .from('friend_requests')
    .update({ status: action })
    .eq('id', requestId)

  if (updateError) {
    throw updateError
  }

  if (action === 'accepted') {
    const [low, high] = [request.sender_id, request.receiver_id].sort((a, b) =>
      a.localeCompare(b),
    )

    const { error: friendshipError } = await supabase.from('friendships').insert({
      user_low_id: low,
      user_high_id: high,
    })

    if (friendshipError) {
      throw friendshipError
    }

    await createNotification({
      recipient_id: request.sender_id,
      actor_id: me.id,
      type: 'friend_request_accepted',
      friend_request_id: request.id,
    })
  }
}

export const removeFriend = async (targetUserId: string) => {
  const me = await getMyProfile()

  if (targetUserId === me.id) {
    throw new Error('You cannot remove yourself as a friend.')
  }

  const [low, high] = [me.id, targetUserId].sort((a, b) => a.localeCompare(b))

  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('user_low_id', low)
    .eq('user_high_id', high)

  if (error) {
    throw error
  }
}

export const createPost = async (
  content: string,
  visibility: PrivacyLevel,
  mediaFile?: File | null,
) => {
  const me = await getMyProfile()
  const mediaUrl = mediaFile ? await uploadPostMedia(mediaFile, me.id) : null

  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: me.id,
      content,
      media_url: mediaUrl,
      visibility,
    })
    .select('*')
    .single<Post>()

  if (error) {
    throw error
  }

  return data
}

export const updatePost = async (postId: string, content: string) => {
  const me = await getMyProfile()

  const { data, error } = await supabase
    .from('posts')
    .update({ content })
    .eq('id', postId)
    .eq('author_id', me.id)
    .select('*')
    .single<Post>()

  if (error) {
    throw error
  }

  return data
}

export const deletePost = async (postId: string) => {
  const me = await getMyProfile()

  const { error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', me.id)

  if (error) {
    throw error
  }
}

export const getFeedPosts = async (): Promise<Post[]> => {
  const me = await getMyProfile()
  const friendIds = await getMyFriendIds(me.id)

  const { data: rows, error } = await supabase
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(40)

  if (error) {
    throw error
  }

  const visibleRows = (rows ?? []).filter((post) => {
    if (post.author_id === me.id) {
      return true
    }
    if (post.visibility === 'public') {
      return true
    }
    if (post.visibility === 'friends') {
      return friendIds.includes(post.author_id)
    }
    return false
  })

  if (!visibleRows.length) {
    return []
  }

  const authorIds = Array.from(new Set(visibleRows.map((post) => post.author_id)))
  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', authorIds)

  if (profileError) {
    throw profileError
  }

  const profileMap = sortProfileMap((profiles ?? []) as Profile[])

  const postsWithStats = await Promise.all(
    visibleRows.map(async (post) => {
      const [{ count: commentsCount }, { count: reactionsCount }, { data: reaction }] =
        await Promise.all([
          supabase
            .from('comments')
            .select('*', { count: 'exact', head: true })
            .eq('post_id', post.id),
          supabase
            .from('reactions')
            .select('*', { count: 'exact', head: true })
            .eq('target_type', 'post')
            .eq('post_id', post.id),
          supabase
            .from('reactions')
            .select('reaction_type')
            .eq('target_type', 'post')
            .eq('post_id', post.id)
            .eq('user_id', me.id)
            .maybeSingle(),
        ])

      return {
        ...post,
        author_profile: profileMap[post.author_id],
        comments_count: commentsCount ?? 0,
        reactions_count: reactionsCount ?? 0,
        user_reaction: reaction?.reaction_type ?? null,
      }
    }),
  )

  return postsWithStats as Post[]
}

export const listComments = async (postId: string): Promise<Comment[]> => {
  const me = await getMyProfile()

  const { data: rows, error } = await supabase
    .from('comments')
    .select('*')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })

  if (error) {
    throw error
  }

  if (!(rows ?? []).length) {
    return []
  }

  const authorIds = Array.from(new Set((rows ?? []).map((item) => item.author_id)))
  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', authorIds)

  if (profileError) {
    throw profileError
  }

  const profileMap = sortProfileMap((profiles ?? []) as Profile[])

  const comments = await Promise.all(
    (rows ?? []).map(async (comment) => {
      const [{ count: reactionsCount }, { data: reaction }] = await Promise.all([
        supabase
          .from('reactions')
          .select('*', { count: 'exact', head: true })
          .eq('target_type', 'comment')
          .eq('comment_id', comment.id),
        supabase
          .from('reactions')
          .select('reaction_type')
          .eq('target_type', 'comment')
          .eq('comment_id', comment.id)
          .eq('user_id', me.id)
          .maybeSingle(),
      ])

      return {
        ...comment,
        author_profile: profileMap[comment.author_id],
        reactions_count: reactionsCount ?? 0,
        user_reaction: reaction?.reaction_type ?? null,
      }
    }),
  )

  return comments as Comment[]
}

export const createComment = async (postId: string, content: string) => {
  const me = await getMyProfile()

  const { data: parentPost, error: parentPostError } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .single<{ author_id: string }>()

  if (parentPostError) {
    throw parentPostError
  }

  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: postId,
      author_id: me.id,
      content,
    })
    .select('*')
    .single<Comment>()

  if (error) {
    throw error
  }

  await createNotification({
    recipient_id: parentPost.author_id,
    actor_id: me.id,
    type: 'comment',
    post_id: postId,
    comment_id: data.id,
  })

  return data
}

export const updateComment = async (commentId: string, content: string) => {
  const me = await getMyProfile()

  const { data, error } = await supabase
    .from('comments')
    .update({ content })
    .eq('id', commentId)
    .eq('author_id', me.id)
    .select('*')
    .single<Comment>()

  if (error) {
    throw error
  }

  return data
}

export const deleteComment = async (commentId: string) => {
  const me = await getMyProfile()

  const { error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', me.id)

  if (error) {
    throw error
  }
}

export const reactToPost = async (postId: string, reactionType: ReactionType) => {
  const me = await getMyProfile()

  const { data: postOwner, error: postOwnerError } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .single<{ author_id: string }>()

  if (postOwnerError) {
    throw postOwnerError
  }

  const { data: existingReaction, error: existingReactionError } = await supabase
    .from('reactions')
    .select('id,reaction_type')
    .eq('user_id', me.id)
    .eq('target_type', 'post')
    .eq('post_id', postId)
    .maybeSingle<{ id: string; reaction_type: ReactionType }>()

  if (existingReactionError) {
    throw existingReactionError
  }

  if (existingReaction) {
    if (existingReaction.reaction_type === reactionType) {
      const { error: deleteError } = await supabase
        .from('reactions')
        .delete()
        .eq('id', existingReaction.id)
        .eq('user_id', me.id)

      if (deleteError) {
        throw deleteError
      }

      return
    }

    const { error: updateError } = await supabase
      .from('reactions')
      .update({ reaction_type: reactionType })
      .eq('id', existingReaction.id)
      .eq('user_id', me.id)

    if (updateError) {
      throw updateError
    }
  } else {
    const { error: insertError } = await supabase.from('reactions').insert({
      user_id: me.id,
      target_type: 'post',
      post_id: postId,
      comment_id: null,
      reaction_type: reactionType,
    })

    if (insertError) {
      throw insertError
    }
  }

  await createNotification({
    recipient_id: postOwner.author_id,
    actor_id: me.id,
    type: 'reaction_post',
    post_id: postId,
  })
}

export const reactToComment = async (
  commentId: string,
  reactionType: ReactionType,
) => {
  const me = await getMyProfile()

  const { data: commentOwner, error: commentOwnerError } = await supabase
    .from('comments')
    .select('author_id,post_id')
    .eq('id', commentId)
    .single<{ author_id: string; post_id: string }>()

  if (commentOwnerError) {
    throw commentOwnerError
  }

  const { data: existingReaction, error: existingReactionError } = await supabase
    .from('reactions')
    .select('id,reaction_type')
    .eq('user_id', me.id)
    .eq('target_type', 'comment')
    .eq('comment_id', commentId)
    .maybeSingle<{ id: string; reaction_type: ReactionType }>()

  if (existingReactionError) {
    throw existingReactionError
  }

  if (existingReaction) {
    if (existingReaction.reaction_type === reactionType) {
      const { error: deleteError } = await supabase
        .from('reactions')
        .delete()
        .eq('id', existingReaction.id)
        .eq('user_id', me.id)

      if (deleteError) {
        throw deleteError
      }

      return
    }

    const { error: updateError } = await supabase
      .from('reactions')
      .update({ reaction_type: reactionType })
      .eq('id', existingReaction.id)
      .eq('user_id', me.id)

    if (updateError) {
      throw updateError
    }
  } else {
    const { error: insertError } = await supabase.from('reactions').insert({
      user_id: me.id,
      target_type: 'comment',
      post_id: null,
      comment_id: commentId,
      reaction_type: reactionType,
    })

    if (insertError) {
      throw insertError
    }
  }

  await createNotification({
    recipient_id: commentOwner.author_id,
    actor_id: me.id,
    type: 'reaction_comment',
    comment_id: commentId,
    post_id: commentOwner.post_id,
  })
}

export const getProfileByUsername = async (username: string): Promise<Profile> => {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .single<Profile>()

  if (error) {
    throw error
  }

  return data
}

export const listPostsByUser = async (userId: string): Promise<Post[]> => {
  const me = await getMyProfile()
  const friendIds = await getMyFriendIds(me.id)

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single<Profile>()

  if (profileError) {
    throw profileError
  }

  const canSeePrivatePosts = me.id === userId
  const canSeeFriendsPosts = canSeePrivatePosts || friendIds.includes(userId)

  const { data: rows, error } = await supabase
    .from('posts')
    .select('*')
    .eq('author_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return (rows ?? [])
    .filter((post) => {
      if (post.visibility === 'public') {
        return true
      }
      if (post.visibility === 'friends') {
        return canSeeFriendsPosts
      }
      return canSeePrivatePosts
    })
    .map((post) => ({ ...post, author_profile: profile })) as Post[]
}

export const canViewProfile = async (profile: Profile): Promise<boolean> => {
  const me = await getMyProfile()

  if (profile.id === me.id) {
    return true
  }

  if (profile.visibility === 'public') {
    return true
  }

  if (profile.visibility === 'private') {
    return false
  }

  const friendIds = await getMyFriendIds(me.id)
  return friendIds.includes(profile.id)
}

export const getProfileWidgetData = async (
  targetUserId: string,
): Promise<ProfileWidgetData> => {
  const me = await getMyProfile()

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', targetUserId)
    .single<Profile>()

  if (profileError) {
    throw profileError
  }

  const [
    { count: postsCount, error: postsCountError },
    { data: latestPost, error: latestPostError },
    { data: latestComment, error: latestCommentError },
  ] = await Promise.all([
    supabase
      .from('posts')
      .select('*', { count: 'exact', head: true })
      .eq('author_id', targetUserId),
    supabase
      .from('posts')
      .select('created_at')
      .eq('author_id', targetUserId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ created_at: string }>(),
    supabase
      .from('comments')
      .select('created_at')
      .eq('author_id', targetUserId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ created_at: string }>(),
  ])

  if (postsCountError) {
    throw postsCountError
  }

  if (latestPostError) {
    throw latestPostError
  }

  if (latestCommentError) {
    throw latestCommentError
  }

  let relation: ProfileWidgetData['relation'] = 'self'

  if (targetUserId !== me.id) {
    const [low, high] = [me.id, targetUserId].sort((a, b) => a.localeCompare(b))

    const { data: friendship, error: friendshipError } = await supabase
      .from('friendships')
      .select('id')
      .eq('user_low_id', low)
      .eq('user_high_id', high)
      .maybeSingle()

    if (friendshipError) {
      throw friendshipError
    }

    if (friendship) {
      relation = 'friends'
    } else {
      const { data: request, error: requestError } = await supabase
        .from('friend_requests')
        .select('sender_id,receiver_id')
        .or(
          `and(sender_id.eq.${me.id},receiver_id.eq.${targetUserId}),and(sender_id.eq.${targetUserId},receiver_id.eq.${me.id})`,
        )
        .eq('status', 'pending')
        .maybeSingle<{ sender_id: string; receiver_id: string }>()

      if (requestError) {
        throw requestError
      }

      if (!request) {
        relation = 'none'
      } else if (request.sender_id === me.id) {
        relation = 'outgoing_pending'
      } else {
        relation = 'incoming_pending'
      }
    }
  }

  const lastActivity = [
    latestPost?.created_at,
    latestComment?.created_at,
    (profile as Profile & { updated_at?: string }).updated_at,
    profile.created_at,
  ]
    .filter(Boolean)
    .map((value) => new Date(value as string).getTime())
    .sort((a, b) => b - a)[0]

  const isOnline = Boolean(lastActivity) && Date.now() - lastActivity < 5 * 60 * 1000

  return {
    profile,
    posts_count: postsCount ?? 0,
    relation,
    is_online: isOnline,
  }
}

export const listNotifications = async (): Promise<AppNotification[]> => {
  const me = await getMyProfile()

  const { data: rows, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('recipient_id', me.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    throw error
  }

  const actorIds = Array.from(new Set((rows ?? []).map((item) => item.actor_id)))

  if (!actorIds.length) {
    return []
  }

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('*')
    .in('id', actorIds)

  if (profilesError) {
    throw profilesError
  }

  const profileMap = sortProfileMap((profiles ?? []) as Profile[])

  return (rows ?? []).map((item) => ({
    ...item,
    actor_profile: profileMap[item.actor_id],
  })) as AppNotification[]
}

export const getNotificationUnreadSummary = async (): Promise<NotificationUnreadSummary> => {
  const me = await getMyProfile()

  const { data: rows, error } = await supabase
    .from('notifications')
    .select('type')
    .eq('recipient_id', me.id)
    .is('read_at', null)

  if (error) {
    throw error
  }

  const summary: NotificationUnreadSummary = {
    total: rows?.length ?? 0,
    requests: 0,
    comments: 0,
    reactions: 0,
  }

  for (const row of rows ?? []) {
    if (row.type === 'friend_request' || row.type === 'friend_request_accepted') {
      summary.requests += 1
      continue
    }

    if (row.type === 'comment') {
      summary.comments += 1
      continue
    }

    summary.reactions += 1
  }

  return summary
}

export const markAllNotificationsRead = async () => {
  const me = await getMyProfile()

  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', me.id)
    .is('read_at', null)

  if (error) {
    throw error
  }
}

export const markNotificationRead = async (notificationId: string) => {
  const me = await getMyProfile()

  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('recipient_id', me.id)

  if (error) {
    throw error
  }
}

export const dismissNotification = async (notificationId: string) => {
  const me = await getMyProfile()

  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('recipient_id', me.id)

  if (error) {
    throw error
  }
}
