import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

test('firmware requires a separate session and desktop controls save independently', async ({page})=>{
  await page.goto('./')
  await page.getByRole('button',{name:'Firmware',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Firmware'})
  await expect(dialog).toContainText('6013')
  await expect(dialog).toContainText('stock 1.06')
  await expect(dialog).toContainText('USB-connected dock')
  await expect(dialog).toContainText('patches from GitHub Pages')
  await expect(dialog).toContainText('Desktop Plus')
  await dialog.getByRole('button',{name:/Controller.*6012/}).click()
  await expect(dialog).toContainText('stock 1.10')
  await expect(dialog).toContainText('controller directly into the PC')
  await expect(dialog).not.toContainText('USB-connected dock')
  await expect(dialog.getByRole('button',{name:/Flash /})).toHaveCount(0)
  await dialog.getByRole('button',{name:'Close'}).click()
  await demo(page)
  await page.getByRole('button',{name:'Tuning'}).click()
  await expect(page.getByLabel('Power off after')).toHaveValue('120')
  await page.getByLabel('Power off after').selectOption('95')
  await page.getByLabel('Mouse mode L4',{exact:true}).selectOption('14')
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await expect(page.getByLabel('Power off after')).toHaveValue('95')
  await expect(page.getByLabel('Mouse mode L4',{exact:true})).toHaveValue('14')
})

async function demo(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Try demo' }).click()
  await expect(page.getByRole('status')).toHaveText('Settings loaded.')
}

test('modo demo: lê, remapeia um botão, confirma e vê aplicado', async ({ page }) => {
  await demo(page)
  await expect(page.getByText(/Demo/)).toBeVisible()
  await page.getByLabel('Auto-apply').uncheck()

  await page.getByRole('button', { name: 'Buttons ABXY' }).click()
  await expect(page.getByLabel('A', { exact: true })).toBeFocused()
  await page.getByLabel('A', { exact: true }).selectOption('B')
  await expect(page.getByRole('region', { name: 'Pending changes' })).toContainText('1 change')
  await page.getByRole('button', { name: 'Review changes' }).click()
  const dialog = page.getByRole('dialog', { name: 'Review changes' })
  await expect(dialog.getByRole('listitem')).toHaveText(/Profile 1 · mapping\/A\s*A → B/)
  await dialog.getByRole('button', { name: 'Save to controller' }).click()

  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('region', { name: 'Pending changes' })).toBeHidden()
  await expect(page.getByLabel('A', { exact: true })).toHaveValue('B')
})

test('cabe em 375px sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('./')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.getByRole('button', { name: 'Try demo' }).click()
  await expect(page.getByRole('status')).toHaveText('Settings loaded.')
  for (const name of ['Buttons', 'Sticks', 'Triggers', 'Profile', 'Tuning']) {
    await page.getByRole('button', { name, exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  }
})

const luminance = (page: Page) => page.evaluate(() => {
  const [r, g, b] = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []).map(Number) as [number, number, number]
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
})

for (const scheme of ['dark', 'light'] as const) {
  test(`tema ${scheme}: segue o sistema e o botão troca`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await demo(page)
    const dark = scheme === 'dark'
    expect(await luminance(page) < 0.5).toBe(dark)
    await expect(page.locator('svg.pad .body')).toBeVisible()
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', dark ? 'light' : 'dark')
    expect(await luminance(page) < 0.5).toBe(!dark)
  })
}

const LIT = /\blit\b/

test('modo demo: segurar o A no desenho acende até soltar', async ({ page }) => {
  await demo(page)
  const a = page.locator('svg.pad [data-part="A"]')
  const box = await a.boundingBox()
  if (!box) throw new Error('A fora da tela')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await expect(a).toHaveClass(LIT)
  await page.mouse.up()
  await expect(a).not.toHaveClass(LIT)
})

test('gamepad com o A apertado acende o A no desenho da tela inicial', async ({ page }) => {
  // o Chrome só expõe o gamepad depois do primeiro aperto; aqui ele já vem apertado
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }))
    const pad = { id: '8BitDo Ultimate 2 (STANDARD GAMEPAD Vendor: 2dc8 Product: 6012)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons }
    Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] })
  })
  await page.goto('./')
  await expect(page.locator('svg.pad [data-part="A"]')).toHaveClass(LIT)
  await expect(page.locator('.padtest strong')).toHaveText('A')
  await expect(page.locator('svg.pad [data-part="B"]')).not.toHaveClass(LIT)
})

test('automatic saving and the two integrated pulse indicators',async({page})=>{
  await demo(page)
  await page.getByLabel('A',{exact:true}).selectOption('B')
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await page.getByRole('button',{name:'Tuning',exact:true}).click()
  await expect(page.getByRole('button',{name:'Simulate warning'})).toHaveCount(0)
  await expect(page.locator('.home-glow')).toHaveCount(2)
  for (const glow of await page.locator('.home-glow').all()) {
    await expect(glow).toHaveCSS('animation-name','home-rise')
  }
  await page.locator('#light-warning').press('Home')
  await expect(page.locator('.app')).not.toHaveAttribute('data-pulse')
})

