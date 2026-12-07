type D1Result = { results?: Array<Record<string, unknown>> }
type D1Database = {
  prepare(query: string): {
    bind(...values: unknown[]): { all(): Promise<D1Result>; first(): Promise<Record<string, unknown> | null>; run(): Promise<unknown> }
  }
}
type Env = {
  NEIGHBOR_DB: D1Database
  NEIGHBOR_GAME_PASSWORD: string
}
type PagesContext = { request: Request; env: Env }

const COOKIE_NAME = 'neighbor_game_session'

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

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength) : ''
}

export async function onRequest(context: PagesContext) {
  const { request, env } = context
  const url = new URL(request.url)
  const secret = env.NEIGHBOR_GAME_PASSWORD

  if (request.method === 'GET' && url.pathname === '/api/neighbor-game') {
    if (!secret) return json({ error: 'Neighbor game is not configured.' }, 503)
    if (!(await validSession(request, secret))) return json({ authenticated: false }, 401)

    if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)
    const result = await env.NEIGHBOR_DB.prepare(
      `SELECT id, display_name, organization, prompt, answer_options, correct_answer, fact
       FROM neighbor_trivia WHERE status = 'approved' ORDER BY created_at DESC LIMIT 50`,
    ).all()

    const neighbors = (result.results || []).map((row) => {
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
        status: 'approved' as const,
      }
    })
    return json({ authenticated: true, neighbors })
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game/login') {
    if (!secret) return json({ error: 'Neighbor game is not configured.' }, 503)
    const body = await request.json() as { password?: unknown }
    const password = cleanText(body.password, 200)
    if (password !== secret) return json({ error: 'That password does not match.' }, 401)

    const session = await createSession(secret)
    const secure = url.protocol === 'https:' ? '; Secure' : ''
    return json(
      { authenticated: true },
      200,
      { 'set-cookie': `${COOKIE_NAME}=${encodeURIComponent(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secure}` },
    )
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game/logout') {
    return json({ authenticated: false }, 200, {
      'set-cookie': `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    })
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game/submit') {
    if (!secret || !(await validSession(request, secret))) return json({ error: 'Sign in to submit trivia.' }, 401)
    if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)

    const body = await request.json() as {
      displayName?: unknown
      organization?: unknown
      prompt?: unknown
      answerOptions?: unknown
      correctAnswer?: unknown
      fact?: unknown
      consent?: unknown
    }
    const displayName = cleanText(body.displayName, 60)
    const organization = cleanText(body.organization, 60)
    const prompt = cleanText(body.prompt, 180)
    const fact = cleanText(body.fact, 240)
    const answerOptions = Array.isArray(body.answerOptions)
      ? body.answerOptions.map((option) => cleanText(option, 100)).filter(Boolean).slice(0, 4)
      : []
    const correctAnswer = cleanText(body.correctAnswer, 100)

    if (!displayName || !prompt || !fact || answerOptions.length < 2 || !answerOptions.includes(correctAnswer) || body.consent !== true) {
      return json({ error: 'Complete every field and confirm consent before submitting.' }, 400)
    }

    await env.NEIGHBOR_DB.prepare(
      `INSERT INTO neighbor_trivia
       (id, display_name, organization, prompt, answer_options, correct_answer, fact, status, consent)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 1)`,
    ).bind(crypto.randomUUID(), displayName, organization, prompt, JSON.stringify(answerOptions), correctAnswer, fact).run()

    return json({ submitted: true, message: 'Your trivia is ready for moderator review.' }, 201)
  }

  return json({ error: 'Not found.' }, 404)
}
