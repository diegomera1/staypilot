import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Activity,
  BedDouble,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CreditCard,
  GalleryVerticalEnd,
  Landmark,
  LogOut,
  Menu,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react'
import type { ComponentType, FormEvent } from 'react'
import { useEffect, useState } from 'react'
import { Calendar } from './Calendar'
import { Avatar, Drawer, ErrorNotice, useWorkspace, WorkspaceContext } from './context'
import { Directory, Finder } from './Directory'
import type { Booking, Editor, Guest, Language, Room, Session, SignedIn, T, Tab } from './domain'
import { dateLabel, distance, shift } from './domain'
import { BookingEditor, GuestEditor, RoomEditor } from './EntryForms'
import { Reservation } from './Reservation'
import { cache, changeAccount, loadSession, read } from './transport'

function Brand() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" width="43" height="43" />
      <span>StayPilot</span>
    </div>
  )
}
function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 250 129" fill="none" aria-hidden="true">
      <circle cx="160" cy="46" r="23" fill="currentColor" opacity=".26" />
      <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-12 72 51 31 67 40 118 8 147 48 165 56 197 37 263 80M92 25 99 29 110 24 117 36 125 24 133 29" />
        <path d="M-10 81 37 61 55 65 85 43 109 65 136 53 191 79 229 59 258 69M-5 71C71 77 78 113 264 66M-11 89Q58 76 116 113T269 104M-3 108Q33 102 66 113Q119 137 247 86M-4 115Q59 106 81 132" />
        {[16, 26, 42, 202, 213, 226, 237].map((x, i) => (
          <path
            key={x}
            transform={`translate(${x} ${86 + (i % 3) * 3}) scale(${i % 3 === 0 ? 1.15 : 0.8})`}
            d="M0 4V-24L-6-13H-3L-9-4H9L3-13H6L0-24"
          />
        ))}
      </g>
    </svg>
  )
}
function Accounts({ session, t }: { session: Session; t: T }) {
  const change = useMutation({ mutationFn: changeAccount })
  function login(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    change.mutate(Object.fromEntries(new FormData(ev.currentTarget)))
  }
  return (
    <div className="stack">
      {session.demo_accounts.length ? (
        <>
          <p className="help">
            {t(
              'These fictional accounts let you test access across two separate properties.',
              'Cuentas de prueba para verificar el acceso en dos alojamientos independientes.',
            )}
          </p>
          {session.demo_accounts.map((a) => (
            <button
              className="account-option"
              type="button"
              key={a.id}
              disabled={change.isPending || a.id === session.actor?.id}
              onClick={() => change.mutate({ demo_id: a.id })}
            >
              <Avatar name={a.name} />
              <span className="row-main">
                <b>{a.name}</b>
                <small>
                  {a.property} ·{' '}
                  {a.role === 'manager' ? t('Manager', 'Gerencia') : t('Front desk', 'Recepción')}
                </small>
              </span>
              {session.actor?.id === a.id ? t('Current', 'Actual') : <ChevronRight size={18} />}
            </button>
          ))}
        </>
      ) : (
        !session.actor && (
          <form className="stack" onSubmit={login}>
            <label>
              {t('Property code', 'Código del alojamiento')}
              <input required name="property_code" />
            </label>
            <label>
              {t('Email', 'Correo')}
              <input required type="email" name="email" autoComplete="username" />
            </label>
            <label>
              {t('Password', 'Contraseña')}
              <input required type="password" name="password" autoComplete="current-password" />
            </label>
            <button disabled={change.isPending} type="submit" className="primary">
              {t('Sign in', 'Ingresar')}
            </button>
          </form>
        )
      )}
      <ErrorNotice error={change.error} t={t} />
      {session.actor && (
        <button
          type="button"
          className="outline"
          disabled={change.isPending}
          onClick={() => change.mutate(null)}
        >
          <LogOut />
          {t('Sign out', 'Cerrar sesión')}
        </button>
      )}
    </div>
  )
}
function Panel({ editor }: { editor: Editor }) {
  const { session, t } = useWorkspace()
  switch (editor.type) {
    case 'accounts':
      return (
        <Drawer title={t('Switch account', 'Cambiar cuenta')} eyebrow={t('Account', 'Cuenta')}>
          <div className="drawer-content">
            <Accounts session={session} t={t} />
          </div>
        </Drawer>
      )
    case 'guest':
      return <GuestEditor />
    case 'room':
      return <RoomEditor room={editor.room} />
    case 'new':
      return <BookingEditor {...editor} />
    case 'search':
      return <Finder />
    case 'detail':
      return <Reservation {...editor} />
  }
}

