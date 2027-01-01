import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarPlus, CircleCheck, Clock3, Plus, UserPlus } from 'lucide-react'
import type { FormEvent } from 'react'
import { useEffect, useState } from 'react'
import { Drawer, ErrorNotice, useWorkspace } from './context'
import type { Booking, Guest, Kind, Quote, Room } from './domain'
import { dateLabel, distance, kindLabel, shift, usd } from './domain'
import { read, write } from './transport'

function GuestFields({ completed }: { completed: (guest: Guest) => void }) {
  const { t, refresh, session } = useWorkspace()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const save = useMutation({
    mutationFn: () => write<{ guest: Guest }>('guests', { name, email }),
    onSuccess: async ({ guest }) => {
      await refresh()
      completed(guest)
    },
  })
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      <label>
        {t('Full name', 'Nombre completo')}
        <input
          required
          maxLength={90}
          value={name}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          placeholder={t('Sample guest', 'Huésped de prueba')}
        />
      </label>
      <label>
        {t('Email', 'Correo electrónico')}
        <input
          type="email"
          required
          maxLength={200}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="off"
          placeholder="guest@example.invalid"
        />
      </label>
      {session.demo_accounts.length > 0 && (
        <p className="help">
          {t(
            'Use a fictional name and an email ending in @example.invalid. No emails will be sent.',
            'Usa un nombre ficticio y un correo terminado en @example.invalid. No se enviarán correos.',
          )}
        </p>
      )}
      <ErrorNotice error={save.error} t={t} />
      <button type="submit" className="primary" disabled={save.isPending}>
        <UserPlus />
        {t('Save guest', 'Guardar huésped')}
      </button>
    </form>
  )
}
export function GuestEditor() {
  const { t, notify, open } = useWorkspace()
  return (
    <Drawer eyebrow={t('Directory', 'Directorio')} title={t('New guest', 'Nuevo huésped')}>
      <div className="drawer-content">
        <GuestFields
          completed={() => {
            open(null)
            notify(t('Guest added', 'Huésped registrado'))
          }}
        />
      </div>
    </Drawer>
  )
}

