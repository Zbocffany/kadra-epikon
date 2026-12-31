'use client'

// Jedenastka (forma prezentacji `eleven`, pomysł testerów 2026-12-21): najczęściej grający Polacy zestawu meczów
// w formacji, w której Polska najczęściej zaczynała (liczenie — lib/public/players/bestEleven.ts).
//
// - Komputer: boisko poziome (bramkarz z lewej, atak w prawo), pod nim rezerwowi i pole szczegółów.
// - Telefon: boisko pionowe (bramkarz na dole); linie z 4+ zawodnikami — co drugi przesunięty (podpisy się nie nachodzą).
// - Liczba meczów zawodnika w zestawie — w kółku na prawym ramieniu koszulki (uwaga użytkownika 2026-12-31: cyfra na
//   piersi wyglądała jak numer na koszulce), pod koszulką inicjał i nazwisko oraz gole. Najechanie / dotyk / fokus —
//   szczegóły (z klubami z dni meczów): zawodnik z boiska — karta obok niego (telefon — nad nim albo pod nim),
//   rezerwowy — pole pod boiskiem.
// - Przełącznik grup (Wg lat, Wg dekad, Wg rozgrywek, trenerzy): ‹ › i strzałki ← → na klawiaturze, nazwa grupy —
//   kliknięcie zamienia ją w pole wyszukiwania z podpowiedziami (bez polskich znaków), Play — tylko grupy w kolejności
//   czasu (lata, dekady, trenerzy): co 2,5 s następna, od bieżącej (z najnowszej — od najstarszej), stop na końcu i po
//   kliknięciu przełącznika; najechanie na zawodnika wstrzymuje.
// - Zawodnicy mają klucz osoby: zostający płynnie zmieniają miejsce, nowi pojawiają się, odchodzący znikają
//   (bez animacji przy „ogranicz ruch” w systemie). Ruch — właściwość `translate` w jednostkach boiska (cqw / cqh,
//   boisko jest kontenerem `container-type: size`): przeglądarka przesuwa gotowe warstwy bez przeliczania układu.
//   Wcześniej `left` / `top` (2026-12-21, uwaga użytkownika „nie jest płynny”): co klatkę układ i malowanie koszulek
//   z cieniem nad obrazem boiska — ok. 30 klatek na sekundę zamiast 60.
// - Jedenastka rywala (`team="rival"`, Rywale → Zawodnicy, 2026-12-29): zawodnicy rywala z meczów z Polską — koszulka
//   w szarości (grafika jest w barwach Polski), bez klubów (decyzja użytkownika: bez doczytywania klubów rywali).
// - Flaga reprezentacji przy nazwisku (`teamOf`, Miasta i stadiony → Zawodnicy rywali, 2026-12-31): jedenastka rywali
//   na stadionie łączy zawodników różnych drużyn — flaga na boisku i u rezerwowych (bez dymku, nazwa — w szczegółach).
// - Same jedynki (nikt w zestawie nie zagrał dwa razy; decyzja użytkownika 2026-12-31): nie ma najczęściej grających,
//   więc zamiast zawodników na pustym boisku (ta sama wielkość — nic nie skacze) napis w ramce jak podpisy; przy jednym
//   meczu — ten mecz ze skrótem do jego strony. Słowa napisu podaje karta (`singles`); bez formacji i rezerwowych.

import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import CountryFlag from '@/components/CountryFlag'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import { GoalIcon } from '@/components/icons'
import { PeopleIcon, SearchIcon } from '@/components/kadra-v2/KadraV2Icons'
import { useKvDesktop } from '@/components/kadra-v2/KadraV2Presentation'
import { infoTooltip } from '@/components/kadra-v2/KadraV2Tooltip'
import { clubNameOn } from '@/lib/clubs/clubName'
import type { PlayerClubs } from '@/lib/public/clubs/clubs'
import { formatNumber, normalizeText, pluralPl } from '@/lib/public/format'
import { shortDisplayName, displayName } from '@/lib/public/people'
import type { PlayerPosition } from '@/lib/public/players/players'
import { ELEVEN_LINES, type BestEleven, type ElevenPlayer, type ElevenTeam } from '@/lib/public/players/bestEleven'
import type { PublicMatch } from '@/lib/public/matches/catalog'

const POSITION_WORDS: Record<PlayerPosition, string> = { GK: 'bramkarz', DEF: 'obrońca', MID: 'pomocnik', ATT: 'napastnik' }

// Środki linii na boisku (procent długości boiska od własnej bramki); pionowe — bramkarz wyżej (podpis pod koszulką).
const LINE_DEPTH: Record<PlayerPosition, number> = { GK: 7, DEF: 28, MID: 53, ATT: 78 }
const LINE_DEPTH_VERTICAL: Record<PlayerPosition, number> = { GK: 12, DEF: 31, MID: 55, ATT: 79 }

// Play: czas na jedną grupę i czas znikania odchodzących zawodników (jak w CSS: kv-eleven-out).
const PLAY_STEP_MS = 2500
const LEAVE_MS = 400

type Spot = { entry: ElevenPlayer, along: number, across: number }

// Reprezentacja zawodnika (flaga przy nazwisku) — nazwa i kod FIFA; null — bez flagi.
export type KvElevenTeamFlag = { name: string, fifa: string | null }
export type KvElevenTeamOf = (entry: ElevenPlayer) => KvElevenTeamFlag | null

function spotsOf(eleven: BestEleven, vertical: boolean): Spot[] {
  const spots: Spot[] = []
  for (const line of ['GK', 'DEF', 'MID', 'ATT'] as const) {
    const players = eleven.lines[line]
    const n = players.length
    players.forEach((entry, index) => {
      // Szerokość boiska 9–91% (pionowe: 8–92%). Gęsta linia — co drugi o krok do przodu, żeby podpisy się nie
      // nachodziły: telefon od 4 w linii (od 5 — większy krok: gole wysuniętego nie wchodzą na koszulkę sąsiada),
      // komputer od 5 (np. 3-5-2, 3-6-1).
      const [lo, hi] = vertical ? [8, 92] : [9, 91]
      const across = lo + ((hi - lo) * (index + 0.5)) / n
      const step = vertical ? (n >= 5 ? 6.5 : n >= 4 ? 4.5 : 0) : (n >= 5 ? 4.5 : 0)
      const stagger = index % 2 === 0 ? -step : step
      spots.push({ entry, along: (vertical ? LINE_DEPTH_VERTICAL : LINE_DEPTH)[line] + stagger, across })
    })
  }
  return spots
}

