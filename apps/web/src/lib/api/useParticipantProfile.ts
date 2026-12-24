import { useQuery } from '@tanstack/react-query'
import { fetchParticipantProfile } from './api'

export function useParticipantProfile(userId?: string | null) {
  return useQuery({
    queryKey: ['participantProfile', userId],
    queryFn: () => fetchParticipantProfile(userId!),
    enabled: !!userId,
    staleTime: 30_000,
    retry: false,
  })
}
