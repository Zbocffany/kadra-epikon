'use client'

import { useEffect, useState } from 'react'
import PublicPlayersV2 from '@/components/people/PublicPlayersV2'
import { KvPageHeader } from '@/components/kadra-v2/KadraV2Parts'
import { loadPlayersData, peekPlayersData, type PlayersClientData } from '@/lib/players/playersDataClient'

export default function PublicPlayersTable({ payloadUrl, initialSearch }: { payloadUrl: string; initialSearch?: string }) {
  // Dane już pobrane w tej karcie (np. przy poprzedniej wizycie albo z wyprzedzeniem) — od razu, bez ekranu wczytywania.
  const [data, setData] = useState<PlayersClientData | null>(() => peekPlayersData(payloadUrl))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (peekPlayersData(payloadUrl)) return
    let cancelled = false
    loadPlayersData(payloadUrl)
      .then((loaded) => {
        if (!cancelled) setData(loaded)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Nieznany błąd')
      })
    return () => {
      cancelled = true
    }
  }, [payloadUrl])

  const current = data ?? peekPlayersData(payloadUrl)

  if (!current) {
    return (
      <main className="kadra-v2 font-barlow min-h-screen px-4 pb-32 pt-8 sm:px-8">
        <div className="mx-auto max-w-[80rem]">
          <KvPageHeader title="Piłkarze reprezentacji Polski" />
          <div className="kv-panel rounded-2xl px-6 py-16 text-center text-[16px] text-[var(--kv-text-muted)]">
            {error ? `Nie udało się wczytać danych (${error}). Odśwież stronę.` : 'Wczytywanie piłkarzy…'}
          </div>
        </div>
      </main>
    )
  }

  return <PublicPlayersV2 players={current.players} polandCoachByMatch={current.polandCoachByMatch} initialSearch={initialSearch ?? ''} basePath="/people" />
}
