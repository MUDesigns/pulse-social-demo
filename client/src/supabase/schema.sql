-- Pulse Social starter schema for Supabase
-- Run this in the Supabase SQL editor before using the app.

create extension if not exists "pgcrypto";

do $$
begin
  if not exists (select 1 from pg_type where typname = 'privacy_level') then
    create type privacy_level as enum ('public', 'friends', 'private');
  end if;
end
$$;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'friend_request_status') then
    create type friend_request_status as enum ('pending', 'accepted', 'rejected');
  end if;
end
$$;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'reaction_target_type') then
    create type reaction_target_type as enum ('post', 'comment');
  end if;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text not null,
  bio text,
  avatar_url text,
  visibility privacy_level not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_notifications boolean not null default true,
  push_notifications boolean not null default true,
  default_post_visibility privacy_level not null default 'public',
  updated_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  status friend_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_request_not_self check (sender_id <> receiver_id)
);

create unique index if not exists idx_friend_requests_unique_pending
  on public.friend_requests (sender_id, receiver_id)
  where status = 'pending';

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_low_id uuid not null references auth.users (id) on delete cascade,
  user_high_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendship_pair_check check (user_low_id < user_high_id),
  constraint friendship_unique_pair unique (user_low_id, user_high_id)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 800),
  media_url text,
  visibility privacy_level not null default 'public',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts
  add column if not exists media_url text;

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 400),
  created_at timestamptz not null default now()
);

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  target_type reaction_target_type not null,
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like', 'love', 'insightful', 'laugh')),
  created_at timestamptz not null default now(),
  constraint reactions_target_post_or_comment check (
    (target_type = 'post' and post_id is not null and comment_id is null) or
    (target_type = 'comment' and comment_id is not null and post_id is null)
  )
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in (
    'friend_request',
    'friend_request_accepted',
    'comment',
    'reaction_post',
    'reaction_comment'
  )),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  friend_request_id uuid references public.friend_requests (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_reactions_unique_post
  on public.reactions (user_id, target_type, post_id)
  where target_type = 'post';

create unique index if not exists idx_reactions_unique_comment
  on public.reactions (user_id, target_type, comment_id)
  where target_type = 'comment';

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.notifications enable row level security;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('post-media', 'post-media', true)
on conflict (id) do nothing;

create policy "profiles are visible based on viewer permissions"
  on public.profiles
  for select
  using (
    id = auth.uid()
    or visibility = 'public'
    or (
      visibility = 'friends'
      and exists (
        select 1
        from public.friendships f
        where (f.user_low_id = auth.uid() and f.user_high_id = profiles.id)
           or (f.user_high_id = auth.uid() and f.user_low_id = profiles.id)
      )
    )
  );

create policy "users can update own profile"
  on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "users can insert own profile"
  on public.profiles
  for insert
  with check (id = auth.uid());

create policy "users manage own settings"
  on public.user_settings
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "friend requests visible to sender/receiver"
  on public.friend_requests
  for select
  using (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "friend requests inserted by sender"
  on public.friend_requests
  for insert
  with check (sender_id = auth.uid());

create policy "friend requests updated by sender or receiver"
  on public.friend_requests
  for update
  using (sender_id = auth.uid() or receiver_id = auth.uid())
  with check (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "friendships visible to participants"
  on public.friendships
  for select
  using (user_low_id = auth.uid() or user_high_id = auth.uid());

create policy "friendships inserted by participant"
  on public.friendships
  for insert
  with check (user_low_id = auth.uid() or user_high_id = auth.uid());

create policy "posts visible by privacy"
  on public.posts
  for select
  using (
    author_id = auth.uid()
    or visibility = 'public'
    or (
      visibility = 'friends'
      and exists (
        select 1
        from public.friendships f
        where (f.user_low_id = auth.uid() and f.user_high_id = posts.author_id)
           or (f.user_high_id = auth.uid() and f.user_low_id = posts.author_id)
      )
    )
  );

create policy "users write own posts"
  on public.posts
  for all
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

create policy "comments visible if parent post visible"
  on public.comments
  for select
  using (
    exists (
      select 1
      from public.posts p
      where p.id = comments.post_id
    )
  );

create policy "users write own comments"
  on public.comments
  for all
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

create policy "reactions visible if user can see target"
  on public.reactions
  for select
  using (true);

create policy "users manage own reactions"
  on public.reactions
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "users view own notifications"
  on public.notifications
  for select
  using (recipient_id = auth.uid());

create policy "users create notifications as actor"
  on public.notifications
  for insert
  with check (actor_id = auth.uid());

create policy "users mark own notifications read"
  on public.notifications
  for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

create policy "avatars are publicly readable"
  on storage.objects
  for select
  using (bucket_id = 'avatars');

create policy "users upload avatars"
  on storage.objects
  for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "users update avatars"
  on storage.objects
  for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "post media is publicly readable"
  on storage.objects
  for select
  using (bucket_id = 'post-media');

create policy "users upload post media"
  on storage.objects
  for insert
  with check (
    bucket_id = 'post-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
