export type Role = 'manager' | 'desk'
export type Kind = 'room' | 'cabin' | 'pitch'
export type Status = 'held' | 'confirmed' | 'expired' | 'cancelled'
export type Occupancy = Status | 'arrived' | 'departed'
export type Language = 'en' | 'es'
export type Tab = 'calendar' | 'bookings' | 'rooms' | 'guests' | 'payments' | 'activity'
export type T = (en: string, es: string) => string
export type Account = { id: string; name: string; role: Role; property: string }
export type Session = {
  actor: Omit<Account, 'property'> | null
  demo_accounts: Account[]
  csrf: string
  billing_mode: 'simulator' | 'stripe_test'
  hold_minutes: number
  property: { name: string; code: string; time_zone: string; today: string } | null
  now: string
}
export type SignedIn = Session & {
  actor: NonNullable<Session['actor']>
  property: NonNullable<Session['property']>
}
export type Room = {
  id: string
  name: string
  code: string
  kind: Kind
  nightly_cents: number
  capacity: number
  active: boolean
}
export type Guest = { id: string; name: string; email: string }
export type Quote = {
  check_in: string
  check_out: string
  party_size: number
  currency: 'USD'
  nights: { date: string; amount_cents: number }[]
  total_cents: number
  deposit_cents: number
}
export type Booking = Omit<Quote, 'nights'> & {
  id: string
  status: Status
  guest_id: string
  room_id: string
  room_name: string
  room_code: string
  guest_name: string
  reference: string
  expires_at: string
  arrived_at: string | null
  departed_at: string | null
  created_at: string
  paid_cents: number
  refunded_cents: number
  due_cents: number
  refund_due_cents: number
}
export type Payment = {
  id: string
  booking_id: string
  purpose: 'deposit' | 'balance'
  state: 'pending' | 'paid' | 'failed' | 'review'
  provider: Session['billing_mode']
  amount_cents: number
  currency: 'USD'
  paid_at: string | null
  created_at: string
  refund: {
    id: string
    state: 'pending' | 'review' | 'succeeded'
    amount_cents: number
    created_at: string
  } | null
}
export type LedgerEntry = Payment & { reference: string; booking_status: Status; guest_name: string }
export type BookingDetail = Booking & Pick<Quote, 'nights'> & { payments: Payment[] }
export type Activity = {
  id: string
  action: string
  reference: string | null
  by: string
  created_at: string
}
export type Editor =
  | { type: 'new'; room?: string; date?: string; guest?: string }
  | { type: 'guest' }
  | { type: 'room'; room?: Room }
  | { type: 'detail'; id: string; receipt?: boolean }
  | { type: 'accounts' }
  | { type: 'search' }

const dayInMs = 86_400_000
const asDay = (s: string) => Date.parse(`${s}T00:00:00Z`)
export function shift(s: string, offset: number) {
  return new Date(asDay(s) + dayInMs * offset).toISOString().slice(0, 10)
}
export function distance(from: string, to: string) {
  return (asDay(to) - asDay(from)) / dayInMs
}
export function span(start: string, days: number, checkIn: string, checkOut: string) {
  const first = Math.max(0, distance(start, checkIn))
  const last = Math.min(days, distance(start, checkOut))
  if (last <= first) return null
  return { first, length: last - first, left: checkIn < start, right: checkOut > shift(start, days) }
}
export function dateLabel(
  date: string,
  lang: Language,
  format: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-EC', {
    ...format,
    timeZone: 'UTC',
  }).format(asDay(date))
}
export function momentLabel(date: string, lang: Language, zone: string) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-EC', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zone,
  }).format(new Date(date))
}
export function usd(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s.charAt(0).toUpperCase())
    .join('')
}
export function occupancy(b: Booking): Occupancy {
  if (b.departed_at) return 'departed'
  if (b.arrived_at) return 'arrived'
  return b.status
}
export function statusLabel(s: Occupancy, t: T) {
  return {
    held: t('On hold', 'Retenida'),
    confirmed: t('Confirmed', 'Confirmada'),
    arrived: t('In house', 'En estancia'),
    departed: t('Checked out', 'Salida registrada'),
    expired: t('Expired', 'Vencida'),
    cancelled: t('Cancelled', 'Cancelada'),
  }[s]
}
export function kindLabel(k: Kind, t: T) {
  return { room: t('Room', 'Habitación'), cabin: t('Cabin', 'Cabaña'), pitch: t('Campsite', 'Parcela') }[
    k
  ]
}
export function isActive(b: Booking) {
  return b.status === 'held' || b.status === 'confirmed'
}
export function matches(text: string, ...values: string[]) {
  const normal = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase()
  return normal(values.join(' ')).includes(normal(text))
}
export function isCancelled(b: Booking) {
  return b.status === 'expired' || b.status === 'cancelled'
}