test('Default, Wheel and Custom settings remain independent after saving',async({page})=>{
  await demo(page)
  const tab=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await tab('Default')
  await page.locator('#map-A').selectOption('Y')
  await expect(page.locator('#map-Home')).toBeDisabled()
  await tab('Sticks')
  await page.locator('#default-left').press('ArrowRight')
  await tab('Tuning')
  await page.getByLabel('Wheel',{exact:true}).click()
  await page.getByLabel('Wheel speed').selectOption('13')
  await page.getByLabel('Custom',{exact:true}).click()
  await page.getByLabel('LED 12',{exact:true}).fill('#fa1234')
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await tab('Reload')
  await tab('Default')
  await tab('Buttons')
  await expect(page.locator('#map-A')).toHaveValue('Y')
  await tab('Sticks')
  await expect(page.locator('#default-left')).toHaveValue('1')
  await tab('Tuning')
  await expect(page.getByLabel('LED 12',{exact:true})).toHaveValue('#fa1234')
  await page.getByLabel('Wheel',{exact:true}).click()
  await expect(page.getByLabel('Wheel speed')).toHaveValue('13')
})

test('power switches persist and Default shortcuts edit directly with Profile 1 active',async({page})=>{
  await demo(page)
  const tab=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await tab('Default')
  await page.locator('#map-P1').selectOption('A')
  await expect(page.getByRole('status')).toContainText('Default mapping verified')
  await expect(page.locator('#map-P1')).toHaveValue('A')
  await tab('Tuning')
  await expect(page.getByRole('switch',{name:/processor rest/i})).toHaveCount(0)
  await expect(page.getByLabel('Rest after')).toHaveCount(0)
  await expect(page.getByLabel('Turn off idle rings')).toHaveValue('60')
  await page.getByLabel('Turn off idle rings').selectOption('15')
  const toggle=(name:string)=>page.getByRole('switch',{name})
  await toggle('Mute rumble').click()
  await toggle('Sticks keep the controller awake').click()
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await tab('Reload')
  await tab('Tuning')
  await expect(toggle('Turn off stick rings')).toBeChecked()
  await expect(toggle('Mute rumble')).not.toBeChecked()
  await expect(toggle('Sticks keep the controller awake')).not.toBeChecked()
  await expect(page.getByLabel('Turn off idle rings')).toHaveValue('15')
  await tab('Default')
  await expect(page.locator('#map-P1')).toHaveValue('A')
})

test('Tuning scales a profile palette and preserves it when switching to built-in colors',async({page})=>{
  await demo(page)
  await page.getByRole('button',{name:'Tuning',exact:true}).click()
  const brightness=page.getByRole('slider',{name:'Ring brightness'})
  const useColors=page.getByRole('switch',{name:'Use profile colors'})
  await page.getByLabel('Effect colour',{exact:true}).fill('#ff0000')
  await brightness.press('Home')
  await brightness.press('ArrowRight')
  await brightness.press('ArrowRight')
  await brightness.press('ArrowRight')
  await expect(page.getByLabel('Effect colour',{exact:true})).toHaveValue('#0a0000')
  await useColors.click()
  await expect(brightness).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await page.getByRole('button',{name:'Reload'}).click()
  await expect(useColors).not.toBeChecked()
  await useColors.click()
  await expect(brightness).toHaveValue('4')
  await expect(page.getByLabel('Effect colour',{exact:true})).toHaveValue('#0a0000')
})

test('preview uses desktop space and fits narrow screens', async ({ page }) => {
  await demo(page)
  await page.getByRole('button', { name: 'Tuning', exact: true }).click()
  for (const [width, height] of [[2558, 1271], [1920, 1080], [1366, 768], [1024, 768], [375, 812]] as const) {
    await page.setViewportSize({ width, height })
    const preview = await page.locator('.device .stage-clip').boundingBox()
    const device = await page.locator('.device').boundingBox()
    if (!preview || !device) throw new Error('Missing controller preview')
    expect(preview.width).toBeGreaterThan(width >= 1920 ? 900 : 300)
    if (width > 960) expect(device.y + device.height).toBeLessThan(height - 48)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('slider waits for release before starting its auto-apply delay', async ({ page }) => {
  await demo(page)
  await page.getByRole('button', {name:'Tuning', exact:true}).click()
  const slider = page.locator('#light-warning')
  const box = await slider.boundingBox()
  if (!box) throw new Error('Missing slider')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.72, box.y + box.height / 2)
  await expect(slider).not.toHaveValue('20')
  await page.waitForTimeout(650)
  expect(await page.getByText('Saved and verified.', {exact:true}).count()).toBe(0)
  await page.mouse.move(box.x + box.width * 0.72, box.y - 40)
  await page.mouse.up()
  await page.waitForTimeout(200)
  expect(await page.getByText('Saved and verified.', {exact:true}).count()).toBe(0)
  await expect(page.getByRole('status')).toHaveText('Saved and verified.')
  await slider.press('Home')
  await expect(slider).toHaveValue('0')
})

test('dock lighting can be saved and turned off independently',async({page})=>{
  await demo(page)
  await page.getByRole('button',{name:'Tuning',exact:true}).click()
  const dock=page.getByRole('slider',{name:'Dock brightness'})
  await expect(dock).toHaveValue('0')
  const home=await page.locator('#light-brightness').inputValue()
  for (const [key,value] of [['End','100'],['Home','0']] as const) {
    await dock.press(key)
    await expect(dock).toHaveValue(value)
    await expect(page.getByRole('status')).toHaveText('Saved and verified.')
    await page.getByRole('button',{name:'Reload',exact:true}).click()
    await expect(dock).toHaveValue(value)
    await expect(page.locator('#light-brightness')).toHaveValue(home)
  }
})
