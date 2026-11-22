// Pamięć danych listy piłkarzy w karcie przeglądarki: po pierwszym pobraniu powrót na /players
// jest natychmiastowy (bez ponownego pobierania, parsowania i dekodowania ~1,3 MB).
// Klucz = wersjonowany adres API, więc zmiana danych (nowa wersja) oznacza świeże pobranie.

import { decodePlayersPayload, type PlayersPayloadMode, type PublicPlayerListItem } from '@/lib/players/publicPlayersPayload'
import type { PublicPlayersPageData } from '@/lib/db/playersPayload'

export type PlayersClientData = {
  players: PublicPlayerListItem[]
  polandCoachByMatch: Record<string, string>
}

const PAYLOAD_PATH = '/api/public/players-payload'
// Numer formatu odpowiedzi API: zwiększyć przy każdej zmianie jej kształtu, żeby przeglądarki
// nie użyły starego formatu z cache (wersja `v` zmienia się tylko przy zmianie danych, nie kodu).
const PAYLOAD_FORMAT = 2

const resolved = new Map<string, PlayersClientData>()
const pending = new Map<string, Promise<PlayersClientData>>()

// Jedna ponowna próba przy błędzie serwera (np. pierwsze wywołanie po dłuższej przerwie,
// gdy cache i baza są „zimne”) — zanim pokażemy komunikat o błędzie.
async function fetchPayloadWithRetry(url: string): Promise<PublicPlayersPageData> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url)
    if (response.ok) return response.json() as Promise<PublicPlayersPageData>
    if (attempt >= 1 || response.status < 500) throw new Error(`HTTP ${response.status}`)
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
}

export function playersPayloadUrl(version: number | string, mode: PlayersPayloadMode = 'poland'): string {
  return `${PAYLOAD_PATH}?v=${version}&mode=${mode}&f=${PAYLOAD_FORMAT}`
}

export function peekPlayersData(url: string): PlayersClientData | null {
  return resolved.get(url) ?? null
}

export function loadPlayersData(url: string): Promise<PlayersClientData> {
  const ready = resolved.get(url)
  if (ready) return Promise.resolve(ready)
  const inFlight = pending.get(url)
  if (inFlight) return inFlight

  const promise = fetchPayloadWithRetry(url)
    .then((json) => {
      const data: PlayersClientData = {
        players: decodePlayersPayload(json.payload),
        polandCoachByMatch: json.polandCoachByMatch,
      }
      // Trzymamy tylko aktualną wersję danych (Polska i Rywale), starsze wersje usuwamy z pamięci.
      const version = new URL(url, 'http://local').searchParams.get('v')
      for (const key of [...resolved.keys()]) {
        if (new URL(key, 'http://local').searchParams.get('v') !== version) resolved.delete(key)
      }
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
