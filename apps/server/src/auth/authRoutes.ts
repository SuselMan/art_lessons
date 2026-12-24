import type { FastifyInstance } from 'fastify'

import sharp from 'sharp'

import { apiRoute } from '../http/apiRoute.js'
import { asString } from '../http/input.js'
import { prisma } from '../db/prisma.js'
import { isBanned, isEmailBanned } from './bans.js'
import { IDENTITY_COOKIE, identityCookieOptions, signIdentityToken, verifyIdentityToken } from './identity.js'
import { isEmailConfigured, sendEmail } from './email.js'
import { buildLoginCodeEmail, isEmailLocale } from './loginCodeEmail.js'
import {
  CODE_TTL_MS,
  isValidEmail,
  issueCode,
  normalizeEmail,
  redeemCode,
} from './loginCodes.js'
import {
  createCodeRequestLimiter,
  createFailedLoginLimiter,
  CODE_REQUEST_IP_LIMIT,
  CODE_VERIFY_IP_LIMIT,
  LOGOUT_IP_LIMIT,
} from './rateLimit.js'

/** Sign-in (#316), plus `/api/me` so the client can tell "am I logged in"
 *  apart from "am I just an anonymous guest with a cookie" (both have a valid
 *  identity cookie; only one has an email).
 *
 *  There is no password anywhere in here, and no separate registration: a
 *  code is mailed to an address, and entering it either signs into the account
 *  that address already has or creates one. Recovery isn't a second flow that
 *  needs building — it *is* this flow, which is the reason the password went
 *  away (see #314 §2 for the decision).
 *
 *  Signing in doesn't mint a *new* identity when it can avoid it: it fills in
 *  `email` on whichever `User` row `request.userId` already resolves to (see
 *  identityHook), so a room you created anonymously in this browser is still
 *  yours the moment you sign in. */

/** Short-lived cookie tying a code to the browser that asked for it. Same
 *  attributes as the identity cookie (see identityCookieOptions) except the
 *  lifetime, which is the code's. */
const LOGIN_NONCE_COOKIE = 'al_login_nonce'

function loginNonceCookieOptions() {
  return { ...identityCookieOptions(), maxAge: Math.floor(CODE_TTL_MS / 1000) }
}

