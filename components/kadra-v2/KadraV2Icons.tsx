type IconProps = { className?: string }

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function PersonIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6z" />
    </svg>
  )
}

// Dwie osoby — np. drużyna prowadzona wspólnie przez dwóch trenerów.
export function PeopleIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5z" />
      <circle cx="16.5" cy="7.5" r="2.7" />
      <path d="M15.5 13.2c.3-.1.7-.1 1-.1 2.5 0 4.6 1.5 5.1 4.4h-3.9" />
    </svg>
  )
}

export function ShirtIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M8.5 3.5L3 6.5l2 4.5 2.5-1v10.5h9V10l2.5 1 2-4.5-5.5-3c-.6 1.6-1.9 2.5-3.5 2.5s-2.9-.9-3.5-2.5z" />
    </svg>
  )
}

// Globus — karta Kraje.
export function GlobeIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
    </svg>
  )
}

export function PitchIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="2" y="5" width="20" height="14" rx="1" />
      <path d="M12 5v14" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M2 9h3v6H2M22 9h-3v6h3" />
    </svg>
  )
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2" strokeWidth="2" />
    </svg>
  )
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base} strokeWidth={2.4}>
      <path d="M6 9.5l6 6 6-6" />
    </svg>
  )
}

export function CaretRightIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M8 5l9 7-9 7z" fill="currentColor" />
    </svg>
  )
}

// --- Górna belka (PublicTopMenu) ---

export function HomeIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5" />
    </svg>
  )
}

// Podkładka trenera.
export function ClipboardIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="5" y="4.5" width="14" height="16.5" rx="1.5" />
      <path d="M9 4.5V3h6v1.5M8.5 10h7M8.5 13.5h7M8.5 17h4" />
    </svg>
  )
}

export function WhistleIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="9" cy="14" r="5.5" />
      <path d="M12.5 9.8 20.5 7v4.5h-6.8M5.5 6l1.5 2M9 4.5V7" />
    </svg>
  )
}

// Tarcza (herb klubu).
export function ShieldIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M12 3 4.5 5.5v6c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5v-6z" />
      <path d="M12 3v18" />
    </svg>
  )
}

export function StadiumIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <ellipse cx="12" cy="9" rx="9" ry="3.5" />
      <path d="M3 9v6c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5V9" />
      <ellipse cx="12" cy="9" rx="4.5" ry="1.4" />
    </svg>
  )
}

// Zegar ze strzałką wstecz — dawne nazwy (stadionu, klubu) przy nazwie w wierszu.
export function HistoryIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M4 12a8 8 0 1 0 2.35-5.65L4 8.5" />
      <path d="M4 4.5v4h4" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function FlagIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M5 21V4" />
      <path d="M5 4.5h12.5v8H5" />
      <path d="M5 8.5h12.5" />
    </svg>
  )
}

export function ChartIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M4 20h16" />
      <path d="M7 20v-6M12 20V7M17 20v-9" />
    </svg>
  )
}

// Okrągłe liczby (karta /milestones) — znak numeru „#” w kółku.
export function NumberIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10.2 7.5l-1.4 9M15.2 7.5l-1.4 9M7.5 10.2h9.5M7 13.8h9.5" />
    </svg>
  )
}

// Serie (karta /streaks) — rząd kolejnych meczów (kwadraty) ze strzałką.
export function StreakIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="2.5" y="9" width="5" height="6" rx="1" />
      <rect x="9.5" y="9" width="5" height="6" rx="1" />
      <path d="M16.5 12h5M19 9.5l2.5 2.5-2.5 2.5" />
    </svg>
  )
}

// Wyniki (zakładka karty Mecze) — tablica wyników: dwie cyfry rozdzielone dwukropkiem.
export function ScoreboardIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <rect x="5.5" y="8.5" width="4.5" height="7" rx="1" />
      <rect x="14" y="8.5" width="4.5" height="7" rx="1" />
      <path d="M12 10.5v.01M12 13.5v.01" />
    </svg>
  )
}

// Tabela — forma prezentacji „Tabela” (przełącznik form w pasku „Pokaż”).
export function TableIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
    </svg>
  )
}

// Jedenastka — forma prezentacji „Jedenastka”: boisko z góry z kropkami ustawienia (bramkarz, 4, 4, 2).
export function LineupIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <rect x="4" y="2.5" width="16" height="19" rx="1.5" />
      <path d="M4 12h16" strokeOpacity={0.55} />
      <g fill="currentColor" stroke="none">
        <circle cx="12" cy="19" r="1.15" />
        <circle cx="7.2" cy="15.3" r="1.15" /><circle cx="10.4" cy="15.3" r="1.15" /><circle cx="13.6" cy="15.3" r="1.15" /><circle cx="16.8" cy="15.3" r="1.15" />
        <circle cx="7.2" cy="9.3" r="1.15" /><circle cx="10.4" cy="9.3" r="1.15" /><circle cx="13.6" cy="9.3" r="1.15" /><circle cx="16.8" cy="9.3" r="1.15" />
        <circle cx="9.8" cy="5.4" r="1.15" /><circle cx="14.2" cy="5.4" r="1.15" />
      </g>
    </svg>
  )
}

// Odtwarzanie — forma prezentacji „Animacja”.
export function PlayIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8.5v7l5.5-3.5z" />
    </svg>
  )
}

export function MenuIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function SearchIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </svg>
  )
}

export function GearIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5" />
      <circle cx="12" cy="12" r="6.3" />
    </svg>
  )
}

export function SunIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M21.5 12h-2M4.5 12h-2M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4M18.7 18.7l-1.4-1.4M6.7 6.7 5.3 5.3" />
    </svg>
  )
}

export function MoonIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...base}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  )
}
