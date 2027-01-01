import SwaggerParser from '@apidevtools/swagger-parser'
import { expect, test } from '@playwright/test'
import Ajv from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import { shift } from '../src/domain'

type Route = {
  operationId: string
  responses: Record<string, { content: { 'application/json': { schema: object } } }>
}
type PathTable = Record<string, Record<string, Route>>

test('every REST operation returns the documented response shape', async ({ request }) => {
  const spec = await SwaggerParser.validate('../contract/openapi.yaml')
  const paths = spec.paths as unknown as PathTable
  const all = new Set(Object.values(paths).flatMap((p) => Object.values(p).map((op) => op.operationId)))
  const ajv = new Ajv({ strict: true, allErrors: true })
  addFormats(ajv)
  let csrf = ''
  async function exercise(
    method: string,
    template: string,
    status: number,
    opts: { id?: string; data?: object; params?: Record<string, string | number> } = {},
  ) {
    const op = paths[template]?.[method]
    if (!op) throw Error(`Undocumented route ${template}`)
    const url = `/api/v1${template.replace('{id}', opts.id ?? '')}`
    const response = await request.fetch(url, {
      method: method.toUpperCase(),
      headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': crypto.randomUUID() },
      data: opts.data,
      params: opts.params,
    })
    expect(response.status(), op.operationId).toBe(status)
    const data = await response.json()
    const shape = (op.responses[String(status)] ?? op.responses.default)?.content['application/json']
      .schema
    if (!shape) throw Error(`Missing response for ${template}`)
    const validate = ajv.compile(shape)
    const valid = validate(data)
    expect(valid, `${op.operationId} ${ajv.errorsText(validate.errors)}`).toBe(true)
    all.delete(op.operationId)
    return data
  }
  const initial = await exercise('get', '/session', 200)
  csrf = initial.csrf
  const actor = initial.demo_accounts.find((a: { role: string }) => a.role === 'manager')
  const login = await exercise('post', '/session', 200, { data: { demo_id: actor.id } })
  csrf = login.csrf
  const rate = { name: 'Demo unit', capacity: 2, nightly_cents: 5175 }
  const { room } = await exercise('post', '/rooms', 201, {
    data: { ...rate, kind: 'room', code: 'QA1' },
  })
  await exercise('patch', '/rooms/{id}', 200, { id: room.id, data: { ...rate, nightly_cents: 5000 } })
  await exercise('get', '/rooms', 200)
  const { guest } = await exercise('post', '/guests', 201, {
    data: { name: 'Fixture Guest', email: 'contract@example.invalid' },
  })
  await exercise('get', '/guests', 200)
  const today = login.property.today
  const stay = { check_in: today, check_out: shift(today, 3), party_size: 1 }
  await exercise('get', '/availability', 200, { params: stay })
  const quote = { ...stay, room_id: room.id }
  await exercise('post', '/quotes', 200, { data: quote })
  const reservation = { ...quote, guest_id: guest.id }
  const { booking } = await exercise('post', '/bookings', 201, { data: reservation })
  await exercise('post', '/bookings', 409, { data: reservation })
  await exercise('get', '/bookings', 200, { params: { from: today, to: stay.check_out } })
  await exercise('get', '/bookings/{id}', 200, { id: booking.id })
  const req = { id: booking.id, data: {} }
  await exercise('post', '/bookings/{id}/deposits', 201, req)
  await exercise('post', '/bookings/{id}/check_in', 200, req)
  await exercise('post', '/bookings/{id}/balances', 201, req)
  await exercise('post', '/bookings/{id}/check_out', 200, req)
  await exercise('get', '/bookings/{id}/receipt', 200, { id: booking.id })
  const future = await exercise('post', '/bookings', 201, {
    data: { ...reservation, check_in: shift(today, 5), check_out: shift(today, 6) },
  })
  const cancel = { id: future.booking.id, data: {} }
  const { payment } = await exercise('post', '/bookings/{id}/deposits', 201, cancel)
  await exercise('post', '/bookings/{id}/cancel', 200, cancel)
  await exercise('post', '/payments/{id}/refunds', 201, { id: payment.id, data: {} })
  await exercise('get', '/payments', 200)
  await exercise('get', '/activity', 200)
  await exercise('post', '/webhooks/stripe', 404, { data: {} })
  await exercise('delete', '/session', 200, { data: {} })
  await exercise('get', '/payments', 401)
  expect([...all]).toEqual([])
})
