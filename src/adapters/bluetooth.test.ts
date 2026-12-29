import { describe, expect, it, vi } from 'vitest'
import { readController, studio, windowsReading } from './bluetooth'

const defaults = [[85,50,83,1], [1], [1], [160,0,0], [115,184], [82,76,0]]
function fake(fields = defaults, level = 0, missing = false) {
  const disconnect = vi.fn()
  const device = { gatt: { disconnect, connect: async () => ({
    getPrimaryService: async (id: string) => {
      if (id === studio && missing) throw new Error()
      return { getCharacteristic: async (key: string) => ({
        readValue: async () => {
          const data = key === 'battery_level' ? [level] : fields[parseInt(key.slice(-4), 16) - 0xa82b]
          if (!data) throw new Error()
          const bytes = Uint8Array.of(12, ...data, 13)
          return new DataView(bytes.buffer, 1, data.length)
        },
      }) }
    },
  }) } }
  return { device, disconnect }
}

describe('Bluetooth snapshot', () => {
  it('decodes the local reader with the same schema as Web Bluetooth', async () => {
    const {device} = fake([[85,50,83,1],[8],[0],[162,2,20],[115,191],[82,73,196]],80)
    expect(windowsReading('553253010800A2021473BF5249C450')).toEqual(await readController(device,true))
    expect(windowsReading('553253010800A2021473BF5249C4FF').battery).toBeUndefined()
    for (const bad of ['', '553253010800A2021473BF5249C465', '553253020800A2021473BF5249C450', '553253010804A2021473BF5249C450'])
      expect(() => windowsReading(bad)).toThrow()
  })
  it('reads 8BitDo settings with a zero battery value', async () => {
    const { device, disconnect } = fake()
    const result = await readController(device,true)
    expect(result.battery).toBe(0)
    expect(Object.fromEntries(result.settings ?? [])).toMatchObject({
      'Bluetooth mode':'8BitDo', 'Active profile':'Profile 2', 'Profile light':'Always on',
      'Home brightness':'0%', 'Battery warning':'Off', 'Idle ring timeout':'Original',
      'Stick keep-awake':'Off', 'Device slot':'↑ Up',
    })
    expect(disconnect).toHaveBeenCalledOnce()
  })
  it('keeps battery available on older firmware', async () => {
    const { device, disconnect } = fake(defaults,80,true)
    const result = await readController(device,true)
    expect(result.settings).toBeUndefined()
    expect(result.battery).toBe(80)
    expect(result.note).toMatch(/unavailable/)
    expect(disconnect).toHaveBeenCalledOnce()
  })
  it('rejects incompatible schemas, short reads and impossible profiles', async () => {
    for (const [i,bytes] of [[0,[85,50,83,2]],[1,[9]],[2,[4]],[3,[0]]] as const) {
      const fields=defaults.slice()
      fields[i]=[...bytes]
      const {device,disconnect}=fake(fields)
      expect((await readController(device,true)).settings).toBeUndefined()
      expect(disconnect).toHaveBeenCalledOnce()
    }
  })
  it('recognizes legacy idle bytes in an Xbox Bluetooth snapshot', async () => {
    const {device}=fake([[85,50,83,1],[8],[0],[162,2,20],[115,191],[82,73,196]],80)
    const result=await readController(device,true)
    expect(Object.fromEntries(result.settings ?? [])).toMatchObject({
      'Bluetooth mode':'Xbox Elite', 'Device slot':'→ Right', 'Active profile':'Profile 1',
      'Home brightness':'2%', 'Battery warning':'20%', 'Idle ring timeout':'60 s (default)',
    })
  })
  it('keeps both errors visible if a Bluetooth link drops', async () => {
    const device={gatt:{connect:async()=>({getPrimaryService:async()=>{throw new DOMException('Lost','NetworkError')}}),disconnect:vi.fn()}}
    const result=await readController(device,true)
    expect(result.note).toContain('Battery percentage unavailable.')
    expect(result.note).toContain('NetworkError')
  })
  it('does not infer settings or level from malformed markers', async () => {
    const {device}=fake([[85,50,83,1],[8],[0],[0,0,1],[1,2],[82,76,255]],255)
    const result=await readController(device,true)
    expect(result.battery).toBeUndefined()
    expect(result.settings?.slice(3).every(([,v])=>v==='Unavailable')).toBe(true)
  })
})
