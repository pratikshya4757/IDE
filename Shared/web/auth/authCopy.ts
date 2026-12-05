import type { AuthView } from '@shared/store/authStore'

/** Titles for each authentication view. */
export const AUTH_COPY: Record<AuthView, { title: string; description: string }> = {
  signin: { title: 'Welcome back', description: 'Sign in to continue to your workspace.' },
  signup: { title: 'Create your account', description: 'Set up your account to start coding.' },
  forgot: { title: 'Reset your password', description: 'We will email you a link to choose a new password.' },
}
