import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { GrowthSummary } from '@grafetto/shared'
import { api } from '../../lib/api/api'
import { adminLessonThumbnailUrl } from '../../lib/api/adminApi'
import { LegacyGrowth } from './Beta'
import styles from './Admin.module.css'
import css from './Growth.module.css'

const metrics = {
  visitors: 'Landing browsers',
  returning: 'Returning browsers',
  artists: 'Artists',
  repeat: 'Drew on 2+ days',
  rooms: 'Rooms created',
  owners: 'Room owners',
  shared: 'Rooms with shared drawing',
  classes: 'Group lessons',
} satisfies Record<Exclude<keyof GrowthSummary, 'day'>, string>
type Metric = keyof typeof metrics
const keys = Object.keys(metrics) as Metric[]
const today = () => new Date().toISOString().slice(0, 10)
const short = (iso: string) => iso.slice(5, 16).replace('T', ' ')
export function Growth({ onOpenUser }: { onOpenUser: (id: string) => void }) {
  const [days, setDays] = useState(7)
  const [end, setEnd] = useState(today)
  const [internal, setInternal] = useState(false)
  const [metric, setMetric] = useState<Metric>('rooms')
  const [owner, setOwner] = useState('')
  const [day, setDay] = useState('')
  const [query, setQuery] = useState('')
  const selected = day || end
  const length = day ? 1 : days
  const report = (days: number, end: string) => ({
    queryKey: ['admin', 'analytics', days, end, internal],
    queryFn: () => api('GET /api/admin/analytics', { query: { days, end, internal: internal ? '1' : '0' } }),
    staleTime: 30000,
  })
  const overview = useQuery(report(days, end))
  const { data, error } = useQuery(report(length, selected))
  const reset = () => {
    setOwner('')
    setQuery('')
    setDay('')
  }
  const series = overview.data?.daily ?? []
  const peak = Math.max(1, ...series.map((d) => d[metric]))
  const browser = metric === 'visitors' || metric === 'returning'
  const people = metric === 'artists' || metric === 'repeat'
  const rooms =
    data?.rooms.filter((r) =>
      metric === 'shared'
        ? r.shared
        : metric === 'classes'
          ? r.students >= 2
          : !r.internalOwner && r.created.slice(0, 10) >= data.since,
    ) ?? []
  const owners = new Map<string, { name: string; count: number }>()
  for (const r of rooms) owners.set(r.ownerId, { name: r.owner, count: (owners.get(r.ownerId)?.count ?? 0) + 1 })
  const matches = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase())
  const filtered = rooms.filter((r) => (!owner || r.ownerId === owner) && matches(r.name + ' ' + r.id + ' ' + r.owner))
  return (
    <section className={styles.section}>
      <div className={styles.toolbar}>
        <h2 className={styles.detailTitle}>Growth</h2>
        <div className={styles.segmented}>
          {[1, 7, 30].map((n) => (
            <button
              key={n}
              className={styles.segment + ' ' + (n === days ? styles.segmentActive : '')}
              aria-pressed={n === days}
              onClick={() => {
                setDays(n)
                if (n === 1 && metric === 'repeat') setMetric('artists')
                reset()
              }}
            >
              {n}d
            </button>
          ))}
        </div>
        <label>
          Through{' '}
          <input
            className={styles.button}
            type="date"
            value={end}
            max={today()}
            min={new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) {
                setEnd(e.target.value)
                reset()
              }
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={internal}
            onChange={(e) => {
              setInternal(e.target.checked)
              reset()
            }}
          />{' '}
          Include staff &amp; test profiles in room and artist totals
        </label>
      </div>
      {(error || overview.error) && (
        <p role="alert" className={styles.error}>
          Report unavailable. Check the period and retry.
        </p>
      )}
      {overview.data && (
        <>
          <p className={styles.hint}>
            {overview.data.since} to {end} UTC · previous {days}d below each total
            {end === today() ? ' · today is incomplete' : ''}. Browser figures require consent and exclude known staff
            and test profiles
            {overview.data.coverage
              ? ' · first recorded event ' + overview.data.coverage
              : ' · no consented events yet'}
            .
          </p>
          <div className={css.metrics}>
            {keys.map((k) => {
              const d = overview.data!
              const unavailable =
                ((k === 'visitors' || k === 'returning') && (!d.coverage || d.coverage > end)) ||
                (k === 'repeat' && days === 1)
              return (
                <button
                  key={k}
                  className={styles.stat}
                  disabled={k === 'repeat' && days === 1}
                  aria-pressed={k === metric}
                  onClick={() => {
                    setMetric(k)
                    reset()
                  }}
                >
                  <span className={styles.statLabel}>{metrics[k]}</span>
                  <span className={styles.statValue}>{unavailable ? '—' : d.current[k]}</span>
                  <span className={styles.statSub}>
                    {unavailable
                      ? 'Insufficient data'
                      : 'Previous · ' +
                        ((k === 'visitors' || k === 'returning') && d.coverage && d.coverage >= d.since
                          ? '—'
                          : d.previous[k])}
                  </span>
                </button>
              )
            })}
          </div>
          {days > 1 && metric !== 'repeat' && (
            <div className={css.plot} aria-label={metrics[metric]}>
              {series.map((d, i) => (
                <button
                  key={d.day}
                  aria-pressed={day === d.day}
                  aria-label={d.day + ' · ' + d[metric]}
                  title={d.day + ' · ' + d[metric]}
                  onClick={() => {
                    reset()
                    setDay(day === d.day ? '' : d.day)
                  }}
                >
                  <span>{days < 10 || d[metric] === peak ? d[metric] : ''}</span>
                  <i style={{ height: Math.max(1, (d[metric] / peak) * 86) }} />
                  <span>{days < 10 || i % 5 === 0 ? d.day.slice(8) : ''}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {day && (
        <button className={styles.link} onClick={reset}>
          {day} · Show full period ×
        </button>
      )}
      {!data && !error && <p>Loading…</p>}
      {data && (
        <>
          {!browser && (
            <div className={styles.toolbar}>
              <h3 className={styles.sectionTitle}>
                {metrics[metric]} · {data.current[metric]}
              </h3>
              <input
                aria-label="Filter details"
                type="search"
                className={styles.button}
                placeholder={people ? 'Artist or tool' : 'Room, ID or owner'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {owner && (
                <button className={styles.link} onClick={() => setOwner('')}>
                  All owners ×
                </button>
              )}
            </div>
          )}
          {browser && data.coverage && data.coverage <= data.until && (
            <p className={styles.hint}>
              {data.current.visitors - data.current.returning} first seen in retained landing history ·{' '}
              {data.current.returning} seen before this period. One person may use several browsers.
            </p>
          )}
          {metric === 'owners' && (
            <div className={styles.toolbar}>
              {[...owners]
                .sort((a, b) => b[1].count - a[1].count)
                .map(([id, o]) => (
                  <button
                    key={id}
                    className={styles.button}
                    aria-pressed={owner === id}
                    onClick={() => setOwner(owner === id ? '' : id)}
                  >
                    {o.name} · {o.count}
                  </button>
                ))}
            </div>
          )}
          {people && (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Artist</th>
                    <th>Days</th>
                    <th>Rooms</th>
                    <th>Stroke records</th>
                    <th>Tools</th>
                    <th>Last stroke UTC</th>
                  </tr>
                </thead>
                <tbody>
                  {data.people
                    .filter((p) => (metric !== 'repeat' || p.days >= 2) && matches(p.name + ' ' + p.tools))
                    .map((p) => (
                      <tr key={p.id}>
                        <td>
                          <button className={styles.link} onClick={() => onOpenUser(p.id)}>
                            {p.name}
                          </button>
                        </td>
                        <td>{p.days}</td>
                        <td>{p.rooms}</td>
                        <td>{p.strokes}</td>
                        <td>{p.tools}</td>
                        <td>{short(p.last)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          {!people && !browser && (
            <div className={css.rooms}>
              {filtered.map((r) => (
                <article key={r.id}>
                  {r.thumbnail ? (
                    <img className={styles.thumb} loading="lazy" src={adminLessonThumbnailUrl(r.id)} alt="" />
                  ) : (
                    <span className={styles.dim}>—</span>
                  )}
                  <div>
                    <strong>{r.name || 'Untitled'}</strong> <span className={styles.mono}>{r.id}</span>
                    <br />
                    <button className={styles.link} onClick={() => onOpenUser(r.ownerId)}>
                      {r.owner}
                    </button>
                  </div>
                  <div>
                    {r.artists} {r.artists === 1 ? 'artist' : 'artists'} · {r.students}{' '}
                    {r.students === 1 ? 'student' : 'students'}
                    <br />
                    <span className={styles.dim}>{r.participants} participants overall</span>
                  </div>
                  <div>
                    Created {short(r.created)}
                    <br />
                    <span className={styles.dim}>Last visit {r.last ? short(r.last) : '—'}</span>
                  </div>
                </article>
              ))}
              {!filtered.length && <p className={styles.empty}>No matching rooms.</p>}
            </div>
          )}
          <p className={styles.hint}>
            Saved rooms and strokes only. Artists are distinct profiles, including guests. Shared means 2+ artists on
            one canvas. Group lessons require 2+ students drawing on their own boards. Deleted work is excluded.
          </p>
          <h3 className={styles.sectionTitle}>First landing in period · by publication</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Source / campaign / post</th>
                  <th>Browsers</th>
                  <th>Then editor</th>
                  <th>Then first stroke</th>
                  <th>Revisited landing</th>
                </tr>
              </thead>
              <tbody>
                {data.sources.map((s) => (
                  <tr key={s.label}>
                    <td>{s.label}</td>
                    <td>{s.visits}</td>
                    <td>{s.editor}</td>
                    <td>{s.draw}</td>
                    <td>{s.returned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.sources.length && <p className={styles.empty}>No consented landing visits in this period.</p>}
          <h3 className={styles.sectionTitle}>First observed drawing day · drew again on days 1–7</h3>
          {data.cohorts.map((c) => (
            <div key={c.day}>
              {c.day} ·{' '}
              {c.returned === null
                ? 'Pending'
                : c.returned + ' / ' + c.size + ' (' + Math.round((c.returned * 100) / c.size) + '%)'}
            </div>
          ))}
          {!data.cohorts.length && <p className={styles.empty}>No eligible browsers yet.</p>}
          <details>
            <summary>Legacy tab counts · last 30 days</summary>
            <LegacyGrowth />
          </details>
        </>
      )}
    </section>
  )
}
