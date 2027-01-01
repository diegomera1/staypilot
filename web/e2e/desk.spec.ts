import { AxeBuilder } from '@axe-core/playwright'
import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import type { Session } from '../src/domain'
import { shift } from '../src/domain'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const form = (page: Page) => page.getByRole('dialog')

async function enter(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto('/')
  await expect(page.locator('button.stay').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Reservation calendar' })).toBeVisible()
  expect(errors).toEqual([])
}

async function a11y(page: Page) {
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const problems = report.violations.map((v) => ({
    id: v.id,
    examples: v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
  }))
  expect(problems).toEqual([])
}

async function signIn(context: BrowserContext, role: string) {
  const r = context.request
  const initial = (await (await r.get('/api/v1/session')).json()) as Session
  const id = initial.demo_accounts.find((a) => a.role === role && a.property === 'Casa Bruma')?.id
  expect(id).toBeTruthy()
  const session = await r.post('/api/v1/session', {
    data: { demo_id: id },
    headers: { 'X-CSRF-Token': initial.csrf },
  })
  expect(session.ok()).toBe(true)
  return (await session.json()) as Session
}

test('real HTTP sessions compete for one room and only one succeeds', async ({ browser, baseURL }) => {
  const contexts = await Promise.all([browser.newContext({ baseURL }), browser.newContext({ baseURL })])
  try {
    const [first, second] = contexts
    if (!first || !second) throw Error('Missing context')
    const a = await signIn(first, 'manager'),
      b = await signIn(second, 'desk')
    const rooms = await (await first.request.get('/api/v1/rooms')).json()
    const guests = await (await first.request.get('/api/v1/guests')).json()
    if (!a.property) throw Error('Missing property')
    const from = shift(a.property.today, 90)
    const to = shift(from, 2)
    const data = {
      room_id: rooms.rooms[0].id,
      guest_id: guests.guests[0].id,
      party_size: 2,
      check_in: from,
      check_out: to,
    }
    const compete = (ctx: BrowserContext, auth: Session) =>
      ctx.request.post('/api/v1/bookings', {
        data,
        headers: {
          'X-CSRF-Token': auth.csrf,
          'Idempotency-Key': crypto.randomUUID(),
        },
      })
    const responses = await Promise.all([compete(first, a), compete(second, b)])
    expect(responses.map((r) => r.status()).sort()).toEqual([201, 409])
    const calendar = await (await first.request.get('/api/v1/bookings', { params: { from, to } })).json()
    expect(calendar.bookings).toHaveLength(1)
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()))
  }
})

test('new guest, live quote, hold, deposit, cancellation, refund and receipt', async ({ page }) => {
  await enter(page)
  await button(page, 'New booking').click()
  const dialog = form(page)
  const start = await dialog.getByLabel('Check-in', { exact: true }).inputValue()
  await dialog.getByLabel('Check-in', { exact: true }).fill(shift(start, 40))
  await dialog.getByLabel('Check-out', { exact: true }).fill(shift(start, 43))
  await dialog.getByLabel('Available space').selectOption({ label: '101 · Cedro (2)' })
  await expect(dialog.locator('.quote')).toContainText('$252.00')
  await button(page, 'Add guest').click()
  await dialog.getByLabel('Full name').fill('Sample Visitor')
  await dialog.getByLabel('Email').fill('visitor@example.invalid')
  await button(page, 'Save guest').click()
  await button(page, 'Create hold').click()
  await expect(dialog.locator('.guest-title')).toContainText('Sample Visitor')
  await expect(dialog.locator('.badge')).toHaveText('On hold')
  await page.getByRole('button', { name: /Collect deposit/ }).click()
  await button(page, 'Simulate $75.60').click()
  await expect(dialog.locator('.badge')).toHaveText('Confirmed')
  await expect(dialog.locator('.amount')).toContainText('$176.40')
  await button(page, 'View receipt').click()
  await expect(dialog.locator('.receipt .amount')).toContainText('$176.40')
  await button(page, 'Booking').click()
  await button(page, 'Cancel booking').click()
  await dialog.locator('.confirm-action .danger').click()
  await expect(dialog.locator('.badge')).toHaveText('Cancelled')
  await button(page, 'Refund payment').click()
  await button(page, 'Refund $75.60').click()
  await expect(dialog.locator('.payment-detail')).toContainText('Refunded')
  let resume: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(
    '**/receipt',
    async (route) => {
      await pending
      await route.continue()
    },
    { times: 1 },
  )
  await button(page, 'View receipt').click()
  try {
    await expect(dialog.getByText('Updating receipt…')).toBeVisible()
    await expect(dialog.locator('.receipt')).toHaveCount(0)
    await expect(button(page, 'Print / PDF')).toBeDisabled()
  } finally {
    resume()
  }
  await expect(dialog.locator('.receipt')).toContainText('DEMO')
  await expect(dialog.locator('.receipt .amount')).toContainText('$0.00')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await button(page, 'Payments').click()
  await page.getByRole('searchbox').fill('Sample Visitor')
  await expect(page.locator('.records .directory-row')).toHaveCount(1)
  await expect(page.locator('.records .badge')).toHaveText('Refunded')
})

