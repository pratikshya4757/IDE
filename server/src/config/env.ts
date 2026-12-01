import { z } from 'zod'

/** Validated server configuration. The process refuses to start on invalid config. */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  TRUST_PROXY: z.stringbool().default(false),

  // Internal execution (FastAPI) service — never exposed to the browser.
  EXECUTION_SERVICE_URL: z.url().default('http://127.0.0.1:8001'),
  EXECUTION_SERVICE_TOKEN: z.string().min(16).optional(),
  // Must exceed compile timeout + run timeout + container start-up.
  EXECUTION_SERVICE_TIMEOUT_MS: z.coerce.number().int().min(1000).default(45_000),

  // Request validation limits (the execution service enforces its own too).
  MAX_CODE_BYTES: z.coerce.number().int().min(1024).default(64 * 1024),
  MAX_STDIN_BYTES: z.coerce.number().int().min(0).default(64 * 1024),

  // Throttling (in-memory; replace the store with Redis for multi-instance deployments).
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  RATE_LIMIT_MAX_RUNS: z.coerce.number().int().min(1).default(30),
  RATE_LIMIT_MAX_CONCURRENT: z.coerce.number().int().min(1).default(2),

  // Supabase (Database & Auth)
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  // SMTP server that delivers sign-in links (Supabase's own mailer allows only a few emails per hour).
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  // Sign-in providers whose users may use the API (comma-separated Supabase provider ids).
  AUTH_ALLOWED_PROVIDERS: z
    .string()
    .default('email')
    .transform((v) => v.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean)),
})

export type Env = z.infer<typeof EnvSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source)
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ')
    throw new Error(`Invalid server configuration: ${fields}`)
  }
  const env = parsed.data
  if (env.NODE_ENV === 'production' && !env.EXECUTION_SERVICE_TOKEN) {
    throw new Error('EXECUTION_SERVICE_TOKEN is required in production')
  }
  // Running code requires a signed-in user, so auth must be configured.
  if (env.NODE_ENV === 'production' && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production')
  }
  return env
}
