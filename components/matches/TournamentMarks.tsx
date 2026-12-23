// Znaczniki turniejów na wykresach z osią lat (decyzja użytkownika 2026-12-23; dane — lib/public/matches/tournaments.ts):
// mały trójkąt tuż pod osią w roku turnieju finałowego MŚ / ME albo turnieju olimpijskiego, podpisy lat przesunięte
// o pasek znaczników (MARK_BAND); w dymku roku — linijka „▲ MŚ 2018 — turniej finałowy: 3 mecze (1-0-2)”, w nagłówku
// wykresu — legenda. Rok to ok. 7 px osi (sto lat na komputerze), dlatego znaczek, nie napis „MŚ” (sąsiednie lata 2021
// i 2022 nachodziłyby na siebie).

import type { TournamentMarks, TournamentYear } from '@/lib/public/matches/tournaments'

export type { TournamentMarks }

// Wysokość paska znaczników pod osią (podpisy lat niżej o tyle).
export const MARK_BAND = 9

export function markBandOf(marks: TournamentMarks | null | undefined): number {
  return marks && marks.size > 0 ? MARK_BAND : 0
}

// Trójkąt czubkiem do osi (`axisY` — linia osi).
export function TournamentTick({ x, axisY }: { x: number; axisY: number }) {
  return <path d={`M${x.toFixed(1)},${(axisY + 2).toFixed(1)}l3.5,6h-7z`} fill="var(--kv-text-muted)" pointerEvents="none" />
}

export function TournamentLegend({ marks }: { marks: TournamentMarks | null | undefined }) {
  if (!marks || marks.size === 0) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--kv-text-muted)]" data-tooltip-info="Rok, w którym Polska grała w turnieju finałowym Mistrzostw Świata albo Europy albo w turnieju olimpijskim (bez eliminacji i baraży); szczegóły — w dymku roku">
      <svg width="9" height="7" viewBox="0 0 9 7" aria-hidden="true">
        <path d="M4.5,0L9,7H0Z" fill="var(--kv-text-muted)" />
      </svg>
      turniej (MŚ, ME, IO)
    </span>
  )
}

// Linijki dymka roku (pod liczbami roku).
export function TournamentDetails({ mark }: { mark: TournamentYear | undefined }) {
  if (!mark) return null
  return (
    <>
      {mark.lines.map((line) => (
        <div key={line} className="mt-0.5 text-[12px] font-semibold text-[var(--kv-text-muted)]">▲ {line}</div>
      ))}
    </>
  )
}
