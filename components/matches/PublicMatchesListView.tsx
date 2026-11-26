'use client'

import { useState } from 'react'
import Link from 'next/link'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import CountryFlag from '@/components/CountryFlag'
import { GoalIcon as BallIcon } from '@/components/icons'
import {
  CalendarIcon,
  CaretRightIcon,
  PersonIcon,
  PitchIcon,
  ShirtIcon,
} from '@/components/kadra-v2/KadraV2Icons'
import { KvChevronCircle as ChevronCircle, KvDivider as Divider, KvPageHeader, KvStatsBox, KvTabs, type KvTab } from '@/components/kadra-v2/KadraV2Parts'
import {
  formatDate,
  formatInitialsAndSurname,
  getCompetitionDisplay,
  getCompetitionLevelTooltip,
  scheduledCountdownLabel,
  shouldShowMatchLevel,
} from '@/lib/matches/display'
import type { PublicMatch } from '@/lib/public/matches/catalog'
import { polandOutcome, polandResultStats, type PolandResultStats } from '@/lib/public/matches/stats'
import type { PublicMatchYearStats } from '@/lib/public/matches/yearStats'

type ActiveTab = 'matches' | 'coaches' | 'appearances' | 'goals'

type LeftFilter = {
  key: string
  label: string
  isActive: boolean
  href?: string
  onClick?: () => void
}

type PublicMatchesListViewProps = {
  title?: string
  subtitle?: string
  // null = mecze wybranego okresu jeszcze się wczytują.
  matches: PublicMatch[] | null
  fetchError: string | null
  detailBasePath: string
  maxWidthClass?: string
  displayMode?: 'all' | 'upcoming' | 'history'
  leftFilters?: LeftFilter[]
  buildMatchHref?: (match: PublicMatch) => string
  yearStats?: PublicMatchYearStats
  globalPolandStatsOverride?: PolandResultStats
}

const TABS: KvTab<ActiveTab>[] = [
  { key: 'matches', label: 'Mecze', icon: (cls) => <PitchIcon className={cls} /> },
  { key: 'coaches', label: 'Trenerzy', icon: (cls) => <PersonIcon className={cls} /> },
  { key: 'appearances', label: 'Występy', icon: (cls) => <ShirtIcon className={cls} /> },
  { key: 'goals', label: 'Gole', icon: (cls) => <BallIcon className={cls} />, keepIconColors: true },
]

function matchesWord(count: number): string {
  if (count === 1) return 'mecz'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'mecze'
  return 'meczów'
}

function WdlValue({ wins, draws, losses, className = '' }: { wins: number; draws: number; losses: number; className?: string }) {
  return (
    <span className={`font-bold tabular-nums ${className}`} title="Zwycięstwa – Remisy – Porażki">
      <span className="text-[var(--kv-win)]">{wins}</span>
      <span className="mx-1 text-[var(--kv-text-subtle)]">–</span>
      <span className="text-[var(--kv-draw)]">{draws}</span>
      <span className="mx-1 text-[var(--kv-text-subtle)]">–</span>
      <span className="text-[var(--kv-loss)]">{losses}</span>
    </span>
  )
}

function GlobalStatsBox({ stats }: { stats: PolandResultStats }) {
  const items = [
    { value: String(stats.totalMatches), label: 'Mecze', title: 'Liczba meczów' },
    { value: `${stats.wins}-${stats.draws}-${stats.losses}`, label: 'Z-R-P', title: 'Zwycięstwa-Remisy-Porażki' },
    { value: `${stats.goalsScored}–${stats.goalsConceded}`, label: 'Bramki', title: 'Bramki zdobyte – stracone' },
  ]

  return <KvStatsBox icon={<BallIcon className="h-9 w-9 shrink-0" />} items={items} />
}

