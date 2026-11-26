// Reguła widoczności publicznej meczu (decyzja z 2026-11-26) — ta sama co w SQL:
// public.is_public_match / public.is_public_stats_match (migracja 063).
//
// Publicznie widoczne: status redakcyjny COMPLETE lub VERIFIED albo mecz zaplanowany (SCHEDULED).
// Do statystyk: COMPLETE / VERIFIED i już nie zaplanowany. Mecze DRAFT / PARTIAL widzi tylko admin.

const PUBLIC_EDITORIAL_STATUSES = new Set(['COMPLETE', 'VERIFIED'])

export function isPublicMatch(editorialStatus: string | null | undefined, matchStatus: string | null | undefined): boolean {
  return PUBLIC_EDITORIAL_STATUSES.has(editorialStatus ?? '') || matchStatus === 'SCHEDULED'
}

export function isPublicStatsMatch(editorialStatus: string | null | undefined, matchStatus: string | null | undefined): boolean {
  return PUBLIC_EDITORIAL_STATUSES.has(editorialStatus ?? '') && matchStatus !== 'SCHEDULED'
}

export function onlyPublicMatches<T extends { editorial_status: string | null; match_status: string | null }>(matches: T[]): T[] {
  return matches.filter((match) => isPublicMatch(match.editorial_status, match.match_status))
}

// Ta sama reguła jako filtr PostgREST dla zapytań supabase-js na tbl_Matches: `.or(PUBLIC_MATCH_POSTGREST_FILTER)`.
export const PUBLIC_MATCH_POSTGREST_FILTER = 'editorial_status.in.(COMPLETE,VERIFIED),match_status.eq.SCHEDULED'

// Zakres meczów dla funkcji wspólnych z panelem admina: domyślnie wszystkie (admin),
// `publicOnly` = tylko mecze liczone do statystyk publicznych (wersje publiczne tych funkcji).
export type MatchScope = { publicOnly?: boolean }

export function isInMatchScope(scope: MatchScope, editorialStatus: string | null | undefined, matchStatus: string | null | undefined): boolean {
  return !scope.publicOnly || isPublicStatsMatch(editorialStatus, matchStatus)
}

// Dopisywany do kluczy cache publicznych funkcji, które filtrują ukryte mecze — wpisy policzone
// przed wprowadzeniem reguły widoczności (stary kod, ta sama wersja danych) nie zostaną użyte.
export const PUBLIC_VISIBILITY_CACHE_PART = 'visibility-1'
