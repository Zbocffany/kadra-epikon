// Pamięć danych listy piłkarzy w karcie przeglądarki: po pierwszym pobraniu powrót na /players
// jest natychmiastowy (bez ponownego pobierania, parsowania i dekodowania ~1,3 MB).
// Klucz = wersjonowany adres API, więc zmiana danych (nowa wersja) oznacza świeże pobranie.

import { decodePlayersPayload, type PublicPlayerListItem } from '@/lib/players/publicPlayersPayload'
import type { PublicPlayersPageData } from '@/lib/db/playersPayload'

export type PlayersClientData = {
  players: PublicPlayerListItem[]
  polandCoachByMatch: Record<string, string>
}

const PAYLOAD_PATH = '/api/public/players-payload'

const resolved = new Map<string, PlayersClientData>()
const pending = new Map<string, Promise<PlayersClientData>>()

export function playersPayloadUrl(version: number | string): string {
  return `${PAYLOAD_PATH}?v=${version}`
}

export function peekPlayersData(url: string): PlayersClientData | null {
  return resolved.get(url) ?? null
}

export function loadPlayersData(url: string): Promise<PlayersClientData> {
  const ready = resolved.get(url)
  if (ready) return Promise.resolve(ready)
  const inFlight = pending.get(url)
  if (inFlight) return inFlight

  const promise = fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<PublicPlayersPageData>
    })
    .then((json) => {
      const data: PlayersClientData = {
        players: decodePlayersPayload(json.payload),
        polandCoachByMatch: json.polandCoachByMatch,
      }
      // Trzymamy tylko najnowszą wersję, żeby nie zajmować pamięci starymi danymi.
      resolved.clear()
      resolved.set(url, data)
      return data
    })
    .finally(() => {
      pending.delete(url)
    })

  pending.set(url, promise)
  return promise
}

let warming: Promise<void> | null = null

// Pobranie z wyprzedzeniem (hover na „Piłkarze”, wolna chwila po załadowaniu strony).
export function warmPlayersData(): Promise<void> {
  if (warming) return warming
  warming = fetch('/api/public/cache-version', { cache: 'no-store' })
    .then((response) => (response.ok ? (response.json() as Promise<{ version: number }>) : null))
    .then((json) => (json ? loadPlayersData(playersPayloadUrl(json.version)).then(() => undefined) : undefined))
    .catch(() => undefined)
    .finally(() => {
      warming = null
    })
  return warming
}
