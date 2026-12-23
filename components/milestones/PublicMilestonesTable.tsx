'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicMilestonesV2, { type MilestonesData, type MilestonesNeed } from '@/components/milestones/PublicMilestonesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeCoaches } from '@/lib/public/coaches/coaches'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodeMatchSummary } from '@/lib/public/matches/summary'
import { decodeTeamGoals } from '@/lib/public/milestones/milestones'
import { decodePlayers } from '@/lib/public/players/players'
import { decodeReferees } from '@/lib/public/referees/referees'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + sędziowie (Mecze: sędzia N-tego meczu; Ludzie →
// Sędziowie). Piłkarze Polski (Gole — strzelcy; Ludzie → Reprezentanci, Strzelcy), piłkarze rywali (Rywale → Gole
// stracone, Strzelcy rywali), trenerzy (Ludzie → Trenerzy Polski, Rywale → Trenerzy rywali) i podsumowania meczów
// (Mecze → Żółte / Czerwone kartki — kartki po kolei z ukaranym) — dopiero, gdy miara ich potrzebuje.
const DATASETS = ['match-catalog', 'referees'] as const
const PLAYER_DATASETS = ['players-poland'] as const
const RIVAL_PLAYER_DATASETS = ['players-rivals'] as const
const COACH_DATASETS = ['coaches'] as const
const SUMMARY_DATASETS = ['match-summary'] as const

type Needs = Record<MilestonesNeed, boolean>

// Jak parseUiState w PublicMilestonesV2: zakładka Ludzie bez `show` = Reprezentanci, Rywale bez `show` = Reprezentacje.
function needsFromSearch(search: string): Needs {
  const params = new URLSearchParams(search)
  const tab = params.get('tab')
  const show = params.get('show')
  if (tab === 'people') return { players: !show || show === 'players' || show === 'scorers', rivalPlayers: false, coaches: show === 'coaches', summary: false }
  if (tab === 'rivals') return { players: false, rivalPlayers: show === 'conceded' || show === 'rivalScorers', coaches: show === 'rivalCoaches', summary: false }
  const games = tab === null || tab === 'games'
  return { players: games && show === 'goals', rivalPlayers: false, coaches: false, summary: games && (show === 'yellows' || show === 'reds') }
}

export default function PublicMilestonesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  // Adres z zakładką, która potrzebuje dodatkowych zbiorów — pobieranie od razu (bez czekania na efekt po renderze).
  const [requested, setRequested] = useState(() => needsFromSearch(initialSearch ?? ''))
  const playersData = usePublicDatasets(PLAYER_DATASETS, version, requested.players)
  const rivalPlayersData = usePublicDatasets(RIVAL_PLAYER_DATASETS, version, requested.rivalPlayers)
  const coachesData = usePublicDatasets(COACH_DATASETS, version, requested.coaches)
  const summaryData = usePublicDatasets(SUMMARY_DATASETS, version, requested.summary)
  const onNeed = useCallback((what: MilestonesNeed) => {
    setRequested((current) => (current[what] ? current : { ...current, [what]: true }))
  }, [])

  const decoded = useMemo<MilestonesData | null>(() => {
    if (!data) return null
    const matches = decodeMatchCatalog(data['match-catalog'])
    return { matches, referees: decodeReferees(data.referees, matches) }
  }, [data])

  const players = useMemo(
    () => (decoded && playersData.data ? decodePlayers(playersData.data['players-poland'], decoded.matches) : null),
    [decoded, playersData.data]
  )
  const teamGoals = useMemo(
    () => (players && playersData.data ? decodeTeamGoals(playersData.data['players-poland'], players) : null),
    [players, playersData.data]
  )
  const rivalPlayers = useMemo(
    () => (decoded && rivalPlayersData.data ? decodePlayers(rivalPlayersData.data['players-rivals'], decoded.matches) : null),
    [decoded, rivalPlayersData.data]
  )
  const rivalTeamGoals = useMemo(
    () => (rivalPlayers && rivalPlayersData.data ? decodeTeamGoals(rivalPlayersData.data['players-rivals'], rivalPlayers) : null),
    [rivalPlayers, rivalPlayersData.data]
  )
  const coaches = useMemo(
    () => (decoded && coachesData.data ? decodeCoaches(coachesData.data.coaches, decoded.matches) : null),
    [decoded, coachesData.data]
  )
  const summaries = useMemo(() => (summaryData.data ? decodeMatchSummary(summaryData.data['match-summary']) : null), [summaryData.data])

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicMilestonesV2
      data={decoded}
      error={error}
      players={players}
      teamGoals={teamGoals}
      playersError={playersData.error}
      rivalPlayers={rivalPlayers}
      rivalTeamGoals={rivalTeamGoals}
      rivalPlayersError={rivalPlayersData.error}
      coaches={coaches}
      coachesError={coachesData.error}
      summaries={summaries}
      summariesError={summaryData.error}
      onNeed={onNeed}
      initialSearch={initialSearch ?? ''}
    />
  )
}