export function registerAuthRoutes(app: FastifyInstance): void {
  const failedCodes = createFailedLoginLimiter(app)
  const codeRequests = createCodeRequestLimiter(app)

  // The public home page can recognize a signed-in browser without creating
  // a guest account or setting any cookies.
  apiRoute(app, 'GET /api/auth/session', { config: { skipIdentity: true } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const token = request.cookies[IDENTITY_COOKIE]
    const userId = token && verifyIdentityToken(token)
    if (!userId || isBanned(userId)) return { signedIn: false }

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
    return { signedIn: user != null && user.email !== null }
  })

  // Decode and re-encode even images already cropped by our own client.
  // Never serve arbitrary uploads, external URLs or embedded metadata.
  apiRoute(app, 'PATCH /api/me', {
    bodyLimit: 512 * 1024, config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const { name, bio, avatar } = request.body ?? {}
    if (typeof name !== 'string' || name.length > 64 || /[\r\n]/.test(name) || name.includes('\0')
      || typeof bio !== 'string' || bio.length > 500 || bio.includes('\0')) {
      return reply.code(400).send({ error: 'invalid_profile' })
    }
    const where = { id: request.userId }
    const account = await prisma.user.findUnique({ where, select: { email: true, name: true } })
    if (!account?.email) return reply.code(403).send({ error: 'login_required' })

    let photo: string | null | undefined
    if (avatar === null) photo = null
    else if (avatar !== undefined) {
      const match = typeof avatar === 'string' && /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(avatar)
      if (!match) return reply.code(400).send({ error: 'invalid_avatar' })
      try {
        const image = sharp(Buffer.from(match[1], 'base64'), { limitInputPixels: 1024 * 1024 })
        const { format } = await image.metadata()
        if (!['jpeg', 'png', 'webp'].includes(format)) return reply.code(400).send({ error: 'invalid_avatar' })
        const bytes = await image.rotate().resize(192, 192).webp({ quality: 85 }).toBuffer()
        photo = 'data:image/webp;base64,' + bytes.toString('base64')
      } catch {
        return reply.code(400).send({ error: 'invalid_avatar' })
      }
    }
    // Carry a changed default into existing rooms, preserving room-specific aliases.
    const previous = account.name || account.email.split('@')[0]
    const next = name.trim() || account.email.split('@')[0]
    const user = await prisma.user.update({
      where,
      data: {
        name: name.trim() || null, bio: bio.trim() || null, avatar: photo,
        ...(previous !== next && {
          participatedRooms: { updateMany: { where: { name: previous }, data: { name: next } } },
        }),
      },
      select: { id: true, email: true, name: true, bio: true, avatar: true },
    })
    return { userId: user.id, email: user.email, name: user.name, bio: user.bio, avatar: user.avatar }
  })

  apiRoute(app, 'GET /api/users/:id/profile', async (request, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const viewer = request.userId
    const id = request.params.id
    const user = await prisma.user.findUnique({
      where: {
        id,
        ...(id !== viewer && {
          OR: [
            { participatedRooms: { some: { room: { OR: [
              { ownerId: viewer }, { participants: { some: { userId: viewer } } },
            ] } } } },
            { ownedRooms: { some: { participants: { some: { userId: viewer } } } } },
          ],
        }),
      },
      select: { avatar: true, bio: true },
    })
    return { avatar: user?.avatar ?? null, bio: user?.bio ?? null }
  })

  // Unthrottled on purpose: a plain read, and every page load makes exactly
  // one of them (main.tsx) — a limit here would fire on people, not attackers.
  apiRoute(app, 'GET /api/me', async (request) => {
    const user = await prisma.user.findUnique({
      where: { id: request.userId },
      select: { id: true, email: true, name: true, bio: true, avatar: true },
    })
    return { userId: request.userId, email: user?.email ?? null, name: user?.name ?? null, bio: user?.bio ?? null, avatar: user?.avatar ?? null }
  })

  apiRoute(app, 'POST /api/auth/code/request', {
    config: { rateLimit: CODE_REQUEST_IP_LIMIT },
  }, async (request, reply) => {
    const email = asString(request.body?.email)
    const locale = asString(request.body?.locale)
    if (!email || !isValidEmail(email)) return reply.code(400).send({ error: 'invalid_email' })

    // Checked before anything is written or mailed, and keyed by address:
    // this endpoint puts mail in a mailbox nobody had to prove they own.
    if (await codeRequests.isExhausted(request)) {
      return reply.code(429).send({ error: 'rate_limited' })
    }

    // (#587) A banned address gets no mail at all. Saying so plainly, rather
    // than pretending a code went out, is deliberate: the ban is not a secret
    // from the person it is about, and a silent inbox would only earn us a
    // support request asking where the code went.
    if (await isEmailBanned(normalizeEmail(email))) {
      return reply.code(403).send({ error: 'banned' })
    }

    const issued = await issueCode(email)
    if ('retryAfterMs' in issued) {
      return reply
        .code(429)
        .send({ error: 'code_cooldown', retryAfterSeconds: Math.ceil(issued.retryAfterMs / 1000) })
    }
    await codeRequests.countFailure(request)

    try {
      await sendEmail({
        to: normalizeEmail(email),
        ...buildLoginCodeEmail({
          code: issued.code,
          confirmation: issued.confirmation,
          ttlMinutes: Math.round(CODE_TTL_MS / 60_000),
          locale: isEmailLocale(locale) ? locale : 'en',
        }),
      })
    } catch (err) {
      // Said out loud rather than swallowed: the person is looking at an empty
      // inbox either way, and "we couldn't send it" is the difference between
      // retrying and concluding they typed the address wrong.
      request.log.error({ err }, 'failed to send login code')
      return reply.code(502).send({ error: 'email_failed' })
    }

    reply.setCookie(LOGIN_NONCE_COOKIE, issued.nonce, loginNonceCookieOptions())
    // No hint about whether this address has an account: not to hide it (a
    // code is mailed either way, so there is nothing to hide), but because the
    // client has no use for the distinction — the next screen is the same one.
    return {
      confirmation: issued.confirmation,
      expiresAt: issued.expiresAt.toISOString(),
      ...(devCodeFor(issued.code) ?? {}),
    }
  })

  apiRoute(app, 'POST /api/auth/code/verify', {
    config: { rateLimit: CODE_VERIFY_IP_LIMIT },
  }, async (request, reply) => {
    const email = asString(request.body?.email)
    const code = asString(request.body?.code)
    if (!email || !code) return reply.code(400).send({ error: 'invalid_code' })

    // Read before the bcrypt comparison, so an exhausted address also stops
    // costing CPU; spent only on a genuine failure, so a correct code is never
    // refused for attempts that weren't the owner's (#237).
    if (await failedCodes.isExhausted(request)) {
      return reply.code(429).send({ error: 'rate_limited' })
    }

    const result = await redeemCode(email, code, request.cookies[LOGIN_NONCE_COOKIE])
    if (!result.ok) {
      await failedCodes.countFailure(request)
      const status = result.reason === 'attempts_exhausted' ? 429 : 401
      return reply.code(status).send({ error: result.reason })
    }

    // (#587) A code mailed a minute before the ban landed is still valid as a
    // code; it must not be valid as a way back in.
    if (await isEmailBanned(normalizeEmail(email))) {
      return reply.code(403).send({ error: 'banned' })
    }

    const user = await claimIdentity(request.userId, normalizeEmail(email))

    // The nonce is spent with the code — leaving it would let a second tab
    // that never asked for anything look like the browser that did.
    reply.clearCookie(LOGIN_NONCE_COOKIE, loginNonceCookieOptions())
    reply.setCookie(IDENTITY_COOKIE, signIdentityToken(user.id), identityCookieOptions())
    return { userId: user.id, email: user.email, name: user.name }
  })

  apiRoute(app, 'POST /api/auth/logout', {
    config: { rateLimit: LOGOUT_IP_LIMIT },
  }, async (request, reply) => {
    // Logging out drops back to a *fresh* anonymous guest identity rather
    // than clearing the cookie outright — every future request still needs
    // some User row to attribute new rooms/operations to (see identityHook).
    const guest = await prisma.user.create({ data: {} })
    reply.setCookie(IDENTITY_COOKIE, signIdentityToken(guest.id), identityCookieOptions())
    return { userId: guest.id, email: null, name: null }
  })
}

