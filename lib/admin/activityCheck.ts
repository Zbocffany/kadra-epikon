// Panel admina → Kontrole → „Aktywność piłkarzy” (pomysł użytkownika 2026-12-21; migracja 099). Znacznik
// tbl_People.is_active = jeszcze gra w piłkę (na dowolnym poziomie) — rezygnacja z kadry nie czyni nieaktywnym.
// Dwie listy osób do przejrzenia: aktywni, a raczej już nie grają (zmarli, bez daty urodzenia, starsi niż próg, trenerzy,
// sędziowie) i nieaktywni, a mogą jeszcze grać (żyjący piłkarze do progu wieku). Czyste funkcje — serwer i przeglądarka.

import { pluralPl } from '@/lib/public/format'

export type ActivityList = 'active' | 'inactive'
// PL — grał w kadrze Polski; RIVAL — grał tylko przeciw Polsce; NONE — nie grał (sam trener / sędzia).
export type ActivitySide = 'PL' | 'RIVAL' | 'NONE'
export type ActivitySideFilter = 'all' | ActivitySide

export type ActivityCheckRow = {
  list: ActivityList
  id: string
  firstName: string | null
  lastName: string | null
  nickname: string | null
  birthDate: string | null
  deathDate: string | null
  isActive: boolean
  age: number | null
  side: ActivitySide
  coach: boolean
  referee: boolean
  // Mecze w kadrze meczowej jako piłkarz (bez samych powołań), ostatni z nich i drużyna (kraj albo klub).
  matches: number
  lastMatchDate: string | null
  lastTeamName: string | null
  lastTeamFifa: string | null
}

export type ActivityCheck = {
  activeOver: number
  inactiveUpto: number
  rows: ActivityCheckRow[]
}

export const ACTIVITY_DEFAULTS = { activeOver: 45, inactiveUpto: 35 } as const
export const ACTIVITY_LIMITS = { min: 15, max: 99 } as const

export const ACTIVITY_LISTS: ReadonlyArray<{ key: ActivityList; label: string; title: (check: Pick<ActivityCheck, 'activeOver' | 'inactiveUpto'>) => string }> = [
  {
    key: 'active',
    label: 'Aktywni, a raczej już nie grają',
    title: (check) => `Oznaczeni jako aktywni: zmarli, bez daty urodzenia, starsi niż ${yearsLabel(check.activeOver)}, trenerzy i sędziowie`,
  },
  {
    key: 'inactive',
    label: 'Nieaktywni, a mogą jeszcze grać',
    title: (check) => `Piłkarze oznaczeni jako nieaktywni, żyjący, najwyżej ${yearsLabel(check.inactiveUpto)}`,
  },
]

export const ACTIVITY_SIDES: ReadonlyArray<{ key: ActivitySideFilter; label: string; title: string }> = [
  { key: 'all', label: 'Wszyscy', title: 'Polacy, rywale i osoby bez występów jako piłkarz' },
  { key: 'PL', label: 'Polacy', title: 'Grali w kadrze Polski' },
  { key: 'RIVAL', label: 'Rywale', title: 'Grali tylko przeciw Polsce' },
  { key: 'NONE', label: 'Bez występów jako piłkarz', title: 'Sami trenerzy i sędziowie' },
]

export function parseActivityList(raw: string | null | undefined): ActivityList {
  return raw === 'inactive' ? 'inactive' : 'active'
}

export function parseActivitySide(raw: string | null | undefined): ActivitySideFilter {
  return raw === 'PL' || raw === 'RIVAL' || raw === 'NONE' ? raw : 'all'
}

// Próg wieku z adresu; liczba spoza zakresu albo nie liczba — domyślny.
export function parseActivityThreshold(raw: string | null | undefined, fallback: number): number {
  if (!raw || !/^\d{1,3}$/.test(raw.trim())) return fallback
  const value = Number.parseInt(raw.trim(), 10)
  return value >= ACTIVITY_LIMITS.min && value <= ACTIVITY_LIMITS.max ? value : fallback
}

// „1 rok”, „2 lata”, „5 lat”, „22 lata”, „12 lat”.
export const yearsLabel = (years: number): string => `${years} ${pluralPl(years, 'rok', 'lata', 'lat')}`

export function activityDisplayName(row: Pick<ActivityCheckRow, 'firstName' | 'lastName' | 'nickname'>): string {
  const fullName = `${row.firstName?.trim() ?? ''} ${row.lastName?.trim() ?? ''}`.trim()
  return row.nickname?.trim() || fullName || '—'
}

// Dlaczego osoba jest na liście (znaczki w wierszu).
export function activityReasons(row: ActivityCheckRow, activeOver: number): string[] {
  if (row.list === 'inactive') return row.age === null ? [] : [yearsLabel(row.age)]
  const reasons: string[] = []
  if (row.deathDate) reasons.push('nie żyje')
  if (!row.birthDate) reasons.push('brak daty urodzenia')
  else if (!row.deathDate && row.age !== null && row.age > activeOver) reasons.push(yearsLabel(row.age))
  if (row.coach) reasons.push('trener')
  if (row.referee) reasons.push('sędzia')
  return reasons
}

const COLLATOR = new Intl.Collator('pl', { sensitivity: 'base' })

// Po nazwisku; bez nazwiska (np. całe imię i nazwisko wpisane w pole imienia) — po pseudonimie albo imieniu.
const sortName = (row: ActivityCheckRow) => row.lastName ?? row.nickname ?? row.firstName ?? ''

export function compareActivityRows(a: ActivityCheckRow, b: ActivityCheckRow): number {
  return COLLATOR.compare(sortName(a), sortName(b))
    || COLLATOR.compare(a.firstName ?? '', b.firstName ?? '')
    || a.id.localeCompare(b.id)
}

export const activityRowKey = (row: Pick<ActivityCheckRow, 'list' | 'id'>) => `${row.list}:${row.id}`

// Lista do pokazania: aktualne wiersze z bazy + wiersze zmienione w tej sesji, których baza już nie zwraca (po zmianie
// znacznika osoba wypada z listy — zostaje do „Ukryj zmienione”, żeby lista nie przeskakiwała pod kursorem).
export function mergeKeptRows(rows: readonly ActivityCheckRow[], kept: Iterable<ActivityCheckRow>): ActivityCheckRow[] {
  const byKey = new Map(rows.map((row) => [activityRowKey(row), row]))
  for (const row of kept) if (!byKey.has(activityRowKey(row))) byKey.set(activityRowKey(row), row)
  return [...byKey.values()].sort(compareActivityRows)
}
