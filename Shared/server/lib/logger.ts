import { pino, type Logger } from 'pino'

/**
 * Structured JSON logger. Request bodies are never logged; the redaction list
 * is a second line of defence in case a body or secret ends up in a log call.
 */
export function createLogger(level: string, pretty: boolean): Logger {
  return pino({
    level,
    base: { service: 'ide-server' },
    redact: {
      paths: [
        'code',
        'stdin',
        'body',
        'req.body',
        'headers.authorization',
        'headers.cookie',
        'headers["x-internal-token"]',
        'headers["x-api-key"]',
        '*.code',
        '*.stdin',
      ],
      censor: '[redacted]',
    },
    ...(pretty ? { transport: { target: 'pino-pretty', options: { singleLine: true } } } : {}),
  })
}
