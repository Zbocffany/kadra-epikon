'use client'

// Dymki z opisem w kartach V2 (nagłówki kolumn, ramka statystyk, przyciski): szary dymek wspólnej warstwy
// (components/FloatingTooltipLayer.tsx) zamiast `title` przeglądarki.
// Linia 1 — opis; linia 2 — stan filtrów, jeśli wartość od nich zależy:
//   'applied': „Brak włączonych filtrów” albo „Z uwzględnieniem filtrów (N)”;
//   'ignored': przy włączonych filtrach „Niezależne od filtrów” (np. numer trenera, data urodzenia).

import { createContext, useContext } from 'react'

export type KvFilterDependence = 'applied' | 'ignored'

// Liczba włączonych filtrów karty (ta sama co na przycisku „Skasuj filtry”); null = karta bez filtrów.
export const KvFilterStatusContext = createContext<number | null>(null)

export function useKvFilterCount(): number | null {
  return useContext(KvFilterStatusContext)
}

export function filterNote(dependence: KvFilterDependence | undefined, activeCount: number | null): string | null {
  if (!dependence || activeCount === null) return null
  if (dependence === 'applied') return activeCount > 0 ? `Z uwzględnieniem filtrów (${activeCount})` : 'Brak włączonych filtrów'
  return activeCount > 0 ? 'Niezależne od filtrów' : null
}

// Atrybuty dymka z opisem do rozłożenia na elemencie (`{...infoTooltip(…)}`).
export function infoTooltip(
  text: string | undefined,
  dependence: KvFilterDependence | undefined,
  activeCount: number | null
): { 'data-tooltip-info'?: string; 'data-tooltip-note'?: string } {
  if (!text) return {}
  const note = filterNote(dependence, activeCount)
  return note ? { 'data-tooltip-info': text, 'data-tooltip-note': note } : { 'data-tooltip-info': text }
}
