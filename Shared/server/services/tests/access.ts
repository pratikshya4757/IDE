import type { Test } from '../../types/tests.js'

/** The assigned emails; tests saved before assignment existed have none. */
export function assignedEmailsOf(test: Pick<Test, 'assignedEmails'>): string[] {
  return test.assignedEmails ?? []
}

/**
 * Whether a student may see and start a test: a test assigned to nobody is open
 * to every signed-in student, otherwise only to the assigned sign-in emails.
 */
export function isAssignedTo(test: Pick<Test, 'assignedEmails'>, email: string | undefined): boolean {
  const assigned = assignedEmailsOf(test)
  if (assigned.length === 0) return true
  return email !== undefined && assigned.includes(email.trim().toLowerCase())
}
