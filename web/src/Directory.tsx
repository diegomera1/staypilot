import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, CalendarPlus, ChevronRight, Search } from 'lucide-react'
import { useState } from 'react'
import { Avatar, Badge, BookingRow, Drawer, Empty, ErrorNotice, UnitIcon, useWorkspace } from './context'
import type { Activity, LedgerEntry, Tab } from './domain'
import { dateLabel, kindLabel, matches, momentLabel, occupancy, shift, statusLabel, usd } from './domain'
import { paymentLabel } from './Reservation'
import { read } from './transport'

export function Finder() {
  const { t, open, bookings, guests, rooms } = useWorkspace()
  const [term, setTerm] = useState('')
  const rows = bookings
    .filter((b) => matches(term, b.reference, b.guest_name, b.room_code, b.room_name))
    .slice(0, 12)
  const people = term ? guests.filter((g) => matches(term, g.name, g.email)).slice(0, 5) : []
  const spaces = term ? rooms.filter((r) => r.active && matches(term, r.code, r.name)).slice(0, 4) : []
  return (
    <Drawer title={t('Search', 'Buscar')} eyebrow={t('Front desk', 'Recepción')}>
      <div className="drawer-content stack">
        <Filter
          term={term}
          onChange={setTerm}
          label={t('Guest, room or reference', 'Nombre, unidad o referencia')}
        />
        <p className="help">
          {t(
            'Searches the current reservation window, guests and active spaces.',
            'Busca en el periodo seleccionado, los huéspedes y las unidades activas.',
          )}
        </p>
        {rows.length > 0 && (
          <section>
            <h3>{t('Reservations', 'Reservas')}</h3>
            {rows.map((b) => (
              <BookingRow key={b.id} booking={b} />
            ))}
          </section>
        )}
        {people.length + spaces.length > 0 && (
          <section>
            <h3>{t('Start a new booking', 'Crear una reserva')}</h3>
            {people.map((g) => (
              <button
                type="button"
                key={g.id}
                className="booking-row"
                onClick={() => open({ type: 'new', guest: g.id })}
              >
                <Avatar name={g.name} />
                <span className="row-main">{g.name}</span>
                <CalendarPlus size={18} />
              </button>
            ))}
            {spaces.map((r) => (
              <button
                type="button"
                key={r.id}
                className="booking-row"
                onClick={() => open({ type: 'new', room: r.id })}
              >
                <UnitIcon kind={r.kind} />
                <span className="row-main">
                  {r.code} · {r.name}
                </span>
                <CalendarPlus size={18} />
              </button>
            ))}
          </section>
        )}
        {!rows.length && !people.length && !spaces.length && (
          <Empty>{t('No results', 'Sin resultados')}</Empty>
        )}
      </div>
    </Drawer>
  )
}

function Filter({
  term,
  onChange,
  label,
}: {
  term: string
  onChange: (s: string) => void
  label: string
}) {
  return (
    <label className="filter">
      <Search size={17} />
      <input
        type="search"
        value={term}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
      />
    </label>
  )
}

