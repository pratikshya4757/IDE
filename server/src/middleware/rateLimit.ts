import type { NextFunction, Request, Response } from 'express'

import { AppError } from '../lib/errors.js'

/**
 * Execution throttling.
 *
 * Two independent guards per client:
 *   1. a fixed-window request budget (runs per minute)
 *   2. a concurrency cap (runs in flight) — also blocks double-submits server-side
 *
 * The store is an interface so a Redis-backed implementation can replace the
 * in-memory one for multi-instance deployments without touching routes.
 */
export interface RateLimitStore {
  /** Increment the counter for `key` in the current window; returns count and window reset time. */
  hit(key: string, windowMs: number): { count: number; resetAt: number }
  acquire(key: string, max: number): boolean
  release(key: string): void
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly windows = new Map<string, { count: number; resetAt: number }>()
  private readonly inFlight = new Map<string, number>()

  hit(key: string, windowMs: number) {
    const now = Date.now()
    let entry = this.windows.get(key)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      this.windows.set(key, entry)
      if (this.windows.size > 10_000) this.evictExpired(now)
    }
    entry.count += 1
    return entry
  }

  acquire(key: string, max: number) {
    const current = this.inFlight.get(key) ?? 0
    if (current >= max) return false
    this.inFlight.set(key, current + 1)
    return true
  }

  release(key: string) {
    const current = this.inFlight.get(key) ?? 0
    if (current <= 1) this.inFlight.delete(key)
    else this.inFlight.set(key, current - 1)
  }

  private evictExpired(now: number) {
    for (const [key, entry] of this.windows) if (entry.resetAt <= now) this.windows.delete(key)
  }
}

export interface ExecutionRateLimitOptions {
  store: RateLimitStore
  windowMs: number
  maxRuns: number
  maxConcurrent: number
  /** Shown when the budget is spent. */
  limitMessage?: string
}

export function executionRateLimit({
  store,
  windowMs,
  maxRuns,
  maxConcurrent,
  limitMessage = 'Too many runs. Please wait a moment and try again.',
}: ExecutionRateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.clientKey
    const { count, resetAt } = store.hit(key, windowMs)
    const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
    res.setHeader('RateLimit-Limit', String(maxRuns))
    res.setHeader('RateLimit-Remaining', String(Math.max(0, maxRuns - count)))
    res.setHeader('RateLimit-Reset', String(retryAfter))

    if (count > maxRuns) {
      return next(new AppError(429, 'RATE_LIMITED', limitMessage, { retryAfterSeconds: retryAfter }))
    }
    if (!store.acquire(key, maxConcurrent)) {
      return next(new AppError(429, 'RUN_IN_PROGRESS', 'A run is already in progress.', { retryAfterSeconds: 1 }))
    }

    let released = false
    const release = () => {
      if (!released) {
        released = true
        store.release(key)
      }
    }
    res.on('finish', release)
    res.on('close', release)
    next()
  }
}
