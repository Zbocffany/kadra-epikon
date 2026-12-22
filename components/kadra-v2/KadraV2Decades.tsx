'use client'

// „Oznacz dekady kolorem” (pomysł i decyzje użytkownika 2026-12-17): wiersze zabarwione sepią według dekady — żeby bez
// czytania nazwisk i dat widzieć, czy to było dawno, czy niedawno. Kolor dostaje każdy wiersz, który ma „kiedy” (zasada
// użytkownika 2026-12-18, lib/public/decades.ts): osoba — dekada, w której rozegrała najwięcej meczów; rok i dekada —
// ich dekada; mecz — dekada meczu. Wiersze bez „kiedy” (kraje, rozgrywki, miesiące, wyniki, przedziały minut…) — bez
// koloru; widok, w którym takie są wszystkie wiersze tabeli, wyszarza pole (powód w dymku), także dla meczów i osób
// rozwiniętych pod takim wierszem. Domyślnie wyłączone; pole wyboru zawsze widoczne w sekcji Okres panelu filtrów (karty
// Piłkarze, Trenerzy, Sędziowie, Mecze), wyszarzone także przy wykresie i mapie. To nie filtr: nie liczy się do „Skasuj
// filtry”, nie zmienia podsumowania Okresu. Stan pamiętany w przeglądarce dla całej strony (localStorage, jak rozwinięte
// sekcje filtrów). Gdy działa — legenda nad tabelą. Kolory: tokeny `--kv-decade-*` w app/globals.css (wiersz: atrybut
// `data-decade`). Otwarty wiersz grupy (tło belki) — bez atrybutu.

import { useSyncExternalStore } from 'react'
import { infoTooltip, useKvFilterCount } from '@/components/kadra-v2/KadraV2Tooltip'
import type { KvPresentation } from '@/components/kadra-v2/KadraV2Presentation'
import { DECADES, decadeRange } from '@/lib/public/decades'

const DECADES_KEY = 'kv-decades'
const DECADES_EVENT = 'kv-decades-change'

function subscribeDecades(onChange: () => void) {
  window.addEventListener('storage', onChange)
  window.addEventListener(DECADES_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(DECADES_EVENT, onChange)
  }
}

function readDecades(): boolean {
  try {
    return window.localStorage.getItem(DECADES_KEY) === '1'
  } catch {
    return false
  }
}

function writeDecades(on: boolean) {
  try {
    if (on) window.localStorage.setItem(DECADES_KEY, '1')
    else window.localStorage.removeItem(DECADES_KEY)
  } catch {
    // Bez localStorage (tryb prywatny z blokadą) — przełącznik nie zadziała; nic więcej do zrobienia.
  }
  window.dispatchEvent(new Event(DECADES_EVENT))
}

// Serwer i pierwsze renderowanie: wyłączone (bez rozjazdu przy hydratacji), potem stan z przeglądarki.
export function useKvDecades(): boolean {
  return useSyncExternalStore(subscribeDecades, readDecades, () => false)
}

// Atrybut wiersza: `data-decade` tylko przy włączonym kolorze (dekada z `careerDecades` albo `decadeOfYear`).
export function kvDecadeAttr(on: boolean, decade: number | null | undefined): { 'data-decade'?: number } {
  return on && decade != null ? { 'data-decade': decade } : {}
}

// Powód wyszarzenia pola przy formie bez tabeli (wykres, mapa).
export function kvDecadesReason(presentation: KvPresentation): string | undefined {
  if (presentation === 'chart') return 'Kolory dekad są tylko w tabeli — tu jest wykres'
  if (presentation === 'map') return 'Kolory dekad są tylko w tabeli — tu jest mapa'
  if (presentation === 'play') return 'Kolory dekad są tylko w tabeli'
  if (presentation === 'eleven') return 'Kolory dekad są tylko w tabeli — tu jest jedenastka'
  return undefined
}

// Powód wyszarzenia w widoku, którego wiersze nie mają „kiedy” (`rows`: „kraje”, „rozgrywki”…).
export function kvDecadesRowsReason(rows: string): string {
  return `W tym widoku wiersze to ${rows} — bez dekady, więc bez kolorów`
}

// Znaczenie koloru wiersza osoby — `who`: kto i co się liczy („zawodnik rozegrał najwięcej meczów”).
export function kvPersonDecades(who: string): string {
  return `dekada, w której ${who} (ze wszystkich meczów, bez filtrów; przy remisie — bliższa środkowi kariery)`
}

// Opis koloru (dymek pola wyboru i legendy) — `meaning`: co oznacza kolor wiersza w tym widoku.
function description(meaning: string): string {
  return `Kolor wiersza — ${meaning}. Dekady jak w widokach Wg dekad (1921–1930 … 2021–2030); im starsza, tym mocniejsza sepia, 2021–2030 bez koloru. Ustawienie zapamiętane na całej stronie.`
}

// Pole wyboru w sekcji Okres (`MatchFiltersPanel periodPinned`). `disabledReason` — widok bez wierszy z dekadą.
export function KvDecadesToggle({ meaning, disabledReason }: { meaning: string; disabledReason?: string }) {
  const on = useKvDecades()
  const filterCount = useKvFilterCount()
  const disabled = Boolean(disabledReason)
  return (
    <label
      className={`flex items-center gap-2 px-0.5 ${disabled ? 'cursor-default opacity-45' : 'cursor-pointer'}`}
      {...infoTooltip(disabledReason ?? description(meaning), disabled ? undefined : 'ignored', filterCount)}
    >
      <input
        type="checkbox"
        checked={on}
        disabled={disabled}
        onChange={(event) => writeDecades(event.target.checked)}
        className="h-4 w-4 accent-[var(--kv-green-bright)]"
      />
      <span className="text-[13px] font-semibold">Oznacz dekady kolorem</span>
    </label>
  )
}

// Telefon: podpisy tylko 1921, 1971 i 2021 (reszta pasków bez napisu); komputer — każda dekada (pierwszy rok, cała
// dekada w dymku paska).
const PHONE_LABELS = new Set([DECADES[0], DECADES[5], DECADES[DECADES.length - 1]])

// Legenda nad tabelą (tylko gdy kolor działa): pasek dekad od najstarszej; dekada w dymku paska.
export function KvDecadeLegend({ meaning }: { meaning: string }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <span
        className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--kv-text-subtle)]"
        {...infoTooltip(description(meaning), undefined, null)}
      >
        Dekady
      </span>
      <div className="flex min-w-0 flex-1 gap-[2px] overflow-hidden rounded-md border border-[var(--kv-bar-border)]" role="img" aria-label={`Kolory dekad: od ${decadeRange(DECADES[0])} (najmocniejsza sepia) do ${decadeRange(DECADES[DECADES.length - 1])} (bez koloru)`}>
        {DECADES.map((decade) => (
          <span
            key={decade}
            data-decade={decade}
            data-tooltip={decadeRange(decade)}
            className="kv-decade-swatch flex h-6 min-w-0 flex-1 items-center justify-center text-[11px] font-semibold tabular-nums text-[var(--kv-text-muted)]"
          >
            <span className={PHONE_LABELS.has(decade) ? '' : 'max-md:hidden'}>{decade}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
