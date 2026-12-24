import type { CSSProperties, ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'

import { fetchAvatar } from '../../lib/api/api'
import styles from './Avatar.module.css'

const hues = ['#d87982', '#d99963', '#c4a452', '#82ad76', '#62aaa9', '#779ed9', '#a288d9', '#c37fac']

interface AvatarProps {
  src?: string | null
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

export function Avatar({ src, name, userId, size = 'sm', className, children }: AvatarProps) {
  const { data } = useQuery({
    queryKey: ['avatar', userId],
    queryFn: () => fetchAvatar(userId!),
    enabled: src === undefined && !!userId && !children,
    staleTime: 30_000,
    retry: false,
  })
  const photo = src === undefined ? data?.avatar : src
  const displayName = name?.trim() ?? ''
  const initial = Array.from(displayName)[0]?.toUpperCase() ?? '?'
  return (
    <span className={clsx(styles.avatar, size === 'md' && styles.medium, className)}
      style={{ '--avatar-hue': avatarHue(userId || displayName) } as CSSProperties} aria-hidden="true">
      {children ?? (photo ? <img src={photo} alt="" draggable={false} /> : initial)}
    </span>
  )
}
