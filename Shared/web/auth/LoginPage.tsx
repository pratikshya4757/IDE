import { AuthPageLayout } from '@shared/auth/AuthPageLayout'
import { AuthForm } from '@shared/auth/AuthForms'

const HIGHLIGHTS = [
  'C, C++, Java, JavaScript and Python',
  'Run your code against custom input',
  'A focused, distraction-free editor',
]

/**
 * Candidate sign-in. Signing in is the only way into the IDE (there is no
 * guest access): the user enters their email and receives a magic link.
 */
export function LoginPage() {
  return (
    <AuthPageLayout
      headline="Write, run and submit code in one workspace."
      highlights={HIGHLIGHTS}
      footer="Evaluators can see your code as you work. Typing, cursor movement, pastes and time spent are recorded and shared with them when you submit."
      title="Sign in"
      description="Enter your email and we'll send you a sign-in link. No password needed."
    >
      {/* Always show the magic-link sign-in form; view switching is not needed. */}
      <AuthForm view="signin" onSwitch={() => undefined} />
    </AuthPageLayout>
  )
}
