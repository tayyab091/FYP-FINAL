import { test, expect, type Page } from '@playwright/test'
import jwt from 'jsonwebtoken'

async function setup(page: Page) {
  const id = '000000000000000000000001'
  await page.context().addCookies([{ name: 'token', value: jwt.sign({ userId: id, role: 'user', email: 'fixture@test.com' }, process.env.JWT_SECRET!, { expiresIn: '1h' }), domain: new URL(test.info().project.use.baseURL!).hostname, path: '/' }])
  let logs: unknown[] = []
  let goalMinutes = 480
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    let json: unknown = {}
    if (path === '/api/auth/me') json = { user: { id, fullName: 'Review Member', role: 'user', email: 'fixture@test.com', subscription: { plan: 'elite', status: 'active' } } }
    if (path === '/api/notifications') json = { notifications: [], unreadCount: 0 }
    if (path === '/api/tracking/progress') json = []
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
