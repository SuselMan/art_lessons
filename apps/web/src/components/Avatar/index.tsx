import type { CSSProperties, ReactNode } from 'react'
import clsx from 'clsx'

import styles from './Avatar.module.css'

const hues = ['#d87982', '#d99963', '#c4a452', '#82ad76', '#62aaa9', '#779ed9', '#a288d9', '#c37fac']

interface AvatarProps {
  name?: string | null
  userId?: string | null
  size?: 'sm' | 'md'
  className?: string
  children?: ReactNode
}

function avatarHue(identity: string) {
  let hash = 0
  for (const character of identity) hash = Math.imul(hash, 31) + character.codePointAt(0)!
  return hues[(hash >>> 0) % hues.length]
}

export function Avatar({ name, userId, size = 'sm', className, children }: AvatarProps) {
  const displayName = name?.trim() ?? ''
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? '?'
  return (
    <span className={clsx(styles.avatar, size === 'md' && styles.medium, className)}
      style={{ '--avatar-hue': avatarHue(userId || displayName) } as CSSProperties} aria-hidden="true">
      {children ?? initial}
    </span>
  )
}
