/**
 * Live view of what students are doing, for the admin portal.
 *
 * State is held in memory and is deliberately transient: it describes "right
 * now" and is rebuilt from student heartbeats after a restart. Persistent
 * records (submissions) stay in the database. For multiple server instances,
 * replace this with Redis pub/sub behind the same methods.
 */

export interface StudentIdentity {
  userId: string
  name: string
  email: string
}

export interface LiveRun {
  status: string
  executionTimeMs: number | null
  at: string
}

export interface LiveSubmission {
  submissionId: string
  fileName: string
  at: string
}

export interface LiveStudent extends StudentIdentity {
  online: boolean
  lastSeen: string
  fileName: string | null
  language: string | null
  code: string
  codeUpdatedAt: string | null
  lastRun: LiveRun | null
  lastSubmission: LiveSubmission | null
}

export type LiveEvent =
  | { type: 'snapshot'; students: LiveStudent[] }
  | { type: 'student'; student: LiveStudent }
  | { type: 'submission'; userId: string; submissionId: string }
  /** A test attempt changed: started, answered, ran, submitted or graded. */
  | { type: 'test'; userId: string; attemptId: string }

export interface ActivityUpdate {
  fileName?: string | null
  language?: string | null
  /** Omitted when unchanged since the last report. */
  code?: string
}

export const OFFLINE_AFTER_MS = 45_000
const FORGET_AFTER_MS = 60 * 60_000
const MAX_STUDENTS = 5000

export class LiveHub {
  private readonly students = new Map<string, LiveStudent>()
  private readonly listeners = new Set<(event: LiveEvent) => void>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  subscribe(listener: (event: LiveEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get subscriberCount(): number {
    return this.listeners.size
  }

  snapshot(): LiveStudent[] {
    this.sweep()
    return [...this.students.values()].sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))
  }

  /** Returns true when the hub holds no code for this student and wants it resent. */
  report(identity: StudentIdentity, update: ActivityUpdate): { needsCode: boolean } {
    const student = this.touch(identity)
    if (update.fileName !== undefined) student.fileName = update.fileName
    if (update.language !== undefined) student.language = update.language
    if (update.code !== undefined && (update.code !== student.code || student.codeUpdatedAt === null)) {
      student.code = update.code
      student.codeUpdatedAt = this.timestamp()
    }
    this.publish({ type: 'student', student: { ...student } })
    return { needsCode: student.fileName !== null && student.codeUpdatedAt === null }
  }

  recordRun(identity: StudentIdentity, run: Omit<LiveRun, 'at'>): void {
    const student = this.touch(identity)
    student.lastRun = { ...run, at: this.timestamp() }
    this.publish({ type: 'student', student: { ...student } })
  }

  recordSubmission(identity: StudentIdentity, submission: Omit<LiveSubmission, 'at'>): void {
    const student = this.touch(identity)
    student.lastSubmission = { ...submission, at: this.timestamp() }
    this.publish({ type: 'student', student: { ...student } })
    this.publish({ type: 'submission', userId: identity.userId, submissionId: submission.submissionId })
  }

  /** Tells admins a test attempt changed, so they reload it. Attempts are stored, not held here. */
  recordTestActivity(userId: string, attemptId: string): void {
    this.publish({ type: 'test', userId, attemptId })
  }

  /** Marks silent students offline (announcing the change) and forgets very old ones. */
  sweep(): void {
    const now = this.now()
    for (const [id, student] of this.students) {
      const idle = now - Date.parse(student.lastSeen)
      if (idle > FORGET_AFTER_MS) {
        this.students.delete(id)
      } else if (student.online && idle > OFFLINE_AFTER_MS) {
        student.online = false
        this.publish({ type: 'student', student: { ...student } })
      }
    }
  }

  private touch(identity: StudentIdentity): LiveStudent {
    let student = this.students.get(identity.userId)
    if (!student) {
      if (this.students.size >= MAX_STUDENTS) {
        const oldest = this.students.keys().next().value
        if (oldest !== undefined) this.students.delete(oldest)
      }
      student = {
        ...identity,
        online: true,
        lastSeen: this.timestamp(),
        fileName: null,
        language: null,
        code: '',
        codeUpdatedAt: null,
        lastRun: null,
        lastSubmission: null,
      }
      this.students.set(identity.userId, student)
    }
    Object.assign(student, identity, { online: true, lastSeen: this.timestamp() })
    return student
  }

  private timestamp(): string {
    return new Date(this.now()).toISOString()
  }

  private publish(event: LiveEvent): void {
    for (const listener of this.listeners) listener(event)
  }
}
