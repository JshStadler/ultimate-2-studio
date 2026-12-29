// Keep the battery service usable independently of the experimental Studio service.
export type Service = { getCharacteristic(id: string): Promise<{ readValue(): Promise<DataView> }> }
type Server = { getPrimaryService(id: string): Promise<Service> }
export type BluetoothDevice = { name?: string; gatt?: { connect(): Promise<Server>; disconnect(): void } }
export type Reader = {
  getDevices?(): Promise<BluetoothDevice[]>
  requestDevice(options: { optionalServices: string[] } & (
    { acceptAllDevices: true } | { filters: ({ namePrefix: string } | { services: string[] })[] }
  )): Promise<BluetoothDevice>
}
export type Reading = { battery?: number; settings?: Array<[string, string]>; note?: string }
const uuid = (i: number) => '97b53e69-64e6-4b15-b160-eafe5090' + (0xa82a + i).toString(16)
export const studio = uuid(0)

async function read(service: Service, id: string, size: number) {
  const value = await (await service.getCharacteristic(id)).readValue()
  if (value.byteLength !== size) throw new Error('Unexpected length')
  return (i: number) => value.getUint8(i)
}

export async function readSettings(service: Service): Promise<Reading['settings']> {
  // Serialize reads. Android can reject simultaneous GATT operations.
  const version = await read(service, uuid(1), 4)
  if ([85, 50, 83, 1].some((b, i) => version(i) !== b)) throw new Error('Unknown schema')
  const mode = (await read(service, uuid(2), 1))(0)
  const profile = (await read(service, uuid(3), 1))(0)
  const lights = await read(service, uuid(4), 3)
  const saver = await read(service, uuid(5), 2)
  const idle = await read(service, uuid(6), 3)
  return formatSettings(mode, profile, lights, saver, idle)
}

// A local Windows launcher can read the same fields using the paired GATT
// connection even when the controller is no longer advertising.
export function windowsReading(hex: string): Reading {
  if (!/^55325301[0-9a-f]{22}$/i.test(hex)) throw new Error('Invalid Bluetooth snapshot')
  const byte = (i: number) => parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  const battery = byte(14)
  if (battery > 100 && battery !== 255) throw new Error('Invalid battery')
  return {
    battery: battery === 255 ? undefined : battery,
    settings: formatSettings(byte(4), byte(5), i => byte(6 + i), i => byte(9 + i), i => byte(11 + i)),
  }
}

type Bytes = (i: number) => number
function formatSettings(mode: number, profile: number, lights: Bytes, saver: Bytes, idle: Bytes): Reading['settings'] {
  if (mode < 1 || mode > 8 || profile > 3) throw new Error('Invalid controller state')
  const timeout = lights(0) - 0xa0
  const timeoutText = timeout === 0 ? 'Always on' : timeout === 8 ? 'Off' : timeout + ' s'
  const lightOK = timeout >= 0 && timeout <= 8 && lights(1) <= 100 && lights(2) <= 99
  const validPower = saver(0) === 0x73 && (saver(1) & 0xf8) === 0xb8
  const flag = (mask: number) => validPower ? ((saver(1) & mask) ? 'On' : 'Off') : 'Unavailable'
  const idleOK = idle(0) === 0x52 && idle(1) === 0x4c && [0, 15, 30, 60, 120].includes(idle(2))
  // The BT mirror can still contain the legacy RI/RT marker. lights.c uses 60 s for these.
  const legacyIdle = idle(0) === 0x52 && (
    (idle(1) === 0x49 && (idle(2) & 0xf0) === 0xc0) ||
    (idle(1) === 0x54 && (idle(2) & 0xfe) === 0xa0)
  )
  const idleLabel = idleOK ? (idle(2) ? idle(2) + ' s' : 'Original') : legacyIdle ? '60 s (default)' : 'Unavailable'
  return [
    ['Bluetooth mode', mode >= 5 ? 'Xbox Elite' : '8BitDo'],
    ['Device slot', ['↑ Up', '↓ Down', '← Left', '→ Right'][(mode - 1) % 4] ?? 'Unknown'],
    ['Active profile', profile === 3 ? 'Default' : 'Profile ' + (profile + 1)],
    ['Home brightness', lightOK ? lights(1) + '%' : 'Unavailable'],
    ['Profile light', lightOK ? timeoutText : 'Unavailable'],
    ['Battery warning', lightOK ? (lights(2) ? lights(2) + '%' : 'Off') : 'Unavailable'],
    ['Mute rumble on low battery', flag(1)],
    ['Rings off on low battery', flag(2)],
    ['Stick keep-awake', flag(4)],
    ['Idle ring timeout', idleLabel],
  ]
}

export async function readController(device: BluetoothDevice, settings: boolean): Promise<Reading> {
  const gatt = device.gatt
  if (!gatt) return { note: 'This device has no Bluetooth LE connection available.' }
  const server = await gatt.connect()
  const result: Reading = {}
  try {
    try {
      const battery = (await read(await server.getPrimaryService('battery_service'), 'battery_level', 1))(0)
      if (battery > 100) throw new Error('Invalid percentage')
      result.battery = battery
    } catch {
      result.note = 'Battery percentage unavailable.'
    }
    if (settings) {
      let service: Service | undefined
      try {
        service = await server.getPrimaryService(studio)
        result.settings = await readSettings(service)
      } catch (error) {
        const reason = error instanceof DOMException ? error.name : ''
        let message = 'Studio service unavailable. Check the selected controller. After a firmware update, reconnect Bluetooth and reload Studio to refresh the service list.'
        if (service) message = 'Studio service found. Could not verify the settings. Try refreshing.'
        if (reason === 'NetworkError') message = 'Bluetooth connection interrupted. Wake the controller, then choose Read settings again.'
        if (reason === 'SecurityError' || reason === 'NotAllowedError') message = 'Bluetooth access blocked. Check site permissions, then choose Read settings again.'
        const detail = reason ? ' (' + reason + ')' : ''
        result.note = [result.note, message + detail].filter(Boolean).join(' ')
      }
    }
    return result
  } finally {
    gatt.disconnect()
  }
}
