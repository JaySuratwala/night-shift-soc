/**
 * Shared by the game (to check answers) and tools/build-answers.mjs (to hash
 * the answer key). Answers are never stored in plaintext in the game bundle:
 * only sha256("nss:<key>:<normalized answer>").
 *
 * Modes:
 *   text    case-insensitive, trimmed, collapsed whitespace, surrounding quotes removed
 *   number  digits only ("1,907 events" -> "1907")
 *   path    like text, and forward slashes become backslashes
 *   time    HH:MM:SS taken from anything containing a time
 *   ip      first IPv4 found, defanged forms accepted (203.0.113[.]77)
 *   url     defang removed (hxxp, [.]), lowercased, trailing slash removed
 *   exact   trimmed only (case-sensitive, e.g. passwords)
 */
export function normalize(value, mode = 'text') {
  let v = String(value ?? '').trim()
  const refang = (s) => s.replace(/\[\.\]|\(\.\)|\{\.\}/g, '.').replace(/^hxxp/i, 'http')
  switch (mode) {
    case 'number':
      return v.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
    case 'time': {
      const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(v)
      if (!m) return v.toLowerCase()
      return `${m[1].padStart(2, '0')}:${m[2]}:${m[3] ?? '00'}`
    }
    case 'ip': {
      v = refang(v)
      const m = /(\d{1,3}(?:\.\d{1,3}){3})/.exec(v)
      return m ? m[1] : v.toLowerCase()
    }
    case 'url':
      return refang(v).toLowerCase().replace(/^["']|["']$/g, '').replace(/\/+$/, '')
    case 'path':
      return v.replace(/^["']|["']$/g, '').replace(/\//g, '\\').replace(/\s+/g, ' ').toLowerCase()
    case 'exact':
      return v.replace(/^["']|["']$/g, '')
    default:
      return refang(v)
        .replace(/^["']|["']$/g, '')
        .replace(/\s+/g, ' ')
        .toLowerCase()
        .replace(/^halcyon\\/, '') // HALCYON\user -> user
        .replace(/\.halcyon\.local$/, '') // fs01.halcyon.local -> fs01
  }
}

export async function sha256Hex(s) {
  if (globalThis.crypto?.subtle) {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  const { createHash } = await import('node:crypto')
  return createHash('sha256').update(s).digest('hex')
}

export async function answerHash(key, value, mode) {
  return sha256Hex(`nss:${key}:${normalize(value, mode)}`)
}
