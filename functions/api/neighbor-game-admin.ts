import { createSession, validSession } from './_utils/neighbor-game-auth'

type Env = Cloudflare.Env & { MODERATOR_PASSWORD?: string }
type PagesContext = { request: Request; env: Env }

const COOKIE_NAME = 'neighbor_admin_session'

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...(headers as Record<string, string>) },
  })
}

export async function onRequest(context: PagesContext) {
  const { request, env } = context
  const url = new URL(request.url)
  const secret = env.MODERATOR_PASSWORD

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game-admin/login') {
    if (!secret) return json({ error: 'Moderator access is not configured.' }, 503)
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

  if (!secret) return json({ error: 'Moderator access is not configured.' }, 503)
  if (!(await validSession(request, COOKIE_NAME, secret))) return json({ authenticated: false }, 401)
  if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)

  if (request.method === 'GET' && url.pathname === '/api/neighbor-game-admin') {
    const result = await env.NEIGHBOR_DB.prepare(
      `SELECT id, display_name, organization, prompt, answer_options, correct_answer, fact,
              status, created_at, question_type, photo_object_key, photo_consent
       FROM neighbor_trivia WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100`,
    ).all()
    const submissions = (result.results || []).map((row) => {
      let answerOptions: string[] = []
      try { answerOptions = JSON.parse(String(row.answer_options)) } catch { answerOptions = [] }
      const questionType = row.question_type === 'identification' ? 'identification' : 'fact'
      return {
        id: String(row.id),
        questionType,
        displayName: String(row.display_name),
        organization: String(row.organization),
        prompt: String(row.prompt),
        answerOptions,
        correctAnswer: String(row.correct_answer),
        fact: String(row.fact),
        status: 'pending',
        createdAt: String(row.created_at),
        photoConsent: row.photo_consent === 1,
        ...(questionType === 'identification' && row.photo_object_key
          ? { photoUrl: `/api/neighbor-game-photo?id=${encodeURIComponent(String(row.id))}` }
          : {}),
      }
    })
    return json({ authenticated: true, submissions })
  }

  if (request.method === 'POST' && url.pathname === '/api/neighbor-game-admin/review') {
    const body = await request.json() as { id?: unknown; status?: unknown }
    if (typeof body.id !== 'string' || (body.status !== 'approved' && body.status !== 'rejected')) {
      return json({ error: 'Choose an entry and review status.' }, 400)
    }

    const submission = await env.NEIGHBOR_DB.prepare(
      `SELECT question_type, photo_object_key, photo_consent
       FROM neighbor_trivia WHERE id = ? AND status = 'pending'`,
    ).bind(body.id).first<Record<string, unknown>>()
    if (!submission) return json({ error: 'This submission is no longer waiting for review.' }, 404)

    const questionType = submission.question_type === 'identification' ? 'identification' : 'fact'
    const photoKey = typeof submission.photo_object_key === 'string' ? submission.photo_object_key : null
    if (body.status === 'approved' && questionType === 'identification'
      && (!photoKey || submission.photo_consent !== 1)) {
      return json({ error: 'This identification submission is missing its photo or photo-use consent.' }, 409)
    }
    if (body.status === 'rejected' && photoKey && !env.PHOTO_BUCKET) {
      return json({ error: 'Photo storage is not configured.' }, 503)
    }

    const update = await env.NEIGHBOR_DB.prepare(
      `UPDATE neighbor_trivia SET status = ?, reviewed_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?`,
    ).bind(body.status, body.id).run()
    if (update.meta.changes === 0) return json({ error: 'This submission has already been reviewed.' }, 409)

    if (body.status === 'rejected' && photoKey) {
      try {
        await env.PHOTO_BUCKET.delete(photoKey)
      } catch (error) {
        console.error(JSON.stringify({
          message: 'Rejected neighbor photo deletion failed.',
          submissionId: body.id,
          error: error instanceof Error ? error.message : String(error),
        }))
        return json({ error: 'The submission was rejected, but its photo could not be deleted. Contact an administrator.' }, 500)
      }
    }

    return json({ reviewed: true })
  }

  return json({ error: 'Not found.' }, 404)
}
