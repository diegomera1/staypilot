import { CalendarDays, ChevronLeft, ChevronRight, Clock3, LogIn, LogOut, Plus } from 'lucide-react'
import type { CSSProperties } from 'react'
import { useState } from 'react'
import { BookingRow, Empty, UnitIcon, useWorkspace } from './context'
import type { Booking, Kind, Occupancy } from './domain'
import {
  dateLabel,
  distance,
  isActive,
  kindLabel,
  occupancy,
  shift,
  span,
  statusLabel,
  usd,
} from './domain'

function Timeline({ days, filter }: { days: number; filter: Kind | 'all' }) {
  const { viewDate, today, setDate, lang, t, open, rooms, bookings } = useWorkspace()
  const dates = Array.from({ length: days }, (_, i) => shift(viewDate, i))
  const schedule = bookings.filter(isActive)
  const visible = rooms.filter(
    (r) =>
      (r.active ||
        schedule.some(
          (b) => b.room_id === r.id && b.check_out > viewDate && b.check_in < shift(viewDate, days),
        )) &&
      (filter === 'all' || r.kind === filter),
  )
  const style = {
    '--days': days,
    '--grid-min': `${days * (days === 7 ? 92 : 68) + 162}px`,
  } as CSSProperties
  if (visible.length === 0)
    return <Empty>{t('No spaces to show.', 'No hay unidades para mostrar.')}</Empty>
  return (
    <section
      className="timeline-scroll"
      aria-label={t(
        'Reservation calendar. Scroll to see all nights.',
        'Calendario. Desplázate para ver todas las noches.',
      )}
    >
      <div className="timeline" style={style}>
        <div className="timeline-row date-head">
          <div className="room-cell">
            {t('Space', 'Unidad')}
            <span className="count">{visible.length}</span>
          </div>
          <div className="grid-days">
            {dates.map((day) => (
              <button
                type="button"
                key={day}
                className={`day-header ${day === today ? 'is-today' : ''}`}
                onClick={() => setDate(day)}
                aria-current={day === today ? 'date' : undefined}
              >
                <span>{dateLabel(day, lang, { weekday: 'short' }).replace('.', '')}</span>
                <strong>{Number(day.slice(-2))}</strong>
                <span className="sr-only">
                  {t('Start on', 'Empezar el')} {dateLabel(day, lang, { dateStyle: 'long' })}
                </span>
              </button>
            ))}
          </div>
        </div>
        {visible.map((room) => {
          const visits = schedule.filter(
            (b) => b.room_id === room.id && b.check_in < shift(viewDate, days) && b.check_out > viewDate,
          )
          return (
            <div className="timeline-row" key={room.id}>
              <div className="room-cell">
                <UnitIcon kind={room.kind} />
                <b>{room.code}</b>
                <span>{room.name}</span>
              </div>
              <div className="grid-days">
                {dates.map((day, i) => {
                  const occupied = visits.some((b) => day >= b.check_in && day < b.check_out)
                  const cell = `night ${day === today ? 'is-today ' : ''}${day < today ? 'past' : ''}`
                  const meta = { gridColumn: i + 1, gridRow: 1 }
                  return occupied || day < today || day > shift(today, 730) || !room.active ? (
                    <div key={day} style={meta} className={cell} />
                  ) : (
                    <button
                      type="button"
                      key={day}
                      className={cell}
                      style={meta}
                      aria-label={
                        t('Hold ', 'Retener ') +
                        room.code +
                        ' · ' +
                        dateLabel(day, lang, { dateStyle: 'long' })
                      }
                      onClick={() => open({ type: 'new', room: room.id, date: day })}
                    >
                      <Plus size={16} />
                    </button>
                  )
                })}
                {visits.map((b) => {
                  const bar = span(viewDate, days, b.check_in, b.check_out)
                  if (!bar) return null
                  const nights = distance(b.check_in, b.check_out)
                  const status = occupancy(b)
                  const text = [
                    bar.length >= 3 ? `${b.guest_name} ${nights}n` : b.guest_name,
                    room.code,
                    statusLabel(status, t),
                    `${dateLabel(b.check_in, lang)} – ${dateLabel(b.check_out, lang)}`,
                  ].join(' · ')
                  return (
                    <button
                      type="button"
                      key={b.id}
                      title={text}
                      data-booking={b.id}
                      className={[
                        'stay',
                        status,
                        bar.left ? 'clip-left' : '',
                        bar.right ? 'clip-right' : '',
                      ].join(' ')}
                      style={{ gridColumn: `${bar.first + 1} / span ${bar.length}`, gridRow: 1 }}
                      onClick={() => open({ type: 'detail', id: b.id })}
                    >
                      {status === 'held' ? <Clock3 size={13} aria-hidden /> : <i />}
                      <span>{b.guest_name}</span>
                      <span className="sr-only">
                        {room.code}, {statusLabel(status, t)}, {b.check_in} – {b.check_out}
                      </span>
                      {bar.length >= 3 && (
                        <small>
                          {nights}
                          {t('n', 'n')}
                        </small>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function DayList({ title, items, mode }: { title: string; items: Booking[]; mode: 'in' | 'out' }) {
  const { t } = useWorkspace()
  return (
    <section className="panel">
      <div className="panel-title">
        {mode === 'in' ? <LogIn /> : <LogOut />}
        <h3>{title}</h3>
        <span className="count">{items.length}</span>
      </div>
      {items.length ? (
        items.map((b) => <BookingRow key={b.id} booking={b} />)
      ) : (
        <Empty>{t('Nothing scheduled today.', 'Sin actividad prevista para hoy.')}</Empty>
      )}
    </section>
  )
}

export function Calendar() {
  const { lang, rooms, t, viewDate, setDate, bookings, today } = useWorkspace()
  const [days, setDays] = useState(7)
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const active = bookings.filter((b) => b.status === 'confirmed')
  const occupied = active.filter(
    (b) => b.check_in <= today && b.check_out > today && !b.departed_at,
  ).length
  const total = rooms.filter((r) => r.active).length
  const ratio = total ? Math.round((occupied / total) * 100) : 0
  const arrivals = active.filter((b) => b.check_in === today)
  const departures = active.filter((b) => b.check_out === today)
  const holds = bookings.filter((b) => b.status === 'held')
  const end = shift(viewDate, days - 1)
  const prev = shift(viewDate, -days)
  const next = shift(viewDate, days)
  const legend: Occupancy[] = ['confirmed', 'arrived', 'held', 'departed']
  const metrics = [
    {
      label: t('Occupancy tonight', 'Ocupación de hoy'),
      number: `${ratio}%`,
      hint: `${occupied} / ${total} ${t('spaces', 'unidades')}`,
      icon: <span className="ring" style={{ '--ratio': `${ratio}%` } as CSSProperties} />,
    },
    {
      label: t('Arrivals today', 'Llegadas de hoy'),
      number: arrivals.length,
      hint: `${arrivals.filter((b) => !b.arrived_at).length} ${t('expected', 'pendientes')}`,
      icon: <LogIn />,
    },
    {
      label: t('Departures today', 'Salidas de hoy'),
      number: departures.length,
      hint: `${departures.filter((b) => !b.departed_at).length} ${t('pending', 'pendientes')}`,
      icon: <LogOut />,
    },
    {
      label: t('Active holds', 'Retenciones activas'),
      number: holds.length,
      hint: `${usd(holds.reduce((sum, h) => sum + h.deposit_cents, 0))} ${t('due', 'por cobrar')}`,
      icon: <Clock3 />,
    },
  ]
  return (
    <>
      <div className="kpis">
        {metrics.map((k, i) => (
          <div key={k.label} className={`metric metric-${i}`}>
            <div>
              <div className="metric-label">{k.label}</div>
              <div className="metric-number">
                <strong>{k.number}</strong>
                <span>{k.hint}</span>
              </div>
            </div>
            <div className="metric-icon" aria-hidden>
              {k.icon}
            </div>
          </div>
        ))}
      </div>
      <section className="panel calendar-panel">
        <div className="calendar-nav">
          <div className="date-controls">
            <button type="button" className="outline today-button" onClick={() => setDate(today)}>
              {t('Today', 'Hoy')}
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={prev < shift(today, -730)}
              aria-label={t('Previous period', 'Periodo anterior')}
              onClick={() => setDate(prev)}
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={next > shift(today, 730)}
              aria-label={t('Next period', 'Periodo siguiente')}
              onClick={() => setDate(next)}
            >
              <ChevronRight />
            </button>
            <label className="date-picker">
              <CalendarDays size={16} />
              {dateLabel(viewDate, lang, {
                month: 'short',
                day: 'numeric',
                ...(viewDate.slice(0, 4) !== end.slice(0, 4) ? { year: 'numeric' } : {}),
              })}
              {' – '}
              {dateLabel(end, lang, {
                month: viewDate.slice(0, 7) === end.slice(0, 7) ? undefined : 'short',
                day: 'numeric',
              })}
              {', '}
              {end.slice(0, 4)}
              <input
                type="date"
                aria-label={t('Go to date', 'Ir a fecha')}
                min={shift(today, -730)}
                max={shift(today, 730)}
                value={viewDate}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid) setDate(e.target.value)
                }}
              />
            </label>
          </div>
          <div className="calendar-options">
            <select
              aria-label={t('Type of stay', 'Tipo de unidad')}
              value={filter}
              onChange={(e) => setFilter(e.target.value as Kind | 'all')}
            >
              <option value="all">{t('All spaces', 'Todas las unidades')}</option>
              {(['room', 'cabin', 'pitch'] as const).map((k) => (
                <option key={k} value={k}>
                  {kindLabel(k, t)}
                </option>
              ))}
            </select>
            <select
              aria-label={t('Calendar length', 'Extensión del calendario')}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[7, 14].map((n) => (
                <option value={n} key={n}>
                  {n} {t('days', 'días')}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Timeline key={`${viewDate}-${days}`} days={days} filter={filter} />
        <div className="legend">
          {legend.map((s) => (
            <span key={s}>
              <i className={s} />
              {statusLabel(s, t)}
            </span>
          ))}
          <span className="hint">
            {t('Select an open night to book', 'Elige una noche disponible para reservar')}
          </span>
        </div>
      </section>
      <div className="duo">
        <DayList title={t('Arrivals today', 'Llegadas de hoy')} items={arrivals} mode="in" />
        <DayList title={t('Departures today', 'Salidas de hoy')} items={departures} mode="out" />
      </div>
    </>
  )
}
