import { createSession, validSession } from './_utils/neighbor-game-auth'

type Env = Cloudflare.Env & { NEIGHBOR_GAME_PASSWORD?: string }
type PagesContext = { request: Request; env: Env }

const COOKIE_NAME = 'neighbor_game_session'
const MAX_PHOTO_SIZE = 5 * 1024 * 1024
const MAX_REQUEST_SIZE = MAX_PHOTO_SIZE + 64 * 1024

function json(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...(headers as Record<string, string>) },
  })
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength) : ''
}

function getImageType(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' }
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).join(',') === '137,80,78,71,13,10,26,10') {
    return { contentType: 'image/png', extension: 'png' }
  }
  if (bytes.length >= 12
    && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') {
    return { contentType: 'image/webp', extension: 'webp' }
  }
  return null
}

export async function onRequest(context: PagesContext) {
  const { request, env } = context
  const url = new URL(request.url)
  const secret = env.NEIGHBOR_GAME_PASSWORD

  if (request.method === 'GET' && url.pathname === '/api/neighbor-game') {
    if (!secret) return json({ error: 'Neighbor game is not configured.' }, 503)
    if (!(await validSession(request, COOKIE_NAME, secret))) return json({ authenticated: false }, 401)

    if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)
    const result = await env.NEIGHBOR_DB.prepare(
      `SELECT id, display_name, organization, prompt, answer_options, correct_answer, fact,
              question_type, photo_object_key, photo_consent
       FROM neighbor_trivia
       WHERE status = 'approved'
         AND (question_type = 'fact' OR (photo_object_key IS NOT NULL AND photo_consent = 1))
       ORDER BY created_at DESC LIMIT 50`,
    ).all()

    const neighbors = (result.results || []).map((row) => {
      let answerOptions: string[] = []
      try { answerOptions = JSON.parse(String(row.answer_options)) } catch { answerOptions = [] }
      const questionType = row.question_type === 'identification' ? 'identification' : 'fact'
      return {
        id: String(row.id),
        questionType,
        displayName: questionType === 'fact' ? String(row.display_name) : '',
        organization: String(row.organization),
        prompt: String(row.prompt),
        answerOptions,
        correctAnswer: String(row.correct_answer),
        fact: String(row.fact),
        status: 'approved' as const,
        ...(questionType === 'identification' ? { photoUrl: `/api/neighbor-game-photo?id=${encodeURIComponent(String(row.id))}` } : {}),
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
    if (!secret || !(await validSession(request, COOKIE_NAME, secret))) return json({ error: 'Sign in to submit trivia.' }, 401)
    if (!env.NEIGHBOR_DB) return json({ error: 'Neighbor database is not configured.' }, 503)
    const contentLength = request.headers.get('content-length')
    if (contentLength && Number(contentLength) > MAX_REQUEST_SIZE) {
      return json({ error: 'Photos must be 5 MB or smaller.' }, 413)
    }

    let body: FormData
    try {
      body = await request.formData()
    } catch {
      return json({ error: 'Submit the trivia as a multipart form.' }, 400)
    }

    const questionType = body.get('questionType')
    if (questionType !== 'fact' && questionType !== 'identification') {
      return json({ error: 'Choose a supported question type.' }, 400)
    }

    const displayName = cleanText(body.get('displayName'), 60)
    const organization = cleanText(body.get('organization'), 60)
    const prompt = questionType === 'identification'
      ? 'Who is this neighbor?'
      : cleanText(body.get('prompt'), 180)
    const fact = cleanText(body.get('fact'), 240)
    const answerOptions = [...new Set(body.getAll('answerOptions')
      .map((option) => cleanText(option, 100))
      .filter(Boolean)
      .slice(0, 4))]
    const correctAnswer = questionType === 'identification'
      ? displayName
      : cleanText(body.get('correctAnswer'), 100)
    const consent = body.get('consent') === 'true'
    const photoConsent = body.get('photoConsent') === 'true'
    const photoEntry = body.get('photo')

    if (!displayName || !prompt || !fact || answerOptions.length < 2 || !answerOptions.includes(correctAnswer) || !consent) {
      return json({ error: 'Complete every field and confirm consent before submitting.' }, 400)
    }

    if (questionType === 'identification' && !photoConsent) {
      return json({ error: 'Confirm photo-use consent before submitting.' }, 400)
    }
    if (questionType === 'fact' && photoEntry instanceof File && photoEntry.size > 0) {
      return json({ error: 'Fact questions cannot include a photo.' }, 400)
    }

    let photoKey: string | null = null
    let photoContentType: string | null = null
    let photoBytes: Uint8Array | null = null

    if (questionType === 'identification') {
      if (!env.PHOTO_BUCKET) return json({ error: 'Photo storage is not configured.' }, 503)
      if (!(photoEntry instanceof File) || photoEntry.size === 0) {
        return json({ error: 'Upload a JPEG, PNG, or WebP photo.' }, 400)
      }
      if (photoEntry.size > MAX_PHOTO_SIZE) {
        return json({ error: 'Photos must be 5 MB or smaller.' }, 413)
      }

      photoBytes = new Uint8Array(await photoEntry.arrayBuffer())
      const imageType = getImageType(photoBytes)
      if (!imageType || (photoEntry.type && photoEntry.type !== imageType.contentType)) {
        return json({ error: 'The photo must contain valid JPEG, PNG, or WebP image data.' }, 400)
      }
      photoKey = `neighbor-photos/${crypto.randomUUID()}.${imageType.extension}`
      photoContentType = imageType.contentType
    } else if (photoEntry !== null && !(photoEntry instanceof File)) {
      return json({ error: 'The photo upload is invalid.' }, 400)
    }

    const id = crypto.randomUUID()
    if (photoKey && photoBytes && photoContentType) {
      try {
        await env.PHOTO_BUCKET.put(photoKey, photoBytes, {
          httpMetadata: { contentType: photoContentType, cacheControl: 'private, no-store' },
        })
      } catch (error) {
        console.error(JSON.stringify({
          message: 'Neighbor photo upload failed.',
          submissionId: id,
          error: error instanceof Error ? error.message : String(error),
        }))
        return json({ error: 'The photo could not be uploaded. Please try again.' }, 502)
      }
    }

    try {
      await env.NEIGHBOR_DB.prepare(
        `INSERT INTO neighbor_trivia
         (id, display_name, organization, prompt, answer_options, correct_answer, fact, status, consent,
          question_type, photo_object_key, photo_consent)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?, ?)`,
      ).bind(
        id,
        displayName,
        organization,
        prompt,
        JSON.stringify(answerOptions),
        correctAnswer,
        fact,
        questionType,
        photoKey,
        questionType === 'identification' && photoConsent ? 1 : 0,
      ).run()
    } catch (error) {
      if (photoKey) {
        try {
          await env.PHOTO_BUCKET.delete(photoKey)
        } catch (cleanupError) {
          console.error(JSON.stringify({
            message: 'Orphaned neighbor photo cleanup failed.',
            submissionId: id,
            error: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
          }))
        }
      }
      console.error(JSON.stringify({
        message: 'Neighbor submission database insert failed.',
        submissionId: id,
        error: error instanceof Error ? error.message : String(error),
      }))
      return json({ error: 'The submission could not be saved. Please try again.' }, 500)
    }

    return json({ submitted: true, message: 'Your submission is ready for moderator review.' }, 201)
  }

  return json({ error: 'Not found.' }, 404)
}
