import clsx from 'clsx'
import styles from './Skeleton.module.css'

export function Skeleton({ className, animated = true }: { className?: string; animated?: boolean }) {
  return <span aria-hidden="true" className={clsx(styles.skeleton, animated && styles.animated, className)} />
}