export function RoomEditor({ room }: { room?: Room }) {
  const { t, refresh, open, notify } = useWorkspace()
  const save = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      write(room ? `rooms/${room.id}` : 'rooms', values, room ? 'PATCH' : 'POST'),
    onSuccess: async () => {
      await refresh()
      open(null)
      notify(t('Space saved', 'Unidad guardada'))
    },
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const nightly = String(data.get('nightly')).split('.')
    const cents = Number(nightly[0]) * 100 + Number((nightly[1] ?? '').padEnd(2, '0'))
    save.mutate({
      name: data.get('name'),
      capacity: Number(data.get('capacity')),
      nightly_cents: cents,
      ...(room
        ? { active: data.get('active') === 'on' }
        : { code: data.get('code'), kind: data.get('kind') }),
    })
  }
  return (
    <Drawer
      eyebrow={t('Rooms & sites', 'Habitaciones y parcelas')}
      title={room ? t('Edit space', 'Editar unidad') : t('New space', 'Nueva unidad')}
      locked={save.isPending}
    >
      <form className="drawer-content stack" onSubmit={submit}>
        <div className="fields">
          <label>
            {t('Code', 'Código')}
            <input
              name="code"
              required
              pattern="[a-zA-Z0-9\-]+"
              disabled={!!room}
              maxLength={16}
              defaultValue={room?.code}
              placeholder="C4"
            />
          </label>
          <label>
            {t('Type', 'Tipo')}
            <select name="kind" defaultValue={room?.kind} disabled={!!room}>
              {(['room', 'cabin', 'pitch'] as Kind[]).map((kind) => (
                <option value={kind} key={kind}>
                  {kindLabel(kind, t)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          {t('Display name', 'Nombre')}
          <input name="name" required maxLength={60} defaultValue={room?.name} />
        </label>
        <div className="fields">
          <label>
            {t('Capacity', 'Capacidad')}
            <input
              name="capacity"
              type="number"
              min={1}
              max={24}
              required
              step="1"
              defaultValue={room?.capacity ?? 2}
            />
          </label>
          <label>
            {t('Nightly rate (USD)', 'Tarifa por noche (USD)')}
            <input
              name="nightly"
              required
              type="number"
              step=".01"
              min="1"
              max="100000"
              defaultValue={room ? (room.nightly_cents / 100).toFixed(2) : undefined}
            />
          </label>
        </div>
        {room && (
          <label className="box-label">
            <input name="active" type="checkbox" defaultChecked={room.active} />
            {t('Available for new reservations', 'Disponible para nuevas reservas')}
          </label>
        )}
        <p className="help">
          {t(
            'Price changes apply to future bookings. Existing reservations keep the original quote.',
            'Las reservas existentes mantienen su cotización original.',
          )}
        </p>
        <ErrorNotice error={save.error} t={t} />
        <button type="submit" disabled={save.isPending} className="primary">
          <CircleCheck />
          {t('Save space', 'Guardar unidad')}
        </button>
      </form>
    </Drawer>
  )
}

export function BookingEditor({ room, date, guest }: { room?: string; date?: string; guest?: string }) {
  const { rooms, guests, session, t, today, refresh, open, notify, lang, setDate } = useWorkspace()
  const [start, setStart] = useState(date ?? today)
  const [end, setEnd] = useState(shift(start, 1))
  const [roomId, setRoom] = useState(room ?? '')
  const [guestId, setGuest] = useState(guest ?? '')
  const [adding, setAdding] = useState(false)
  const [party, setParty] = useState(1)
  const length = distance(start, end)
  const valid = start >= today && start <= shift(today, 730) && length > 0 && length <= 30
  const available = useQuery({
    queryKey: ['availability', session.actor.id, start, end, party],
    queryFn: ({ signal }) =>
      read<{ available: { room: Room; quote: Quote }[] }>(
        'availability?' +
          new URLSearchParams({ check_in: start, check_out: end, party_size: String(party) }),
        signal,
      ),
    enabled: valid,
    staleTime: 0,
  })
  const choices = valid ? (available.data?.available ?? []) : []
  const choice = choices.find((c) => c.room.id === roomId)
  const quote = choice?.quote
  const save = useMutation({
    mutationFn: () =>
      write<{ booking: Booking }>('bookings', {
        check_in: start,
        check_out: end,
        room_id: roomId,
        guest_id: guestId,
        party_size: party,
        expected_total_cents: quote?.total_cents,
      }),
    onSuccess: async ({ booking }) => {
      setDate(start)
      await refresh()
      open({ type: 'detail', id: booking.id })
      notify(
        t(
          'Hold created. Collect the deposit to confirm.',
          'Retención creada. Registra el depósito para confirmar.',
        ),
      )
    },
    onError: () => {
      void available.refetch()
    },
  })
  useEffect(() => {
    if (available.data && !roomId && available.data.available.length === 1) {
      setRoom(available.data.available[0]?.room.id ?? '')
    }
  }, [available.data, roomId])
  function onStart(value: string) {
    setStart(value)
    if (value && (!end || distance(value, end) > 30 || value >= end)) setEnd(shift(value, 1))
  }
  return (
    <Drawer
      eyebrow={session.property.name}
      title={t('New booking', 'Nueva reserva')}
      locked={save.isPending}
    >
      <div className="drawer-content stack">
        <div className="step-heading">
          <CalendarPlus size={19} />
          <h3>{t('Stay details', 'Detalles de la estancia')}</h3>
        </div>
        <div className="fields">
          <label>
            {t('Check-in', 'Entrada')}
            <input
              type="date"
              value={start}
              min={today}
              max={shift(today, 730)}
              required
              onChange={(e) => onStart(e.target.value)}
            />
          </label>
          <label>
            {t('Check-out', 'Salida')}
            <input
              type="date"
              value={end}
              min={start ? shift(start, 1) : today}
              max={start ? shift(start, 30) : undefined}
              required
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        {!valid && (
          <p className="error" role="alert">
            {t('Choose a future stay of 1 to 30 nights.', 'Elige una estancia futura de 1 a 30 noches.')}
          </p>
        )}
        <div className="fields split">
          <label>
            {t('Guests', 'Personas')}
            <select value={party} onChange={(e) => setParty(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, idx) => idx + 1).map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Available space', 'Unidad disponible')}
            <select value={choice ? roomId : ''} onChange={(e) => setRoom(e.target.value)}>
              <option value="">
                {available.isFetching
                  ? t('Checking…', 'Consultando…')
                  : t('Select a space', 'Seleccionar unidad')}
              </option>
              {choices.map(({ room: r }) => (
                <option key={r.id} value={r.id}>
                  {r.code} · {r.name} ({r.capacity})
                </option>
              ))}
            </select>
          </label>
        </div>
        <ErrorNotice error={available.error} t={t} />
        {valid && available.isSuccess && (!choices.length || (roomId && !choice)) && (
          <p className="help" role="status">
            {!choices.length
              ? t(
                  'No spaces available. Try a smaller party or different dates.',
                  'Sin disponibilidad. Cambia la cantidad de huéspedes o las fechas.',
                )
              : (rooms.find((r) => r.id === roomId)?.name ?? '') +
                t(' is unavailable. Choose another space.', ' no está disponible. Elige otra unidad.')}
          </p>
        )}
        <div className="line" />
        <div className="between">
          <h3>{t('Lead guest', 'Huésped principal')}</h3>
          <button type="button" className="text-btn" onClick={() => setAdding(!adding)}>
            {!adding && <Plus size={15} />}
            {adding ? t('Use existing', 'Usar existente') : t('Add guest', 'Agregar huésped')}
          </button>
        </div>
        {adding ? (
          <GuestFields
            completed={(person) => {
              setGuest(person.id)
              setAdding(false)
            }}
          />
        ) : (
          <select
            value={guestId}
            onChange={(e) => setGuest(e.target.value)}
            aria-label={t('Lead guest', 'Huésped principal')}
          >
            <option value="">{t('Choose a guest', 'Seleccionar huésped')}</option>
            {guests.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {g.email}
              </option>
            ))}
          </select>
        )}
        {quote && (
          <section className="quote" aria-live="polite">
            <div className="between">
              <b>{t('Stay total', 'Total de la estancia')}</b>
              <strong>{usd(quote.total_cents)}</strong>
            </div>
            <details>
              <summary>
                {length} {length === 1 ? t('night', 'noche') : t('nights', 'noches')} ·{' '}
                {t('Price details', 'Ver precios')}
              </summary>
              {quote.nights.map((n) => (
                <div className="between" key={n.date}>
                  <span>{dateLabel(n.date, lang)}</span>
                  <span>{usd(n.amount_cents)}</span>
                </div>
              ))}
            </details>
            <div className="between">
              <span>{t('Deposit to confirm', 'Depósito para confirmar')} · 30%</span>
              <b>{usd(quote.deposit_cents)}</b>
            </div>
          </section>
        )}
        <div className="help with-icon">
          <Clock3 size={17} />
          {t('A hold expires after ', 'La retención vence a los ')}
          {session.hold_minutes} {t('minutes without a deposit.', 'minutos sin depósito.')}
        </div>
        <ErrorNotice error={save.error} t={t} />
        <button
          type="button"
          className="primary"
          disabled={!choice || !guestId || adding || save.isPending || available.isFetching}
          onClick={() => save.mutate()}
        >
          {save.isPending ? t('Saving…', 'Guardando…') : t('Create hold', 'Retener reserva')}
          <ArrowRight />
        </button>
      </div>
    </Drawer>
  )
}
