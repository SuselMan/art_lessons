export type GrowthRoom = {
  internalOwner?: boolean
  id: string
  name: string
  ownerId: string
  owner: string
  created: string
  thumbnail: boolean
  artists: number
  students: number
  shared: boolean
  participants: number
  last: string | null
}
export type GrowthSummary = {
  day: string
  visitors: number
  returning: number
  artists: number
  repeat: number
  rooms: number
  owners: number
  shared: number
  classes: number
}
export type GrowthReport = {
  since: string
  until: string
  current: GrowthSummary
  previous: GrowthSummary
  daily: GrowthSummary[]
  rooms: GrowthRoom[]
  people: { id: string; name: string; days: number; strokes: number; tools: string; last: string; rooms: number }[]
  sources: { label: string; visits: number; editor: number; draw: number; returned: number }[]
  cohorts: { day: string; size: number; returned: number | null }[]
  coverage: string | null
}
