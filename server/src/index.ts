import { createApp } from './app.js'
import { loadEnv } from '../../Shared/server/config/env.js'
import { createLogger } from '../../Shared/server/lib/logger.js'
import { createSupabaseAdmin } from '../../Shared/server/lib/supabase.js'
import { createStores } from '../../Shared/server/services/storage.js'
import { createExecutionClient } from '../../Shared/server/services/execution/executionClient.js'

const env = loadEnv()
const logger = createLogger(env.LOG_LEVEL, env.NODE_ENV === 'development')

if (!env.EXECUTION_SERVICE_TOKEN) {
  logger.warn('EXECUTION_SERVICE_TOKEN is not set; internal calls are unauthenticated (development only)')
}

const supabase = createSupabaseAdmin(env)
if (supabase) {
  logger.info({ supabaseUrl: env.SUPABASE_URL }, 'supabase.initialized')
} else {
  logger.warn('Supabase is not configured: nobody can sign in, so every execution request will be rejected')
}

// Tests, attempts and typing recordings: from files or Supabase (STORAGE in .env).
// Stops here with a clear message if Supabase storage is chosen but not ready.
const stores = await createStores(env, supabase, logger).catch((err: Error) => {
  logger.fatal(err.message)
  process.exit(1)
})

const app = createApp({
  env,
  logger,
  supabase,
  ...stores,
  executionClient: createExecutionClient({
    baseUrl: env.EXECUTION_SERVICE_URL,
    token: env.EXECUTION_SERVICE_TOKEN,
    timeoutMs: env.EXECUTION_SERVICE_TIMEOUT_MS,
    logger,
  }),
})

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info({ host: env.HOST, port: env.PORT }, 'server.listening')
})

// Slow or stalled clients get 408 from Node's HTTP server.
server.requestTimeout = 60_000
server.headersTimeout = 20_000

function shutdown(signal: string) {
  logger.info({ signal }, 'server.shutting_down')
  // Finish saving any last changes to Supabase before exiting.
  server.close(() => void stores.testStore.flush().finally(() => process.exit(0)))
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
