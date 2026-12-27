'use client'

// Wykres Trenerów (forma „Wykres” w Polska → Ogólne → Wszyscy): „Polacy a zagraniczni” — średnie obu grup obok
// siebie, jak „pojedynek”: Polacy z lewej, zagraniczni z prawej, wiersz = jedna średnia. Słupki rosną od środka;
// w każdym wierszu własna skala (dłuższy słupek = większa z dwóch wartości), liczby przy końcach słupków. Słupki od
// zera — różnice bywają małe (1,59 a 1,61), więc większa wartość jest wyróżniona (pełny kolor, pogrubiona liczba),
// mniejsza przygaszona; przy równych liczbach obie zwykłe. „Większa” to nie „lepsza” (np. gole stracone).
// Ta sama lista co tabela (filtry, progi, wyszukiwarka). Działa też na telefonie: nazwa średniej nad słupkami.
// Odrzucony 2026-12-07 wykres punktowy „Mecze a skuteczność” (kropka = trener) — testerzy woleli proste porównanie.
// Ten sam wykres w Kluby → Ogólne → Wszystkie („Kluby polskie a zagraniczne”, 2026-12-27) — własny nagłówek i dopisek.

import { infoTooltip, useKvFilterCount } from '@/components/kadra-v2/KadraV2Tooltip'

export type VersusValue = {
  // null — brak danych w grupie (bez słupka).
  value: number | null
  // Liczba do pokazania („1,52”, „–”, „…” w trakcie wczytywania).
  text: string
  // Dymek z danymi (z czego policzone).
  tooltip: string | null
}

export type VersusRow = {
  key: string
  label: string
  description: string
  polish: VersusValue
  foreign: VersusValue
}

export type VersusGroup = { key: string; label: string; rows: VersusRow[] }

export type VersusSide = { label: string; note: string; tooltip: string }

// Miejsce na liczbę przy końcu słupka (szerokość + odstęp) — słupek wypełnia resztę połówki.
const VALUE_SPACE = '4.25rem'

// Mniejsza z dwóch wartości — ten sam zielony, przygaszony (bez nowego koloru w palecie).
const DIM_MARK = 'color-mix(in srgb, var(--kv-chart-mark) 38%, transparent)'

function Bar({ value, ratio, side, dim }: { value: VersusValue; ratio: number; side: 'left' | 'right'; dim: boolean }) {
  const bar = (
    <span
      className={`block h-3.5 shrink-0 ${side === 'left' ? 'rounded-l-[4px]' : 'rounded-r-[4px]'}`}
      style={{ width: `calc((100% - ${VALUE_SPACE}) * ${ratio})`, backgroundColor: dim ? DIM_MARK : 'var(--kv-chart-mark)' }}
      aria-hidden
    />
  )
  const text = (
    <span
      className={`w-14 shrink-0 text-[15px] tabular-nums ${dim ? 'font-medium text-[var(--kv-text-muted)]' : 'font-bold text-[var(--kv-text)]'} ${side === 'left' ? 'text-right' : 'text-left'}`}
      data-tooltip={value.tooltip ?? undefined}
    >
      {value.text}
    </span>
  )
  return (
    <div className={`flex min-w-0 items-center gap-2 ${side === 'left' ? 'justify-end pr-px' : 'justify-start pl-px'}`}>
      {side === 'left' ? <>{text}{bar}</> : <>{bar}{text}</>}
    </div>
  )
}

const COACHES_NOTE = 'Ta sama lista co tabela — działają filtry, progi „>1” / „>5” i wyszukiwarka. Średnie na mecz — z meczów grupy (każdy mecz raz); mecze na trenera i wiek — średnia trenerów. W każdym wierszu dłuższy, wyróżniony słupek = większa wartość (nie zawsze lepsza — np. gole stracone).'

export default function CoachesVersusChart({
  polish,
  foreign,
  groups,
  title = 'Polacy a zagraniczni · średnie',
  ariaLabel = 'Polacy a zagraniczni — średnie',
  note = COACHES_NOTE,
}: {
  polish: VersusSide
  foreign: VersusSide
  groups: readonly VersusGroup[]
  // Nagłówek nad wykresem, opis dla czytników i dopisek pod wykresem (na start — Trenerzy).
  title?: string
  ariaLabel?: string
  note?: string
}) {
  const filterCount = useKvFilterCount()
  return (
    <div className="kv-table-clip rounded-xl border border-[var(--kv-bar-border)] bg-[var(--kv-row-bg)] px-2 pb-3 pt-2 sm:px-3" role="group" aria-label={ariaLabel}>
      <div className="px-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{title}</div>
      <div className="mx-auto max-w-[42rem]">
        <div className="grid grid-cols-2 border-b border-[var(--kv-bar-border)] pb-2 pt-1">
          {([polish, foreign] as const).map((side, index) => (
            <div key={side.label} className={index === 0 ? 'pr-3 text-right' : 'pl-3 text-left'} {...infoTooltip(side.tooltip, 'applied', filterCount)}>
              <div className="text-[17px] font-bold text-[var(--kv-text)]">{side.label}</div>
              <div className="text-[13px] tabular-nums text-[var(--kv-text-muted)]">{side.note}</div>
            </div>
          ))}
        </div>
        {groups.map((group) => (
          <section key={group.key} aria-label={group.label}>
            <div className="pb-0.5 pt-3 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]">{group.label}</div>
            {group.rows.map((row) => {
              const max = Math.max(row.polish.value ?? 0, row.foreign.value ?? 0)
              const ratioOf = (value: VersusValue) => (max > 0 && value.value !== null ? value.value / max : 0)
              // Przygaszona mniejsza z dwóch liczb (porównanie pokazanych liczb — „1,60” i „1,60” to remis).
              const tie = row.polish.text === row.foreign.text || row.polish.value === null || row.foreign.value === null
              const dimOf = (value: VersusValue) => !tie && value.value !== null && value.value < max
              return (
                <div key={row.key} className="rounded-lg px-1 py-1.5 transition-colors hover:bg-[var(--kv-row-bg-hover)]">
                  <div className="flex justify-center pb-1">
                    <span className="text-[14px] font-semibold text-[var(--kv-text-muted)]" {...infoTooltip(row.description, 'applied', filterCount)}>
                      {row.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 items-center">
                    <Bar value={row.polish} ratio={ratioOf(row.polish)} side="left" dim={dimOf(row.polish)} />
                    <Bar value={row.foreign} ratio={ratioOf(row.foreign)} side="right" dim={dimOf(row.foreign)} />
                  </div>
                </div>
              )
            })}
          </section>
        ))}
      </div>
      <div className="px-1 pt-3 text-[12px] text-[var(--kv-text-subtle)]">{note}</div>
    </div>
  )
}
