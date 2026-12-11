import { test, expect, type Page } from '@playwright/test'
import jwt from 'jsonwebtoken'
import { sleepConsistency, shiftDay } from '../src/lib/sleep-consistency'
import type { SleepEntry } from '../src/lib/sleep'

async function setup(page: Page) {
  const id = '000000000000000000000001'
  await page.context().addCookies([{ name: 'token', value: jwt.sign({ userId: id, role: 'user', email: 'fixture@test.com' }, process.env.JWT_SECRET!, { expiresIn: '1h' }), domain: new URL(test.info().project.use.baseURL!).hostname, path: '/' }])
  let logs: unknown[] = []
  let goalMinutes = 480
  let remindersEnabled = true, reminderMinute = 720
  let reminderSent = false
  const today = new Date().toISOString().slice(0, 10)
  const start = shiftDay(today, -3)
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let json: unknown = {}
    if (path === '/api/auth/me') json = { user: { id, fullName: 'Review Member', role: 'user', email: 'fixture@test.com', subscription: { plan: 'elite', status: 'active' } } }
    if (path === '/api/notifications') json = { notifications: [], unreadCount: 0 }
    if (path === '/api/tracking/progress') json = []
    if (path === '/api/trainers') json = [{ _id: '000000000000000000000003', name: 'Review Coach', specialty: ['Strength', 'Conditioning'], country: 'Pakistan', gymName: 'Review Gym', rating: 4.8, bio: 'Structured coaching and practical training plans for your goals.' }]
    if (path === '/api/relationships/my') json = []
    if (path.startsWith('/api/relationships/request/')) json = { success: true }
    if (path === '/api/tracking/sleep/reminders') {
      if (request.method() === 'PUT') { remindersEnabled = request.postDataJSON().remindersEnabled; reminderMinute = request.postDataJSON().reminderMinute }
      const state = sleepConsistency(logs as SleepEntry[], today, start, true, goalMinutes)
      const notification = !reminderSent && request.method() === 'POST' ? { _id: 'sleep-notification-fixture', title: 'Sleep log reminder', message: 'Missing sleep logs need your attention.', link: '/sleep' } : null
      reminderSent = true
      json = { ...state, today, start, due: true, missed: state.calendar.filter(day => day.status === 'missed').map(day => day.day), remindersEnabled, reminderMinute, notification }
    }
    if (path === '/api/tracking/sleep/goal') {
      if (request.method() === 'PUT') goalMinutes = request.postDataJSON().goalMinutes
      json = { goalMinutes }
    }
    if (path === '/api/tracking/plans/my-plan') json = { plan: null }
    if (path === '/api/tracking/logs/active') json = { log: null }
    if (path === '/api/tracking/logs') json = { logs: [], streak: 0, totalCompleted: 0 }
    if (path === '/api/tracking/meal-logs/today') json = { meals: [], totals: { calories: 0, protein: 0, carbs: 0, fat: 0 } }
    if (path === '/api/tracking/sleep') {
      if (request.method() === 'POST') {
        const body = request.postDataJSON()
        const log = { ...body, _id: '000000000000000000000099', day: body.wakeTime.slice(0, 10), durationMinutes: (Date.parse(body.wakeTime) - Date.parse(body.bedtime)) / 60000 }
        logs = [log]; json = { log }
      } else if (request.method() === 'DELETE') { logs = []; json = { success: true } }
      else json = { logs }
    }
    if (path === '/api/gyms') json = { gyms: [1, 2].map(index => ({ id: 'gym-' + index, slug: 'gym-' + index, name: 'Review Gym ' + index, city: 'Lahore', country: 'Pakistan', address: 'Lahore', facilities: ['Strength'], images: [], trainersCount: 0, rating: 4.5, reviewsCount: 2, verificationStatus: 'verified', source: 'test' })) }
    await route.fulfill({ json })
  })
}

test('Progress opens first and explicit workout links still work', async ({ page }) => {
  await setup(page)
  await page.goto('/my-fitness', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('tab', { name: 'Progress', exact: true })).toHaveAttribute('aria-selected', 'true')
  await page.goto('/my-fitness?tab=workout', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('tab', { name: 'Workout', exact: true })).toHaveAttribute('aria-selected', 'true')
})

test('sleep journal saves, updates immediately, edits, survives reload and deletes', async ({ page }) => {
  await setup(page)
  await page.goto('/my-fitness?tab=sleep', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Sleep & Recovery', exact: true })).toBeVisible()
  const wake = new Date(Date.now() - 86400000)
  wake.setUTCHours(7, 30, 0, 0)
  await page.getByLabel('Bedtime', { exact: true }).fill(new Date(wake.getTime() - 510 * 60000).toISOString().slice(0, 16))
  await page.getByLabel('Wake time', { exact: true }).fill(wake.toISOString().slice(0, 16))
  await page.getByRole('button', { name: 'Save sleep log', exact: true }).click()
  await expect(page.getByRole('table')).toContainText('8h 30m')
  await expect(page.getByRole('region', { name: 'Personal sleep goal and report' })).toContainText('1 of 1 recorded days')
  const downloadReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export 7-day CSV' }).click()
  expect((await downloadReady).suggestedFilename()).toMatch(/^sleep-journal-7-days-.*\.csv$/)
  await page.getByRole('button', { name: /Edit sleep log/ }).click()
  await page.getByLabel('Notes (optional)', { exact: true }).fill('Rested after training')
  await page.getByRole('button', { name: 'Save sleep log', exact: true }).click()
  await expect(page.getByRole('table')).toContainText('Rested after training')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('table')).toContainText('Rested after training')
  await page.screenshot({ path: '.perf-artifacts/sleep-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '.perf-artifacts/sleep-mobile.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: /Delete sleep log/ }).click()
  await expect(page.getByText('No sleep logged yet.', { exact: false })).toBeVisible()
})

