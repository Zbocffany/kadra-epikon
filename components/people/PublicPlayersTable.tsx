'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import PublicPlayersV2, { type PlayersDataStatus } from '@/components/people/PublicPlayersV2'
import { KvPageHeader } from '@/components/kadra-v2/KadraV2Parts'
import { loadPlayersData, peekPlayersData, playersPayloadUrl, type PlayersClientData } from '@/lib/players/playersDataClient'
import type { PlayersPayloadMode } from '@/lib/players/publicPlayersPayload'

type DatasetState = { data: PlayersClientData | null; error: string | null }

// Dane Polski i Rywali są osobnymi paczkami: domyślnie pobieramy tylko Polskę,
// Rywali dopiero, gdy użytkownik przełączy (albo najedzie na przełącznik).
function useDataset(url: string, enabled: boolean): DatasetState {
  const [state, setState] = useState<DatasetState>(() => ({ data: peekPlayersData(url), error: null }))

  useEffect(() => {
    if (!enabled || peekPlayersData(url)) return
    let cancelled = false
    loadPlayersData(url)
      .then((data) => {
        if (!cancelled) setState({ data, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ data: null, error: err instanceof Error ? err.message : 'Nieznany błąd' })
      })
    return () => {
      cancelled = true
    }
  }, [url, enabled])

  return { data: state.data ?? peekPlayersData(url), error: state.error }
}

function statusOf(state: DatasetState): PlayersDataStatus {
  return state.data ? 'ready' : state.error ? 'error' : 'loading'
}

export default function PublicPlayersTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const initialMode: PlayersPayloadMode = new URLSearchParams(initialSearch ?? '').get('playerMode') === 'rivals' ? 'rivals' : 'poland'
  const [rivalsRequested, setRivalsRequested] = useState(initialMode === 'rivals')

  const poland = useDataset(playersPayloadUrl(version, 'poland'), true)
  const rivals = useDataset(playersPayloadUrl(version, 'rivals'), rivalsRequested)

  const requestMode = useCallback((mode: PlayersPayloadMode) => {
    if (mode === 'rivals') setRivalsRequested(true)
  }, [])

  // Osoby z obu paczek w jednej liście: widok i tak bierze tylko wiersze z wybranej strony.
  const players = useMemo(
    () => [...(poland.data?.players ?? []), ...(rivals.data?.players ?? [])],
    [poland.data, rivals.data]
  )

  const initial = initialMode === 'rivals' ? rivals : poland
  if (!initial.data) {
    return (
      <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
        <div className="mx-auto max-w-[80rem]">
          <KvPageHeader title={initialMode === 'rivals' ? 'Rywale reprezentacji Polski' : 'Piłkarze reprezentacji Polski'} />
          <div className="kv-panel rounded-2xl px-6 py-16 text-center text-[16px] text-[var(--kv-text-muted)]">
            {initial.error ? `Nie udało się wczytać danych (${initial.error}). Odśwież stronę.` : 'Wczytywanie piłkarzy…'}
          </div>
        </div>
      </main>
    )
  }

  return (
    <PublicPlayersV2
      players={players}
      polandCoachByMatch={poland.data?.polandCoachByMatch ?? {}}
      dataStatus={{ poland: statusOf(poland), rivals: rivalsRequested ? statusOf(rivals) : 'loading' }}
      onModeNeeded={requestMode}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