// Punkt zawodnika (środek koszulki) — przesunięcie od lewego górnego rogu boiska w jego jednostkach (1cqw = 1% szerokości,
// 1cqh = 1% wysokości), minus połowa szerokości przycisku i połowa wysokości koszulki.
// Punkt zawodnika w procentach szerokości i wysokości boiska (od lewego górnego rogu).
function spotPoint(spot: Spot, vertical: boolean): [number, number] {
  return vertical ? [spot.across, 100 - spot.along] : [spot.along, spot.across]
}

function spotStyle(spot: Spot, vertical: boolean, shirtHeight: number): CSSProperties {
  const [x, y] = spotPoint(spot, vertical)
  return { translate: `calc(${x.toFixed(2)}cqw - 50%) calc(${y.toFixed(2)}cqh - ${(shirtHeight / 2).toFixed(1)}px)` }
}

// Grafiki od użytkownika (2026-12-21; oryginały przeskalowane do WebP): boisko z góry 1600 × 975 (105 : 64) i obrócone
// na telefon, koszulka Polski z przezroczystym tłem 320 × 350 (od 2026-12-31 bez liczby — mecze w kółku na ramieniu).
const PITCH_IMAGE = { horizontal: '/boisko/pitch.webp', vertical: '/boisko/pitch-vertical.webp' }
const SHIRT_IMAGE = '/boisko/shirt.webp'
const SHIRT_RATIO = 350 / 320

function Pitch({ vertical }: { vertical: boolean }) {
  return (
    // Zwykły <img>: statyczna grafika z /public — optymalizacja next/image nic nie daje, a liczy się do limitu Vercela.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={vertical ? PITCH_IMAGE.vertical : PITCH_IMAGE.horizontal} alt="" aria-hidden className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} />
  )
}

// Koszulka rywala — ta sama grafika w szarości (biała z szarym pasem zamiast czerwonego).
const RIVAL_SHIRT_FILTER = 'grayscale(1)'

// Koszulka z liczbą meczów w kółku na prawym ramieniu (ciemne jak ramka z nazwiskiem; wysunięte trochę poza koszulkę —
// czyta się jak licznik, nie numer zawodnika). Wielkość kółka z szerokości koszulki, najmniej 14 px (rezerwowi).
function Shirt({ value, width, rival = false }: { value: number, width: number, rival?: boolean }) {
  const badge = Math.max(14, Math.round(width * 0.46))
  return (
    <span className="relative block drop-shadow-[0_3px_4px_rgba(0,0,0,0.5)]" style={{ width, height: width * SHIRT_RATIO }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SHIRT_IMAGE} alt="" aria-hidden className="block h-full w-full select-none" draggable={false} style={rival ? { filter: RIVAL_SHIRT_FILTER } : undefined} />
      <span
        className="absolute flex items-center justify-center rounded-full border border-white/40 font-barlow font-bold leading-none tabular-nums text-[#ffffff]"
        style={{
          background: 'var(--kv-pitch-label-bg)',
          height: badge,
          minWidth: badge,
          padding: `0 ${Math.round(badge * 0.2)}px`,
          fontSize: Math.round(badge * 0.68),
          top: -Math.round(badge * 0.22),
          right: -Math.round(badge * 0.38),
        }}
      >
        {value}
      </span>
    </span>
  )
}

// Wielkość zawodnika: telefon (boisko pionowe) i trzy wielkości na komputerze — według szerokości boiska (laptop z panelem
// filtrów ma boisko ok. 620 px: przy pełnej wielkości podpisy 5 pomocników się nachodziły).
type FigureSize = 'phone' | 'small' | 'medium' | 'large'
const SHIRT_WIDTH: Record<FigureSize, number> = { phone: 32, small: 36, medium: 42, large: 50 }
const LABEL_CLASS: Record<FigureSize, string> = {
  phone: 'max-w-[5.8rem] px-1 py-[1px] text-[11px]',
  small: 'max-w-[9.5rem] gap-1.5 px-2 py-[1px] text-[13px]',
  medium: 'max-w-[11rem] gap-2 px-2 py-0.5 text-[14px]',
  large: 'max-w-[13rem] gap-2 px-2.5 py-0.5 text-[15px]',
}
const GOAL_ICON_CLASS: Record<FigureSize, string> = { phone: 'h-3 w-3', small: 'h-[13px] w-[13px]', medium: 'h-[14px] w-[14px]', large: 'h-[15px] w-[15px]' }
// Flaga w ramce z nazwiskiem; telefon — ramka bez odstępu między elementami, więc margines przy fladze.
const FLAG_CLASS: Record<FigureSize, string> = { phone: 'h-[8px] w-[12px]', small: 'h-[10px] w-[15px]', medium: 'h-[11px] w-[16px]', large: 'h-[12px] w-[18px]' }

// Flaga przy nazwisku (bez dymku — reprezentacja jest w szczegółach zawodnika).
function TeamFlag({ team, className, wrapClass = '' }: { team: KvElevenTeamFlag | null, className: string, wrapClass?: string }) {
  if (!team) return null
  return <span className={`flex shrink-0 items-center ${wrapClass}`}><CountryFlag fifaCode={team.fifa} countryName={team.name} tooltip="" className={className} /></span>
}

function figureSizeOf(vertical: boolean, pitchWidth: number): FigureSize {
  if (vertical) return 'phone'
  // Przed pierwszym pomiarem — pełna wielkość (szeroki ekran to najczęstszy przypadek).
  if (pitchWidth && pitchWidth < 700) return 'small'
  if (pitchWidth && pitchWidth < 880) return 'medium'
  return 'large'
}

