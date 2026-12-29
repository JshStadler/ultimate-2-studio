import { bluetoothGamepad, readPairedPad } from '../bluetooth-hid'
import { useState } from 'react'
import { readController, windowsReading, studio, type BluetoothDevice, type Reader, type Reading } from '../bluetooth'

function Fields({ result }: { result: Reading }) {
  return <>
    {result.battery !== undefined && <p className="bt-level">Battery {result.battery}% · Bluetooth LE</p>}
    {result.note && <p>{result.note}</p>}
    {result.settings && <dl>{result.settings.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
  </>
}

function WindowsSnapshot({ data }: { data: string }) {
  const [stamp, hex] = data.split('.')
  let reading: Reading
  try { reading = windowsReading(hex ?? '') }
  catch { return <p role="alert">Invalid snapshot. Run Bluetooth Studio again.</p> }
  return <details className="udev bt-panel" open>
    <summary>Bluetooth settings &amp; battery</summary>
    <p>Windows snapshot · {new Date(Number(stamp)).toLocaleString()}</p>
    <Fields result={reading} />
    <p>Buttons update live. Run Bluetooth Studio again for fresh settings and battery. Use USB or receiver XInput for edits.</p>
  </details>
}

export function BluetoothBattery() {
  const data = location.protocol === 'file:' && document.getElementById('root')?.dataset.bluetooth
  return data ? <WindowsSnapshot data={data} /> : <BrowserBluetooth />
}

function BrowserBluetooth() {
  const [busy, setBusy] = useState(false)
  const [allDevices, setAllDevices] = useState(false)
  const [saved, setSaved] = useState<BluetoothDevice[]>()
  const [name, setName] = useState('')
  const [device, setDevice] = useState<BluetoothDevice>()
  const [result, setResult] = useState<Reading>()
  const reader = (navigator as Navigator & { bluetooth?: Reader }).bluetooth
  const [hidPad, setHidPad] = useState<HIDDevice>()
  const [waitingInput, setWaitingInput] = useState(false)
  const hid = navigator.hid
  if (!reader?.requestDevice && !hid?.requestDevice) return null

  async function readInput(previous?: HIDDevice) {
    setBusy(true)
    setDevice(undefined)
    setSaved(undefined)
    setResult(undefined)
    setName('')
    setHidPad(undefined)
    try {
      const pad = previous ?? (await hid.requestDevice({ filters: [bluetoothGamepad] }))[0]
      if (!pad) return setResult({ note: 'No 8BitDo gamepad selected. Xbox Elite uses a different report. Keep your existing pairing and use a spare slot for 8BitDo mode.' })
      setWaitingInput(true)
      setName(pad.productName)
      setResult(await readPairedPad(pad))
      setHidPad(pad)
    } catch (error) {
      setResult({note: error instanceof Error && error.name === 'Error' ? error.message :
        'Could not open the gamepad. Check browser device permissions and try again.'})
    } finally {
      setWaitingInput(false)
      setBusy(false)
    }
  }

  async function listSaved(bluetooth: Reader) {
    if (!bluetooth.getDevices) return
    setBusy(true)
    setResult(undefined)
    setName('')
    setDevice(undefined)
    setHidPad(undefined)
    try {
      const allowed = await bluetooth.getDevices()
      setSaved(allowed.filter(d => /^(Xbox|8BitDo)/i.test(d.name ?? '')))
    } catch {
      setSaved(undefined)
      setResult({note: 'The browser could not list saved controllers. Choose Read settings to scan.'})
    } finally {
      setBusy(false)
    }
  }

  async function check(bluetooth: Reader, settings: boolean, previous?: BluetoothDevice) {
    setBusy(true)
    setResult(undefined)
    setName('')
    setDevice(undefined)
    setHidPad(undefined)
    let selected = previous
    try {
      selected ??= await bluetooth.requestDevice({
        ...(allDevices ? { acceptAllDevices: true as const } : {
          // The name may arrive in a scan response. Both controller identities
          // advertise 0x180f in the initial packet but omit the Studio UUID.
          filters: [
            { namePrefix: 'Xbox' }, { namePrefix: '8BitDo' }, { namePrefix: '8Bitdo' },
            { services: [studio] }, { services: ['battery_service'] },
          ],
        }),
        optionalServices: settings ? ['battery_service', studio] : ['battery_service'],
      })
      setName(selected.name || 'Unnamed Bluetooth device')
      const snapshot = await readController(selected, settings)
      if (snapshot.settings || (settings && snapshot.battery !== undefined)) setDevice(selected)
      if (settings && !snapshot.settings && snapshot.battery === undefined && !/^(Xbox|8BitDo)/i.test(selected.name ?? '')) {
        snapshot.note = 'Could not identify this device as the controller. Check its name or address and try again. ' + (snapshot.note ?? '')
      }
      if (previous && !snapshot.settings) {
        snapshot.note = (snapshot.note ?? '') + ' If you previously allowed only battery access, use Read settings to grant access to Studio.'
      }
      setResult(snapshot)
    } catch (error) {
      const cancelled = !selected && error instanceof DOMException && error.name === 'NotFoundError'
      const reason = error instanceof DOMException ? ' (' + error.name + ')' : ''
      setResult({ note: cancelled ? 'No controller selected.' : 'Could not connect. Keep the controller awake and check Bluetooth permissions.' + reason })
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="udev bt-panel">
      <summary>Bluetooth settings &amp; battery</summary>
      {hid && <>
        <p><strong>Already paired in 8BitDo mode?</strong> Read the battery from gamepad input. Choose the 8BitDo pad and move a stick. Xbox Elite omits the battery from this report.</p>
        <div className="bt-actions">
          <button type="button" disabled={busy} onClick={() => readInput()}>Read paired 8BitDo battery</button>
          {hidPad && <button type="button" disabled={busy} onClick={() => readInput(hidPad)}>Refresh battery</button>}
        </div>
      </>}
      {reader?.requestDevice && <>
      <p><strong>Xbox Elite or 8BitDo settings</strong> · Read-only with Studio firmware. Use USB or receiver XInput for edits.</p>
      <p>Button input works separately. If the controller stops advertising after connecting, the Bluetooth picker may be empty. {reader.getDevices && 'Try Saved controllers first. '}Start the scan before powering on the controller. Choose Xbox Wireless Controller or 8BitDo.</p>
      <p><label><input type="checkbox" checked={allDevices} disabled={busy}
        onChange={event => setAllDevices(event.target.checked)} /> Show all Bluetooth devices</label></p>
      <div className="bt-actions">
        <button type="button" className="primary" disabled={busy} onClick={() => check(reader, true)}>Read settings</button>
        <button type="button" disabled={busy} onClick={() => check(reader, false)}>Read battery</button>
        {reader.getDevices && <button type="button" disabled={busy} onClick={() => listSaved(reader)}>Saved controllers</button>}
        {device && <button type="button" disabled={busy} onClick={() => check(reader, true, device)}>Refresh</button>}
      </div>
      {saved && <>
        <p>{saved.length ? 'Previously allowed in this browser. Select one to read its settings.' : 'No Xbox or 8BitDo controller has been shared with Studio in this browser. Use Read settings to scan.'}</p>
        {!!saved.length && <div className="bt-actions">{saved.map((pad, i) =>
          <button type="button" key={i} disabled={busy} onClick={() => check(reader, true, pad)}>
            {pad.name}{saved.length > 1 ? ' · ' + (i + 1) : ''}
          </button>)}</div>}
      </>}
      </>}
      <div role="status">
        {name && <p>Selected device · <bdi>{name}</bdi></p>}
        {busy && <p>{waitingInput ? 'Move a stick now.' : 'Waiting for the controller…'}</p>}
        {result && <Fields result={result} />}
        {result?.settings && <p>Read-only snapshot. Refresh after changing profiles.</p>}
      </div>
    </details>
  )
}
