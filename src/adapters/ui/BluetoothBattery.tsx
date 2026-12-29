import { useEffect, useState } from 'react'
import { candidates, pairedFilters, readPairedPad } from '../bluetooth-hid'
import { readController, windowsReading, studio, type BluetoothDevice, type Reader, type Reading } from '../bluetooth'

function Fields({ result }: { result: Reading }) {
  return <>
    {result.battery !== undefined && <p className="bt-level">Battery {result.battery}% · Bluetooth LE</p>}
    {result.settings && <dl>{result.settings.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {result.note && <p>{result.note}</p>}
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

type Source = { pad: HIDDevice } | { ble: BluetoothDevice }

export function BluetoothBattery() {
  const data = location.protocol === 'file:' && document.getElementById('root')?.dataset.bluetooth
  return data ? <WindowsSnapshot data={data} /> : <BrowserBluetooth />
}

function BrowserBluetooth() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Reading>()
  const [source, setSource] = useState<Source>()
  const [showFallback,setShowFallback] = useState(false)
  const reader = (navigator as Navigator & { bluetooth?: Reader }).bluetooth
  const hid = navigator.hid
  useEffect(() => {
    if (!source || !('pad' in source) || !hid?.addEventListener) return
    const disconnected = (e: HIDConnectionEvent) => {
      if (e.device !== source.pad) return
      setSource(undefined)
      setResult({note: 'Controller disconnected. Reconnect and read settings again.'})
    }
    hid.addEventListener('disconnect', disconnected)
    return () => hid.removeEventListener('disconnect', disconnected)
  }, [source,hid])
  if (!reader?.requestDevice && !hid?.requestDevice) return null

  async function select(method: 'auto' | 'choose' | 'ble'): Promise<Source | undefined> {
    if (method === 'auto') {
      const pads = candidates(await hid?.getDevices?.().catch(() => []) ?? [])
      if (pads.length === 1 && pads[0]) return {pad:pads[0]}
      if (pads.length === 0) {
        const saved = (await reader?.getDevices?.().catch(() => []) ?? [])
          .filter(d => /^(Xbox Wireless Controller|8BitDo Ultimate 2)/i.test(d.name ?? ''))
        if (saved.length === 1 && saved[0]) return {ble:saved[0]}
      }
    }
    if (method !== 'ble' && hid?.requestDevice) {
      const [pad] = candidates(await hid.requestDevice({filters:pairedFilters}))
      return pad ? {pad} : undefined
    }
    if (!reader) return
    return {ble:await reader.requestDevice({
      filters:[{namePrefix:'Xbox'},{namePrefix:'8BitDo'},{namePrefix:'8Bitdo'},{services:[studio]},{services:['battery_service']}],
      optionalServices:['battery_service',studio],
    })}
  }

  async function check(method: 'auto' | 'choose' | 'ble') {
    setBusy(true)
    setResult(undefined)
    setShowFallback(false)
    try {
      const next = method === 'auto' && source ? source : await select(method)
      if (!next) throw new Error('No compatible controller selected. Xbox Elite needs the paired settings firmware.')
      const reading = 'pad' in next ? await readPairedPad(next.pad) : await readController(next.ble,true)
      setResult(reading)
      const full = (reading.settings?.length ?? 0) > 1
      setSource(full || reading.battery !== undefined ? next : undefined)
      setShowFallback(!full)
    } catch (err) {
      setSource(undefined)
      setShowFallback(true)
      setResult({note: err instanceof Error && err.name === 'Error' ? err.message :
        'Could not read the controller. Check that it is connected and allow access when prompted.'})
    } finally { setBusy(false) }
  }

  return <details className="udev bt-panel">
    <summary>Bluetooth settings &amp; battery</summary>
    <p>Connect your paired controller and allow access when prompted. Studio detects Xbox Elite or 8BitDo mode. Bluetooth is read-only.</p>
    <div className="bt-actions">
      <button type="button" className="primary" disabled={busy} onClick={() => check('auto')}>
        {busy ? 'Reading…' : source ? 'Refresh' : 'Read settings'}
      </button>
      {source && <button type="button" disabled={busy} onClick={() => check('choose')}>Change controller</button>}
    </div>
    <div role="status">
      {result && <Fields result={result} />}
    </div>
    {showFallback && reader?.requestDevice && hid && <div className="bt-actions">
      <button type="button" disabled={busy} onClick={() => check('ble')}>Try Bluetooth service</button>
    </div>}
  </details>
}
