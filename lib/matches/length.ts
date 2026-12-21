// Długość meczu w minutach bez doliczonego czasu — wspólna dla panelu admina i części publicznej, tak samo jak
// `regular_end` w v_player_match_facts (migracja 098): 90, z dogrywką 120; mecz przerwany, w którym zaliczono wynik
// z boiska (`tbl_Matches.abandoned_minute`, Malta – Polska 1980) — minuta przerwania. Minuty gry liczą się do niej:
// zawodnik bez zmiany ma tyle minut, ile trwał mecz, a wejście w minucie przerwania to 1 minuta.

export const EXTRA_TIME_RESULT_TYPES: readonly string[] = ['EXTRA_TIME', 'EXTRA_TIME_AND_PENALTIES', 'GOLDEN_GOAL']

export function hasExtraTime(resultType: string | null | undefined): boolean {
  return resultType != null && EXTRA_TIME_RESULT_TYPES.includes(resultType)
}

export function matchRegularEnd(resultType: string | null | undefined, abandonedMinute: number | null | undefined = null): number {
  const full = hasExtraTime(resultType) ? 120 : 90
  return abandonedMinute != null && abandonedMinute > 0 ? Math.min(abandonedMinute, full) : full
}

// Notka przy wyniku meczu przerwanego (dymek wyniku na listach, strona meczu); null — mecz rozegrany do końca.
export function abandonedNote(abandonedMinute: number | null | undefined, resultType: string | null | undefined = null): string | null {
  if (abandonedMinute == null || abandonedMinute <= 0) return null
  return resultType === 'WALKOVER'
    ? `Mecz przerwany w ${abandonedMinute}. minucie, zweryfikowany jako walkower`
    : `Mecz przerwany w ${abandonedMinute}. minucie, zaliczono wynik z boiska`
}
