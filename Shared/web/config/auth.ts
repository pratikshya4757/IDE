/**
 * Which sign-in methods the login page offers.
 *
 * Magic-link (passwordless email OTP) is the only method. The user enters
 * their email and receives a one-time sign-in link.
 *
 * The server only accepts users whose Supabase provider matches
 * AUTH_ALLOWED_PROVIDERS — the UI reflects what the server enforces.
 */
export const AUTH_METHODS = {
  google: false,
  github: false,
  /** Email + password, including sign-up and password reset. */
  password: false,
  /** Passwordless magic-link / OTP via email. */
  magicLink: true,
} as const
