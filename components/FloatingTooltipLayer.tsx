'use client'

// Jedna warstwa dymków dla całej strony (montowana raz w app/layout.tsx). Dwa rodzaje dymków:
//   * `data-tooltip="…"` — dymek z danymi (flaga kraju, data meczu, „wspólnie z …”): zwięzły, ciemny, pogrubiony;
//     znak nowej linii („\n”) dzieli tekst na linie.
//   * `data-tooltip-info="…"` — dymek z opisem (nagłówek kolumny, ramka statystyk, przycisk filtra): szary,
//     łamany na kilka linii; opcjonalne `data-tooltip-note="…"` = druga, przygaszona linia (np. stan filtrów).
// Dymek jest rysowany w <body> z pozycją `fixed`, więc nie obcinają go pojemniki z `overflow: hidden`
// (np. tabele z zaokrąglonymi rogami) — w przeciwieństwie do dymka zagnieżdżonego w elemencie.
// Bez miejsca nad elementem dymek pokazuje się pod nim; przy krawędzi ekranu jest dosuwany do środka.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type TooltipState = {
  kind: 'data' | 'info'
  text: string
  note: string | null
  // Środek elementu w poziomie oraz jego górna i dolna krawędź (współrzędne okna).
  centerX: number
  top: number
  bottom: number
}

const GAP_PX = 6
const EDGE_PX = 4
const SELECTOR = '[data-tooltip],[data-tooltip-info]'

export default function FloatingTooltipLayer() {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const tooltipRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    let current: Element | null = null

    const hide = () => {
      current = null
      setTooltip(null)
    }

    const onPointerOver = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest(SELECTOR) : null
      if (target === current) return
      current = target
      const info = target?.getAttribute('data-tooltip-info')
      const text = info ?? target?.getAttribute('data-tooltip')
      if (!target || !text) {
        setTooltip(null)
        return
      }
      const rect = target.getBoundingClientRect()
      setTooltip({
        kind: info ? 'info' : 'data',
        text,
        note: info ? target.getAttribute('data-tooltip-note') : null,
        centerX: rect.left + rect.width / 2,
        top: rect.top,
        bottom: rect.bottom,
      })
    }

    // Kursor opuścił okno.
    const onPointerOut = (event: PointerEvent) => {
      if (!event.relatedTarget) hide()
    }

    document.addEventListener('pointerover', onPointerOver)
    document.addEventListener('pointerout', onPointerOut)
    // Przewijanie (także wewnętrznych pojemników) i zmiana rozmiaru przesuwają element — chowamy dymek.
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('blur', hide)
    // Kliknięcie chowa dymek (np. przycisk otwierający menu — dymek nie zasłania tego, co się otworzyło).
    document.addEventListener('pointerdown', hide)
    return () => {
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('pointerout', onPointerOut)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('blur', hide)
      document.removeEventListener('pointerdown', hide)
    }
  }, [])

  // Pozycja po zmierzeniu dymka (przed narysowaniem): nad elementem albo pod nim, w granicach ekranu.
  useLayoutEffect(() => {
    const element = tooltipRef.current
    if (!tooltip || !element) return
    const { width, height } = element.getBoundingClientRect()
    const fitsAbove = tooltip.top - GAP_PX - height >= EDGE_PX
    const top = fitsAbove ? tooltip.top - GAP_PX - height : tooltip.bottom + GAP_PX
    const maxLeft = window.innerWidth - width - EDGE_PX
    const left = Math.max(EDGE_PX, Math.min(tooltip.centerX - width / 2, maxLeft))
    element.style.left = `${left}px`
    element.style.top = `${top}px`
    element.style.visibility = "visible"
  }, [tooltip])

  if (!tooltip) return null

  return createPortal(
    <span
      ref={tooltipRef}
      role="tooltip"
      // Pozycję ustawia efekt powyżej po zmierzeniu dymka (do tego czasu dymek jest niewidoczny).
      style={{ position: 'fixed', left: 0, top: 0, visibility: 'hidden' }}
      className={
        tooltip.kind === 'info'
          ? 'pointer-events-none z-[1000] flex max-w-[18rem] flex-col gap-1 rounded-lg border border-white/10 bg-[#2a2f36]/95 px-3 py-2 text-left text-[12px] font-medium leading-snug text-[#e6e9ed] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-sm'
          : 'pointer-events-none z-[1000] whitespace-pre rounded-md border border-neutral-500 bg-black px-2 py-1 text-[11px] font-bold text-white shadow-lg'
      }
    >
      {tooltip.kind === 'info' ? (
        <>
          <span>{tooltip.text}</span>
          {tooltip.note ? <span className="text-[11px] font-semibold text-[#9aa4af]">{tooltip.note}</span> : null}
        </>
      ) : (
        tooltip.text
      )}
    </span>,
    document.body
  )
}
