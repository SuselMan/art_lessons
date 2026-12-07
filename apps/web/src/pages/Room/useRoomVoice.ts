import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Room, RemoteTrack } from 'livekit-client'
import type { Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from '@grafetto/shared'

type VoiceSocket = Socket<ServerToClientEvents, ClientToServerEvents>
type DeviceKind = 'audioinput' | 'audiooutput'
const defaults = { audioinput: 'default', audiooutput: 'default' }
const storageKey = 'grafetto.voiceDevices'
const nobody = new Set<string>()

function readDevices(): typeof defaults {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(storageKey) ?? '{}') }
  } catch {
    return defaults
  }
}

export function useRoomVoice(socketRef: RefObject<VoiceSocket | null>, lessonId: string | null, enabled: boolean) {
  const sessionRef = useRef<{ room?: Room } | null>(null)
  const [devices, setDevices] = useState(readDevices)
  const [status, setStatus] = useState<'idle' | 'joining' | 'joined'>('idle')
  const [mic, setMic] = useState(false)
  const micBusy = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [playbackBlocked, setPlaybackBlocked] = useState(false)
  const [members, setMembers] = useState<ReadonlySet<string>>(nobody)
  const [speakers, setSpeakers] = useState<ReadonlySet<string>>(nobody)

  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !enabled || !lessonId) return
    const update: ServerToClientEvents['voice_presence'] = data => {
      if (data.lessonId !== lessonId) return
      setMembers(new Set(data.participants.map(participant => participant.userId)))
      setSpeakers(new Set(data.participants.filter(participant => participant.speaking).map(participant => participant.userId)))
    }
    socket.on('voice_presence', update)
    socket.emit('voice_presence', null)

    return () => {
      socket.off('voice_presence', update)
      if (socket.connected) socket.emit('voice_presence', { joined: false, speaking: false })
      const session = sessionRef.current
      sessionRef.current = null
      void session?.room?.disconnect().catch(() => undefined)
      setStatus('idle')
      setMic(false)
      setPlaybackBlocked(false)
      setMembers(nobody)
      setSpeakers(nobody)
      setError(false)
    }
  }, [enabled, lessonId, socketRef])

  async function join() {
    const socket = socketRef.current
    if (!socket?.connected || !enabled || !lessonId || sessionRef.current) return

    const session: { room?: Room } = {}
    sessionRef.current = session
    setStatus('joining')
    setError(false)

    try {
      const [credentials, lk] = await Promise.all([
        socket.timeout(8000).emitWithAck('join_voice'),
        import('livekit-client'),
      ])
      if (sessionRef.current !== session) return
      if (!credentials.ok) throw new Error('Voice unavailable')

      const room = new lk.Room({
        audioCaptureDefaults: { deviceId: { ideal: devices.audioinput } },
        ...(supportsAudioOutput() && { audioOutput: { deviceId: devices.audiooutput } }),
      })
      session.room = room
      const reportPresence = (joined: boolean, speaking = false) => {
        if (sessionRef.current === session && socket.connected) socket.emit('voice_presence', { joined, speaking })
      }
      const audioElements = new Set<HTMLMediaElement>()
      const detach = (track: RemoteTrack) => {
        for (const element of track.detach()) {
          element.remove()
          audioElements.delete(element)
        }
      }
      room.localParticipant.on(lk.ParticipantEvent.IsSpeakingChanged, speaking => {
        if (room.state === lk.ConnectionState.Connected) reportPresence(true, speaking)
      })
      room
        .on(lk.RoomEvent.Reconnecting, () => reportPresence(false))
        .on(lk.RoomEvent.Reconnected, () => reportPresence(true, room.localParticipant.isSpeaking))
        .on(lk.RoomEvent.TrackSubscribed, track => {
          if (track.kind === lk.Track.Kind.Audio && sessionRef.current === session) {
            const element = track.attach()
            audioElements.add(element)
            element.dataset.roomVoiceAudio = ''
            element.hidden = true
            document.body.append(element)
          }
        })
        .on(lk.RoomEvent.TrackUnsubscribed, detach)
        .on(lk.RoomEvent.AudioPlaybackStatusChanged, () => {
          if (sessionRef.current === session) setPlaybackBlocked(!room.canPlaybackAudio)
        })
        .on(lk.RoomEvent.Disconnected, () => {
          for (const element of audioElements) element.remove()
          audioElements.clear()
          if (sessionRef.current !== session) return
          reportPresence(false)
          sessionRef.current = null
          setStatus('idle')
          setMic(false)
          setPlaybackBlocked(false)
          setError(true)
        })

      await room.connect(credentials.url, credentials.token)
      if (sessionRef.current !== session) {
        await room.disconnect()
        return
      }
      reportPresence(true)
      setStatus('joined')
      setPlaybackBlocked(!room.canPlaybackAudio)
    } catch {
      if (sessionRef.current !== session) return
      sessionRef.current = null
      void session.room?.disconnect().catch(() => undefined)
      setStatus('idle')
      setError(true)
    }
  }

  function leave() {
    const session = sessionRef.current
    sessionRef.current = null
    void session?.room?.disconnect().catch(() => undefined)
    setStatus('idle')
    setMic(false)
    setPlaybackBlocked(false)
    const socket = socketRef.current
    if (socket?.connected) socket.emit('voice_presence', { joined: false, speaking: false })
    setError(false)
  }

  async function toggleMic() {
    const session = sessionRef.current
    const room = session?.room
    if (!room || status !== 'joined' || micBusy.current) return

    micBusy.current = true
    setBusy(true)
    setError(false)
    try {
      await room.localParticipant.setMicrophoneEnabled(!mic, { deviceId: { ideal: devices.audioinput } })
      if (sessionRef.current === session) setMic(room.localParticipant.isMicrophoneEnabled)
    } catch {
      if (sessionRef.current === session) setError(true)
    } finally {
      micBusy.current = false
      setBusy(false)
    }
  }

  async function selectDevice(kind: DeviceKind, id: string) {
    const room = sessionRef.current?.room
    setError(false)
    try {
      if (room && status === 'joined' && !await room.switchActiveDevice(kind, id)) {
        throw new Error('Audio device unavailable')
      }
      setDevices(current => {
        const next = { ...current, [kind]: id }
        try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* use the in-memory preference */ }
        return next
      })
    } catch {
      setError(true)
    }
  }

  function startAudio() {
    void sessionRef.current?.room?.startAudio().catch(() => setError(true))
  }

  return { enabled, status, mic, busy, error, playbackBlocked, members, speakers, devices, join, leave, toggleMic, selectDevice, startAudio }
}

export function supportsAudioOutput() {
  return typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype
}