// Zawodnik na boisku: koszulka z liczbą meczów (kółko na ramieniu), ramka z nazwiskiem; gole — na komputerze w ramce (mniej miejsca
// w pionie), na telefonie z prawej strony, przy dole koszulki (wąsko w poziomie, a pod ramką wchodziły na koszulkę zawodnika
// z linii niżej). Gole poza układem przycisku — środek zostaje na koszulce.
function Figure({ entry, size, highlighted, rival, team }: { entry: ElevenPlayer, size: FigureSize, highlighted: boolean, rival: boolean, team: KvElevenTeamFlag | null }) {
  const vertical = size === 'phone'
  return (
    <>
      <span className={`relative transition-transform duration-150 ${highlighted ? 'scale-110' : ''}`}>
        <Shirt value={entry.apps} width={SHIRT_WIDTH[size]} rival={rival} />
        {vertical && entry.goals > 0 ? (
          // Przy dole koszulki: na wysokości środka wchodziły na ramkę sąsiada z wysuniętego rzędu (gęsta linia, 360 px).
          <span className="absolute bottom-0 left-full ml-0.5 flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-[#ffffff] [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]">
            <GoalIcon className="h-3 w-3" />
            {formatNumber(entry.goals)}
          </span>
        ) : null}
      </span>
      <span
        className={`mt-0.5 flex max-w-full items-center rounded-md border border-white/25 font-semibold leading-tight text-[#ffffff] shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${LABEL_CLASS[size]}`}
        style={{ background: 'var(--kv-pitch-label-bg)' }}
      >
        <TeamFlag team={team} className={FLAG_CLASS[size]} wrapClass={vertical ? 'mr-1' : ''} />
        <span className="truncate">{shortDisplayName(entry.player)}</span>
        {!vertical && entry.goals > 0 ? (
          <span className="flex shrink-0 items-center gap-1 border-l border-white/25 pl-2 tabular-nums">
            <GoalIcon className={GOAL_ICON_CLASS[size]} />
            {formatNumber(entry.goals)}
          </span>
        ) : null}
      </span>
    </>
  )
}

