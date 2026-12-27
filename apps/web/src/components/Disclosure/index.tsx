import { useId, type ReactNode } from 'react'
import { Icon } from '../Icon'
import styles from './Disclosure.module.css'

interface DisclosureProps {
  label: string
  expanded: boolean
  onChange: (expanded: boolean) => void
  children: ReactNode
}

export function Disclosure({ label, expanded, onChange, children }: DisclosureProps) {
  const id = useId()
  return <>
    <button className={styles.trigger} type="button" aria-expanded={expanded}
      aria-controls={id} onKeyDown={event => { if (event.code === 'Space') event.stopPropagation() }}
      onClick={() => onChange(!expanded)}>
      {label}<Icon name="expand_more" />
    </button>
    <div id={id} className={styles.content} hidden={!expanded}>{children}</div>
  </>
}