export function Directory({ tab }: { tab: Tab }) {
  const { session, open, lang, t, rooms, guests, bookings, today, viewDate, setDate } = useWorkspace()
  const [term, setTerm] = useState('')
  const [stage, setStage] = useState('')
  const manager = session.actor.role === 'manager'
  const results = bookings.filter(
    (b) =>
      matches(term, b.guest_name, b.reference, b.room_code, b.room_name) &&
      (!stage || occupancy(b) === stage),
  )
  const people = guests.filter((g) => matches(term, g.name, g.email))
  const units = rooms.filter((r) => matches(term, r.name, r.code, kindLabel(r.kind, t)))
  const day = (s: string) => dateLabel(s, lang, { dateStyle: 'medium' })
  return (
    <section className="panel records">
      <div className="records-nav">
        <Filter term={term} onChange={setTerm} label={t('Filter records', 'Filtrar registros')} />
        {tab === 'bookings' && (
          <>
            <select
              aria-label={t('Filter by status', 'Filtrar por estado')}
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">{t('All statuses', 'Todos los estados')}</option>
              {(['held', 'confirmed', 'arrived', 'departed', 'expired', 'cancelled'] as const).map(
                (s) => (
                  <option key={s} value={s}>
                    {statusLabel(s, t)}
                  </option>
                ),
              )}
            </select>
            <label className="period">
              {t('Around', 'Ver desde')}{' '}
              <input
                type="date"
                min={shift(today, -730)}
                max={shift(today, 730)}
                value={viewDate}
                onChange={(e) => {
                  if (e.target.validity.valid && e.target.value) setDate(e.target.value)
                }}
              />
            </label>
          </>
        )}
      </div>
      {tab === 'bookings' && (
        <>
          <div className="window-label">
            {day(shift(viewDate, -60))} – {day(shift(viewDate, 119))}
          </div>
          {results.map((b) => (
            <button
              type="button"
              key={b.id}
              className="directory-row"
              onClick={() => open({ type: 'detail', id: b.id })}
            >
              <span className="person">
                <Avatar name={b.guest_name} />
                <span>
                  <b>{b.guest_name}</b>
                  <small>{b.reference}</small>
                </span>
              </span>
              <span>
                {b.room_code} · {b.room_name}
                <small>
                  {day(b.check_in)} – {day(b.check_out)}
                </small>
              </span>
              <Badge booking={b} />
              <b className="right">{usd(b.total_cents)}</b>
              <ChevronRight />
            </button>
          ))}
          {!results.length && (
            <Empty>{t('No bookings match these filters.', 'Sin reservas con esos filtros.')}</Empty>
          )}
        </>
      )}
      {tab === 'guests' && (
        <>
          {people.map((g) => (
            <div key={g.id} className="directory-row people">
              <span className="person">
                <Avatar name={g.name} />
                <span>
                  <b>{g.name}</b>
                  <small>{g.email}</small>
                </span>
              </span>
              <button
                type="button"
                className="outline"
                onClick={() => open({ type: 'new', guest: g.id })}
              >
                <CalendarPlus />
                {t('Book', 'Reservar')}
              </button>
            </div>
          ))}
          {!people.length && <Empty>{t('No matching guests.', 'Sin huéspedes coincidentes.')}</Empty>}
        </>
      )}
      {tab === 'rooms' && (
        <>
          <div className="spaces">
            {units.map((r) => (
              <article key={r.id} className="space-card">
                <div className="between">
                  <span className="unit-code">
                    <UnitIcon kind={r.kind} />
                    {r.code}
                  </span>
                  <small>{kindLabel(r.kind, t)}</small>
                </div>
                <h3>{r.name}</h3>
                <p>
                  {r.capacity} {t('guests', 'huéspedes')} · {usd(r.nightly_cents)} /{' '}
                  {t('night', 'noche')}
                </p>
                <div className="between">
                  {r.active ? (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => open({ type: 'new', room: r.id })}
                    >
                      {t('Book', 'Reservar')}
                      <ArrowUpRight />
                    </button>
                  ) : (
                    <span className="badge cancelled">{t('Inactive', 'Inactiva')}</span>
                  )}
                  {manager && (
                    <button
                      type="button"
                      className="outline"
                      aria-label={t('Edit ', 'Editar ') + r.code}
                      onClick={() => open({ type: 'room', room: r })}
                    >
                      {t('Edit', 'Editar')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!units.length && <Empty>{t('No matching spaces.', 'Sin unidades coincidentes.')}</Empty>}
        </>
      )}
      {tab === 'payments' && <Ledger term={term} />}
      {tab === 'activity' && manager && <History term={term} />}
    </section>
  )
}

function Ledger({ term }: { term: string }) {
  const { session, t, lang, open } = useWorkspace()
  const [filter, setFilter] = useState(false)
  const query = useQuery({
    queryKey: ['ledger', session.actor.id],
    queryFn: ({ signal }) => read<{ payments: LedgerEntry[] }>('payments', signal),
  })
  const visible = query.data?.payments.filter(
    (p) =>
      matches(term, p.guest_name, p.reference, paymentLabel(p, t)) &&
      (!filter ||
        ((p.state === 'paid' || p.state === 'review') &&
          ['cancelled', 'expired'].includes(p.booking_status) &&
          p.refund?.state !== 'succeeded')),
  )
  const format = (s: string) => momentLabel(s, lang, session.property.time_zone)
  return (
    <>
      <label className="box-label ledger-filter">
        <input type="checkbox" checked={filter} onChange={(e) => setFilter(e.target.checked)} />
        {t('Outstanding refunds only', 'Solo reembolsos pendientes')}
      </label>
      <ErrorNotice error={query.error} t={t} />
      {query.isPending && <Empty>{t('Loading…', 'Cargando…')}</Empty>}
      {visible?.map((p) => (
        <button
          key={p.id}
          type="button"
          className="directory-row"
          onClick={() => open({ type: 'detail', id: p.booking_id })}
        >
          <span>
            <b>{p.guest_name}</b>
            <small>{p.reference}</small>
          </span>
          <span>
            {p.purpose === 'deposit' ? t('Deposit', 'Depósito') : t('Balance', 'Saldo')}
            <small>{format(p.created_at)}</small>
          </span>
          <span className={`badge ${p.refund ? 'cancelled' : p.state === 'paid' ? 'arrived' : 'held'}`}>
            {paymentLabel(p, t)}
          </span>
          <b className="right">{usd(p.amount_cents)}</b>
          <ChevronRight />
        </button>
      ))}
      {visible?.length === 0 && (
        <Empty>{t('No payments in this view.', 'Sin pagos en esta vista.')}</Empty>
      )}
    </>
  )
}

function History({ term }: { term: string }) {
  const { session, t, lang } = useWorkspace()
  const query = useQuery({
    queryKey: ['activity', session.actor.id],
    queryFn: ({ signal }) => read<{ activity: Activity[] }>('activity', signal),
  })
  const names: Record<string, string> = {
    'booking.held': t('Booking held', 'Reserva retenida'),
    'booking.expired': t('Hold expired', 'Retención vencida'),
    'booking.cancel': t('Booking cancelled', 'Reserva cancelada'),
    'booking.check_in': t('Guest checked in', 'Entrada registrada'),
    'booking.check_out': t('Guest checked out', 'Salida registrada'),
    'room.updated': t('Space updated', 'Unidad actualizada'),
    'room.created': t('Space added', 'Unidad agregada'),
    'guest.created': t('Guest added', 'Huésped agregado'),
    'payment.paid': t('Payment received', 'Pago recibido'),
    'payment.review': t('Payment needs review', 'Pago en revisión'),
    'payment.pending': t('Payment initiated', 'Pago iniciado'),
    'payment.failed': t('Payment failed', 'Falló el pago'),
    'refund.succeeded': t('Payment refunded', 'Pago devuelto'),
    'refund.pending': t('Refund requested', 'Reembolso solicitado'),
    'refund.review': t('Refund needs review', 'Revisar reembolso'),
  }
  const visible = query.data?.activity.filter((a) =>
    matches(term, a.by, a.reference ?? '', names[a.action] ?? a.action),
  )
  return (
    <>
      <ErrorNotice error={query.error} t={t} />
      {query.isPending && <Empty>{t('Loading…', 'Cargando…')}</Empty>}
      {visible?.map((a) => (
        <div key={a.id} className="directory-row history">
          <span>
            <b>{names[a.action] ?? a.action}</b>
            <small>{a.reference ?? '—'}</small>
          </span>
          <span>{a.by === 'System' ? t('System', 'Sistema') : a.by}</span>
          <time dateTime={a.created_at}>
            {momentLabel(a.created_at, lang, session.property.time_zone)}
          </time>
        </div>
      ))}
      {visible?.length === 0 && <Empty>{t('No activity found.', 'Sin actividad.')}</Empty>}
    </>
  )
}
