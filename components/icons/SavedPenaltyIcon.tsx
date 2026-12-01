import type { SVGProps } from 'react'

// Karny obroniony: piłka + niebieski znaczek z białą rękawicą bramkarza w rogu (2026-12-01 — ta sama rodzina co
// gol z karnego „K” i karny spudłowany „✕”; wcześniej siatka bramki, podobna do pozostałych ikon karnych).
export default function SavedPenaltyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <image href="/icons/goal.png" x="0" y="0" width="20" height="20" preserveAspectRatio="xMidYMid meet" />
      <circle cx="17.5" cy="17.5" r="6.2" fill="#2563eb" stroke="#ffffff" strokeWidth="1.2" />
      <g fill="#ffffff">
        {/* Dłoń, cztery palce i kciuk. */}
        <rect x="15.2" y="16.7" width="4.9" height="4.3" rx="1.3" />
        <rect x="15.3" y="13.9" width="1.05" height="3.4" rx="0.52" />
        <rect x="16.55" y="13.3" width="1.05" height="4" rx="0.52" />
        <rect x="17.8" y="13.5" width="1.05" height="3.8" rx="0.52" />
        <rect x="19.05" y="14.2" width="1.05" height="3.1" rx="0.52" />
        <rect x="13.6" y="17.4" width="2.3" height="1.05" rx="0.52" transform="rotate(-40 14.75 17.9)" />
      </g>
    </svg>
  )
}
