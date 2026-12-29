import { useState } from 'react'
import { readController, studio, type BluetoothDevice, type Reader, type Reading } from '../bluetooth'

export function BluetoothBattery() {
  const [busy, setBusy] = useState(false)
  const [device, setDevice] = useState<BluetoothDevice>()
  const [result, setResult] = useState<Reading>()
  const reader = (navigator as Navigator & { bluetooth?: Reader }).bluetooth
  if (!reader?.requestDevice) return null

  async function check(bluetooth: Reader, settings: boolean, previous?: BluetoothDevice) {
    setBusy(true)
    setResult(undefined)
    let selected = previous
    try {
      selected ??= await bluetooth.requestDevice({
        acceptAllDevices: true, optionalServices: settings ? ['battery_service', studio] : ['battery_service'],
      })
      setDevice(settings ? selected : undefined)
      setResult(await readController(selected, settings))
    } catch (error) {
      const cancelled = !selected && error instanceof DOMException && error.name === 'NotFoundError'
      setResult({ note: cancelled ? 'No controller selected.' : 'Could not connect. Keep the controller awake and check Bluetooth permissions.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="udev bt-panel">
      <summary>Bluetooth settings &amp; battery</summary>
      <p>Choose your Xbox or 8BitDo controller. Settings require the Bluetooth trial firmware. Use USB or receiver XInput for edits.</p>
      <div className="bt-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => check(reader, true)}>Read settings</button>
        <button type="button" disabled={busy} onClick={() => check(reader, false)}>Read battery</button>
        {device && <button type="button" disabled={busy} onClick={() => check(reader, true, device)}>Refresh</button>}
      </div>
      <div role="status">
        {busy && <p>Waiting for the controller…</p>}
        {result?.battery !== undefined && <p className="bt-level">Battery {result.battery}% · Bluetooth LE</p>}
        {result?.note && <p>{result.note}</p>}
        {result?.settings && <>
          <dl>{result.settings.map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p>Read-only snapshot. Refresh after changing profiles.</p>
        </>}
      </div>
    </details>
  )
}
