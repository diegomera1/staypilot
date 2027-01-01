import { BedDouble, ChevronRight, House, Tent, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useId, useRef } from 'react'
import type { Booking, Editor, Guest, Kind, Language, Room, SignedIn, T } from './domain'
import { dateLabel, initials, occupancy, statusLabel } from './domain'
import { message } from './transport'

export interface Workspace {
  session: SignedIn
  lang: Language
  t: T
  open: (editor: Editor | null) => void
  notify: (message: string) => void
  rooms: Room[]
  guests: Guest[]
  bookings: Booking[]
  holds: { count: number; amount_cents: number }
  notice: string
  today: string
  viewDate: string
  setDate: (v: string) => void
  refresh: () => Promise<unknown>
}
export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('Missing workspace')
  return ctx
}

export function Drawer({
  title,
  eyebrow,
  children,
  locked = false,
}: {
  title: string
  eyebrow: string
  children: ReactNode
  locked?: boolean
}) {
  const { t, open, notice } = useWorkspace()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      className="drawer"
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) open(null)
      }}
    >
      <div className="drawer-top no-print">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button
          type="button"
          className="icon-btn"
          disabled={locked}
          onClick={() => open(null)}
          aria-label={t('Close', 'Cerrar')}
        >
          <X />
        </button>
      </div>
      {notice && (
        <p className="drawer-success no-print" role="status">
          {notice}
        </p>
      )}
      {children}
    </dialog>
  )
}
export function ErrorNotice({ error, t }: { error: unknown; t: T }) {
  if (!error) return null
  return (
    <p role="alert" className="error">
      {message(error, t)}
    </p>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Avatar({ name }: { name: string }) {
  const hue = ['pine', 'clay', 'violet', 'sea'][name.charCodeAt(0) % 4]
  return (
    <span aria-hidden="true" className={`avatar ${hue}`}>
      {initials(name)}
    </span>
  )
}
export function UnitIcon({ kind }: { kind: Kind }) {
  const Icon = { cabin: House, room: BedDouble, pitch: Tent }[kind]
  return <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
}
export function Badge({ booking }: { booking: Booking }) {
  const { t } = useWorkspace()
  const s = occupancy(booking)
  return <span className={`badge ${s}`}>{statusLabel(s, t)}</span>
}
export function BookingRow({
  booking: b,
  showStatus = true,
}: {
  booking: Booking
  showStatus?: boolean
}) {
  const { lang, open } = useWorkspace()
  return (
    <button type="button" className="booking-row" onClick={() => open({ type: 'detail', id: b.id })}>
      <Avatar name={b.guest_name} />
      <span className="row-main">
        <b>{b.guest_name}</b>
        <small>
          {b.room_code} · {dateLabel(b.check_in, lang)} – {dateLabel(b.check_out, lang)}
        </small>
      </span>
      {showStatus && <Badge booking={b} />}
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  )
}