function ScoreWithFlags({ match }: { match: PublicMatch }) {
  const label = match.finalScore ?? (match.status === 'SCHEDULED' ? scheduledCountdownLabel(match.date) : null)
  if (!label) return null

  const isWalkover = match.resultType === 'WALKOVER'
  const outcome = match.finalScore ? polandOutcome(match) : null
  const borderColor = !match.finalScore
    ? 'var(--kv-upcoming)'
    : outcome === 'WIN'
      ? 'var(--kv-win)'
      : outcome === 'LOSS'
        ? 'var(--kv-loss)'
        : 'var(--kv-chip-border)'

  let homeShootoutWin = false
  let awayShootoutWin = false
  const shootout = match.shootoutScore
  if (shootout) {
    const m = shootout.match(/(\d+):(\d+)/)
    if (m) {
      homeShootoutWin = Number(m[1]) > Number(m[2])
      awayShootoutWin = Number(m[2]) > Number(m[1])
    }
  }

  let homeWalkoverWin = false
  let awayWalkoverWin = false
  if (isWalkover) {
    const m = label.match(/(\d+)\s*[:\-]\s*(\d+)/)
    if (m) {
      homeWalkoverWin = Number(m[1]) > Number(m[2])
      awayWalkoverWin = Number(m[2]) > Number(m[1])
    }
  }

  const markerClass = 'absolute -top-2.5 z-10 select-none leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
  const flagClass = 'h-[22px] w-[33px] ring-1 ring-neutral-500/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_1px_rgba(0,0,0,0.6),0_1px_2px_rgba(0,0,0,0.7),0_4px_8px_rgba(0,0,0,0.45)]'

  return (
    <span className="inline-flex items-center gap-4">
      <CountryFlag fifaCode={match.homeFifa} countryName={match.homeTeamName} glossy className={flagClass} />
      <span className="group/score relative">
        {homeShootoutWin && <span className={`${markerClass} -left-3 text-[17px] text-amber-400`}>★</span>}
        {awayShootoutWin && <span className={`${markerClass} -right-3 text-[17px] text-amber-400`}>★</span>}
        {homeWalkoverWin && <span className={`${markerClass} -left-3 text-[13px] font-black text-sky-400`}>W</span>}
        {awayWalkoverWin && <span className={`${markerClass} -right-3 text-[13px] font-black text-sky-400`}>W</span>}
        <span
          className={`inline-flex min-w-[3.25rem] items-center justify-center rounded-md border-[1.5px] bg-[var(--kv-score-bg)] px-2 py-0.5 text-[14px] font-bold tabular-nums ${match.finalScore ? 'text-[var(--kv-text)]' : 'text-[var(--kv-upcoming)]'}`}
          style={{ borderColor }}
        >
          {label}
        </span>
        {(shootout || isWalkover) && (
          <span className="kv-chip pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--kv-page)] px-2 py-1 text-[11px] font-bold opacity-0 shadow-lg transition-opacity duration-150 group-hover/score:opacity-100">
            {shootout ? `Karne ${shootout}` : 'Mecz zakończony walkowerem'}
          </span>
        )}
      </span>
      <CountryFlag fifaCode={match.awayFifa} countryName={match.awayTeamName} glossy className={flagClass} />
    </span>
  )
}

function MatchRow({ match, href }: { match: PublicMatch; href: string }) {
  const competition = getCompetitionDisplay(match.competitionName)
  const showLevel = shouldShowMatchLevel(match.competitionName, match.levelName)

  return (
    <SmartPrefetchLink
      href={href}
      aria-label={`Otwórz mecz ${match.homeTeamName} - ${match.awayTeamName}`}
      className={`kv-row grid grid-cols-[6.5rem_minmax(0,1fr)_11rem_minmax(0,12rem)] items-center gap-3 py-2.5 pl-6 pr-4 text-[14px] max-md:grid-cols-[6rem_minmax(0,1fr)] max-md:gap-y-2 ${match.resultType === 'WALKOVER' ? 'opacity-70' : ''}`}
    >
      <span className="kv-chip inline-flex w-fit items-center rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums">
        {formatDate(match.date)}
      </span>
      <span className="truncate font-semibold">
        {match.homeTeamName} – {match.awayTeamName}
      </span>
      <span className="flex justify-center max-md:justify-start">
        <ScoreWithFlags match={match} />
      </span>
      <span className="flex justify-end max-md:justify-start">
        <span
          title={getCompetitionLevelTooltip(match.competitionName, match.levelName)}
          className="inline-flex max-w-full items-center gap-1.5 truncate text-[12px] font-semibold text-[var(--kv-text-muted)]"
        >
          <span className="truncate">{competition.label}</span>
          {showLevel ? (
            <>
              <span className="text-[var(--kv-text-subtle)]">/</span>
              <span className="truncate">{match.levelName}</span>
            </>
          ) : null}
        </span>
      </span>
    </SmartPrefetchLink>
  )
}

