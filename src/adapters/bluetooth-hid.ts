import { VID } from '../domain/packet'
import type { Reading } from './bluetooth'

// U2W 1.10 stock_input_report sends a 33-byte payload in 8BitDo mode.
// WebHID supplies the report ID separately. The Elite translator replaces
// the payload, so never interpret an Xbox report with these offsets.
export const bluetoothGamepad = { vendorId: VID, productId: 0x6012, usagePage: 1, usage: 5 }

export function readPadPacket(id: number, data: DataView): Reading | undefined {
  if (id !== 1 || data.byteLength !== 33 || data.getUint16(11, true) !== 0x6012) return
  const level = data.getUint8(13) & 0x7f
  if (level > 100) return
  return { battery: level, note: 'Battery from the 8BitDo gamepad report. Full settings require a Bluetooth service connection.' }
}

// Listen briefly for input only. Never issue a configuration command.
export async function readPairedPad(device: HIDDevice): Promise<Reading> {
  if (device.vendorId !== VID || device.productId !== bluetoothGamepad.productId ||
      !device.collections.some(c => c.usagePage === 1 && c.usage === 5))
    throw new Error('Select the 8BitDo Bluetooth gamepad.')
  const own = !device.opened
  if (own) await device.open()
  try {
    return await new Promise<Reading>((resolve, reject) => {
      let received = false
      const finish = () => {
        clearTimeout(timer)
        device.removeEventListener('inputreport', onReport)
      }
      const onReport = (event: HIDInputReportEvent) => {
        received = true
        const result = readPadPacket(event.reportId, event.data)
        if (!result) return
        finish()
        resolve(result)
      }
      const timer = setTimeout(() => {
        finish()
        reject(new Error(received ? 'The gamepad sent an unfamiliar report. Check that it is in 8BitDo Bluetooth mode.' :
          'No input received. Choose the controller again and move a stick.'))
      }, 5000)
      device.addEventListener('inputreport', onReport)
    })
  } finally {
    if (own) await device.close()
  }
}
