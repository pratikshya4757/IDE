/**
 * Sets the company dashboard's username and password in server/.env, keeping
 * only a hash of the password. Run `npm run company:password`, then restart.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

import { hashPassword } from '../src/services/company/password.js'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))

async function readCredentials(): Promise<[string, string]> {
  if (process.stdin.isTTY) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout })
    const username = await prompt.question('Company username: ')
    const password = await prompt.question('Company password (shown as you type): ')
    prompt.close()
    return [username, password]
  }
  const [username = '', password = ''] = readFileSync(0, 'utf8').split(/\r?\n/)
  return [username, password]
}

const [username, password] = await readCredentials()
if (!/^[^\s#"']+$/.test(username.trim()) || password.length < 6) {
  console.error('Use a username without spaces or quotes, and a password of at least 6 characters.')
  process.exit(1)
}

const kept = (existsSync(envFile) ? readFileSync(envFile, 'utf8') : '')
  .split(/\r?\n/)
  .filter((line) => !/^COMPANY_(USERNAME|PASSWORD_HASH)=/.test(line))
while (kept.at(-1) === '') kept.pop()
kept.push(`COMPANY_USERNAME=${username.trim()}`, `COMPANY_PASSWORD_HASH=${hashPassword(password)}`, '')
writeFileSync(envFile, kept.join('\n'), 'utf8')
console.log('Company sign-in saved to server/.env. Restart the server to use it.')
