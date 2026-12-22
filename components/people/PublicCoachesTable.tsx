'use client'

import { useCallback, useMemo, useState } from 'react'
import PublicCoachesV2, { type CoachesData } from '@/components/people/PublicCoachesV2'
import { usePublicDatasets } from '@/lib/public/data/client'
import { decodeCoaches } from '@/lib/public/coaches/coaches'
import { decodeMatchCatalog } from '@/lib/public/matches/catalog'
import { decodePlayers } from '@/lib/public/players/players'
import { decodePlayerClubs } from '@/lib/public/clubs/clubs'

// Zbiory z rejestru (lib/public/data/registry.ts): katalog meczów + trenerzy (Polska i rywale w jednym, mały zbiór).
const DATASETS = ['match-catalog', 'coaches'] as const
// Zawodnicy, Kartki, karne w meczu, Bramki → Strzelcy: piłkarze Polski (debiut, kapitanowie, kartki, karne) — pobierani dopiero po wejściu
// na zakładkę, która ich potrzebuje.
const PLAYER_DATASETS = ['players-poland'] as const
// Kartki i Karne i ET → Karne rywala: piłkarze rywali (kartki i karne rywala) — tylko tam.
const RIVAL_DATASETS = ['players-rivals'] as const
const PLAYER_TABS = ['squad', 'cards', 'decide', 'debuts']
// Jedenastka (Zawodnicy → Wszyscy / Ulubieni): kluby piłkarzy Polski z dni meczów — tylko tam.
const CLUB_DATASETS = ['player-clubs-poland'] as const

export default function PublicCoachesTable({ version, initialSearch }: { version: number; initialSearch?: string }) {
  const { data, error } = usePublicDatasets(DATASETS, version)
  // Adres z zakładką, która potrzebuje piłkarzy — pobieranie od razu (bez czekania na efekt po pierwszym renderze).
  // Ogólne → „Też piłkarz”: Polska — piłkarze Polski, Rywale — piłkarze rywali.
  const alsoPlayer = (params: URLSearchParams) => (params.get('tab') ?? 'general') === 'general' && params.get('view') === 'alsoPlayer'
  const [playersRequested, setPlayersRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return PLAYER_TABS.includes(params.get('tab') ?? '') || (params.get('tab') === 'goals' && params.get('view') === 'scorers')
      || (alsoPlayer(params) && params.get('coachMode') !== 'rivals')
  })
  const [rivalsRequested, setRivalsRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return params.get('tab') === 'cards' || (params.get('tab') === 'decide' && params.get('view') === 'against')
      || (alsoPlayer(params) && params.get('coachMode') === 'rivals')
  })
  const [clubsRequested, setClubsRequested] = useState(() => {
    const params = new URLSearchParams(initialSearch ?? '')
    return params.get('tab') === 'squad' && params.get('as') === 'eleven'
  })
  const playersData = usePublicDatasets(PLAYER_DATASETS, version, playersRequested)
  const clubsData = usePublicDatasets(CLUB_DATASETS, version, clubsRequested)
  const requestClubs = useCallback(() => setClubsRequested(true), [])
  const playerClubs = useMemo(() => (clubsData.data ? decodePlayerClubs(clubsData.data['player-clubs-poland']) : null), [clubsData.data])
  const rivalsData = usePublicDatasets(RIVAL_DATASETS, version, rivalsRequested)
  const requestPlayers = useCallback(() => setPlayersRequested(true), [])
  const requestRivals = useCallback(() => setRivalsRequested(true), [])

  const decoded = useMemo<CoachesData | null>(() => {
    if (!data) return null
    const matches = decodeMatchCatalog(data['match-catalog'])
    return { matches, coaches: decodeCoaches(data.coaches, matches) }
  }, [data])

  const players = useMemo(
    () => (decoded && playersData.data ? decodePlayers(playersData.data['players-poland'], decoded.matches) : null),
    [decoded, playersData.data]
  )
  const rivalPlayers = useMemo(
    () => (decoded && rivalsData.data ? decodePlayers(rivalsData.data['players-rivals'], decoded.matches) : null),
    [decoded, rivalsData.data]
  )

  // Szkielet karty od razu (ten sam układ co po wczytaniu) — komunikat „Wczytywanie…” pojawia się w panelu treści.
  return (
    <PublicCoachesV2
      data={decoded}
      error={error}
      players={players}
      playersError={playersData.error}
      onPlayersNeeded={requestPlayers}
      rivalPlayers={rivalPlayers}
      rivalPlayersError={rivalsData.error}
      onRivalPlayersNeeded={requestRivals}
      playerClubs={playerClubs}
      onPlayerClubsNeeded={requestClubs}
      initialSearch={initialSearch ?? ''}
      basePath="/people"
    />
  )
}
