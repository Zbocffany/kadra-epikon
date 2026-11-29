'use client'

// Górna belka publiczna w wyglądzie kart V2.
// Komputer: wszystkie karty jako przyciski z ikonami, pogrupowane (mecze i ludzie | miejsca | Polska).
// Telefon / wąskie okno: zwarty pasek z nazwą bieżącej karty i przyciskiem „Menu” (lista kart w grupach).
// Belka przykleja się do góry, chowa przy przewijaniu w dół i wraca przy ruchu w górę; jej bieżącą wysokość
// podaje zmienna CSS --kv-nav-offset (lewy panel filtrów kart przesuwa się o nią, żeby belka go nie zasłaniała).

import { useEffect, useRef, useState, type ComponentType } from 'react'
import { usePathname } from 'next/navigation'
import SmartPrefetchLink from '@/components/navigation/SmartPrefetchLink'
import SettingsMenu from '@/components/navigation/SettingsMenu'
import SiteSearchPanel, { SITE_SEARCH_TRIGGER } from '@/components/navigation/SiteSearch'
import {
  ChartIcon,
  ClipboardIcon,
  CloseIcon,
  FlagIcon,
  GlobeIcon,
  HomeIcon,
  MenuIcon,
  PitchIcon,
  SearchIcon,
  ShieldIcon,
  ShirtIcon,
  StadiumIcon,
  WhistleIcon,
} from '@/components/kadra-v2/KadraV2Icons'
import { warmPublicDatasets } from '@/lib/public/data/client'
import { datasetsForPath } from '@/lib/public/data/registry'

type MenuItem = {
  href: string
  label: string
  icon: ComponentType<{ className?: string }>
  // Inne adresy tej samej karty (np. Miasta i stadiony: /cities i /stadiums — przełącznik w karcie zmienia adres).
  also?: string[]
}

const HOME: MenuItem = { href: '/', label: 'Strona główna', icon: HomeIcon }

const GROUPS: Array<{ label: string; items: MenuItem[] }> = [
  {
    label: 'Mecze i ludzie',
    items: [
      { href: '/matches', label: 'Mecze', icon: PitchIcon },
      { href: '/players', label: 'Piłkarze', icon: ShirtIcon },
      { href: '/coaches', label: 'Trenerzy', icon: ClipboardIcon },
      { href: '/referees', label: 'Sędziowie', icon: WhistleIcon },
    ],
  },
  {
    label: 'Miejsca',
    items: [
      { href: '/countries', label: 'Kraje', icon: GlobeIcon },
      { href: '/clubs', label: 'Kluby', icon: ShieldIcon },
      { href: '/cities', label: 'Miasta i stadiony', icon: StadiumIcon, also: ['/stadiums'] },
    ],
  },
  {
    label: 'Polska',
    items: [
      { href: '/poland', label: 'Polska', icon: FlagIcon },
      { href: '/statistics', label: 'Statystyki', icon: ChartIcon },
    ],
  },
]

const ALL_ITEMS: MenuItem[] = [HOME, ...GROUPS.flatMap((group) => group.items)]

