'use client'

import { useEffect, useMemo, useState } from 'react'
import PublicPlayersV2 from '@/components/people/PublicPlayersV2'
import { KvPageHeader } from '@/components/kadra-v2/KadraV2Parts'
import { decodePlayersPayload } from '@/lib/players/publicPlayersPayload'
import type { PublicPlayersPageData } from '@/lib/db/playersPayload'

export default function PublicPlayersTable({ payloadUrl, initialSearch }: { payloadUrl: string; initialSearch?: string }) {
  const [data, setData] = useState<PublicPlayersPageData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(payloadUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<PublicPlayersPageData>
      })
      .then((json) => {
        if (!cancelled) setData(json)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Nieznany błąd')
      })
    return () => {
      cancelled = true
    }
  }, [payloadUrl])

  const players = useMemo(() => (data ? decodePlayersPayload(data.payload) : null), [data])

  if (!players || !data) {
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

  return <PublicPlayersV2 players={players} polandCoachByMatch={data.polandCoachByMatch} initialSearch={initialSearch ?? ''} basePath="/people" />
}
