export type PrivacyLevel = 'public' | 'friends' | 'private'

export type Profile = {
  id: string
  username: string
  display_name: string
  bio: string | null
  avatar_url: string | null
  visibility: PrivacyLevel
  created_at: string
}

export type FriendRequest = {
  id: string
  sender_id: string
  receiver_id: string
  status: 'pending' | 'accepted' | 'rejected'
  created_at: string
  sender_profile?: Profile
  receiver_profile?: Profile
}

export type Friendship = {
  id: string
  user_low_id: string
  user_high_id: string
  created_at: string
  friend_profile?: Profile
}

export type Post = {
  id: string
  author_id: string
  content: string
  media_url: string | null
  visibility: PrivacyLevel
  created_at: string
  author_profile?: Profile
  comments_count?: number
  reactions_count?: number
  user_reaction?: ReactionType | null
}

export type Comment = {
  id: string
  post_id: string
  author_id: string
  content: string
  created_at: string
  author_profile?: Profile
  reactions_count?: number
  user_reaction?: ReactionType | null
}

export type ReactionType = 'like' | 'love' | 'insightful' | 'laugh'

export type UserSettings = {
  user_id: string
  email_notifications: boolean
  push_notifications: boolean
  default_post_visibility: PrivacyLevel
}

export type NotificationType =
  | 'friend_request'
  | 'friend_request_accepted'
  | 'comment'
  | 'reaction_post'
  | 'reaction_comment'

export type AppNotification = {
  id: string
  recipient_id: string
  actor_id: string
  type: NotificationType
  post_id: string | null
  comment_id: string | null
  friend_request_id: string | null
  read_at: string | null
  created_at: string
  actor_profile?: Profile
}

export type NotificationUnreadSummary = {
  total: number
  requests: number
  comments: number
  reactions: number
}

export type FriendRelation =
  | 'self'
  | 'friends'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'none'

export type ProfileWidgetData = {
  profile: Profile
  posts_count: number
  is_online: boolean
  relation: FriendRelation
}
