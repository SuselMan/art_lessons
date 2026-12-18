import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../lib/api/api'
import { date } from './format'
import { Pager } from './Pager'
import styles from './Admin.module.css'

const statuses = <><option value="new">New</option><option value="progress">In progress</option><option value="closed">Closed</option></>

export function FeedbackList() {
  const [offset, setOffset] = useState(0)
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const client = useQueryClient()
  const { data, error } = useQuery({
    queryKey: ['admin', 'feedback', kind, status, offset],
    queryFn: () => api('GET /api/admin/feedback', { query: { kind: kind || undefined, status: status || undefined, offset } }),
    refetchInterval: 30000,
  })
  const change = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      api('POST /api/admin/feedback/:id', { params: { id }, body: { status: next } }),
    onSuccess: () => {
      if (data?.rows.length === 1 && offset && status) setOffset(offset - 50)
      return client.invalidateQueries({ queryKey: ['admin', 'feedback'] })
    },
  })
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Feedback · {data?.fresh ?? '…'} new</h2>
      <div className={styles.toolbar}>
        <select className={styles.button} aria-label="Type" value={kind} onChange={e => { setKind(e.target.value); setOffset(0) }}>
          <option value="">All types</option><option value="problem">Problem</option><option value="idea">Idea</option><option value="review">Review</option>
        </select>
        <select className={styles.button} aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setOffset(0) }}>
          <option value="">All statuses</option>{statuses}
        </select>
      </div>
      {(error || change.error) && <p role="alert" className={styles.error}>Request failed. Please retry.</p>}
      {data && <>
        {data.rows.map(row => (
          <article className={styles.report} key={row.id}>
            <div className={styles.toolbar}>
              <strong>#{row.id} · {row.kind}</strong><time>{date(row.createdAt)}</time>
              <select aria-label={'Status #' + row.id} className={styles.button} disabled={change.isPending}
                value={row.status} onChange={e => change.mutate({ id: String(row.id), next: e.target.value })}>{statuses}</select>
            </div>
            <p>{row.body}</p>
            {row.contact && <p>Contact · {row.contact}</p>}
            {row.diagnostics && <p className={styles.dim}>{row.diagnostics}</p>}
          </article>
        ))}
        <Pager offset={offset} shown={data.rows.length} total={data.total} onChange={setOffset} />
      </>}
    </section>
  )
}

const events = ['landing', 'help', 'editor', 'draw']
export function LegacyGrowth() {
  const { data, error } = useQuery({ queryKey: ['admin', 'growth'], queryFn: () => api('GET /api/admin/growth') })
  if (error) return <p className={styles.error}>Could not load counters.</p>
  if (!data) return <p>Loading…</p>
  const groups = new Map<string, Record<string, number>>()
  for (const row of data.rows) {
    const key = row.source + ' / ' + row.campaign
    const counts = groups.get(key) ?? {}
    counts[row.event] = row.count
    groups.set(key, counts)
  }
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Growth · last 30 days</h2>
      <p className={styles.hint}>Since {data.since.slice(0, 10)} UTC. Each step counts once per page load and UTC day (previously once per tab and campaign). Counts are approximate and do not identify people.</p>
      <div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th>Source / campaign</th><th>Landing</th><th>Help</th><th>Editor ready</th><th>First stroke</th></tr></thead>
        <tbody>{Array.from(groups, ([key, counts]) =>
          <tr key={key}><td>{key}</td>{events.map(name => <td key={name}>{counts[name] ?? 0}</td>)}</tr>)}</tbody>
      </table></div>
      {!groups.size && <p className={styles.empty}>No events yet.</p>}
    </section>
  )
}
