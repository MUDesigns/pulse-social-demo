# Pulse Social Starter

A modern social media starter built with React 19, TanStack Router, TanStack Query, and Supabase.

## Included Base Features

- Email/password sign in and sign up
- OAuth sign-in with Google, Discord, and GitHub
- User profile with bio and privacy level
- Friends list and friend requests
- Feed and post creation
- Feed realtime updates (posts/comments/reactions)
- Post media upload (images/videos)
- Comments on posts
- Reactions for posts and comments
- Notification center with unread counters (requests/comments/reactions)
- Settings and privacy settings
- Avatar upload (Supabase Storage)

## Tech Stack

- React 19
- TanStack Router (file-based routes)
- TanStack Query
- Supabase Auth + Postgres + RLS
- Vite + TypeScript

## Quick Start

1. Install dependencies:

```sh
npm install
```

2. Create your env file:

```sh
cp .env.example .env
```

3. Set the following in `.env`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

4. In Supabase SQL editor, run:

- `src/supabase/schema.sql`

This creates required tables, RLS policies, and storage buckets:

- `avatars`
- `post-media`

5. In Supabase Auth providers, enable:

- Google
- Discord
- GitHub

6. Configure your providers with these Supabase callback values:

- Callback URL (all providers): `https://yrxeswqlsioxsczxbmhn.supabase.co/auth/v1/callback`

Provider keys you need:

- Google: OAuth Client ID and Client Secret
- Discord: Client ID and Client Secret
- GitHub: Client ID and Client Secret

7. In Supabase Auth URL configuration and provider app settings, add local redirect URLs:

- `http://localhost:3000`
- `http://localhost:3000/feed`

8. Start dev server:

```sh
npm run dev
```

## Routes

- `/` -> sign-in landing page
- `/feed` -> feed, post creation, comments, reactions
- `/friends` -> friends and friend requests
- `/profile/$username` -> profile view
- `/settings` -> profile settings + privacy + app preferences

## Notes

- This starter focuses on clean architecture and a secure baseline with RLS.
- Realtime subscriptions are wired through Supabase Realtime channels in the app shell.
- See `TODO.md` for the updated implementation backlog.