const goalsLabel = (goals: number) => `${formatNumber(goals)} ${pluralPl(goals, 'gol', 'gole', 'goli')}`
const appsLabel = (apps: number) => `${formatNumber(apps)} ${pluralPl(apps, 'mecz', 'mecze', 'meczów')}`
const formatDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`

// Kluby zawodnika w meczach zestawu: nazwa z dnia meczu (dawne nazwy — jak na karcie Kluby), od pierwszego klubu,
// z liczbą meczów w każdym. Mecz bez wpisanego klubu — pominięty.
function clubsOf(entry: ElevenPlayer, clubs: PlayerClubs): Array<{ name: string, apps: number }> {
  const byName = new Map<string, number>()
  for (const match of entry.matches) {
    const club = clubs.clubOf(entry.player.id, match.idx)
    if (!club) continue
    const name = clubNameOn(club.name, club.periods, match.date)
    byName.set(name, (byName.get(name) ?? 0) + 1)
  }
  return [...byName].map(([name, apps]) => ({ name, apps }))
}

// Szczegóły zawodnika: `card` — karta obok zawodnika z boiska (wąska, fakty w osobnych wierszach), inaczej pole pod
// boiskiem (rezerwowi; szerokie — trzy wiersze). `clubs` undefined — bez linijki klubów (jedenastka rywala).
function Details({ entry, clubs, team, card = false }: { entry: ElevenPlayer, clubs: PlayerClubs | null | undefined, team: KvElevenTeamFlag | null, card?: boolean }) {
  const strong = (value: ReactNode) => <span className="font-semibold tabular-nums text-[var(--kv-text)]">{value}</span>
  const others = (['GK', 'DEF', 'MID', 'ATT'] as const)
    .filter((line) => line !== entry.position && entry.byPosition[line] > 0)
    .map((line) => `${POSITION_WORDS[line]} ${entry.byPosition[line]}`)
  const clubList = clubs ? clubsOf(entry, clubs) : null
  const position = <>{POSITION_WORDS[entry.position]}{others.length ? ` (też ${others.join(', ')})` : ''}{' · '}{entry.rank}. w kolejności</>
  const apps = <>{strong(appsLabel(entry.apps))} (w 1. składzie {strong(entry.starts)}) · {strong(formatNumber(entry.minutes))} min</>
  const goals = (
    <>
      {strong(goalsLabel(entry.goals))}{entry.apps && entry.goals ? <> ({strong((entry.goals / entry.apps).toFixed(2).replace('.', ','))} na mecz)</> : null}
      {' · '}{strong(entry.assists)} {pluralPl(entry.assists, 'asysta', 'asysty', 'asyst')}
      {entry.captain ? <> · kapitan {strong(entry.captain)}</> : null}
    </>
  )
  const period = entry.first === entry.last ? formatDate(entry.first.date) : `${formatDate(entry.first.date)} – ${formatDate(entry.last.date)}`
  const clubLine = clubs === undefined ? null : clubList === null ? 'Kluby: wczytywanie…' : clubList.length ? (
    <>
      {clubList.length === 1 ? 'Klub: ' : 'Kluby: '}
      {clubList.map((club, index) => (
        <span key={club.name}>
          {index ? ', ' : ''}
          <span className="font-semibold text-[var(--kv-text)]">{club.name}</span>
          {clubList.length > 1 ? <> ({strong(club.apps)})</> : null}
        </span>
      ))}
    </>
  ) : null
  if (card) {
    return (
      <div className="flex flex-col gap-0.5 text-[var(--kv-text-muted)]">
        <div className="text-[14px] font-semibold leading-tight text-[var(--kv-text)]">{displayName(entry.player)}</div>
        {team ? <div className="flex items-center gap-1.5"><TeamFlag team={team} className="h-[11px] w-[16px]" />{team.name}</div> : null}
        <div>{position}</div>
        <div className="mt-1">{apps}</div>
        <div>{goals}</div>
        <div>{period}</div>
        {clubLine ? <div className="mt-1">{clubLine}</div> : null}
      </div>
    )
  }
  return (
    <div className="text-[var(--kv-text-muted)]">
      <div><span className="font-semibold text-[var(--kv-text)]">{displayName(entry.player)}</span>{team ? ` · ${team.name}` : ''}{' · '}{position}</div>
      <div className="text-[12.5px]">{apps}{' · '}{goals}{' · '}{period}</div>
      {clubLine ? <div className="text-[12.5px]">{clubLine}</div> : null}
    </div>
  )
}

// Karta szczegółów zawodnika z boiska (uwaga użytkownika 2026-12-22: pole pod boiskiem było daleko od zawodnika) —
// położenie w pikselach boiska. Komputer: obok zawodnika (lewa część boiska — z prawej, prawa — z lewej; gdy się nie
// mieści, druga strona), w pionie na wysokości zawodnika. Telefon (wąskie boisko): na całą szerokość, pod zawodnikiem
// w górnej połowie, nad nim w dolnej. Zawsze w granicach boiska; reszta zawodników i tak jest przygaszona.
const CARD_GAP = 10
const CARD_MARGIN = 6

function cardPosition(box: {
  pitchWidth: number, pitchHeight: number, x: number, y: number, shirtHeight: number,
  figureWidth: number, figureHeight: number, cardWidth: number, cardHeight: number, vertical: boolean,
}): { left: number, top: number } {
  const { pitchWidth, pitchHeight, x, y, shirtHeight, figureWidth, figureHeight, cardWidth, cardHeight, vertical } = box
  const clamp = (value: number, lo: number, hi: number) => Math.min(Math.max(value, lo), Math.max(lo, hi))
  const figureTop = y - shirtHeight / 2
  const pick = (preferFirst: boolean, first: number, firstFits: boolean, second: number, secondFits: boolean) =>
    preferFirst ? (firstFits || !secondFits ? first : second) : (secondFits || !firstFits ? second : first)
  if (vertical) {
    const below = figureTop + figureHeight + CARD_GAP
    const above = figureTop - CARD_GAP - cardHeight
    const top = pick(y < pitchHeight / 2, below, below + cardHeight <= pitchHeight - CARD_MARGIN, above, above >= CARD_MARGIN)
    return { left: (pitchWidth - cardWidth) / 2, top: clamp(top, CARD_MARGIN, pitchHeight - cardHeight - CARD_MARGIN) }
  }
  const right = x + figureWidth / 2 + CARD_GAP
  const left = x - figureWidth / 2 - CARD_GAP - cardWidth
  const side = pick(x < pitchWidth / 2, right, right + cardWidth <= pitchWidth - CARD_MARGIN, left, left >= CARD_MARGIN)
  return {
    left: clamp(side, CARD_MARGIN, pitchWidth - cardWidth - CARD_MARGIN),
    top: clamp(figureTop + figureHeight / 2 - cardHeight / 2, CARD_MARGIN, pitchHeight - cardHeight - CARD_MARGIN),
  }
}

// ---------------------------------------------------------------------------
// Same jedynki — napis zamiast zawodników
// ---------------------------------------------------------------------------

// Słowa napisu (karta): `many` — zdanie przy kilku meczach („Każdy zawodnik rywali zagrał na tym stadionie tylko raz”),
// `one` — początek przy jednym meczu („Jeden mecz na tym stadionie”), dalej mecz i skrót „Mecz →”.
export type KvElevenSingles = { many: string, one: string }
const DEFAULT_SINGLES: KvElevenSingles = { many: 'Każdy zawodnik zagrał w tych meczach tylko raz', one: 'Jeden mecz' }

const matchText = (match: PublicMatch) =>
  `${match.homeTeamName} – ${match.awayTeamName} ${match.finalScore ?? '–'}${match.shootoutScore ? ` (karne ${match.shootoutScore})` : ''}`

function SinglesNote({ words, match, vertical }: { words: KvElevenSingles, match: PublicMatch | null, vertical: boolean }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4">
      <div
        className={`flex max-w-[30rem] flex-col items-center gap-1 rounded-lg border border-white/25 px-4 py-2.5 text-center leading-snug text-[#ffffff] shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${vertical ? 'text-[13.5px]' : 'text-[15px]'}`}
        style={{ background: 'var(--kv-pitch-label-bg)' }}
        role="status"
      >
        {match ? (
          <>
            <span className="font-semibold">{words.one}</span>
            <span className="text-[13px] text-[#c3cad2]">{matchText(match)} · {formatDate(match.date)}</span>
            <SmartPrefetchLink href={`/matches/${match.id}`} className="text-[13.5px] font-semibold text-[#4ade80] hover:underline">
              Mecz →
            </SmartPrefetchLink>
          </>
        ) : (
          <>
            <span className="font-semibold">{words.many}</span>
            <span className="text-[13px] text-[#c3cad2]">Nie ma najczęściej grających.</span>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Przełącznik grup
// ---------------------------------------------------------------------------

export type KvElevenGroup = {
  key: string
  // Nazwa na przełączniku: „2024”, „1990–1999”, „Michał Probierz”, „Liga Narodów”.
  label: string
  // Dopisek przy nazwie (komputer), np. lata trenera „2023–2026”.
  sub?: string
  // Dodatkowe słowa wyszukiwania (lata dekady, lata trenera) — poza nazwą.
  search?: string
  // Punkt odniesienia z prawej strony przełącznika (uwaga użytkownika 2026-12-21): mecze grupy i gole Polski w nich —
  // te same liczby co w tabeli (Mecze, bramki „+”; w zakresie filtrów).
  matches?: number
  goals?: number
}

export type KvElevenGroups = {
  // Kolejność przełącznika: lata, dekady i trenerzy — od najstarszych; rozgrywki — jak w tabeli.
  list: readonly KvElevenGroup[]
  active: string
  onChange: (key: string) => void
  // Play — tylko grupy w kolejności czasu.
  chronological: boolean
  // Podpisy przycisków i pola: „Poprzedni rok”, „Następny rok”, „Wpisz rok…”; Play: „kolejne lata”.
  prevLabel: string
  nextLabel: string
  placeholder: string
  playLabel?: string
  // Czyje gole przy liczbach grupy i opis w dymku (na start Polska; Kluby — zawodnicy klubu, 2026-12-27).
  goalsOf?: string
  goalsTitle?: string
  matchesTitle?: string
}

function ArrowIcon({ dir }: { dir: 'prev' | 'next' }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === 'prev' ? 'M14.5 6l-6 6 6 6' : 'M9.5 6l6 6-6 6'} />
    </svg>
  )
}

function PlayPauseIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[16px] w-[16px]" fill="currentColor" aria-hidden>
      {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z" />}
    </svg>
  )
}

const CONTROL_CLASS = 'kv-chip flex h-9 shrink-0 items-center justify-center rounded-md text-[var(--kv-text)] outline-none transition-colors focus-visible:border-[var(--kv-green-bright)] disabled:cursor-default disabled:opacity-35'

function matchesQuery(group: KvElevenGroup, tokens: readonly string[]): boolean {
  if (!tokens.length) return true
  const haystack = normalizeText(`${group.label} ${group.sub ?? ''} ${group.search ?? ''}`)
  return tokens.every((token) => haystack.includes(token))
}

