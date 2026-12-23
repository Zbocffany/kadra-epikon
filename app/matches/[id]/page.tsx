import { notFound } from 'next/navigation'
import MatchReadOnlyPage from '@/components/matches/MatchReadOnlyPage'
import { getPublicMatchDetails, getPublicMatchEvents, getPublicMatchParticipants, getPublicPolandPlayerMiniStats } from '@/lib/db/matches'
import { getAdminCityDetails } from '@/lib/db/cities'
import { getAdminStadiumDetails, getStadiumNamePeriods } from '@/lib/db/stadiums'
import { stadiumNamesOn } from '@/lib/stadiums/stadiumName'

type Params = Promise<{ id: string }>
type SearchParams = Promise<{ from?: string | string[] | undefined }>

function formatDate(dateStr: string) {
  const [year, month, day] = dateStr.split('-')
  return `${day}.${month}.${year}`
}

function parseSingleSearchParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function getSafeBackHref(value: string | undefined): string {
  if (!value) return '/matches'
  if (!value.startsWith('/') || value.startsWith('//')) return '/matches'
  return value
}

function buildStadiumSummary(stadiumName: string | null, stadiumCityName: string | null, fallbackCityName: string | null) {
  const cityName = stadiumCityName ?? fallbackCityName
  if (!stadiumName) return cityName

  if (!cityName) return stadiumName

  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  return normalize(stadiumName).includes(normalize(cityName)) ? stadiumName : `${stadiumName} (${cityName})`
}

export default async function PublicMatchDetailsPage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const { id } = await params
  const resolvedSearchParams = await searchParams
  const backHref = getSafeBackHref(parseSingleSearchParam(resolvedSearchParams.from))
  const match = await getPublicMatchDetails(id)

  if (!match) {
    notFound()
  }

  const [participants, events, polandPlayerMiniStats, cityDetails, stadiumDetails, stadiumPeriods] = await Promise.all([
    getPublicMatchParticipants(match),
    getPublicMatchEvents(match.id),
    getPublicPolandPlayerMiniStats(match),
    match.match_city_id ? getAdminCityDetails(match.match_city_id) : Promise.resolve(null),
    match.match_stadium_id ? getAdminStadiumDetails(match.match_stadium_id) : Promise.resolve(null),
    match.match_stadium_id ? getStadiumNamePeriods(match.match_stadium_id) : Promise.resolve([]),
  ])

  const matchDateTimeLabel = `${formatDate(match.match_date)}${match.match_time ? ` ${match.match_time.slice(0, 5)}` : ''}`
  // Nazwa stadionu z dnia meczu (103): „Nepstadion (Budapeszt) · dziś Puskas Ferenc Stadion”, z uwagą o obiekcie.
  const stadiumNames = stadiumDetails?.name
    ? stadiumNamesOn({ name: stadiumDetails.name, shortName: stadiumDetails.short_name }, stadiumPeriods, match.match_date)
    : null
  const stadiumBase = buildStadiumSummary(
    stadiumNames?.name ?? null,
    stadiumDetails?.city_name ?? null,
    cityDetails?.city_name ?? null,
  )
  const stadiumExtras = [
    stadiumNames && stadiumNames.name !== stadiumDetails?.name ? `dziś ${stadiumDetails?.name}` : null,
    stadiumNames?.note ?? null,
  ].filter((text): text is string => Boolean(text))
  const stadiumSummary = stadiumBase && stadiumExtras.length > 0 ? `${stadiumBase} · ${stadiumExtras.join(' · ')}` : stadiumBase

  return (
    <MatchReadOnlyPage
      match={match}
      participants={participants}
      events={events}
      polandPlayerMiniStats={polandPlayerMiniStats}
      backHref={backHref}
      backLabel={backHref === '/' || backHref.startsWith('/?') ? 'Powrót do strony głównej' : 'Powrót do listy meczów'}
      competitionName={match.competition_name}
      matchDateTimeLabel={matchDateTimeLabel}
      stadiumSummary={stadiumSummary}
    />
  )
}