function isActivePath(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

function isActiveItem(pathname: string, item: MenuItem) {
  return isActivePath(pathname, item.href) || (item.also ?? []).some((path) => isActivePath(pathname, path))
}

// Dane karty pobierane „na zamiar” (najechanie / fokus / dotyk) — zbiory z rejestru danych publicznych.
function warmHandler(href: string): (() => void) | undefined {
  const datasets = datasetsForPath(href)
  return datasets.length > 0 ? () => warmPublicDatasets(datasets) : undefined
}

function NavLink({ item, active, variant, onNavigate }: { item: MenuItem; active: boolean; variant: 'bar' | 'home' | 'panel'; onNavigate?: () => void }) {
  const Icon = item.icon
  const warm = warmHandler(item.href)
  const base = 'kv-nav-item inline-flex items-center rounded-lg font-barlow font-semibold transition-colors'
  const size =
    variant === 'panel'
      ? 'w-full gap-2.5 px-3 py-2 text-[17px]'
      : variant === 'home'
        ? 'h-9 w-9 justify-center'
        : 'gap-1.5 px-2.5 py-1.5 text-[15px] leading-none'
  return (
    <SmartPrefetchLink
      href={item.href}
      // Główne menu: prefetch z widoku (listy w aplikacji go nie mają).
      prefetch
      onMouseEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={variant === 'home' ? item.label : undefined}
      data-tooltip={variant === 'home' ? item.label : undefined}
      className={`${base} ${size} ${active ? 'kv-nav-item--active' : ''}`}
    >
      <Icon className={variant === 'bar' ? 'hidden h-4 w-4 shrink-0 xl:block' : 'h-5 w-5 shrink-0'} />
      {variant === 'home' ? null : <span className="whitespace-nowrap">{item.label}</span>}
    </SmartPrefetchLink>
  )
}

type PublicTopMenuProps = {
  adminRole?: 'ADMIN' | 'EDITOR' | null
}

// Wygląd przycisków po prawej (bez `display` — część jest widoczna tylko na komputerze albo tylko na telefonie).
const CONTROL_LOOK = 'kv-nav-control h-9 items-center justify-center rounded-lg text-sm font-semibold transition-colors'
const CONTROL_CLASS = `inline-flex ${CONTROL_LOOK}`

export default function PublicTopMenu({ adminRole = null }: PublicTopMenuProps) {
  const pathname = usePathname()
  const headerRef = useRef<HTMLElement | null>(null)
  const [hidden, setHidden] = useState(false)
  // Menu na telefonie jest otwarte tylko na adresie, na którym je otwarto — przejście na inną kartę je zamyka.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null)
  const menuOpen = menuOpenAt === pathname
  // Wyszukiwarka — tak samo: przejście na inną stronę ją zamyka.
  const [searchOpenAt, setSearchOpenAt] = useState<string | null>(null)
  const searchOpen = searchOpenAt === pathname
  // Menu ustawień (motyw, widok admina) — tak samo.
  const [settingsOpenAt, setSettingsOpenAt] = useState<string | null>(null)
  const settingsOpen = settingsOpenAt === pathname
  const isPublic = !pathname.startsWith('/admin') && !pathname.startsWith('/login')

  // Chowanie przy przewijaniu w dół, powrót przy ruchu w górę (i zawsze przy samej górze strony).
  useEffect(() => {
    if (!isPublic) return
    let lastY = window.scrollY
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const y = window.scrollY
        const delta = y - lastY
        if (y < 80) setHidden(false)
        else if (delta > 6) setHidden(true)
        else if (delta < -6) setHidden(false)
        if (Math.abs(delta) > 6 || y < 80) lastY = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [isPublic])

  const visible = !hidden || menuOpen || searchOpen || settingsOpen

  // Wysokość widocznej belki dla przyklejonych elementów kart (--kv-nav-offset).
  useEffect(() => {
    const root = document.documentElement
    if (!isPublic) {
      root.style.removeProperty('--kv-nav-offset')
      return
    }
    const height = headerRef.current?.offsetHeight ?? 0
    root.style.setProperty('--kv-nav-offset', visible ? `${height}px` : '0px')
  }, [isPublic, visible])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpenAt(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  // „/” otwiera wyszukiwarkę (poza polami tekstowymi).
  useEffect(() => {
    if (!isPublic) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      event.preventDefault()
      setMenuOpenAt(null)
      setSearchOpenAt(window.location.pathname)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isPublic])

  if (!isPublic) {
    return null
  }

  const activeItem = ALL_ITEMS.find((item) => isActiveItem(pathname, item)) ?? null
  const closeMenu = () => setMenuOpenAt(null)
  const closeSearch = () => setSearchOpenAt(null)
  const warmSearch = () => warmPublicDatasets(['search-index'])
  const toggleSearch = () => {
    setMenuOpenAt(null)
    setSettingsOpenAt(null)
    setSearchOpenAt(searchOpen ? null : pathname)
  }
  const toggleSettings = () => {
    setMenuOpenAt(null)
    setSearchOpenAt(null)
    setSettingsOpenAt(settingsOpen ? null : pathname)
  }
  const closeSettings = () => setSettingsOpenAt(null)
  const searchTrigger = { [SITE_SEARCH_TRIGGER]: '' }

  return (
    <header
      ref={headerRef}
      className={`kv-nav sticky top-0 z-40 backdrop-blur-md transition-transform duration-200 motion-reduce:transition-none ${visible ? 'translate-y-0' : '-translate-y-full'}`}
    >
      <div className="mx-auto flex max-w-[80rem] items-center justify-between gap-3 px-4 py-2 sm:px-8">
        {/* Komputer: wszystkie karty. */}
        <nav aria-label="Karty" className="hidden items-center gap-1 lg:flex">
          <NavLink item={HOME} active={isActiveItem(pathname, HOME)} variant="home" />
          {GROUPS.map((group) => (
            <div key={group.label} className="flex items-center gap-1">
              <span aria-hidden className="kv-nav-divider mx-1.5 h-6 w-px" />
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} active={isActiveItem(pathname, item)} variant="bar" />
              ))}
            </div>
          ))}
        </nav>

        {/* Telefon: strona główna + nazwa bieżącej karty. */}
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <NavLink item={HOME} active={isActiveItem(pathname, HOME)} variant="home" />
          {activeItem && activeItem !== HOME ? (
            <span className="truncate font-barlow text-[18px] font-bold">{activeItem.label}</span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Szukaj: komputer — przycisk z napisem i skrótem, telefon — sama lupa (jedno okienko wyszukiwarki). */}
          <button
            type="button"
            {...searchTrigger}
            onClick={toggleSearch}
            onMouseEnter={warmSearch}
            onFocus={warmSearch}
            aria-expanded={searchOpen}
            className={`hidden gap-2 px-3 lg:inline-flex ${CONTROL_LOOK}`}
          >
            <SearchIcon className="h-4 w-4" />
            <span className="font-barlow text-[15px]">Szukaj</span>
            <kbd className="kv-nav-muted rounded border border-[var(--kv-nav-border)] px-1 text-[11px] leading-4">/</kbd>
          </button>
          <button
            type="button"
            {...searchTrigger}
            onClick={toggleSearch}
            onTouchStart={warmSearch}
            aria-label="Szukaj"
            aria-expanded={searchOpen}
            className={`inline-flex w-9 lg:hidden ${CONTROL_LOOK}`}
          >
            <SearchIcon className="h-5 w-5" />
          </button>
          {/* Jedno menu ustawień dla obu układów — dwie kopie (komputer / telefon) zamykały się nawzajem
              przy kliknięciu („kliknięcie obok” drugiej kopii), więc przełączniki nie działały. */}
          <SettingsMenu adminRole={adminRole} open={settingsOpen} onToggle={toggleSettings} onClose={closeSettings} buttonClassName={`${CONTROL_CLASS} w-9`} />
          <SmartPrefetchLink href="/login" className={`hidden px-3 font-barlow text-[15px] lg:inline-flex ${CONTROL_LOOK}`}>
            Zaloguj
          </SmartPrefetchLink>
          <button
            type="button"
            onClick={() => {
              setSearchOpenAt(null)
              setSettingsOpenAt(null)
              setMenuOpenAt(menuOpen ? null : pathname)
            }}
            aria-expanded={menuOpen}
            aria-controls="kv-nav-menu"
            className={`inline-flex gap-1.5 px-3 lg:hidden ${CONTROL_LOOK}`}
          >
            {menuOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
            <span className="font-barlow text-[15px]">Menu</span>
          </button>
        </div>
      </div>

      {searchOpen ? <SiteSearchPanel onClose={closeSearch} /> : null}

      {menuOpen ? (
        <div id="kv-nav-menu" className="kv-nav-panel max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-4 pb-5 pt-2 sm:px-8 lg:hidden">
          <div className="mx-auto grid max-w-[80rem] gap-4 sm:grid-cols-3">
            {GROUPS.map((group) => (
              <section key={group.label}>
                <h2 className="kv-nav-muted px-3 pb-1 text-[11px] font-bold uppercase tracking-wider">{group.label}</h2>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => (
                    <NavLink key={item.href} item={item} active={isActiveItem(pathname, item)} variant="panel" onNavigate={closeMenu} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="mx-auto mt-4 flex max-w-[80rem] items-center justify-end gap-2 border-t border-[var(--kv-nav-border)] pt-3">
            <SmartPrefetchLink href="/login" onClick={closeMenu} className={`${CONTROL_CLASS} px-3 font-barlow text-[15px]`}>
              Zaloguj
            </SmartPrefetchLink>
          </div>
        </div>
      ) : null}
    </header>
  )
}
