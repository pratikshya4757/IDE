import type { NextFunction, Request, Response } from 'express'

import { AppError } from '../lib/errors.js'

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Both checks matter: the address rejects other machines on the network, and the
 * Host header rejects a web page that points its own domain at this computer.
 */
export function isLocalRequest(remoteAddress: string | undefined, host: string | undefined): boolean {
  if (!remoteAddress || !LOOPBACK_ADDRESSES.has(remoteAddress) || !host) return false
  try {
    return LOCAL_HOSTNAMES.has(new URL(`http://${host}`).hostname)
  } catch {
    return false
  }
}

/**
 * The API has no sign-in, yet it runs code and returns candidate data, so it
 * answers only the computer it runs on. Do not remove this without putting
 * authentication in its place.
 */
export function localOnly() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (isLocalRequest(req.socket.remoteAddress, req.get('host'))) return next()
    next(new AppError(403, 'FORBIDDEN', 'This server only accepts requests from the computer it runs on.'))
  }
}
