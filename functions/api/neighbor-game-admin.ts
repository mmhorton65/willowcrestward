type D1Database = {
  prepare(query: string): {
    bind(...values: unknown[]): { all(): Promise<{ results?: Array<Record<string, unknown>> }>; run(): Promise<unknown> }
  }
}
type Env = { NEIGHBOR_DB: D1Database; MODERATOR_PASSWORD: string }
type PagesContext = { request: Request; env: Env }

const COOKIE_NAME = 'neighbor_admin_session'

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...(headers as Record<string, string>) },
  })
}

function getCookie(request: Request, name: string) {
  const cookies = request.headers.get('cookie') || ''
  const match = cookies.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}

async function sign(value: string, secret: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function createSession(secret: string) {
  const value = `${Date.now()}.${crypto.randomUUID()}`
  return `${value}.${await sign(value, secret)}`
}

async function validSession(request: Request, secret: string) {
  const cookie = getCookie(request, COOKIE_NAME)
  if (!cookie) return false
  const finalDot = cookie.lastIndexOf('.')
  if (finalDot < 0) return false
  const value = cookie.slice(0, finalDot)
  const signature = cookie.slice(finalDot + 1)
  const timestamp = Number(value.split('.')[0])
  if (!Number.isFinite(timestamp) || Date.now() - timestamp > 12 * 60 * 60 * 1000) return false
  return signature === await sign(value, secret)
}

export async function onRequest(context: PagesContext) {
  const { request, env } = context
  const url = new URL(request.url)
  const secret = env.MODERATOR_PASSWORD

  if (!secret) return json({ error: 'Moderator access is not configured.' }, 503)
  if (request.method === 'POST' && url.pathname === '/api/neighbor-game-admin/login') {
    const body = await request.json() as { password?: unknown }
    if (typeof body.password !== 'string' || body.password !== secret) return json({ error: 'That password does not match.' }, 401)
    const session = await createSession(secret)
    const secure = url.protocol === 'https:' ? '; Secure' : ''
    return json({ authenticated: true }, 200, {
      'set-cookie': `${COOKIE_NAME}=${encodeURIComponent(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}`,
    })
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game-admin/logout') {
    return json({ authenticated: false }, 200, {
      'set-cookie': `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    })
  }

  if (!(await validSession(request, secret))) return json({ authenticated: false }, 401)
  if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)

  if (request.method === 'GET' && url.pathname === '/api/neighbor-game-admin') {
    const result = await env.NEIGHBOR_DB.prepare(
      `SELECT id, display_name, organization, prompt, answer_options, correct_answer, fact, status, created_at
       FROM neighbor_trivia WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100`,
    ).all()
    const submissions = (result.results || []).map((row) => {
      let answerOptions: string[] = []
      try { answerOptions = JSON.parse(String(row.answer_options)) } catch { answerOptions = [] }
      return {
        id: String(row.id),
        displayName: String(row.display_name),
        organization: String(row.organization),
        prompt: String(row.prompt),
        answerOptions,
        correctAnswer: String(row.correct_answer),
        fact: String(row.fact),
        status: 'pending',
        createdAt: String(row.created_at),
      }
    })
    return json({ authenticated: true, submissions })
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game-admin/review') {
    const body = await request.json() as { id?: unknown; status?: unknown }
    if (typeof body.id !== 'string' || !['approved', 'rejected'].includes(String(body.status))) {
      return json({ error: 'Choose an entry and review status.' }, 400)
    }
    await env.NEIGHBOR_DB.prepare(
      `UPDATE neighbor_trivia SET status = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`,
    ).bind(body.status, body.id).run()
    return json({ reviewed: true })
  }

  return json({ error: 'Not found.' }, 404)
}
