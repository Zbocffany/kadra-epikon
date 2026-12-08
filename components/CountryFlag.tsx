import { getFlagAssetPath } from '@/lib/flags/fifaFlagMap'

type CountryFlagProps = {
  fifaCode: string | null | undefined
  countryName: string
  className?: string
  glossy?: boolean
  // Dymek zamiast nazwy kraju (np. „Trener reprezentacji Polski: 2023–2024” przy małej fladze w Trenerach rywali).
  tooltip?: string
}

// Nazwa kraju w dymku: atrybut `data-tooltip` obsługuje wspólna warstwa FloatingTooltipLayer (app/layout.tsx),
// która rysuje dymek ponad stroną — nie obcinają go tabele ani panele z `overflow: hidden`.
export default function CountryFlag({ fifaCode, countryName, className, glossy = true, tooltip }: CountryFlagProps) {
  const src = getFlagAssetPath(fifaCode)

  if (!src) {
    return (
      <span className="relative inline-flex items-center" data-tooltip={tooltip ?? countryName}>
        <span
          className={`inline-flex h-4 w-6 items-center justify-center rounded-sm border border-neutral-700 bg-neutral-900 text-[10px] font-semibold uppercase text-neutral-500 ${className ?? ''}`.trim()}
          aria-label={`Brak flagi dla ${countryName}`}
        >
          —
        </span>
        {glossy ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[2px] bg-[linear-gradient(180deg,rgba(255,255,255,0.55)_0%,rgba(255,255,255,0.24)_26%,rgba(255,255,255,0)_58%),linear-gradient(130deg,rgba(255,255,255,0.35)_0%,rgba(255,255,255,0)_48%)]"
          />
        ) : null}
      </span>
    )
  }

  return (
    <span className="relative inline-flex items-center" data-tooltip={tooltip ?? countryName}>
      {/* Zwykły <img>: setki maleńkich flag na stronę — optymalizacja next/image nic tu nie daje, a liczy się do limitu Vercela. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`Flaga ${countryName}`}
        className={`h-4 w-6 rounded-[2px] border border-neutral-700 object-cover ${glossy ? 'saturate-[1.15] brightness-[1.08] contrast-[1.06]' : ''} ${className ?? ''}`.trim()}
        loading="lazy"
      />
      {glossy ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[2px] bg-[linear-gradient(180deg,rgba(255,255,255,0.62)_0%,rgba(255,255,255,0.28)_24%,rgba(255,255,255,0)_56%),linear-gradient(125deg,rgba(255,255,255,0.42)_0%,rgba(255,255,255,0.06)_36%,rgba(255,255,255,0)_52%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.72),inset_0_-1px_1px_rgba(0,0,0,0.55)]"
        />
      ) : null}
    </span>
  )
}

// „Flaga świata” — w miejscu flagi, gdy wiersz nie ma jednego kraju (Sędziowie → Nieneutralni: „Z kraju rywala” obok
// „Z Polski” z flagą Polski), żeby nazwy stały w jednej linii. Wymiary i połysk jak CountryFlag (rozmiar — className,
// tak samo jak przy fladze), niebieskie tło z białym globusem.
export function WorldFlag({ className, tooltip }: { className?: string; tooltip?: string }) {
  return (
    <span className="relative inline-flex items-center" data-tooltip={tooltip}>
      <span
        role="img"
        aria-label={tooltip ?? 'Świat'}
        className={`inline-flex h-4 w-6 items-center justify-center rounded-[2px] border border-neutral-700 bg-[#3d7fd6] ${className ?? ''}`.trim()}
      >
        <svg viewBox="0 0 24 24" className="h-[80%] w-auto" fill="none" stroke="white" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[2px] bg-[linear-gradient(180deg,rgba(255,255,255,0.62)_0%,rgba(255,255,255,0.28)_24%,rgba(255,255,255,0)_56%),linear-gradient(125deg,rgba(255,255,255,0.42)_0%,rgba(255,255,255,0.06)_36%,rgba(255,255,255,0)_52%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.72),inset_0_-1px_1px_rgba(0,0,0,0.55)]"
      />
    </span>
  )
}
