// Kartki (żółte i czerwone) — od mistrzostw świata 1970 w Meksyku (mecz otwarcia Meksyk – ZSRR, 31 maja 1970 r.).
// Jedna zasada dla wszystkich kart (decyzja użytkownika 2026-12-08): liczby kartek, średnie na mecz i „bez kartki”
// liczone tylko z meczów od tego dnia — bez przełącznika (wcześniej Piłkarze i Trenerzy miały „Po 1970”). Wcześniej
// kartek nie było, więc stare mecze zaniżałyby średnie, a w „Bez żółtej” byli wszyscy zawodnicy sprzed 1970 r.
// Karne liczą się ze wszystkich meczów (Sędziowie → Kartki i karne).

export const CARDS_SINCE = '1970-05-31'

export const CARDS_SINCE_NOTE = 'Tylko mecze od 31 maja 1970 r. — wcześniej nie było kartek (wprowadzono je na mistrzostwach świata w Meksyku).'

// Czy mecz (data YYYY-MM-DD) liczy się do kartek.
export function cardsCount(date: string): boolean {
  return date >= CARDS_SINCE
}

// Pusta lista na zakładce kartek: gdy filtry nie obejmują żadnego meczu od 1970 r. — wyjaśnienie zamiast „Brak …”.
export const NO_CARD_MATCHES_MESSAGE = 'Kartki liczone są od 31 maja 1970 r. (mistrzostwa świata w Meksyku) — filtry nie obejmują żadnego meczu od tego dnia.'

// Czy filtry obejmują choć jeden mecz od 1970 r. (`allowed` — z `allowedMatches`, 1 = mecz w zakresie filtrów).
export function anyCardMatch(matches: ReadonlyArray<{ idx: number; date: string }>, allowed: ArrayLike<number>): boolean {
  return matches.some((match) => allowed[match.idx] === 1 && cardsCount(match.date))
}
