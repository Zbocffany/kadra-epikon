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
