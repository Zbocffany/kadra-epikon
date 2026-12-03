/**
 * Pamięć importu w przeglądarce (2026-12-03): tekst pliku i paczka zdarzeń dla danego meczu.
 * localStorage, nie sessionStorage — przetrwa nową kartę i ponowne uruchomienie przeglądarki
 * (sessionStorage znikał, gdy mecz otwierano ponownie w innej karcie). Wpisy starsze niż 7 dni usuwamy.
 * Wszystko w try/catch: wyłączony lub pełny storage nie może psuć formularza.
 */

const PREFIX = 'kadra-import:'
const TTL_MS = 7 * 24 * 60 * 60 * 1000

export type ImportStorageKind = 'text' | 'events'
type Stored<T> = { savedAt: number; value: T }

const keyOf = (kind: ImportStorageKind, matchId: string) => `${PREFIX}${kind}:${matchId}`

function removeExpired(now: number) {
  for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
    const key = window.localStorage.key(i)
    if (!key?.startsWith(PREFIX)) continue
    try {
      const entry = JSON.parse(window.localStorage.getItem(key) ?? 'null') as Stored<unknown> | null
      if (!entry || typeof entry.savedAt !== 'number' || now - entry.savedAt > TTL_MS) window.localStorage.removeItem(key)
    } catch {
      window.localStorage.removeItem(key)
    }
  }
}

export function saveImportItem<T>(kind: ImportStorageKind, matchId: string, value: T | null) {
  try {
    const key = keyOf(kind, matchId)
    if (value === null || value === '') {
      window.localStorage.removeItem(key)
      return
    }
    const now = Date.now()
    removeExpired(now)
    window.localStorage.setItem(key, JSON.stringify({ savedAt: now, value } satisfies Stored<T>))
  } catch {
    // brak miejsca / storage wyłączony — import działa dalej, tylko bez pamięci
  }
}

/** Surowy wpis (stabilny string — nadaje się na migawkę useSyncExternalStore). */
export function readImportRaw(kind: ImportStorageKind, matchId: string): string | null {
  try {
    return window.localStorage.getItem(keyOf(kind, matchId))
  } catch {
    return null
  }
}

export function parseImportItem<T>(raw: string | null): Stored<T> | null {
  if (!raw) return null
  try {
    const entry = JSON.parse(raw) as Stored<T>
    if (typeof entry?.savedAt !== 'number' || Date.now() - entry.savedAt > TTL_MS) return null
    return entry
  } catch {
    return null
  }
}

export function loadImportItem<T>(kind: ImportStorageKind, matchId: string): Stored<T> | null {
  return parseImportItem<T>(readImportRaw(kind, matchId))
}