/** Hands the code back to the client, but only where there is no mailbox for
 *  it to be in (#353): local development with no provider configured, where
 *  `sendEmail` prints to the server log instead of sending. Reading a terminal
 *  to sign in is the kind of friction that makes people add a back door
 *  instead — the point of this is to be the safe version of that.
 *
 *  Two independent conditions, because either one alone is a bad guard. A
 *  `NODE_ENV` check alone would leak the code on any staging box that forgot
 *  to set it; a "no API key" check alone would do the same on a production
 *  deploy whose key went missing — which is a real state (`index.ts` logs it
 *  at boot). Both must hold, and both are asserted in authRoutes.test.ts,
 *  because the failure mode here is silent and total: anyone who can ask for
 *  a code for an address would be handed the code for it. */
function devCodeFor(code: string): { devCode: string } | undefined {
  if (process.env.NODE_ENV === 'production') return undefined
  if (isEmailConfigured()) return undefined
  return { devCode: code }
}

interface ClaimedUser {
  id: string
  email: string | null
  name: string | null
}

/** Decides which `User` row a proven address belongs to. Three cases, and the
 *  difference between them is who keeps which rooms:
 *
 *  1. **The address already has an account** — sign in as it. The guest row
 *     this browser was using is abandoned where it sits, rooms and all: they
 *     stay owned by that now-orphaned id, unreachable from any account. Same
 *     tradeoff as the identity cookie generally — it's device/browser-scoped,
 *     not something a sign-in retroactively merges (see the #41 discussion).
 *  2. **New address, and this browser is an anonymous guest** — fill the
 *     address in on that same row. This is the case worth having: rooms drawn
 *     before signing up stay with the person who drew them.
 *  3. **New address, but this browser is already signed in as someone else** —
 *     a fresh row. Upgrading in place here would rename an existing account
 *     and hand its rooms to whoever proved the *new* address. */
async function claimIdentity(currentUserId: string, email: string): Promise<ClaimedUser> {
  const select = { id: true, email: true, name: true } as const

  const existing = await prisma.user.findUnique({ where: { email }, select })
  if (existing) return existing

  const current = await prisma.user.findUnique({ where: { id: currentUserId }, select })
  if (current && current.email === null) {
    return prisma.user.update({ where: { id: currentUserId }, data: { email, registeredAt: new Date() }, select })
  }

  return prisma.user.create({ data: { email, registeredAt: new Date() }, select })
}
