import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk'

function voiceRoomName(lessonId: string) {
  return `lesson-${lessonId}`
}

export async function voiceCredentials(lessonId: string, userId: string) {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env
  if (!url || !key || !secret) return null

  const token = new AccessToken(key, secret, { identity: userId, ttl: '1m' })
  token.addGrant({
    room: voiceRoomName(lessonId),
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: false,
    canSubscribe: true,
  })
  return { url, token: await token.toJwt() }
}

export async function revokeVoiceAccess(lessonId: string, userId?: string) {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env
  if (!url || !key || !secret) return

  const service = new RoomServiceClient(url.replace(/^ws/, 'http'), key, secret)
  try {
    if (userId) await service.removeParticipant(voiceRoomName(lessonId), userId)
    else await service.deleteRoom(voiceRoomName(lessonId))
  } catch (error) {
    // Rooms with no connected participants may already be gone.
    if (!(error && typeof error === 'object' && 'status' in error && error.status === 404)) throw error
  }
}