test('two roles, two properties, and a session that can be revoked', async ({ page }) => {
  await enter(page)
  await page.getByRole('button', { name: /Switch account/ }).click()
  await form(page)
    .getByRole('button', { name: /Noah Ortiz/ })
    .click()
  await expect(page.locator('.profile')).toContainText('Noah Ortiz')
  await expect(button(page, 'Activity')).toHaveCount(0)
  await button(page, 'Rooms & sites').click()
  await expect(page.getByRole('button', { name: /Edit 101/ })).toHaveCount(0)
  await page.getByRole('button', { name: /Switch account/ }).click()
  await form(page)
    .getByRole('button', { name: /Amara León/ })
    .click()
  await expect(page.locator('.property-switch')).toContainText('Río Claro Camp')
  await expect(page.locator('.timeline .stay')).toHaveCount(3)
  await expect(page.locator('.timeline')).not.toContainText('Julia Rivera')
  await page.getByRole('button', { name: /Switch account/ }).click()
  await button(page, 'Sign out').click()
  await expect(page.locator('.login-card')).toBeVisible()
  await page.reload()
  await expect(page.locator('.login-card')).toBeVisible()
})

test('keyboard search, date navigation and accessible desktop states', async ({ page }) => {
  await enter(page)
  await a11y(page)
  await button(page, 'Next period').click()
  await button(page, 'Today').click()
  await page.getByLabel('Type of stay').selectOption('cabin')
  await expect(page.locator('.timeline-row:not(.date-head)')).toHaveCount(3)
  await page.keyboard.press('Control+k')
  await form(page).getByRole('searchbox').fill('Julia')
  await form(page)
    .getByRole('button', { name: /Julia Rivera/ })
    .first()
    .click()
  await expect(form(page).locator('.guest-title')).toContainText('Julia Rivera')
  await a11y(page)
  await page.keyboard.press('Escape')
  await button(page, 'New booking').click()
  await a11y(page)
})

test('Spanish mobile layout and room creation work at 390 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page)
  await page.getByRole('button', { name: /Cambiar a español/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('h1')).toHaveText('Calendario de reservas')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await a11y(page)
  await button(page, 'Menú').click()
  await button(page, 'Habitaciones y parcelas').click()
  await button(page, 'Nueva unidad').click()
  const panel = form(page)
  await panel.getByLabel('Código').fill('T99')
  await panel.getByLabel('Tipo').selectOption('pitch')
  await panel.getByLabel('Nombre').fill('Test Meadow')
  await panel.getByLabel('Tarifa por noche').fill('42.15')
  await button(page, 'Guardar unidad').click()
  await expect(page.locator('.spaces')).toContainText('Test Meadow')
  await expect(page.locator('.spaces')).toContainText('$42.15')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
