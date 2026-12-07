const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000

async function importKey(secret: string, usage: KeyUsage[]) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage)
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createSession(secret: string) {
  const value = `${Date.now()}.${crypto.randomUUID()}`
  const key = await importKey(secret, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return `${value}.${toHex(new Uint8Array(signature))}`
}

export async function validSession(request: Request, cookieName: string, secret: string) {
  const cookie = (request.headers.get('cookie') || '')
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1)

  if (!cookie) return false

  const finalDot = cookie.lastIndexOf('.')
  if (finalDot < 0) return false

  const value = cookie.slice(0, finalDot)
  const signatureHex = cookie.slice(finalDot + 1)
  if (!/^[\da-f]{64}$/i.test(signatureHex)) return false

  const timestamp = Number(value.slice(0, value.indexOf('.')))
  const age = Date.now() - timestamp
  if (!Number.isSafeInteger(timestamp) || age < 0 || age > SESSION_LIFETIME_MS) return false

  const signature = new Uint8Array(32)
  for (let index = 0; index < signature.length; index += 1) {
    signature[index] = Number.parseInt(signatureHex.slice(index * 2, index * 2 + 2), 16)
  }

  const key = await importKey(secret, ['verify'])
  return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(value))
}
