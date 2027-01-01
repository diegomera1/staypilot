import { QueryClient } from '@tanstack/react-query'
import type { Session, T } from './domain'

export const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 5_000, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
})
export class Fault extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code)
  }
}

export function message(error: unknown, t: T): string {
  const messages: Record<string, string> = {
    room_unavailable: t(
      'Another guest reserved those dates. Choose another space or date.',
      'Otra persona reservó esas fechas. Elige otra unidad o fecha.',
    ),
    rate_changed: t(
      'The rate changed. Review the updated amount and try again.',
      'Cambió la tarifa. Revisa el nuevo valor e inténtalo otra vez.',
    ),
    invalid_date: t('Choose a valid calendar date.', 'Elige una fecha válida.'),
    invalid_stay: t('Stays must be between 1 and 30 nights.', 'La estancia debe ser de 1 a 30 noches.'),
    arrival_too_far: t('Choose a date within two years.', 'Elige una fecha dentro de dos años.'),
    past_arrival: t('Choose today or a future arrival date.', 'Elige hoy o una fecha posterior.'),
    invalid_record: t(
      'Check the fields and use a valid, unique value.',
      'Revisa los campos y usa un valor válido y único.',
    ),
    invalid_credentials: t('Check your sign-in details.', 'Revisa tus datos de acceso.'),
    room_in_use: t(
      'This space has active bookings. Keep it available with sufficient capacity.',
      'Hay reservas activas. Mantén la unidad disponible y con capacidad suficiente.',
    ),
    invalid_price: t('Enter a nightly rate of at least $1.00.', 'Ingresa una tarifa de al menos $1.00.'),
    duplicate_record: t(
      'That email or room code already exists.',
      'Ese correo o código de unidad ya existe.',
    ),
    manager_required: t(
      'This action requires a manager.',
      'Solo una cuenta de gerencia puede hacer esto.',
    ),
    balance_due: t('Settle the balance before check-out.', 'Liquida el saldo antes de la salida.'),
    demo_email_required: t(
      'Use a synthetic email ending in @example.invalid.',
      'Usa un correo ficticio que termine en @example.invalid.',
    ),
    provider_unavailable: t(
      'The provider is unavailable. Retry this same payment.',
      'El proveedor no está disponible. Reintenta el mismo pago.',
    ),
    invalid_csrf: t(
      'Session changed. Reload the page and try again.',
      'La sesión cambió. Recarga la página.',
    ),
    not_held: t(
      'The hold is no longer valid. Refresh the reservation.',
      'La retención dejó de estar vigente. Actualiza la reserva.',
    ),
    capacity_exceeded: t(
      'This space cannot fit that many guests.',
      'La capacidad de la unidad es insuficiente.',
    ),
    slow_down: t(
      'Too many requests. Please wait a minute.',
      'Demasiadas solicitudes. Espera un minuto.',
    ),
    sign_in_required: t('Your session ended. Sign in again.', 'La sesión terminó. Vuelve a ingresar.'),
  }
  if (error instanceof Fault)
    return (
      messages[error.code] ??
      t(
        'The operation could not be completed. Refresh and review the current state.',
        'No se pudo completar la acción. Actualiza y revisa el estado actual.',
      )
    )
  return t(
    'Could not reach the front desk. Check your connection and retry.',
    'No hay conexión con recepción. Verifica la red y vuelve a intentar.',
  )
}

let csrf = ''
const retries = new Map<string, string>()

export async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
  return request<T>(path, { signal })
}

async function request<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    if (response.status === 401 && path !== 'session') {
      sessionStorage.setItem('staypilot-signed-out', '1')
      void cache.invalidateQueries({ queryKey: ['session'] })
    }
    throw new Fault(data?.error?.code ?? 'unexpected_response', response.status)
  }
  return data
}

export async function write<T>(
  path: string,
  data: object = {},
  method: 'POST' | 'PATCH' | 'DELETE' = 'POST',
): Promise<T> {
  const body = JSON.stringify(data)
  const fingerprint = `${method}:${path}:${body}`
  const key = retries.get(fingerprint) ?? crypto.randomUUID()
  if (path !== 'session') retries.set(fingerprint, key)
  try {
    const result = await request<T>(path, {
      method,
      body,
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
        'Idempotency-Key': key,
      },
    })
    retries.delete(fingerprint)
    return result
  } catch (err) {
    // A network interruption or 5xx is ambiguous. Reuse the key for the retry.
    if (err instanceof Fault && err.status < 500) retries.delete(fingerprint)
    throw err
  }
}

export async function loadSession(): Promise<Session> {
  const response = await read<Session>('session')
  csrf = response.csrf
  const manager = response.demo_accounts.find((a) => a.role === 'manager')
  if (!response.actor && manager && !sessionStorage.getItem('staypilot-signed-out')) {
    const session = await write<Session>('session', { demo_id: manager.id })
    csrf = session.csrf
    return session
  }
  return response
}

export async function changeAccount(data: object | null) {
  const current = await write<Session>('session', data ?? {}, data ? 'POST' : 'DELETE')
  csrf = current.csrf
  retries.clear()
  if (data) sessionStorage.removeItem('staypilot-signed-out')
  else sessionStorage.setItem('staypilot-signed-out', '1')
  await cache.cancelQueries()
  cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
  cache.setQueryData(['session'], current)
  return current
}