function ElevenSwitcher({
  groups,
  playing,
  onPlayingChange,
  onSearchOpenChange,
}: {
  groups: KvElevenGroups
  playing: boolean
  onPlayingChange: (playing: boolean) => void
  onSearchOpenChange: (open: boolean) => void
}) {
  const { list, active, onChange } = groups
  const index = Math.max(0, list.findIndex((group) => group.key === active))
  const current = list[index]
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const listRef = useRef<HTMLDivElement | null>(null)
  const listId = useId()

  const tokens = useMemo(() => normalizeText(query).split(/\s+/).filter(Boolean), [query])
  const options = useMemo(() => list.filter((group) => matchesQuery(group, tokens)), [list, tokens])
  const highlighted = Math.min(highlight, Math.max(options.length - 1, 0))

  // Wybrana strzałkami podpowiedź zawsze widoczna w przewijanej liście.
  useEffect(() => {
    if (editing) listRef.current?.querySelector(`[data-eleven-option="${highlighted}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [editing, highlighted])

  function open() {
    onPlayingChange(false)
    setQuery('')
    // Na start podświetlona bieżąca grupa (lista od razu przewinięta w jej miejsce).
    setHighlight(index)
    setEditing(true)
    onSearchOpenChange(true)
  }
  function close() {
    setEditing(false)
    onSearchOpenChange(false)
  }
  function choose(key: string) {
    close()
    if (key !== active) onChange(key)
  }
  function step(delta: number) {
    onPlayingChange(false)
    const next = list[index + delta]
    if (next) onChange(next.key)
  }

  // Strzałki ← → na klawiaturze: poprzednia / następna grupa (poza polami tekstowymi i bez klawiszy z modyfikatorem).
  const onWindowKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const target = event.target as HTMLElement | null
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onWindowKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  function onInputKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlight(Math.min(highlighted + 1, options.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlight(Math.max(highlighted - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = options[highlighted]
      if (option) choose(option.key)
    }
  }

  const atStart = index === 0
  const atEnd = index >= list.length - 1
  const totals = current && current.matches !== undefined ? (
    <span
      className="whitespace-nowrap text-[13px] text-[var(--kv-text-muted)]"
      data-tooltip={`${current.label}, w zakresie filtrów:\n${groups.matchesTitle ?? 'mecze'} — ${formatNumber(current.matches)}${current.goals !== undefined ? `\n${groups.goalsTitle ?? 'gole strzelone przez Polskę'} — ${formatNumber(current.goals)}` : ''}`}
    >
      <span className="font-barlow text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{formatNumber(current.matches)}</span>
      {' '}{pluralPl(current.matches, 'mecz', 'mecze', 'meczów')}
      {current.goals !== undefined ? (
        <>
          {' · '}
          <span className="font-barlow text-[17px] font-bold tabular-nums text-[var(--kv-text)]">{formatNumber(current.goals)}</span>
          {' '}{pluralPl(current.goals, 'gol', 'gole', 'goli')} {groups.goalsOf ?? 'Polski'}
        </>
      ) : null}
    </span>
  ) : null
  // Komputer (od 1024 px): przełącznik na środku, liczby grupy w prawym rogu; węższy ekran — liczby pod przełącznikiem.
  return (
    <div className="mb-2 px-1 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-3">
      <span aria-hidden className="max-lg:hidden" />
      <div className="flex items-center justify-center gap-1.5">
        <button type="button" className={`${CONTROL_CLASS} w-9`} onClick={() => step(-1)} disabled={atStart} aria-label={groups.prevLabel} {...infoTooltip(`${groups.prevLabel} (klawisz ←)`, undefined, null)}>
          <ArrowIcon dir="prev" />
        </button>
        <div className="relative w-[17rem] min-w-0 max-w-full">
          {editing ? (
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setHighlight(0)
              }}
              onKeyDown={onInputKey}
              onBlur={close}
              placeholder={groups.placeholder}
              aria-label={groups.placeholder}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={options[highlighted] ? `${listId}-${highlighted}` : undefined}
              className="kv-chip h-9 w-full rounded-md px-3 text-[15px] font-semibold text-[var(--kv-text)] outline-none focus:border-[var(--kv-green-bright)] placeholder:font-normal placeholder:text-[var(--kv-text-subtle)]"
            />
          ) : (
            <button
              type="button"
              className={`${CONTROL_CLASS} w-full gap-2 px-3`}
              onClick={open}
              {...infoTooltip(`${current?.label ?? ''} — kliknij, aby wpisać inną nazwę albo wybrać z listy`, undefined, null)}
              aria-label={`${current?.label ?? ''} — zmień`}
            >
              <span className="truncate text-[16px] font-bold">{current?.label}</span>
              {current?.sub ? <span className="shrink-0 text-[12.5px] text-[var(--kv-text-muted)] max-md:hidden">{current.sub}</span> : null}
              <SearchIcon className="h-[15px] w-[15px] shrink-0 text-[var(--kv-text-subtle)]" />
            </button>
          )}
          {editing ? (
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-md border border-[var(--kv-bar-border)] py-1 shadow-[0_12px_28px_rgba(0,0,0,0.35)]"
              style={{ background: 'var(--kv-page)' }}
            >
              {options.length === 0 ? (
                <div className="px-3 py-1.5 text-[13.5px] text-[var(--kv-text-muted)]">Brak — spróbuj inaczej.</div>
              ) : options.map((group, optionIndex) => (
                <button
                  key={group.key}
                  id={`${listId}-${optionIndex}`}
                  type="button"
                  role="option"
                  aria-selected={optionIndex === highlighted}
                  data-eleven-option={optionIndex}
                  // Kursor zostaje w polu — kliknięcie nie zamyka listy przed wyborem.
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setHighlight(optionIndex)}
                  onClick={() => choose(group.key)}
                  className={`flex w-full items-baseline gap-2 px-3 py-1 text-left text-[14px] ${optionIndex === highlighted ? 'bg-[var(--kv-chart-grid)]' : ''} ${group.key === active ? 'font-bold text-[var(--kv-green-bright)]' : 'font-semibold text-[var(--kv-text)]'}`}
                >
                  <span className="truncate">{group.label}</span>
                  {group.sub ? <span className="ml-auto shrink-0 text-[12px] font-normal text-[var(--kv-text-muted)]">{group.sub}</span> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" className={`${CONTROL_CLASS} w-9`} onClick={() => step(1)} disabled={atEnd} aria-label={groups.nextLabel} {...infoTooltip(`${groups.nextLabel} (klawisz →)`, undefined, null)}>
          <ArrowIcon dir="next" />
        </button>
        {groups.chronological && list.length > 1 ? (
          <button
            type="button"
            className={`${CONTROL_CLASS} w-9 ${playing ? 'border-[var(--kv-green-bright)]! text-[var(--kv-green-bright)]' : ''}`}
            onClick={() => {
              if (playing) {
                onPlayingChange(false)
                return
              }
              // Z najnowszej grupy — od najstarszej.
              if (atEnd) onChange(list[0].key)
              onPlayingChange(true)
            }}
            aria-label={playing ? 'Zatrzymaj' : `Odtwórz ${groups.playLabel ?? 'kolejne grupy'}`}
            aria-pressed={playing}
            {...infoTooltip(playing
              ? 'Zatrzymaj odtwarzanie'
              : `Odtwórz: ${groups.playLabel ?? 'kolejne grupy'} co 2,5 s, od bieżącej (z ostatniej — od początku). Najechanie na zawodnika wstrzymuje`, undefined, null)}
          >
            <PlayPauseIcon playing={playing} />
          </button>
        ) : null}
      </div>
      {totals ? <div className="flex justify-center max-lg:mt-1.5 lg:justify-end">{totals}</div> : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Jedenastka
// ---------------------------------------------------------------------------

export function KvBestEleven({
  eleven,
  loading = false,
  error = null,
  title,
  setLabel = 'meczów',
  emptyNote,
  groups,
  clubs,
  team = 'poland',
  teamOf,
  singles = DEFAULT_SINGLES,
}: {
  eleven: BestEleven | null
  loading?: boolean
  error?: string | null
  // Nagłówek nad boiskiem, np. „Najczęściej grający w meczach z listy”.
  title: string
  // Dopełniacz zestawu do formacji: „w 287 z 573 meczów”.
  setLabel?: string
  emptyNote: string
  // Przełącznik grup (rok, dekada, rozgrywki, trener) — nad boiskiem.
  groups?: KvElevenGroups
  // Kluby zawodników z dni meczów (zbiór player-clubs-poland); null — jeszcze się wczytują, brak — bez klubów.
  clubs?: PlayerClubs | null
  // Czyja jedenastka (koszulka, dymek formacji): Polski albo rywala.
  team?: ElevenTeam
  // Flaga reprezentacji przy nazwisku (jedenastka zawodników różnych drużyn); brak — bez flag.
  teamOf?: KvElevenTeamOf
  // Napis, gdy nikt w zestawie nie zagrał dwa razy (zamiast zawodników).
  singles?: KvElevenSingles
}) {
  const rival = team === 'rival'
  // Jedenastka zawodników różnych drużyn (z flagami) — „rywali”, jednej drużyny — „rywala”.
  const rivalWord = teamOf ? 'rywali' : 'rywala'
  const flagOf = (entry: ElevenPlayer): KvElevenTeamFlag | null => (teamOf ? teamOf(entry) : null)
  const teamWord = (entry: ElevenPlayer) => {
    const flag = flagOf(entry)
    return flag ? `, ${flag.name}` : ''
  }
  const desktop = useKvDesktop()
  const vertical = !desktop
  const [active, setActive] = useState<string | null>(null)
  const [touch, setTouch] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  // Same jedynki: nikt na boisku ani wśród rezerwowych nie ma dwóch meczów (rezerwowi to kolejni w kolejności od
  // meczów, więc to samo co „nikt w zestawie”). Jeden mecz — gdy grupa ma jeden mecz (bez grupy — mecze ze składem).
  const singlesOn = useMemo(() => {
    if (!eleven?.formation) return false
    const entries = [...ELEVEN_LINES.flatMap((line) => eleven.lines[line]), ...eleven.bench]
    return entries.length > 0 && entries.every((entry) => entry.apps <= 1)
  }, [eleven])
  const groupMatches = groups?.list.find((group) => group.key === groups.active)?.matches
  const singleMatch = singlesOn && eleven && eleven.matches === 1 && (groupMatches ?? 1) === 1
    ? [...ELEVEN_LINES.flatMap((line) => eleven.lines[line]), ...eleven.bench][0]?.first ?? null
    : null
  const spots = useMemo(() => (eleven?.formation && !singlesOn ? spotsOf(eleven, vertical) : []), [eleven, vertical, singlesOn])
  const everyone = eleven ? [...spots.map((spot) => spot.entry), ...eleven.bench] : []
  const activeEntry = everyone.find((entry) => entry.player.id === active) ?? null
  // Wskazany zawodnik z boiska — karta obok niego; rezerwowy — pole pod boiskiem.
  const activeSpot = spots.find((spot) => spot.entry.player.id === active) ?? null
  // Szerokość boiska (wielkość zawodników na komputerze) — pomiar ResizeObserver.
  const [pitchWidth, setPitchWidth] = useState(0)
  const pitchNode = useRef<HTMLDivElement | null>(null)
  const pitchRef = useCallback((node: HTMLDivElement) => {
    pitchNode.current = node
    const observer = new ResizeObserver(([item]) => setPitchWidth(Math.round(item.contentRect.width)))
    observer.observe(node)
    return () => {
      observer.disconnect()
      pitchNode.current = null
    }
  }, [])
  const size = figureSizeOf(vertical, pitchWidth)
  // Wysokość koszulki — proporcje grafiki; środek koszulki w punkcie zawodnika.
  const shirtHeight = SHIRT_WIDTH[size] * SHIRT_RATIO

  // Karta szczegółów: wymiary karty i zawodnika (bez przesunięcia — to docelowe miejsce, także w trakcie ruchu)
  // znane dopiero po narysowaniu, więc położenie ustawiane przed pokazaniem (do tego czasu karta niewidoczna).
  const cardNode = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const pitch = pitchNode.current
    const card = cardNode.current
    if (!activeSpot || !pitch || !card) return
    const figure = pitch.querySelector<HTMLElement>(`[data-eleven-id="${CSS.escape(activeSpot.entry.player.id)}"]`)
    if (!figure) return
    const [x, y] = spotPoint(activeSpot, vertical)
    const { left, top } = cardPosition({
      pitchWidth: pitch.clientWidth,
      pitchHeight: pitch.clientHeight,
      x: (x / 100) * pitch.clientWidth,
      y: (y / 100) * pitch.clientHeight,
      shirtHeight,
      figureWidth: figure.offsetWidth,
      figureHeight: figure.offsetHeight,
      cardWidth: card.offsetWidth,
      cardHeight: card.offsetHeight,
      vertical,
    })
    card.style.left = `${Math.round(left)}px`
    card.style.top = `${Math.round(top)}px`
    card.style.visibility = 'visible'
  }, [activeSpot, vertical, shirtHeight, pitchWidth, clubs])

  // Odchodzący zawodnicy (zmiana grupy, Play): przez chwilę zostają w starym miejscu i znikają (kv-eleven-out).
  const [previousSpots, setPreviousSpots] = useState(spots)
  const [leaving, setLeaving] = useState<{ spots: Spot[], vertical: boolean } | null>(null)
  if (previousSpots !== spots) {
    const staying = new Set(spots.map((spot) => spot.entry.player.id))
    const gone = previousSpots.filter((spot) => !staying.has(spot.entry.player.id))
    setPreviousSpots(spots)
    setLeaving(gone.length && spots.length ? { spots: gone, vertical } : null)
  }
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), LEAVE_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  // Play: następna grupa co 2,5 s; wstrzymane, gdy wskazany jest zawodnik albo otwarta lista wyszukiwania. Ostatnia
  // grupa — koniec odtwarzania.
  const paused = active !== null || searchOpen
  const advance = useEffectEvent(() => {
    if (!groups) return
    const index = groups.list.findIndex((group) => group.key === groups.active)
    const next = groups.list[index + 1]
    if (!next) {
      setPlaying(false)
      return
    }
    groups.onChange(next.key)
    if (index + 2 >= groups.list.length) setPlaying(false)
  })
  const activeGroup = groups?.active ?? null
  useEffect(() => {
    if (!playing || paused) return
    const timer = setTimeout(() => advance(), PLAY_STEP_MS)
    return () => clearTimeout(timer)
  }, [playing, paused, activeGroup])

  // Mysz — najechanie; dotyk — stuknięcie pokazuje, drugie chowa; klawiatura — fokus. Fokus po naciśnięciu nie
  // zaznacza: przy dotyku przychodzi tuż przed kliknięciem, które brało go za drugie stuknięcie i chowało szczegóły.
  const pressed = useRef(false)
  const pointer = (id: string) => ({
    onPointerDown: (event: React.PointerEvent) => {
      pressed.current = true
      setTouch(event.pointerType !== 'mouse')
    },
    onPointerCancel: () => { pressed.current = false },
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') setActive(id) },
    onPointerLeave: (event: React.PointerEvent) => { if (event.pointerType === 'mouse') setActive(null) },
    onFocus: () => { if (!pressed.current) setActive(id) },
    onBlur: () => setActive(null),
    onClick: () => {
      pressed.current = false
      setActive((current) => (touch && current === id ? null : id))
    },
  })

  let body: ReactNode
  if (error) body = <div className="px-2 py-10 text-center text-[14px] text-[var(--kv-text-muted)]">Nie udało się wczytać zawodników ({error}).</div>
  else if (loading || !eleven) body = <div className="px-2 py-10 text-center text-[14px] text-[var(--kv-text-muted)]">Wczytywanie zawodników…</div>
  else if (!eleven.formation) body = <div className="px-2 py-10 text-center text-[14px] text-[var(--kv-text-muted)]">{emptyNote}</div>
  else if (singlesOn) {
    body = (
      <div className={`relative mx-auto w-full overflow-hidden rounded-lg border border-[var(--kv-pitch-border)] ${vertical ? 'aspect-[64/105] max-w-[26rem]' : 'aspect-[105/64]'}`}>
        <Pitch vertical={vertical} />
        <SinglesNote words={singles} match={singleMatch} vertical={vertical} />
      </div>
    )
  } else {
    body = (
      <>
        <div
          className={`relative mx-auto w-full overflow-hidden rounded-lg border border-[var(--kv-pitch-border)] ${vertical ? 'aspect-[64/105] max-w-[26rem]' : 'aspect-[105/64]'}`}
          // Kontener jednostek cqw / cqh (położenie zawodników); wysokość z proporcji, nie z treści.
          ref={pitchRef}
          style={{ containerType: 'size' }}
          onPointerDown={(event) => {
            setTouch(event.pointerType !== 'mouse')
            // Stuknięcie w puste boisko chowa kartę (Safari na iPhonie nie daje przyciskom fokusu, więc bez tego
            // zostałaby do ponownego stuknięcia w zawodnika).
            if (event.pointerType !== 'mouse' && !(event.target as Element).closest('.kv-eleven-player')) setActive(null)
          }}
        >
          <Pitch vertical={vertical} />
          {leaving && leaving.vertical === vertical ? leaving.spots.map((spot) => (
            <span
              key={`out-${spot.entry.player.id}`}
              aria-hidden
              className="kv-eleven-out pointer-events-none absolute left-0 top-0 flex flex-col items-center"
              style={spotStyle(spot, vertical, shirtHeight)}
            >
              <Figure entry={spot.entry} size={size} highlighted={false} rival={rival} team={flagOf(spot.entry)} />
            </span>
          )) : null}
          {spots.map((spot) => {
            const { entry } = spot
            const isActive = active === entry.player.id
            const dimmed = active !== null && !isActive
            return (
              <button
                key={entry.player.id}
                type="button"
                className="kv-eleven-player kv-eleven-in absolute left-0 top-0 flex flex-col items-center outline-none transition-[translate,opacity] duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none focus-visible:[&>span:first-child]:ring-2 focus-visible:[&>span:first-child]:ring-[var(--kv-green-bright)]"
                style={{ ...spotStyle(spot, vertical, shirtHeight), opacity: dimmed ? 0.55 : 1, zIndex: isActive ? 2 : 1 }}
                aria-label={`${displayName(entry.player)}${teamWord(entry)} — ${POSITION_WORDS[entry.position]}, ${appsLabel(entry.apps)}, ${goalsLabel(entry.goals)}`}
                data-eleven-id={entry.player.id}
                {...pointer(entry.player.id)}
              >
                <Figure entry={entry} size={size} highlighted={isActive} rival={rival} team={flagOf(entry)} />
              </button>
            )
          })}
          {activeSpot ? (
            // Ciemna jak dymki strony w obu motywach (na zielonym boisku); bez wskaźnika myszy — najechanie trafia
            // w zawodnika pod kartą. Dla czytników ekranu te same szczegóły w polu pod boiskiem.
            <div
              key={activeSpot.entry.player.id}
              ref={cardNode}
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-[3] rounded-lg border border-white/10 bg-[#2a2f36]/95 px-3 py-2 text-left text-[12px] leading-snug shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm"
              style={{ width: vertical ? 'calc(100% - 16px)' : '15rem', visibility: 'hidden', '--kv-text': '#ffffff', '--kv-text-muted': '#c3cad2' } as CSSProperties}
            >
              <Details entry={activeSpot.entry} clubs={clubs} team={flagOf(activeSpot.entry)} card />
            </div>
          ) : null}
        </div>

        {eleven.bench.length ? (
          // Rezerwowi: w jednym rzędzie, gdy się mieszczą, inaczej w kolejnych — każdy na szerokość treści (równe kolumny
          // ucinały długie nazwiska, np. J. Błaszczykowski z golami); telefon — dwie kolumny. Napis „Rezerwowi” z lewej
          // dopiero od 1280 px — węższe boisko (laptop z panelem filtrów) daje liście całą szerokość.
          <div className="mt-2 rounded-lg border border-[var(--kv-bar-border)] px-3 py-2 xl:flex xl:items-center" style={{ background: 'var(--kv-bar-bg)' }}>
            <span className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-[var(--kv-text)] max-xl:mb-1.5 xl:pr-4">
              <PeopleIcon className="h-[18px] w-[18px] text-[var(--kv-icon)]" />
              Rezerwowi
            </span>
            <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1.5 sm:flex sm:flex-wrap sm:gap-x-6">
              {eleven.bench.map((entry) => {
                const isActive = active === entry.player.id
                return (
                  <button
                    key={entry.player.id}
                    type="button"
                    className={`kv-eleven-in flex min-w-0 items-center gap-1.5 rounded-md px-1 py-0.5 text-[13px] outline-none sm:gap-2 sm:text-[13.5px] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--kv-green-bright)] ${isActive ? 'bg-[var(--kv-chart-grid)]' : ''}`}
                    aria-label={`${displayName(entry.player)}${teamWord(entry)} — rezerwowy, ${POSITION_WORDS[entry.position]}, ${appsLabel(entry.apps)}, ${goalsLabel(entry.goals)}`}
                    {...pointer(entry.player.id)}
                  >
                    <span className="mr-1 shrink-0"><Shirt value={entry.apps} width={vertical ? 26 : 30} rival={rival} /></span>
                    {/* Telefon (dwie wąskie kolumny): gole pod nazwiskiem, w wysokości koszulki — nazwisko ma całą szerokość. */}
                    <span className="flex min-w-0 items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-0 max-sm:leading-tight">
                      <span className="flex max-w-full min-w-0 items-center gap-1.5">
                        <TeamFlag team={flagOf(entry)} className="h-[10px] w-[15px]" />
                        <span className="truncate font-semibold text-[var(--kv-text)]">{shortDisplayName(entry.player)}</span>
                      </span>
                      {/* Gole jak na boisku — liczba z ikonką piłki (bez goli — nic). */}
                      {entry.goals > 0 ? (
                        <span className="flex shrink-0 items-center gap-1 font-semibold tabular-nums text-[var(--kv-text-muted)] max-sm:text-[12px]">
                          <GoalIcon className="h-[14px] w-[14px] max-sm:h-3 max-sm:w-3" />
                          {formatNumber(entry.goals)}
                        </span>
                      ) : null}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <div className="mt-2 min-h-[3.4rem] border-t border-[var(--kv-chart-grid)] px-1 pt-1.5 text-[13px]" role="status">
          {/* Rezerwowy — szczegóły tutaj; zawodnik z boiska — karta obok niego (tu tylko dla czytników ekranu). */}
          {activeEntry && !activeSpot ? <Details entry={activeEntry} clubs={clubs} team={flagOf(activeEntry)} /> : (
            <div className="text-[var(--kv-text-subtle)]">
              W kółku na ramieniu — mecze zawodnika w tym zestawie, {vertical ? 'przy dole koszulki' : 'przy nazwisku'} — gole. {touch ? 'Dotknij zawodnika' : 'Najedź na zawodnika'}, aby zobaczyć szczegóły{clubs === undefined ? '' : ' i kluby'}.
              <div className="text-[12px]">Kolejność: mecze, potem minuty, gole, asysty. Formacja — najczęstsze ustawienie wyjściowej jedenastki{rival ? ` ${rivalWord}` : ''} (obrońcy-pomocnicy-napastnicy).</div>
              {activeSpot ? <div className="sr-only"><Details entry={activeSpot.entry} clubs={clubs} team={flagOf(activeSpot.entry)} /></div> : null}
            </div>
          )}
        </div>
      </>
    )
  }

  return (
    <div
      data-kv-eleven
      className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-2 pt-2 sm:px-3"
      // Skrót z rozwinięcia przewija tu stronę — nad ramką zostaje miejsce na górną belkę i pasek karty.
      style={{ scrollMarginTop: 'calc(var(--kv-nav-offset, 0px) + var(--kv-compact-offset, 0px) + 12px)' }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 pb-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</span>
        {eleven?.formation && !singlesOn ? (
          <span
            className="text-[13px] text-[var(--kv-text-muted)]"
            data-tooltip={`Formacja: obrońcy-pomocnicy-napastnicy w wyjściowej jedenastce ${rival ? rivalWord : 'Polski'} — najczęstsza w tym zestawie meczów`}
          >
            Formacja <span className="font-barlow text-[17px] font-bold text-[var(--kv-text)]">{eleven.formation.label}</span>
            {' '}· w {formatNumber(eleven.formation.matches)} z {formatNumber(eleven.formation.total)} {setLabel}
          </span>
        ) : null}
      </div>
      {groups && groups.list.length ? (
        <ElevenSwitcher groups={groups} playing={playing} onPlayingChange={setPlaying} onSearchOpenChange={setSearchOpen} />
      ) : null}
      {body}
    </div>
  )
}
