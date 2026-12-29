import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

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

test('Bluetooth check reads the standard percentage and releases the client', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hid', { value: undefined })
    Object.defineProperty(navigator, 'bluetooth', { value: {
      requestDevice: async ({ optionalServices }: { optionalServices: string[] }) => ({
        gatt: {
          connect: async () => ({
            getPrimaryService: async (name: string) => {
              if (name !== 'battery_service' || !optionalServices.includes(name)) throw new Error()
              return { getCharacteristic: async (id: string) => {
                if (id !== 'battery_level') throw new Error()
                return { readValue: async () => new DataView(Uint8Array.of(89).buffer) }
              } }
            },
          }),
          disconnect: () => { document.body.dataset.released = 'true' },
        },
      }),
    } })
  })
  await page.goto('./')
  await page.getByText('Bluetooth settings & battery', {exact:true}).click()
  await page.getByRole('button', { name: 'Read settings' }).click()
  await expect(page.getByText('Battery 89% · Bluetooth LE')).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-released', 'true')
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

test('Bluetooth trial reads the active profile, refreshes and keeps editing separate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.addInitScript(() => {
    const base = '97b53e69-64e6-4b15-b160-eafe5090a82a'
    let count = 0
    Object.defineProperty(navigator, 'hid', { value: undefined })
    Object.defineProperty(navigator, 'bluetooth', { value: {
      requestDevice: async ({ optionalServices, filters }: {optionalServices: string[];filters:{namePrefix?:string;services?:string[]}[]}) => {
        if (++count > 1 || !optionalServices.includes(base) || !filters.some(f => f.namePrefix === 'Xbox')) throw new Error()
        if (!filters.some(f => f.services?.length === 1 && f.services[0] === 'battery_service')) throw new Error('Missing battery-only filter')
        return { name:'Xbox Wireless Controller', gatt: {
          connect: async () => ({
            getPrimaryService: async (id: string) => ({
              getCharacteristic: async (key: string) => ({
                readValue: async () => {
                  if (id === 'battery_service') return new DataView(Uint8Array.of(87).buffer)
                  if (id !== base) throw new Error()
                  const fields = [[85,50,83,1],[7],[document.body.dataset.released ? 0 : 3],[162,2,20],[115,191],[82,76,60]]
                  const bytes = fields[parseInt(key.slice(-4), 16) - 0xa82b]
                  if (!bytes) throw new Error()
                  return new DataView(Uint8Array.from(bytes).buffer)
                },
              }),
            }),
          }),
          disconnect: () => { document.body.dataset.released = 'yes' },
        } }
      },
    } })
  })
  await page.goto('./')
  await page.getByText('Bluetooth settings & battery', {exact:true}).click()
  await page.getByRole('button', {name:'Read settings'}).click()
  const panel = page.locator('.bt-panel')
  for (const text of ['Xbox Elite','← Left','Default','60 s','2%','20%'])
    await expect(panel.getByText(text,{exact:true})).toBeVisible()
  await panel.getByRole('button',{name:'Refresh'}).click()
  await expect(panel.getByText('Profile 1',{exact:true})).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('Bluetooth reads an authorized controller without scanning or opening unrelated devices', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hid', { value: undefined })
    Object.defineProperty(navigator, 'bluetooth', { value: {
      requestDevice: async () => { throw new Error('Unexpected scan') },
      getDevices: async () => [{name: 'Unrelated device'}, {name: 'Xbox Wireless Controller', gatt: {
        connect: async () => ({
          getPrimaryService: async (id: string) => {
            if (id !== 'battery_service') throw new DOMException('Missing permission','SecurityError')
            return { getCharacteristic: async () => ({readValue: async () => new DataView(Uint8Array.of(77).buffer)}) }
          },
        }),
        disconnect: () => { document.body.dataset.released = 'true' },
      }}],
    } })
  })
  await page.goto('./')
  await page.getByText('Bluetooth settings & battery', {exact:true}).click()
  await page.getByRole('button',{name:'Read settings'}).click()
  await expect(page.getByText('Unrelated device')).toHaveCount(0)
  await expect(page.getByText('Battery 77% · Bluetooth LE')).toBeVisible()
  await expect(page.getByText(/Bluetooth access blocked/)).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-released', 'true')
})

test('Bluetooth gamepad battery uses the existing HID connection without a BLE scan', async ({ page }) => {
  await page.addInitScript(() => {
    let count = 0
    const pad = Object.assign(new EventTarget(), {
      vendorId: 0x2dc8, productId: 0x6012, productName:'8BitDo Ultimate 2 Wireless',
      collections:[{usagePage:1,usage:5}], opened:false,
      async open() {
        setTimeout(() => {
          const data = new DataView(new ArrayBuffer(33))
          data.setUint16(11, 0x6012, true)
          data.setUint8(13, 75 + count++)
          pad.dispatchEvent(Object.assign(new Event('inputreport'), {reportId:1,data}))
        }, 20)
      },
      async close() { document.body.dataset.closed = String(count) },
    })
    Object.defineProperty(navigator, 'bluetooth', { value: undefined })
    Object.defineProperty(navigator, 'hid', { value: {
      requestDevice: async ({filters}: {filters:HIDDeviceFilter[]}) => {
        if (count || filters.length !== 3 || filters[0]?.vendorId !== 0x2dc8 ||
          filters[0]?.productId !== 0x6012 || filters[0]?.usage !== 5) throw new Error()
        return [pad]
      },
    } })
  })
  await page.goto('./')
  await page.getByText('Bluetooth settings & battery', {exact:true}).click()
  await page.getByRole('button', {name:'Read settings'}).click()
  await expect(page.getByText(/Battery 75%/)).toBeVisible()
  await page.getByRole('button', {name:'Refresh'}).click()
  await expect(page.getByText(/Battery 76%/)).toBeVisible()
  await expect(page.locator('body')).toHaveAttribute('data-closed', '2')
})

test('Bluetooth one-click reads the authorized Elite feature alongside other paired peripherals', async ({ page }) => {
  await page.addInitScript(() => {
    let reads = 0
    Object.defineProperty(navigator, 'hid', {value: {
      getDevices:async () => [{vendorId:123,productId:456}, {
        vendorId:0x045e,productId:0x0b22,collections:[{usagePage:0xff31,usage:1,featureReports:[{reportId:7}]}],
        open:async()=>{}, close:async()=>{},
        receiveFeatureReport:async(id:number)=>{
          if(id!==7) throw new Error()
          return new DataView(Uint8Array.of(7,85,50,128 + reads++,114,2,20,60,77).buffer)
        },
      }],
      requestDevice:async()=>{throw new Error('Unexpected picker')},
    }})
  })
  await page.goto('./')
  const panel = page.locator('.bt-panel')
  await panel.locator('summary').click()
  await expect(panel.locator('button')).toHaveCount(1)
  await panel.getByRole('button',{name:'Read settings'}).click()
  await expect(panel.getByText('Xbox Elite',{exact:true})).toBeVisible()
  await expect(panel.getByText('Profile 1')).toBeVisible()
  await expect(panel.getByText(/Battery 77%/)).toBeVisible()
  await expect(panel.locator('dd')).toHaveCount(10)
  await panel.getByRole('button',{name:'Refresh'}).click()
  await expect(panel.getByText('Profile 2')).toBeVisible()
})