function PanelChip({ name, value }: { name: string; value: number }) {
  return (
    <span className="kv-chip inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[16px] font-semibold">
      <span>{formatInitialsAndSurname(name)}</span>
      <span className="inline-flex min-w-[2rem] justify-center rounded border border-[var(--kv-chip-border)] px-1 text-[15px] font-bold tabular-nums">
        {value}
      </span>
    </span>
  )
}

function SidebarFilter({ filter }: { filter: LeftFilter }) {
  const isUpcoming = filter.key === 'upcoming'
  const className = [
    'kv-side-item flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[16px] font-bold tabular-nums transition-colors',
    isUpcoming ? 'kv-side-item--special' : '',
    filter.isActive ? 'kv-side-item--active' : '',
  ].join(' ')
  const content = (
    <>
      {isUpcoming
        ? <CalendarIcon className="h-5 w-5 shrink-0 text-[var(--kv-green-bright)]" />
        : <CaretRightIcon className="h-2.5 w-2.5 shrink-0 text-[var(--kv-text-subtle)]" />}
      <span className="font-bold">{filter.label}</span>
    </>
  )

  return filter.href ? (
    <Link href={filter.href} className={className} aria-current={filter.isActive ? 'page' : undefined}>{content}</Link>
  ) : (
    <button type="button" onClick={filter.onClick} className={className} aria-pressed={filter.isActive}>{content}</button>
  )
}