type Item = { tab: Tab; label: string; icon: ComponentType<{ size?: number }> }
function sections(t: T, manager: boolean): Item[] {
  const items: Item[] = [
    { tab: 'calendar', label: t('Calendar', 'Calendario'), icon: CalendarDays },
    { tab: 'bookings', label: t('Reservations', 'Reservas'), icon: BookOpen },
    { tab: 'guests', label: t('Guests', 'Huéspedes'), icon: Users },
    { tab: 'rooms', label: t('Rooms & sites', 'Habitaciones y parcelas'), icon: BedDouble },
    { tab: 'payments', label: t('Payments', 'Pagos'), icon: CreditCard },
  ]
  if (manager) items.push({ tab: 'activity', label: t('Activity', 'Actividad'), icon: Activity })
  return items
}

function Workspace({
  session,
  lang,
  t,
  switchLang,
}: {
  session: SignedIn
  lang: Language
  t: T
  switchLang: () => void
}) {
  const { actor, property } = session
  const [tab, setTab] = useState<Tab>('calendar')
  const [viewDate, setDate] = useState(session.property.today)
  const [editor, open] = useState<Editor | null>(() => {
    const id = new URLSearchParams(location.search).get('booking')
    return id && /^[a-f\d-]{36}$/i.test(id) ? { type: 'detail', id } : null
  })
  const [drawer, setDrawer] = useState(false)
  const [notice, notify] = useState('')
  const menu = sections(t, actor.role === 'manager')
  const rooms = useQuery({
    queryKey: ['rooms', actor.id],
    queryFn: ({ signal }) => read<{ rooms: Room[] }>('rooms', signal),
  })
  const guests = useQuery({
    queryKey: ['guests', actor.id],
    queryFn: ({ signal }) => read<{ guests: Guest[] }>('guests', signal),
  })
  const from = shift(viewDate, -60)
  const to = shift(viewDate, 120)
  const range = useQuery({
    queryKey: ['bookings', actor.id, from, to],
    queryFn: ({ signal }) =>
      read<{ bookings: Booking[]; today: string; holds: { count: number; amount_cents: number } }>(
        `bookings?from=${from}&to=${to}`,
        signal,
      ),
    refetchInterval: 20000,
  })
  const today = range.data?.today ?? property.today
  const offscreen = today < from || today >= to
  const current = useQuery({
    queryKey: ['today', actor.id, today],
    queryFn: ({ signal }) =>
      read<{ bookings: Booking[] }>(`bookings?from=${shift(today, -1)}&to=${shift(today, 31)}`, signal),
    enabled: offscreen,
    refetchInterval: 20000,
  })
  const bookings = range.data?.bookings ?? []
  const now =
    offscreen && tab === 'calendar'
      ? (current.data?.bookings ?? []).filter((b) => !bookings.some((row) => row.id === b.id))
      : []
  const error = rooms.error || guests.error || range.error || (offscreen && current.error)
  const waiting = !rooms.data || !guests.data || !range.data
  const title =
    tab === 'calendar'
      ? t('Reservation calendar', 'Calendario de reservas')
      : menu.find((m) => m.tab === tab)?.label
  const primary: Editor =
    tab === 'guests'
      ? { type: 'guest' }
      : tab === 'rooms' && actor.role === 'manager'
        ? { type: 'room' }
        : { type: 'new', date: shift(today, Math.max(0, distance(today, viewDate))) }
  const primaryLabel =
    primary.type === 'guest'
      ? t('Add guest', 'Agregar huésped')
      : primary.type === 'room'
        ? t('New space', 'Nueva unidad')
        : t('New booking', 'Nueva reserva')
  const refresh = () => cache.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
  useEffect(() => {
    document.title = `${title} · StayPilot`
  }, [title])
  useEffect(() => {
    if (location.search.includes('booking=')) history.replaceState(null, '', location.pathname)
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 4200)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    const listener = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k' && !editor) {
        ev.preventDefault()
        open({ type: 'search' })
      }
      if (ev.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [editor])
  function navigate(tab: Tab) {
    setDrawer(false)
    setTab(tab)
    window.scrollTo({ top: 0 })
  }
  function accounts() {
    setDrawer(false)
    open({ type: 'accounts' })
  }
  return (
    <WorkspaceContext.Provider
      value={{
        session,
        lang,
        t,
        open,
        notify,
        rooms: rooms.data?.rooms ?? [],
        guests: guests.data?.guests ?? [],
        bookings: [...bookings, ...now],
        holds: range.data?.holds ?? { count: 0, amount_cents: 0 },
        notice,
        today,
        viewDate,
        setDate,
        refresh,
      }}
    >
      <a className="skip-link" href="#main">
        {t('Skip to content', 'Saltar al contenido')}
      </a>
      <div className="shell">
        {drawer && (
          <button
            className="nav-shade"
            type="button"
            onClick={() => setDrawer(false)}
            aria-label={t('Close navigation', 'Cerrar menú')}
          />
        )}
        <aside className={`rail ${drawer ? 'shown' : ''}`}>
          <div className="rail-top">
            <Brand />
            <button
              aria-label={t('Close menu', 'Cerrar menú')}
              type="button"
              className="icon-btn mobile"
              onClick={() => setDrawer(false)}
            >
              <X />
            </button>
          </div>
          <button type="button" className="property-switch" onClick={accounts}>
            <span className="property-mark">
              <Landmark size={17} />
            </span>
            <span>{property.name}</span>
            <ChevronDown size={16} />
          </button>
          <nav aria-label={t('Workspace', 'Espacio de trabajo')}>
            <span className="rail-label">{t('Workspace', 'Operación')}</span>
            {menu.map(({ tab: id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                aria-current={tab === id ? 'page' : undefined}
                onClick={() => navigate(id)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </nav>
          <div className="rail-foot">
            <Landscape />
            <div className="rail-mode">
              <CircleDashed size={15} />
              {session.billing_mode === 'simulator'
                ? t('Demo · Simulated payments', 'Demo · Pagos simulados')
                : t('Stripe · Test mode', 'Stripe · Modo prueba')}
            </div>
            <button type="button" className="profile" onClick={accounts}>
              <Avatar name={actor.name} />
              <span className="sr-only">{t('Switch account', 'Cambiar cuenta')}</span>
              <span className="row-main">
                <b>{actor.name}</b>
                <small>
                  {actor.role === 'manager' ? t('Manager', 'Gerencia') : t('Front desk', 'Recepción')}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          </div>
        </aside>
        <main id="main" inert={drawer}>
          <div className="main-content">
            <div className="toolbar">
              <button
                type="button"
                className="icon-btn mobile"
                aria-label={t('Menu', 'Menú')}
                onClick={() => setDrawer(true)}
              >
                <Menu />
              </button>
              <div className="today">
                <GalleryVerticalEnd size={15} />
                <span>
                  {dateLabel(today, lang, {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </div>
              <button
                type="button"
                className="search-button"
                aria-label={t('Search ⌘ K', 'Buscar ⌘ K')}
                aria-keyshortcuts="Meta+K Control+K"
                onClick={() => open({ type: 'search' })}
              >
                <Search size={16} />
                <span>{t('Search', 'Buscar')}</span>
                <kbd>⌘ K</kbd>
              </button>
              <button
                className="language"
                type="button"
                onClick={switchLang}
                aria-label={t('ES · Cambiar a español', 'EN · Switch to English')}
              >
                {lang === 'en' ? 'ES' : 'EN'}
              </button>
            </div>
            <div className="page-head">
              <h1>{title}</h1>
              <button className="primary" type="button" onClick={() => open(primary)} disabled={waiting}>
                <Plus />
                <span>{primaryLabel}</span>
              </button>
            </div>
            {error ? (
              <div className="panel feedback">
                <ErrorNotice error={error} t={t} />
                <button type="button" className="outline" onClick={() => void refresh()}>
                  {t('Retry', 'Reintentar')}
                </button>
              </div>
            ) : waiting ? (
              <p className="loading" role="status">
                {t('Loading your workspace…', 'Cargando datos…')}
              </p>
            ) : tab === 'calendar' ? (
              <Calendar />
            ) : (
              <Directory key={tab} tab={tab} />
            )}
            <footer>
              StayPilot <span>·</span> {property.time_zone} <span>·</span> USD <span>·</span>{' '}
              {t('Synthetic data only', 'Solo datos de prueba')}
            </footer>
          </div>
        </main>
      </div>
      {editor && <Panel key={editor.type} editor={editor} />}
      {notice && !editor && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </WorkspaceContext.Provider>
  )
}

export function App() {
  const [lang, setLang] = useState<Language>(() =>
    localStorage.getItem('staypilot-lang') === 'es' ? 'es' : 'en',
  )
  const t: T = (en, es) => (lang === 'es' ? es : en)
  const session = useQuery({ queryKey: ['session'], queryFn: loadSession, staleTime: Infinity })
  function switchLang() {
    const next = lang === 'en' ? 'es' : 'en'
    setLang(next)
    localStorage.setItem('staypilot-lang', next)
  }
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  if (session.data?.actor && session.data.property)
    return (
      <Workspace
        key={session.data.actor.id}
        session={session.data as SignedIn}
        lang={lang}
        t={t}
        switchLang={switchLang}
      />
    )
  return (
    <main className="login">
      <section className="login-card stack">
        <Brand />
        {session.isPending ? (
          <p role="status">{t('Opening the front desk…', 'Abriendo recepción…')}</p>
        ) : session.data ? (
          <>
            <h2>{t('Sign in', 'Ingresar')}</h2>
            <Accounts session={session.data} t={t} />
          </>
        ) : (
          <>
            <ErrorNotice error={session.error} t={t} />
            <button type="button" className="outline" onClick={() => void session.refetch()}>
              {t('Retry', 'Reintentar')}
            </button>
          </>
        )}
        <button type="button" className="text-btn" onClick={switchLang}>
          {t('Español', 'English')}
        </button>
      </section>
    </main>
  )
}
