import { useSyncExternalStore } from 'react'

// A fresh browser may report online while the identity request cannot reach
// the server. Keep that failure across retries until a response arrives.
let reachable = true
const listeners = new Set<() => void>()

export function setServerReachable(value: boolean) {
  if (reachable === value) return
  reachable = value
  for (const listener of listeners) listener()
}

function subscribe(update: () => void) {
  listeners.add(update)
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    listeners.delete(update)
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}

export function useOnlineStatus() {
  return useSyncExternalStore(subscribe, () => navigator.onLine && reachable)
}
