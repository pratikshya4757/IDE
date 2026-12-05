import { randomUUID } from 'node:crypto'

import type { Logger } from 'pino'

import type { ExecutionRequest, ExecutionResult } from '../../types/execution.js'
import type { ExecutionClient } from './executionClient.js'

/**
 * Application-level execution service.
 *
 * Owns the execution id and the execution audit log line. Later phases hang
 * persistence (PostgreSQL), queuing (Redis/workers), session/submission
 * association and telemetry off this class — the controller and the
 * execution client stay unchanged.
 */
export class ExecutionService {
  private readonly client: ExecutionClient
  private readonly logger: Logger

  constructor(client: ExecutionClient, logger: Logger) {
    this.client = client
    this.logger = logger
  }

  async run(request: ExecutionRequest, context: { requestId: string; clientKey: string }): Promise<ExecutionResult> {
    const executionId = randomUUID()
    const started = performance.now()
    this.logger.info(
      { executionId, requestId: context.requestId, language: request.language, codeBytes: Buffer.byteLength(request.code) },
      'execution.started',
    )

    try {
      const result = await this.client.execute({ executionId, ...request }, context.requestId)
      // Never log code, stdin or program output.
      this.logger.info(
        {
          executionId,
          requestId: context.requestId,
          language: request.language,
          status: result.status,
          exitCode: result.exitCode,
          executionTimeMs: result.executionTimeMs,
          totalMs: Math.round(performance.now() - started),
          sandbox: result.sandbox,
        },
        'execution.completed',
      )
      return result
    } catch (error) {
      this.logger.warn(
        { executionId, requestId: context.requestId, language: request.language, totalMs: Math.round(performance.now() - started) },
        'execution.failed',
      )
      throw error
    }
  }

  runtimes(requestId: string) {
    return this.client.runtimes(requestId)
  }

  isServiceUp() {
    return this.client.ping()
  }
}
