// Stałe pole pod mapą (wszystkie mapy kart V2 — decyzja użytkownika 2026-12-08): liczby wskazanego obszaru zamiast
// dymka przy kursorze. Dymek zasłaniał pół mapy, skakał za kursorem, a przy krawędziach wchodził pod kursor i zasłaniał
// kraj, który chciało się wskazać. Pole ma stałą wysokość (nic nie skacze): bez wskazanego obszaru — wskazówka albo
// obszar wybrany kliknięciem. Mysz: najechanie; telefon: pierwsze dotknięcie (drugie — lista, jak przy wykresach);
// klawiatura: wiersz zestawienia obok mapy.

import type { ReactNode } from 'react'

export type KvMapReadoutItem = {
  flag?: ReactNode
  name: string
  // Miara mapy i wartość obszaru (np. „Pkt/mecz”, „1,67”).
  label: string
  value: string
  // Druga linijka: podstawa miary, liczby obszaru, pierwsze nazwiska.
  details: string
}

export default function KvMapReadout({ item, hint }: { item: KvMapReadoutItem | null; hint: { mouse: string; touch: string } }) {
  return (
    <div className="@container mt-2">
      {/* Wysokość stała: wąsko druga linijka do dwóch wierszy, szeroko — jeden. */}
      <div className="flex h-[66px] flex-col justify-center rounded-lg border border-[var(--kv-chart-grid)] px-3 @md:h-[50px]">
        {item ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              {item.flag}
              <span className="truncate text-[15px] font-bold leading-5 text-[var(--kv-text)]">{item.name}</span>
              <span className="ml-auto shrink-0 whitespace-nowrap text-[14px] leading-5 text-[var(--kv-text-muted)]">
                {item.label}: <span className="font-bold tabular-nums text-[var(--kv-text)]">{item.value}</span>
              </span>
            </div>
            <div className="line-clamp-2 text-[12.5px] leading-4 text-[var(--kv-text-muted)] @md:line-clamp-1">{item.details}</div>
          </>
        ) : (
          <p className="text-[13px] leading-4 text-[var(--kv-text-subtle)]">
            <span className="pointer-coarse:hidden">{hint.mouse}</span>
            <span className="hidden pointer-coarse:inline">{hint.touch}</span>
          </p>
        )}
      </div>
    </div>
  )
}
