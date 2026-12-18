import type { GrowthReport, GrowthRoom, GrowthSummary } from '@grafetto/shared'
import { prisma } from '../db/prisma.js'

const DAY = 86400000
const stamp = (n: number) => new Date(n).toISOString().slice(0, 10)
const unique = (values: string[]) => new Set(values).size
type Visit = { visitor: string; day: string; event: string; label: string; at: Date }
type Stroke = {
  id: string
  name: string
  board: string
  room: string
  student: boolean
  day: string
  strokes: number
  tools: string
  last: Date
}
type Room = Omit<GrowthRoom, 'artists' | 'shared' | 'students'>

export function summarize(
  visits: Visit[],
  strokes: Stroke[],
  rooms: Room[],
  start: number,
  days: number,
  end: number,
): GrowthReport {
  const since = stamp(start),
    until = stamp(end)
  function slice(from: string, to: string) {
    const within = (day: string) => day >= from && day <= to
    const hits = visits.filter((v) => within(v.day) && v.event === 'landing')
    const before = new Set(visits.filter((v) => v.day < from && v.event === 'landing').map((v) => v.visitor))
    const marks = strokes.filter((s) => within(s.day))
    const artists = new Map<string, Set<string>>()
    const boards = new Map<string, Set<string>>()
    const students = new Map<string, Set<string>>()
    const shared = new Set<string>()
    function add(map: Map<string, Set<string>>, key: string, value: string) {
      const set = map.get(key) ?? new Set<string>()
      set.add(value)
      map.set(key, set)
      return set.size
    }
    const byRoom = new Map<string, Set<string>>()
    for (const s of marks) {
      add(artists, s.id, s.day)
      add(byRoom, s.room, s.id)
      if (add(boards, s.board, s.id) >= 2) shared.add(s.room)
      if (s.student) add(students, s.room, s.id)
    }
    const created = rooms.filter((r) => !r.internalOwner && within(r.created.slice(0, 10)))
    const summary: GrowthSummary = {
      day: from,
      visitors: unique(hits.map((v) => v.visitor)),
      returning: unique(hits.filter((v) => before.has(v.visitor)).map((v) => v.visitor)),
      artists: artists.size,
      repeat: [...artists.values()].filter((set) => set.size >= 2).length,
      rooms: created.length,
      owners: unique(created.map((r) => r.ownerId)),
      shared: shared.size,
      classes: [...students.values()].filter((set) => set.size >= 2).length,
    }
    return {
      summary,
      marks,
      artists,
      rooms: rooms
        .filter((r) => (!r.internalOwner && within(r.created.slice(0, 10))) || byRoom.has(r.id))
        .map((r) => ({
          ...r,
          artists: byRoom.get(r.id)?.size ?? 0,
          shared: shared.has(r.id),
          students: students.get(r.id)?.size ?? 0,
        })),
    }
  }
  const current = slice(since, until)
  const byArtist = new Map<string, Stroke[]>()
  for (const mark of current.marks) {
    const group = byArtist.get(mark.id) ?? []
    group.push(mark)
    byArtist.set(mark.id, group)
  }
  const people = [...current.artists]
    .map(([id, set]) => {
      const group = byArtist.get(id)!
      return {
        id,
        name: group[0].name,
        days: set.size,
        strokes: group.reduce((a, s) => a + s.strokes, 0),
        tools: [...new Set(group.flatMap((s) => s.tools.split(', ')))].join(', '),
        last: new Date(group.reduce((latest, s) => Math.max(latest, s.last.getTime()), 0)).toISOString(),
        rooms: unique(group.map((s) => s.room)),
      }
    })
    .sort((a, b) => b.days - a.days || b.strokes - a.strokes)
  const browsers = new Map<string, Visit[]>()
  for (const v of visits) {
    const list = browsers.get(v.visitor) ?? []
    list.push(v)
    browsers.set(v.visitor, list)
  }
  const channels = new Map<string, GrowthReport['sources'][number]>()
  const cohorts = new Map<string, GrowthReport['cohorts'][number]>()
  for (const list of browsers.values()) {
    const landing = list.find((v) => v.event === 'landing' && v.day >= since && v.day <= until)
    if (landing) {
      const label = landing.label
      const row = channels.get(label) ?? { label, visits: 0, editor: 0, draw: 0, returned: 0 }
      row.visits++
      const editor = list.find((v) => v.at >= landing.at && v.event === 'editor' && v.day <= until)
      if (editor) {
        row.editor++
        if (list.some((v) => v.at >= editor.at && v.event === 'draw' && v.day <= until)) row.draw++
      }
      if (list.some((v) => v.day > landing.day && v.day <= until && v.event === 'landing')) row.returned++
      channels.set(label, row)
    }
    const first = list.find((v) => v.event === 'draw')
    if (!first || first.day < since || first.day > until) continue
    const limit = stamp(Date.parse(first.day) + 7 * DAY)
    const cohort = cohorts.get(first.day) ?? { day: first.day, size: 0, returned: limit < stamp(Date.now()) ? 0 : null }
    cohort.size++
    if (cohort.returned !== null && list.some((v) => v.event === 'draw' && v.day > first.day && v.day <= limit))
      cohort.returned++
    cohorts.set(first.day, cohort)
  }
  return {
    since,
    until,
    current: current.summary,
    previous: slice(stamp(start - days * DAY), stamp(start - DAY)).summary,
    daily: Array.from({ length: days }, (_, i) => {
      const d = stamp(start + i * DAY)
      return slice(d, d).summary
    }),
    rooms: current.rooms,
    people,
    sources: [...channels.values()].sort((a, b) => b.visits - a.visits),
    cohorts: [...cohorts.values()].sort((a, b) => a.day.localeCompare(b.day)),
    coverage: visits[0]?.day ?? null,
  }
}

