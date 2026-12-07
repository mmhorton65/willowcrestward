import { validSession } from './_utils/neighbor-game-auth'

type Env = Cloudflare.Env & {
  MODERATOR_PASSWORD?: string
  NEIGHBOR_GAME_PASSWORD?: string
}
type PagesContext = { request: Request; env: Env }

const ADMIN_COOKIE = 'neighbor_admin_session'
const GAME_COOKIE = 'neighbor_game_session'
const ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function onRequest({ request, env }: PagesContext) {
  if (request.method !== 'GET') {
    return new Response('Method not allowed.', { status: 405, headers: { Allow: 'GET' } })
  }

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return new Response('Not found.', { status: 404 })
  if (!env.NEIGHBOR_DB) return new Response('Neighbor database is not configured.', { status: 503 })

  const submission = await env.NEIGHBOR_DB.prepare(
    `SELECT status, photo_object_key
     FROM neighbor_trivia
     WHERE id = ? AND question_type = 'identification'
       AND photo_consent = 1 AND photo_object_key IS NOT NULL`,
  ).bind(id).first<Record<string, unknown>>()
  if (!submission || (submission.status !== 'approved' && submission.status !== 'pending')) {
    return new Response('Not found.', { status: 404 })
  }

  if (submission.status === 'approved') {
    if (!env.NEIGHBOR_GAME_PASSWORD) return new Response('Neighbor game is not configured.', { status: 503 })
    if (!(await validSession(request, GAME_COOKIE, env.NEIGHBOR_GAME_PASSWORD))) {
      return new Response('Sign in to view this photo.', { status: 401 })
    }
  } else {
    if (!env.MODERATOR_PASSWORD) return new Response('Moderator access is not configured.', { status: 503 })
    if (!(await validSession(request, ADMIN_COOKIE, env.MODERATOR_PASSWORD))) {
      return new Response('Sign in as a moderator to view this photo.', { status: 401 })
    }
  }

  if (!env.PHOTO_BUCKET) return new Response('Photo storage is not configured.', { status: 503 })
  const object = await env.PHOTO_BUCKET.get(String(submission.photo_object_key))
  if (!object) return new Response('Not found.', { status: 404 })

  const storedContentType = object.httpMetadata?.contentType
  const headers = new Headers({
    'cache-control': 'private, no-store',
    'content-disposition': 'inline',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
  })
  headers.set('content-type', storedContentType && ALLOWED_CONTENT_TYPES.has(storedContentType)
    ? storedContentType
    : 'application/octet-stream')

  return new Response(object.body, { headers })
}