export default function PublicMatchesListView({
  title = 'Mecze reprezentacji Polski',
  subtitle,
  matches,
  fetchError,
  detailBasePath,
  maxWidthClass = 'max-w-[74rem]',
  displayMode = 'all',
  leftFilters = [],
  buildMatchHref,
  yearStats,
  globalPolandStatsOverride,
}: PublicMatchesListViewProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('matches')

  const loadedMatches = matches ?? []
  const upcomingMatches = loadedMatches
    .filter((match) => match.status === 'SCHEDULED')
    .sort((a, b) => a.date.localeCompare(b.date))
  const completedAndOtherMatches = loadedMatches.filter((match) => match.status !== 'SCHEDULED')
  const matchesByYear = completedAndOtherMatches.reduce<Record<string, PublicMatch[]>>((acc, match) => {
    const year = match.date.slice(0, 4)
    if (!acc[year]) acc[year] = []
    acc[year].push(match)
    return acc
  }, {})
  const years = Object.keys(matchesByYear).sort((a, b) => Number(b) - Number(a))
  const globalPolandStats = globalPolandStatsOverride ?? polandResultStats(completedAndOtherMatches)
  const showUpcomingSection = displayMode !== 'history'
  const showHistorySection = displayMode !== 'upcoming'
  const visibleTabs = yearStats ? TABS : TABS.filter((tab) => tab.key === 'matches')
  const hrefFor = (match: PublicMatch) => (buildMatchHref ? buildMatchHref(match) : `${detailBasePath}/${match.id}`)

  return (
    <main className="kadra-v2 font-barlow -mb-24 min-h-screen px-4 pb-32 pt-8 sm:px-8">
      <div className={`mx-auto ${maxWidthClass}`}>
        <KvPageHeader title={title} aside={globalPolandStats.totalMatches > 0 ? <GlobalStatsBox stats={globalPolandStats} /> : null}>
          {subtitle ? <p className="mt-1 text-[17px] text-[var(--kv-text-muted)]">{subtitle}</p> : null}
        </KvPageHeader>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {leftFilters.length > 0 ? (
            <aside className="kv-panel shrink-0 rounded-2xl p-2 lg:w-[11.5rem]">
              <nav className="flex flex-wrap gap-1.5 lg:flex-col" aria-label="Okres">
                {leftFilters.map((filter) => <SidebarFilter key={filter.key} filter={filter} />)}
              </nav>
            </aside>
          ) : null}

          <div className="min-w-0 flex-1">
            <KvTabs tabs={visibleTabs} active={activeTab} onChange={setActiveTab} ariaLabel="Widok belek" />

            <section className="kv-panel space-y-2 rounded-2xl rounded-tl-none p-3 sm:p-4">
              {fetchError ? (
                <div className="rounded-lg border border-[var(--kv-loss)] px-5 py-4 text-sm text-[var(--kv-loss)]">
                  <strong className="font-semibold">Błąd pobierania danych:</strong> {fetchError}
                </div>
              ) : null}

              {!fetchError && showUpcomingSection && upcomingMatches.length > 0 ? (
                <details suppressHydrationWarning className="group overflow-hidden rounded-xl">
                  <summary className="kv-bar kv-bar--upcoming flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-4 rounded-xl px-5 py-1.5 marker:content-none">
                    <span className="font-barlow text-[22px] font-bold">Najbliższe mecze</span>
                    <span className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-2 text-[15px] text-[var(--kv-text-muted)]">
                        <PitchIcon className="h-5 w-5 text-[var(--kv-icon)]" />
                        <span className="text-[18px] font-bold tabular-nums text-[var(--kv-text)]">{upcomingMatches.length}</span>
                        {matchesWord(upcomingMatches.length)}
                      </span>
                      <ChevronCircle />
                    </span>
                  </summary>
                  <div className="mt-1 overflow-hidden rounded-b-xl">
                    {upcomingMatches.map((match) => <MatchRow key={match.id} match={match} href={hrefFor(match)} />)}
                  </div>
                </details>
              ) : null}

              {!fetchError && matches === null ? (
                <div className="px-6 py-16 text-center text-[var(--kv-text-muted)]">Wczytywanie meczów…</div>
              ) : null}

              {!fetchError && matches !== null && matches.length === 0 && displayMode !== 'upcoming' ? (
                <div className="px-6 py-16 text-center text-[var(--kv-text-muted)]">Brak meczów w bazie danych.</div>
              ) : null}

              {loadedMatches.length > 0 && showHistorySection ? (
                <>
                  {years.length === 0 ? (
                    <div className="px-4 py-5 text-sm text-[var(--kv-text-muted)]">Brak meczów poza zaplanowanymi na tej stronie.</div>
                  ) : null}
                  {years.map((year) => {
                    const stats = polandResultStats(matchesByYear[year])
                    const panelItems = activeTab === 'coaches'
                      ? yearStats?.coaches[year]
                      : activeTab === 'appearances'
                        ? yearStats?.appearances[year]
                        : activeTab === 'goals'
                          ? yearStats?.scorers[year]
                          : undefined

                    return (
                      <details key={year} suppressHydrationWarning className="group overflow-hidden rounded-xl">
                        <summary className="kv-bar flex min-h-[48px] cursor-pointer list-none items-center gap-4 rounded-xl px-5 py-1.5 marker:content-none group-open:rounded-b-none">
                          <span className="w-[4.5rem] shrink-0 font-barlow text-[23px] font-bold tabular-nums">{year}</span>

                          {activeTab === 'matches' ? (
                            <span className="ml-auto flex flex-wrap items-center justify-end gap-x-5 gap-y-1">
                              <span className="inline-flex w-[8rem] items-center justify-end gap-2 text-[14px] text-[var(--kv-text-muted)]">
                                <PitchIcon className="h-6 w-6 text-[var(--kv-icon)]" />
                                <span className="text-[18px] font-bold tabular-nums text-[var(--kv-text)]">{stats.totalMatches}</span>
                                <span className="w-[3.2rem]">{matchesWord(stats.totalMatches)}</span>
                              </span>
                              <Divider className="h-6" />
                              <WdlValue wins={stats.wins} draws={stats.draws} losses={stats.losses} className="w-[5.5rem] text-center text-[18px]" />
                              <Divider className="h-6" />
                              <span className="inline-flex w-[6.5rem] items-center gap-2" title="Bramki zdobyte – stracone">
                                <BallIcon className="h-6 w-6" />
                                <span className="text-[18px] font-bold tabular-nums">{stats.goalsScored} – {stats.goalsConceded}</span>
                              </span>
                            </span>
                          ) : (
                            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5 pr-12">
                              {panelItems?.map((item) => <PanelChip key={`${year}-${activeTab}-${item.personId}`} name={item.name} value={item.value} />)}
                            </span>
                          )}

                          <ChevronCircle />
                        </summary>
                        <div className="overflow-hidden rounded-b-xl border-x border-b border-[var(--kv-bar-border)]">
                          {matchesByYear[year].map((match) => <MatchRow key={match.id} match={match} href={hrefFor(match)} />)}
                        </div>
                      </details>
                    )
                  })}
                </>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