export async function analytics(days: number, end: number, excluded: string[]) {
  const start = end - (days - 1) * DAY
  const from = new Date(start - days * DAY)
  const to = new Date(end + DAY)
  const blocked = excluded.length
    ? await prisma.user.findMany({
        where: { OR: [{ email: { in: excluded, mode: 'insensitive' } }, { id: { in: excluded } }] },
        select: { id: true },
      })
    : []
  const ids = blocked.map((u) => u.id)
  const [visits, strokes] = await Promise.all([
    prisma.$queryRaw<
      Visit[]
    >`SELECT visitor, day::text, event, "at", concat_ws(' / ',source,nullif(campaign,'none'),nullif(post,'')) label FROM "GrowthVisit" WHERE visitor LIKE 'net1:%' AND day >= CURRENT_DATE - 89 ORDER BY "at"`,
    prisma.$queryRaw<Stroke[]>`SELECT o."userId" id, coalesce(u.email,u.name,'Guest '||left(o."userId",8)) name,
      b.id board, coalesce(b."lessonId",b.id) room, coalesce(b."boardOwnerId"=o."userId",false) student,
      o."createdAt"::date::text AS day, count(*)::int strokes, coalesce(string_agg(distinct o.tool, ', '),'') tools, max(o."createdAt") AS last
      FROM "Operation" o JOIN "Room" b ON b.id=o."roomId" JOIN "User" u ON u.id=o."userId"
      WHERE o.type='stroke' AND o."createdAt">=${from} AND o."createdAt"<${to} AND NOT (o."userId"=ANY(${ids}::text[]))
      GROUP BY o."userId",u.id,b.id,o."createdAt"::date
      UNION ALL
      SELECT o."userId",coalesce(u.email,u.name,'Guest '||left(o."userId",8)),f.id,a."lessonId",
        f."ownerId"=o."userId",o."createdAt"::date::text,count(*)::int,
        coalesce(string_agg(distinct o.data->>'tool', ', '),''),max(o."createdAt")
      FROM "AssignmentCanvasOperation" o JOIN "AssignmentCanvasFolder" f ON f.id=o."folderId"
      JOIN "Assignment" a ON a.id=f."assignmentId" JOIN "User" u ON u.id=o."userId"
      WHERE o."createdAt">=${from} AND o."createdAt"<${to} AND o.data->>'type'='stroke'
        AND NOT (o."userId"=ANY(${ids}::text[]))
      GROUP BY o."userId",u.id,f.id,a.id,o."createdAt"::date`,
  ])
  const active = [...new Set(strokes.map((s) => s.room))]
  const rooms = await prisma.room.findMany({
    where: {
      lessonId: null,
      createdAt: { lt: to },
      OR: [{ createdAt: { gte: from }, ownerId: { notIn: ids } }, { id: { in: active } }],
    },
    select: {
      id: true,
      name: true,
      ownerId: true,
      owner: { select: { email: true, name: true } },
      createdAt: true,
      thumbnail: { select: { id: true } },
      _count: { select: { participants: true } },
      participants: { orderBy: { lastActiveAt: 'desc' }, take: 1, select: { lastActiveAt: true } },
    },
    orderBy: { createdAt: 'desc' },
  })
  return summarize(
    visits,
    strokes,
    rooms.map((r) => ({
      internalOwner: ids.includes(r.ownerId),
      id: r.id,
      name: r.name,
      ownerId: r.ownerId,
      owner: r.owner.email ?? r.owner.name ?? 'Guest ' + r.ownerId.slice(0, 8),
      created: r.createdAt.toISOString(),
      thumbnail: !!r.thumbnail,
      participants: r._count.participants,
      last: r.participants[0]?.lastActiveAt?.toISOString() ?? null,
    })),
    start,
    days,
    end,
  )
}
