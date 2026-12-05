import { z } from 'zod'

/**
 * Public execution API contract (browser ↔ Express).
 *
 * Extension point: later phases add optional fields (sessionId, problemId,
 * submissionId, testCases, limit overrides). Unknown fields are rejected
 * today so clients cannot rely on anything that is not implemented.
 */

export const LANGUAGES = ['c', 'cpp', 'java', 'python', 'javascript'] as const
export type Language = (typeof LANGUAGES)[number]

const utf8Bytes = (s: string) => Buffer.byteLength(s, 'utf8')

export function createExecutionRequestSchema(limits: { maxCodeBytes: number; maxStdinBytes: number }) {
  return z.strictObject({
    language: z.enum(LANGUAGES, { error: 'Unsupported language.' }),
    code: z
      .string({ error: 'code must be a string.' })
      .refine((s) => s.trim().length > 0, { error: 'Source code is empty.' })
      .refine((s) => utf8Bytes(s) <= limits.maxCodeBytes, {
        error: `Source code exceeds ${Math.floor(limits.maxCodeBytes / 1024)} KB.`,
        params: { tooLarge: true },
      }),
    stdin: z
      .string({ error: 'stdin must be a string.' })
      .refine((s) => utf8Bytes(s) <= limits.maxStdinBytes, {
        error: `Input exceeds ${Math.floor(limits.maxStdinBytes / 1024)} KB.`,
        params: { tooLarge: true },
      })
      .default(''),
  })
}

export type ExecutionRequest = z.infer<ReturnType<typeof createExecutionRequestSchema>>

export const EXECUTION_STATUSES = [
  'success',
  'compile_error',
  'runtime_error',
  'timeout',
  'memory_limit',
  'output_limit',
  'system_error',
] as const

export const ERROR_TYPES = [
  'COMPILATION_ERROR',
  'RUNTIME_ERROR',
  'TIMEOUT',
  'MEMORY_LIMIT',
  'OUTPUT_LIMIT_EXCEEDED',
  'INVALID_REQUEST',
  'SYSTEM_ERROR',
] as const

/** Shape returned by the execution service — validated, never trusted blindly. */
export const ExecutionResultSchema = z.object({
  executionId: z.uuid(),
  status: z.enum(EXECUTION_STATUSES),
  stdout: z.string(),
  stderr: z.string(),
  exitCode: z.number().int().nullable(),
  executionTimeMs: z.number().int().nullable(),
  memoryUsageKb: z.number().int().nullable(),
  errorType: z.enum(ERROR_TYPES).nullable(),
  message: z.string().nullable(),
  outputTruncated: z.boolean(),
  sandbox: z.string(),
})

export type ExecutionResult = z.infer<typeof ExecutionResultSchema>

export const RuntimesSchema = z.object({
  sandbox: z.string(),
  isolated: z.boolean(),
  languages: z.record(
    z.string(),
    z.object({
      available: z.boolean(),
      reason: z.string().nullable(),
      // Which sandbox runs this language ("docker" | "unsafe-local") and whether it is isolated.
      sandbox: z.string(),
      isolated: z.boolean(),
    }),
  ),
  limits: z.record(z.string(), z.number()),
})

export type Runtimes = z.infer<typeof RuntimesSchema>
