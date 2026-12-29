import { VID } from '../domain/packet'
import { windowsReading, type Reading } from './bluetooth'

const native = { vendorId: VID, productId: 0x6012 }
const elite = { vendorId: 0x045e, productId: 0x0b22 }
const status = { usagePage: 0xff31, usage: 1 }
const gamepad = { usagePage: 1, usage: 5 }
export const pairedFilters = [{...native,...gamepad},{...native,...status},{...elite,...status}]

function feature(d: HIDDevice) {
  return d.collections.some(c => c.usagePage === status.usagePage && c.usage === status.usage &&
    c.featureReports?.some(r => r.reportId === 7))
}

export function matchesPad(d: HIDDevice) {
  return pairedFilters.some(f => d.vendorId === f.vendorId && d.productId === f.productId &&
    d.collections?.some(c => c.usagePage === f.usagePage && c.usage === f.usage &&
      (f.usagePage === 1 || feature(d))))
}

// The Windows HID driver may expose the vendor and gamepad collections separately.
export function candidates(devices: HIDDevice[]) {
  const pads = devices.filter(matchesPad)
  return pads.filter(d => feature(d) || !pads.some(other => feature(other) && other.productId === d.productId))
}

export function decodeStatus(v: DataView, xbox: boolean): Reading {
  // Some platforms include the numbered feature byte in receiveFeatureReport.
  const start = v.byteLength === 9 && v.getUint8(0) === 7 ? 1 : 0
  const b = (i: number) => v.getUint8(i + start)
  if (v.byteLength !== 8 + start || b(0) !== 85 || b(1) !== 50) throw new Error('Unrecognized controller settings.')
  const mode = b(2) >> 4
  if (mode < 1 || mode > 8 || xbox !== (mode > 4) || (b(2) & 12)) throw new Error('Unexpected Bluetooth mode.')
  const idle = b(6) === 255 ? [82,73,192] : [82,76,b(6)]
  const fields = [85,50,83,1,mode,b(2) & 3,160 + (b(3) & 15),b(4),b(5),
    b(3) & 128 ? 0 : 115,184 | ((b(3) >> 4) & 7),...idle,b(7)]
  return windowsReading(fields.map(n => n.toString(16).padStart(2,'0')).join(''))
}

export function readPadPacket(id: number, data: DataView): Reading | undefined {
  if (id !== 1 || data.byteLength !== 33 || data.getUint16(11, true) !== 0x6012) return
  const battery = data.getUint8(13) & 127
  if (battery > 100) return
  if (data.getUint16(26) === 0x5532) {
    const fields = new Uint8Array(8)
    fields.set(new Uint8Array(data.buffer, data.byteOffset + 26, 7))
    fields[7] = battery
    return decodeStatus(new DataView(fields.buffer), false)
  }
  return { battery, settings: [['Bluetooth mode','8BitDo']], note: 'This report contains only battery information. The paired settings firmware adds the other readings.' }
}

function input(device: HIDDevice): Promise<Reading> {
  return new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer)
      device.removeEventListener('inputreport', onReport)
    }
    const onReport = (event: HIDInputReportEvent) => {
      try {
        const result = readPadPacket(event.reportId, event.data)
        if (!result) return
        finish()
        resolve(result)
      } catch (err) {
        finish()
        reject(err)
      }
    }
    const timer = setTimeout(() => {
      finish()
      reject(new Error('No supported controller report. Move a stick and try again.'))
    }, 4000)
    device.addEventListener('inputreport', onReport)
  })
}

export async function readPairedPad(device: HIDDevice): Promise<Reading> {
  if (!matchesPad(device)) throw new Error('Choose the paired Ultimate 2 controller.')
  const own = !device.opened
  if (own) await device.open()
  try {
    if (!feature(device)) return await input(device)
    const report = await device.receiveFeatureReport(7)
    return decodeStatus(report, device.vendorId === elite.vendorId)
  } finally {
    if (own) await device.close()
  }
}
