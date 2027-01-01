import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Banknote,
  Check,
  ChevronLeft,
  FileText,
  LogIn,
  LogOut,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Avatar, Badge, Drawer, ErrorNotice, useWorkspace } from './context'
import type { BookingDetail, Payment, T } from './domain'
import { dateLabel, isCancelled, momentLabel, usd } from './domain'
import { read, write } from './transport'

export function paymentLabel(p: Payment, t: T) {
  if (p.refund)
    return p.refund.state === 'succeeded'
      ? t('Refunded', 'Reembolsado')
      : p.refund.state === 'review'
        ? t('Review refund', 'Revisar devolución')
        : t('Refund pending', 'Reembolso pendiente')
  return {
    paid: t('Paid', 'Pagado'),
    pending: t('Pending', 'Pendiente'),
    failed: t('Failed', 'Fallido'),
    review: t('Needs review', 'Requiere revisión'),
  }[p.state]
}
function Amounts({ booking: b }: { booking: BookingDetail }) {
  const { t } = useWorkspace()
  return (
    <div className="totals">
      <div className="between">
        <span>{t('Total price', 'Precio total')}</span>
        <b>{usd(b.total_cents)}</b>
      </div>
      <div className="between">
        <span>{t('Payments received', 'Pagos recibidos')}</span>
        <b>{usd(b.paid_cents)}</b>
      </div>
      {b.refunded_cents > 0 && (
        <div className="between">
          <span>{t('Refunded', 'Devuelto')}</span>
          <b>{usd(b.refunded_cents)}</b>
        </div>
      )}
      <div className="between amount">
        <span>
          {b.refund_due_cents ? t('Refund due', 'Por devolver') : t('Balance due', 'Saldo pendiente')}
        </span>
        <strong>{usd(b.refund_due_cents || b.due_cents)}</strong>
      </div>
    </div>
  )
}
type Action = { path: string; label: string; success: string; prompt: string; danger?: boolean }
function Receipt({ id, back }: { id: string; back: () => void }) {
  const { t, lang, session } = useWorkspace()
  const query = useQuery({
    queryKey: ['receipt', session.actor.id, id],
    queryFn: ({ signal }) =>
      read<{ receipt: { type: string; property: string; booking: BookingDetail; notice: string } }>(
        `bookings/${id}/receipt`,
        signal,
      ),
    staleTime: 0,
    gcTime: 0,
  })
  // A receipt can be printed. Never expose a stale balance, even during
  // the first frame of a refetch or after a provider/network failure.
  const b = query.isFetching || query.isError ? undefined : query.data?.receipt.booking
  return (
    <div className="drawer-content stack">
      <div className="between no-print">
        <button type="button" className="text-btn" onClick={back}>
          <ChevronLeft />
          {t('Booking', 'Reserva')}
        </button>
        <button type="button" disabled={!b} className="outline" onClick={() => window.print()}>
          <Printer />
          {t('Print / PDF', 'Imprimir / PDF')}
        </button>
      </div>
      <ErrorNotice error={query.error} t={t} />
      {query.isFetching && <p role="status">{t('Updating receipt…', 'Actualizando comprobante…')}</p>}
      {b && (
        <article className="receipt stack">
          <div className="between">
            <h2>{session.property.name}</h2>
            <span className="mode">DEMO</span>
          </div>
          <div>
            <h3>{b.reference}</h3>
            <p>
              {b.guest_name} · {b.room_name} {b.room_code}
            </p>
            <p>
              {dateLabel(b.check_in, lang, { dateStyle: 'medium' })} –{' '}
              {dateLabel(b.check_out, lang, { dateStyle: 'medium' })}
            </p>
          </div>
          <Badge booking={b} />
          <div>
            {b.nights.map((n) => (
              <div className="between" key={n.date}>
                <span>{dateLabel(n.date, lang, { dateStyle: 'medium' })}</span>
                <span>{usd(n.amount_cents)}</span>
              </div>
            ))}
          </div>
          <Amounts booking={b} />
          <p className="help">
            {t(
              'Simulated amounts in USD. This is a demo receipt and has no tax validity.',
              'Valores simulados en USD. Este comprobante de demostración no tiene validez fiscal.',
            )}
          </p>
        </article>
      )}
    </div>
  )
}
export function Reservation({ id, receipt = false }: { id: string; receipt?: boolean }) {
  const { t, lang, today, session, refresh, notify } = useWorkspace()
  const [printing, setPrinting] = useState(receipt)
  const [confirm, setConfirm] = useState<Action | null>(null)
  const query = useQuery({
    queryKey: ['booking', session.actor.id, id],
    queryFn: ({ signal }) => read<{ booking: BookingDetail }>(`bookings/${id}`, signal),
    refetchInterval: 15000,
  })
  const b = query.data?.booking
  const mutation = useMutation({
    mutationFn: async (a: Action) => {
      const result = await write<{ checkout_url?: string; refund?: { state: string } }>(a.path)
      if (result.checkout_url) {
        const url = new URL(result.checkout_url)
        if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com')
          throw Error('Unexpected payment provider')
        window.location.assign(url.href)
      }
      return result
    },
    onSuccess: async (result, a) => {
      setConfirm(null)
      await refresh()
      if (!result.checkout_url)
        notify(
          result.refund && result.refund.state !== 'succeeded'
            ? t('Refund under review', 'Reembolso en revisión')
            : a.success,
        )
    },
    onError: () => {
      void query.refetch()
    },
  })
  const simulated = session.billing_mode === 'simulator'
  const payText = simulated
    ? t('Simulate', 'Simular')
    : t('Open test checkout for', 'Abrir pago de prueba por')
  const path = `bookings/${id}/`
  const day = (s: string) => dateLabel(s, lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const canArrive =
    b && b.status === 'confirmed' && !b.arrived_at && b.check_in <= today && b.check_out > today
  const canLeave = b?.arrived_at && !b.departed_at && b.due_cents === 0
  const canCancel = b && !b.arrived_at && !isCancelled(b) && today <= b.check_in
  const showPayment = (payment: Payment) => {
    const refundable =
      b && b.refund_due_cents > 0 && ['paid', 'review'].includes(payment.state) && !payment.refund
    return (
      <div key={payment.id} className="payment-detail">
        <div className="between">
          <b>{payment.purpose === 'deposit' ? t('Deposit', 'Depósito') : t('Balance', 'Saldo')}</b>
          <b>{usd(payment.amount_cents)}</b>
        </div>
        <div className="between">
          <span>
            {momentLabel(payment.paid_at ?? payment.created_at, lang, session.property.time_zone)}
          </span>
          <span>{paymentLabel(payment, t)}</span>
        </div>
        {refundable && session.actor.role === 'manager' && (
          <button
            type="button"
            className="outline"
            onClick={() =>
              setConfirm({
                path: `payments/${payment.id}/refunds`,
                label: t('Refund ', 'Devolver ') + usd(payment.amount_cents),
                prompt: t(
                  'Mark this payment as fully refunded?',
                  '¿Registrar la devolución completa de este pago?',
                ),
                danger: true,
                success: t('Refund recorded', 'Reembolso registrado'),
              })
            }
          >
            <RotateCcw />
            {t('Refund payment', 'Reembolsar pago')}
          </button>
        )}
      </div>
    )
  }
  return (
    <Drawer
      eyebrow={
        printing
          ? t('Demo receipt', 'Comprobante de prueba')
          : t('Booking details', 'Detalle de reserva')
      }
      title={b?.reference ?? t('Loading…', 'Cargando…')}
      locked={mutation.isPending}
    >
      {printing ? (
        <Receipt id={id} back={() => setPrinting(false)} />
      ) : (
        <div className="drawer-content stack">
          <ErrorNotice error={query.error} t={t} />
          {b && (
            <>
              <div className="guest-title">
                <Avatar name={b.guest_name} />
                <div>
                  <h3>{b.guest_name}</h3>
                  <small>
                    {b.room_code} · {b.room_name}
                  </small>
                </div>
                <Badge booking={b} />
              </div>
              <div className="stay-info">
                <div>
                  <small>{t('Check-in', 'Entrada')}</small>
                  <strong>{day(b.check_in)}</strong>
                </div>
                <div>
                  <small>{t('Check-out', 'Salida')}</small>
                  <strong>{day(b.check_out)}</strong>
                </div>
                <div>
                  <small>{t('Guests', 'Personas')}</small>
                  <strong>{b.party_size}</strong>
                </div>
                <div>
                  <small>{t('Nights', 'Noches')}</small>
                  <strong>{b.nights.length}</strong>
                </div>
              </div>
              <Amounts booking={b} />
              {b.status === 'held' && (
                <p className="help hold-tip">
                  {t('Collect ', 'Registra ')}
                  {usd(b.deposit_cents)}
                  {t(' before ', ' antes de ')}
                  {momentLabel(b.expires_at, lang, session.property.time_zone)}
                  {t(' to confirm this stay.', ' para confirmar la reserva.')}
                </p>
              )}
              {b.refund_due_cents > 0 && (
                <div className="help hold-tip">
                  {t(
                    'A manager must review the outstanding refund.',
                    'Gerencia debe revisar el reembolso pendiente.',
                  )}
                </div>
              )}
              {confirm ? (
                <section className="confirm-action stack" aria-live="polite">
                  <b>{confirm.prompt}</b>
                  <p>
                    {simulated
                      ? t(
                          'Local simulation. No money will move.',
                          'Simulación local. No se moverá dinero.',
                        )
                      : t('Stripe test mode.', 'Modo de prueba de Stripe.')}
                  </p>
                  <ErrorNotice error={mutation.error} t={t} />
                  <div className="between">
                    <button
                      type="button"
                      className="text-btn"
                      disabled={mutation.isPending}
                      onClick={() => {
                        setConfirm(null)
                        mutation.reset()
                      }}
                    >
                      {t('Go back', 'Volver')}
                    </button>
                    <button
                      type="button"
                      className={confirm.danger ? 'danger' : 'primary'}
                      disabled={mutation.isPending}
                      onClick={() => mutation.mutate(confirm)}
                    >
                      <Check />
                      {mutation.isPending ? t('Saving…', 'Guardando…') : confirm.label}
                    </button>
                  </div>
                </section>
              ) : (
                <>
                  {b.status === 'held' && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        setConfirm({
                          path: `${path}deposits`,
                          label: `${payText} ${usd(b.deposit_cents)}`,
                          prompt: t(
                            'Record the deposit and confirm this stay?',
                            '¿Registrar el depósito y confirmar esta reserva?',
                          ),
                          success: t(
                            'Deposit recorded. Stay confirmed.',
                            'Depósito registrado. Reserva confirmada.',
                          ),
                        })
                      }
                    >
                      <Banknote />
                      {t('Collect deposit', 'Registrar depósito')} · {usd(b.deposit_cents)}
                    </button>
                  )}
                  {canArrive && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        setConfirm({
                          path: `${path}check_in`,
                          label: t('Check in', 'Registrar entrada'),
                          prompt: t('Has the guest arrived?', '¿Ya llegó el huésped?'),
                          success: t('Guest checked in', 'Entrada registrada'),
                        })
                      }
                    >
                      <LogIn />
                      {t('Check in', 'Registrar entrada')}
                    </button>
                  )}
                  {b.status === 'confirmed' && b.due_cents > 0 && (
                    <button
                      type="button"
                      className={canArrive ? 'outline' : 'primary'}
                      onClick={() =>
                        setConfirm({
                          path: `${path}balances`,
                          label: `${payText} ${usd(b.due_cents)}`,
                          prompt: t('Settle the remaining balance?', '¿Liquidar el saldo pendiente?'),
                          success: t('Balance settled', 'Saldo liquidado'),
                        })
                      }
                    >
                      <Banknote />
                      {t('Settle balance', 'Liquidar saldo')} · {usd(b.due_cents)}
                    </button>
                  )}
                  {canLeave && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        setConfirm({
                          path: `${path}check_out`,
                          label: t('Check out', 'Registrar salida'),
                          prompt: t('Confirm departure?', '¿Confirmar la salida?'),
                          success: t('Guest checked out', 'Salida registrada'),
                        })
                      }
                    >
                      <LogOut />
                      {t('Check out', 'Registrar salida')}
                    </button>
                  )}
                  <div className="between wrap">
                    <button className="text-btn" type="button" onClick={() => setPrinting(true)}>
                      <FileText />
                      {t('View receipt', 'Comprobante')}
                    </button>
                    {canCancel && (
                      <button
                        type="button"
                        className="text-btn destructive"
                        onClick={() =>
                          setConfirm({
                            path: `${path}cancel`,
                            label: t('Cancel booking', 'Cancelar reserva'),
                            prompt: t(
                              'Release this space? Any payments will require a separate refund.',
                              '¿Liberar la unidad? Los pagos deberán devolverse por separado.',
                            ),
                            success: t('Booking cancelled', 'Reserva cancelada'),
                            danger: true,
                          })
                        }
                      >
                        <X />
                        {t('Cancel booking', 'Cancelar reserva')}
                      </button>
                    )}
                  </div>
                </>
              )}
              {b.payments.length > 0 && !confirm && (
                <section className="stack compact">
                  <h3>{t('Payment history', 'Historial de pagos')}</h3>
                  {b.payments.map(showPayment)}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </Drawer>
  )
}
