import { useState } from 'react'

// Web Bluetooth is optional and independent of the WebHID configuration session.
type BatteryReader = {
  requestDevice(options: { acceptAllDevices: true; optionalServices: string[] }): Promise<{
    gatt?: {
      connect(): Promise<{
        getPrimaryService(id: string): Promise<{
          getCharacteristic(id: string): Promise<{ readValue(): Promise<DataView> }>
        }>
      }>
      disconnect(): void
    }
  }>
}

async function readBattery(reader: BatteryReader): Promise<string> {
  let fallback: string | undefined
  try {
    // Some gamepads omit the battery UUID from their advertising packets.
    const device = await reader.requestDevice({ acceptAllDevices: true, optionalServices: ['battery_service'] })
    const gatt = device.gatt
    if (!gatt) return 'This device has no Bluetooth LE connection available.'
    fallback = 'Could not connect. Keep the controller awake and disconnect it from other hosts.'
    const server = await gatt.connect()
    try {
      fallback = 'Chrome could not access the Battery Service (180F) on this device.'
      const service = await server.getPrimaryService('battery_service')
      fallback = 'The Battery Service was found, but Chrome could not read Battery Level (2A19).'
      const level = await service.getCharacteristic('battery_level')
      const value = await level.readValue()
      if (value.byteLength !== 1 || value.getUint8(0) > 100) return 'The device returned an invalid battery reading.'
      return `Battery ${value.getUint8(0)}% · Bluetooth LE`
    } finally {
      gatt.disconnect()
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError' && !fallback) {
      return 'No device selected. Already connected controllers may be hidden from the scan.'
    }
    return fallback ?? 'Bluetooth access failed. Check that Bluetooth is on and Chrome has Nearby devices permission.'
  }
}

export function BluetoothBattery() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const reader = (navigator as Navigator & { bluetooth?: BatteryReader }).bluetooth
  if (!reader?.requestDevice) return null

  async function check(bluetooth: BatteryReader) {
    setBusy(true)
    setResult('Waiting for the controller…')
    setResult(await readBattery(bluetooth))
    setBusy(false)
  }

  return (
    <details className="udev">
      <summary>Bluetooth battery check</summary>
      <p>Switch to Bluetooth and choose your 8BitDo or Xbox controller. This reads the battery once and leaves settings unchanged.</p>
      <p><button type="button" disabled={busy} onClick={() => check(reader)}>Read battery</button></p>
      <p aria-live="polite">{result}</p>
    </details>
  )
}
