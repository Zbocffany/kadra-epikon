'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicStreaksV2, { type FlowsStatus, type StreaksData } from '@/components/streaks/PublicStreaksV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { matchFlows } from '@/lib/public/matches/results'
import { decodeMatchSummary } from '@/lib/public/matches/summary'
import { decodePlayers } from '@/lib/public/players/players'
import { decodePlayerClubs } from '@/lib/public/clubs/clubs'
import { decodeBirthplaces } from '@/lib/public/venues/birthplaces'
import { buildSquadIndex } from '@/lib/public/streaks/squad'

// Zbiory z rejestru (lib/public/data/registry.ts): serie meczów liczą się z samego katalogu meczów.
const DATASETS = ['match-catalog'] as const
// Przebieg meczów (minuty goli, kartki) — dopiero po wejściu w widok Gole → W minutach albo w zakładkę Kartki (także
// z adresu z nimi; stare adresy serii minut — `kind`).
const SUMMARY_DATASETS = ['match-summary'] as const
const MINUTE_KINDS = ['blankMin', 'cleanMin']
// Skład meczów (zawodnicy, którzy zagrali, klub z dnia meczu, miasto urodzenia) — dopiero po wejściu w zakładkę Skład.
const SQUAD_DATASETS = ['players-poland', 'player-clubs-poland', 'player-birthplaces'] as const

function needsFlows(params: URLSearchParams): boolean {
  const tab = params.get('tab')
  const view = params.get('view')
  return tab === 'cards' || (tab === 'goals' && (view === 'minutes' || view === 'runs' || MINUTE_KINDS.includes(params.get('kind') ?? '')))
}

export default function PublicStreaksTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  const decoded = useMemo<StreaksData | null>(() => (data ? { matches: decodeMatchCatalog(data['match-catalog']) } : null), [data])

  const initial = new URLSearchParams(initialSearch ?? '')
  const [flowsRequested, setFlowsRequested] = useState(() => needsFlows(initial))
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, flowsRequested)
  const requestFlows = useCallback(() => setFlowsRequested(true), [])
  // Numery meczów jak w katalogu (ta sama wersja danych).
  const flows = useMemo(
    () => (summaryData.data && decoded ? matchFlows(decoded.matches, decodeMatchSummary(summaryData.data['match-summary'])) : null),
    [summaryData.data, decoded]
  )
  const flowsStatus: FlowsStatus = !flowsRequested ? 'idle' : flows ? 'ready' : summaryData.error ? 'error' : 'loading'

  const [squadRequested, setSquadRequested] = useState(() => initial.get('tab') === 'squad')
  const squadData = usePublicDatasets(SQUAD_DATASETS, version, squadRequested)
  const requestSquad = useCallback(() => setSquadRequested(true), [])
  const squad = useMemo(() => {
    if (!squadData.data || !decoded) return null
    const players = decodePlayers(squadData.data['players-poland'], decoded.matches)
    return buildSquadIndex(players, decodePlayerClubs(squadData.data['player-clubs-poland']), decodeBirthplaces(squadData.data['player-birthplaces']))
  }, [squadData.data, decoded])
  const squadStatus: FlowsStatus = !squadRequested ? 'idle' : squad ? 'ready' : squadData.error ? 'error' : 'loading'

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicStreaksV2
      data={decoded}
      error={error}
      initialSearch={initialSearch ?? ''}
      flows={flows}
      flowsStatus={flowsStatus}
      onFlowsNeeded={requestFlows}
      squad={squad}
      squadStatus={squadStatus}
      onSquadNeeded={requestSquad}
    />
  )
}