test('separate gym cards keep names, badges and map controls on mobile', async ({ page }) => {
  await setup(page)
  await page.goto('/gyms', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByRole('article').first()).toContainText('Registered on T.E.S.T.')
  await expect(page.getByRole('button', { name: 'Show Review Gym 1 on map' })).toBeVisible()
  await page.screenshot({ path: '.perf-artifacts/gym-cards-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '.perf-artifacts/gym-cards-mobile.png', fullPage: true })
})

test('dedicated sleep navigation opens the shared journal and persists personal goals', async ({ page }) => {
  await setup(page)
  await page.goto('/my-fitness', { waitUntil: 'domcontentloaded' })
  await page.getByRole('link', { name: 'Sleep & Recovery', exact: true }).click()
  await expect(page).toHaveURL(/\/sleep$/)
  await expect(page.getByRole('heading', { name: 'Sleep & Recovery', exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Personal nightly goal' }).selectOption('450')
  await page.getByRole('button', { name: 'Save goal', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save goal', exact: true })).toBeDisabled()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('combobox', { name: 'Personal nightly goal' })).toHaveValue('450')
  await page.getByLabel('Sleep report period').selectOption('30')
  await expect(page.getByRole('region', { name: 'Personal sleep goal and report' })).toContainText('0 / 30')
  await expect(page.getByRole('button', { name: 'Export 30-day CSV' })).toBeDisabled()
  await page.screenshot({ path: '.perf-artifacts/sleep-dedicated-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '.perf-artifacts/sleep-dedicated-mobile.png', fullPage: true })
})

test('missed sleep days are coloured, backfill updates streak and reminders persist', async ({ page }) => {
  await setup(page)
  await page.goto('/sleep', { waitUntil: 'domcontentloaded' })
  const panel = page.getByRole('region', { name: 'Sleep reminders and streaks' })
  await expect(panel).toContainText('4 sleep logs need attention')
  const yesterday = shiftDay(new Date().toISOString().slice(0, 10), -1)
  const missed = page.getByRole('button', { name: yesterday + ': missed', exact: true })
  await expect(missed).toHaveClass(/rose/)
  await missed.click()
  await page.getByRole('button', { name: 'Save sleep log', exact: true }).click()
  await expect(page.getByRole('button', { name: yesterday + ': logged', exact: true })).toHaveClass(/emerald/)
  await expect(panel).toContainText('3 sleep logs need attention')
  await expect(panel).toContainText('1 day')
  await page.getByLabel('Sleep reminder time').fill('10:30')
  await page.getByRole('checkbox', { name: 'Remind me about missed sleep logs' }).uncheck()
  await page.getByRole('button', { name: 'Save reminders' }).click()
  await expect(page.getByText('Sleep reminders saved', { exact: true })).toBeVisible()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Sleep reminder time')).toHaveValue('10:30')
  await expect(page.getByRole('checkbox', { name: 'Remind me about missed sleep logs' })).not.toBeChecked()
  await page.getByLabel('Sleep streak type').selectOption('goal')
  await page.screenshot({ path: '.perf-artifacts/sleep-reminders-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: '.perf-artifacts/sleep-reminders-mobile.png', fullPage: true })
})

test('sleep calendar has weekday headings, month navigation and today marker', async ({ page }) => {
  await setup(page)
  await page.goto('/sleep', { waitUntil: 'domcontentloaded' })
  const calendar = page.getByRole('region', { name: 'Sleep calendar', exact: true })
  await expect(calendar.getByText('Mon', { exact: true })).toBeVisible()
  await expect(calendar.locator('[aria-current="date"]')).toHaveCount(1)
  const month = await calendar.getByRole('heading').innerText()
  await calendar.getByRole('button', { name: 'Previous sleep month' }).click()
  await expect(calendar.getByRole('heading')).not.toHaveText(month)
  await calendar.getByRole('button', { name: 'This month', exact: true }).click()
  await expect(calendar.getByRole('heading')).toHaveText(month)
  await page.screenshot({ path: '.perf-artifacts/refined-calendar-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await calendar.screenshot({ path: '.perf-artifacts/refined-calendar-mobile.png' })
})

test('trainer cards retain profile and connection actions after redesign', async ({ page }) => {
  await setup(page)
  await page.goto('/coaching', { waitUntil: 'domcontentloaded' })
  const card = page.getByRole('article', { name: 'Review Coach', exact: true })
  await expect(card.getByRole('heading', { name: 'Review Coach' })).toBeVisible()
  await expect(card).toContainText('Review Gym')
  await expect(card).toContainText('4.8')
  await card.getByRole('button', { name: 'Connect', exact: true }).click()
  await expect(card.getByRole('button', { name: /Pending/ })).toBeDisabled()
  await expect(card.getByRole('link', { name: /View profile/ })).toBeVisible()
  await page.screenshot({ path: '.perf-artifacts/refined-trainers-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await card.screenshot({ path: '.perf-artifacts/refined-trainers-mobile.png' })
})

test('public navigation has Home and auth pages offer email sign-in without Google', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: { user: null } }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/exercises', { waitUntil: 'domcontentloaded' })
  const home = page.getByRole('navigation').getByRole('link', { name: 'Home', exact: true })
  await expect(home).toHaveAttribute('href', '/?marketing=1')
  await home.click()
  await expect(page).toHaveURL(/\/\?marketing=1$/)
  for (const path of ['/login', '/signup']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveCount(0)
    await expect(page.locator('a[href="/api/auth/oauth/google"]')).toHaveCount(0)
    await expect(page.getByRole('textbox', { name: /Email/i })).toBeVisible()
  }
})
