import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AppShell } from '../components/app-shell'
import { AuthGuard } from '../components/auth-guard'
import {
  getMyProfile,
  getUserSettings,
  uploadAvatar,
  updateProfile,
  updateUserSettings,
} from '../lib/social-api'
import { PrivacyLevel } from '../lib/types'

export const Route = createFileRoute('/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  return (
    <AuthGuard>
      <AppShell>
        <SettingsContent />
      </AppShell>
    </AuthGuard>
  )
}

function SettingsContent() {
  const queryClient = useQueryClient()

  const profileQuery = useQuery({ queryKey: ['my-profile'], queryFn: getMyProfile })
  const settingsQuery = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettings,
  })

  const [profileForm, setProfileForm] = useState({
    display_name: '',
    username: '',
    bio: '',
    avatar_url: '',
    visibility: 'public' as PrivacyLevel,
  })

  const [settingsForm, setSettingsForm] = useState({
    email_notifications: true,
    push_notifications: true,
    default_post_visibility: 'public' as PrivacyLevel,
  })

  const [profileHydrated, setProfileHydrated] = useState(false)
  const [settingsHydrated, setSettingsHydrated] = useState(false)

  const profileMutation = useMutation({
    mutationFn: () =>
      updateProfile({
        display_name: profileForm.display_name,
        username: profileForm.username,
        bio: profileForm.bio,
        avatar_url: profileForm.avatar_url || null,
        visibility: profileForm.visibility,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['feed-posts'] }),
      ])
    },
    meta: {
      successMessage: 'Profile saved.',
      errorMessage: 'Failed to save profile.',
    },
  })

  const settingsMutation = useMutation({
    mutationFn: () => updateUserSettings(settingsForm),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['user-settings'] })
    },
    meta: {
      successMessage: 'Preferences saved.',
      errorMessage: 'Failed to save preferences.',
    },
  })

  const avatarMutation = useMutation({
    mutationFn: (file: File) => uploadAvatar(file),
    onSuccess: async (updatedProfile) => {
      setProfileForm((current) => ({
        ...current,
        avatar_url: updatedProfile.avatar_url ?? '',
      }))

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-profile'] }),
        queryClient.invalidateQueries({ queryKey: ['feed-posts'] }),
      ])
    },
    meta: {
      successMessage: 'Avatar updated.',
      errorMessage: 'Failed to upload avatar.',
    },
  })

  useEffect(() => {
    if (profileQuery.data && !profileHydrated) {
      setProfileForm({
        display_name: profileQuery.data.display_name,
        username: profileQuery.data.username,
        bio: profileQuery.data.bio ?? '',
        avatar_url: profileQuery.data.avatar_url ?? '',
        visibility: profileQuery.data.visibility,
      })
      setProfileHydrated(true)
    }
  }, [profileHydrated, profileQuery.data])

  useEffect(() => {
    if (settingsQuery.data && !settingsHydrated) {
      setSettingsForm({
        email_notifications: settingsQuery.data.email_notifications,
        push_notifications: settingsQuery.data.push_notifications,
        default_post_visibility: settingsQuery.data.default_post_visibility,
      })
      setSettingsHydrated(true)
    }
  }, [settingsHydrated, settingsQuery.data])

  if (profileQuery.isLoading || settingsQuery.isLoading) {
    return <div className="center-state">Loading settings...</div>
  }

  return (
    <section className="stack-lg">
      <header className="card">
        <h2>Settings</h2>
        <p>Control your profile and notification behavior.</p>
      </header>

      <form
        className="card stack-sm"
        onSubmit={(event) => {
          event.preventDefault()
          profileMutation.mutate()
        }}
      >
        <h3>Profile</h3>

        <label htmlFor="avatar-upload">Avatar</label>
        <div className="row-wrap">
          {profileForm.avatar_url ? (
            <img src={profileForm.avatar_url} alt="Current avatar" className="avatar avatar-large" />
          ) : (
            <span className="muted">No avatar uploaded</span>
          )}
          <input
            id="avatar-upload"
            className="input"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) {
                return
              }

              avatarMutation.mutate(file)
            }}
          />
        </div>

        <label htmlFor="display-name">Display name</label>
        <input
          id="display-name"
          className="input"
          value={profileForm.display_name}
          onChange={(event) =>
            setProfileForm((current) => ({
              ...current,
              display_name: event.target.value,
            }))
          }
        />

        <label htmlFor="username">Username</label>
        <input
          id="username"
          className="input"
          value={profileForm.username}
          onChange={(event) =>
            setProfileForm((current) => ({
              ...current,
              username: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
            }))
          }
        />

        <label htmlFor="bio">Bio</label>
        <textarea
          id="bio"
          className="input textarea"
          value={profileForm.bio}
          onChange={(event) =>
            setProfileForm((current) => ({
              ...current,
              bio: event.target.value,
            }))
          }
        />

        <label htmlFor="profile-visibility">Profile privacy</label>
        <select
          id="profile-visibility"
          className="input"
          value={profileForm.visibility}
          onChange={(event) =>
            setProfileForm((current) => ({
              ...current,
              visibility: event.target.value as PrivacyLevel,
            }))
          }
        >
          <option value="public">Public</option>
          <option value="friends">Friends only</option>
          <option value="private">Only me</option>
        </select>

        <button className="primary-button" type="submit" disabled={profileMutation.isPending}>
          Save Profile
        </button>
      </form>

      <form
        className="card stack-sm"
        onSubmit={(event) => {
          event.preventDefault()
          settingsMutation.mutate()
        }}
      >
        <h3>App preferences</h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settingsForm.email_notifications}
            onChange={(event) =>
              setSettingsForm((current) => ({
                ...current,
                email_notifications: event.target.checked,
              }))
            }
          />
          <span>Email notifications</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={settingsForm.push_notifications}
            onChange={(event) =>
              setSettingsForm((current) => ({
                ...current,
                push_notifications: event.target.checked,
              }))
            }
          />
          <span>Push notifications</span>
        </label>

        <label htmlFor="default-post-privacy">Default post privacy</label>
        <select
          id="default-post-privacy"
          className="input"
          value={settingsForm.default_post_visibility}
          onChange={(event) =>
            setSettingsForm((current) => ({
              ...current,
              default_post_visibility: event.target.value as PrivacyLevel,
            }))
          }
        >
          <option value="public">Public</option>
          <option value="friends">Friends only</option>
          <option value="private">Only me</option>
        </select>

        <button className="secondary-button" type="submit" disabled={settingsMutation.isPending}>
          Save Preferences
        </button>
      </form>
    </section>
  )
}
