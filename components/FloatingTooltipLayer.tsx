'use client'

// Jedna warstwa dymków dla całej strony (montowana raz w app/layout.tsx).
// Element z atrybutem `data-tooltip="…"` dostaje dymek po najechaniu kursorem (albo dotknięciu).
// Dymek jest rysowany w <body> z pozycją `fixed`, więc nie obcinają go pojemniki z `overflow: hidden`
// (np. tabele z zaokrąglonymi rogami) — w przeciwieństwie do dymka zagnieżdżonego w elemencie.
// Bez miejsca nad elementem dymek pokazuje się pod nim; przy krawędzi ekranu jest dosuwany do środka.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type TooltipState = {
  text: string
  // Środek elementu w poziomie oraz jego górna i dolna krawędź (współrzędne okna).
  centerX: number
  top: number
  bottom: number
}

const GAP_PX = 6
const EDGE_PX = 4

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
      const target = event.target instanceof Element ? event.target.closest('[data-tooltip]') : null
      if (target === current) return
      current = target
      const text = target?.getAttribute('data-tooltip')
      if (!target || !text) {
        setTooltip(null)
        return
      }
      const rect = target.getBoundingClientRect()
      setTooltip({ text, centerX: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom })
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
    return () => {
      document.removeEventListener('pointerover', onPointerOver)
      document.removeEventListener('pointerout', onPointerOut)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('blur', hide)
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
      className="pointer-events-none z-[1000] whitespace-nowrap rounded-md border border-neutral-500 bg-black px-2 py-1 text-[11px] font-bold text-white shadow-lg"
    >
      {tooltip.text}
    </span>,
    document.body
  )
}
