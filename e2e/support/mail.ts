import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// The local app's email is Pickup mode (G5-C2): every allowed email becomes a file in the run folder's mail/ folder, and
// anything the recipient guard refuses leaves a `blocked-…` marker. This reads the newest copy for one address, for the
// browser flows that need an emailed link. It never opens a `blocked-` copy (those can hold a real address) and never
// logs what it reads: the caller gets the parts it asks for and keeps them in memory.

const mailDir = () => process.env.BSS_MAIL_DIR ?? join(homedir(), 'projects/run/be-sport-smart/mail')

export interface PickedUpEmail {
  subject: string
  /** The text/plain part (or the whole body when the email has no parts). */
  text: string
}

function parse(raw: string): { headers: Record<string, string>; text: string } {
  const split = raw.indexOf('\n\n')
  const head = raw.slice(0, split).replace(/\r/g, '').replace(/\n[ \t]+/g, ' ')
  const headers: Record<string, string> = {}
  for (const line of head.split('\n')) {
    const colon = line.indexOf(':')
    if (colon > 0) headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim()
  }
  const body = raw.slice(split + 2).replace(/\r/g, '')
  const boundary = /boundary="?([^";\n]+)"?/i.exec(headers['content-type'] ?? '')?.[1]
  if (!boundary) return { headers, text: body }
  const part = body.split(`--${boundary}`).find((p) => /content-type:\s*text\/plain/i.test(p))
  return { headers, text: part ? part.slice(part.indexOf('\n\n') + 2) : body }
}

/**
 * The newest email of one template sent to one address since a time (ms), waiting up to `timeoutMs` for it to land.
 * `blocked-` copies are skipped, so an address the guard refuses simply never arrives.
 */
export async function readLatestEmail(options: { template: string; to: string; since: number; timeoutMs?: number }): Promise<PickedUpEmail> {
  const { template, to, since, timeoutMs = 20_000 } = options
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const dir = mailDir()
    const names = existsSync(dir)
      ? readdirSync(dir).filter((n) => !n.startsWith('blocked-') && n.endsWith(`-${template}.eml`)).sort().reverse()
      : []
    for (const name of names) {
      const path = join(dir, name)
      if (statSync(path).mtimeMs < since - 2000) break // older than the request: the rest are older still
      const { headers, text } = parse(readFileSync(path, 'utf8'))
      if ((headers.to ?? '').toLowerCase().includes(to.toLowerCase())) return { subject: headers.subject ?? '', text }
    }
    if (Date.now() > deadline) throw new Error(`No ${template} email for the throwaway address arrived in ${timeoutMs} ms`)
    await new Promise((r) => setTimeout(r, 500))
  }
}

/** The reset link of a password-reset email, as the part after the origin: `/forgot-password#uid=…&token=…`. */
export function resetPathFrom(email: PickedUpEmail): string {
  const match = /https?:\/\/[^\s"'<>]+?(\/forgot-password#uid=[^\s"'<>]+)/.exec(email.text)
  if (!match) throw new Error('The email has no reset link')
  return match[1]
}
