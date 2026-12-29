import { useState } from 'react'
import { readController, studio, type BluetoothDevice, type Reader, type Reading } from '../bluetooth'

export function BluetoothBattery() {
  const [busy, setBusy] = useState(false)
  const [allDevices, setAllDevices] = useState(false)
  const [name, setName] = useState('')
  const [device, setDevice] = useState<BluetoothDevice>()
  const [result, setResult] = useState<Reading>()
  const reader = (navigator as Navigator & { bluetooth?: Reader }).bluetooth
  if (!reader?.requestDevice) return null

  async function check(bluetooth: Reader, settings: boolean, previous?: BluetoothDevice) {
    setBusy(true)
    setResult(undefined)
    setName('')
    setDevice(undefined)
    let selected = previous
    try {
      selected ??= await bluetooth.requestDevice({
        ...(allDevices ? { acceptAllDevices: true as const } : {
          filters: [{ namePrefix: 'Xbox' }, { namePrefix: '8BitDo' }, { namePrefix: '8Bitdo' }, { services: [studio] }],
        }),
        optionalServices: settings ? ['battery_service', studio] : ['battery_service'],
      })
      setName(selected.name || 'Unnamed Bluetooth device')
      const snapshot = await readController(selected, settings)
      if (snapshot.settings) setDevice(selected)
      setResult(snapshot)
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
      <p>If the controller is missing, turn it off, open the picker, then power it on in the saved Bluetooth slot while scanning.</p>
      <p><label><input type="checkbox" checked={allDevices} disabled={busy}
        onChange={event => setAllDevices(event.target.checked)} /> Show all Bluetooth devices</label></p>
      <div className="bt-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => check(reader, true)}>Read settings</button>
        <button type="button" disabled={busy} onClick={() => check(reader, false)}>Read battery</button>
        {device && <button type="button" disabled={busy} onClick={() => check(reader, true, device)}>Refresh</button>}
      </div>
      <div role="status">
        {name && <p>Selected device · <bdi>{name}</bdi></p>}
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
