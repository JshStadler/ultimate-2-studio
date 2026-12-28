import { useState } from 'react'
import type { ConfigDoc } from '../../domain/types'
import './mods.css'

export function Mods({lights}: {lights?: ConfigDoc['lights']}) {
  const [preset, setPercent] = useState(20)
  const percent = lights?.warning ?? preset
  const dark = lights?.brightness === 0
  const [mirror, setMirror] = useState(() => new URLSearchParams(location.search).get('profiles') === 'shared')
  const [level, setLevel] = useState(18)
  const active = !dark && level <= percent
  const [play, setPlay] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  function preview() {
    if (active && play) setPlay(false)
    else {
      if (!active) setLevel(percent)
      setPlay(true)
    }
  }
  const config = { format: 'u2w-1.10-v1', lowBatteryPercent: percent, bluetoothProfiles: mirror }
  return <>
    <section className="modbox" aria-labelledby="lab">
      <div className="modcopy">
        <p className="eyebrow">Preview only · custom firmware</p>
        <h2 id="lab">Home ring warning</h2>
        <p>{dark ? 'Home brightness is off.' : !percent ? 'The battery warning is off.' : `At ${percent}% or below the Home ring pulses silently on battery power.`} This preview runs on screen. It won’t change the battery level or the controller light.</p>
        {!lights && <details className="builder">
          <summary>Firmware builder options</summary>
          <div className="modtools">
            <p>For the separate edition 1 firmware builder. The JSON file sets options for your next build. Applying it requires rebuilding and flashing the controller.</p>
            <label htmlFor="threshold">Warn at or below <strong>{percent}%</strong></label>
            <input id="threshold" type="range" min="5" max="40" step="5" value={percent} onChange={e=>setPercent(+e.target.value)} />
            <label className="blechoice"><input type="checkbox" checked={mirror} onChange={e=>setMirror(e.target.checked)} />Share PC profiles over Bluetooth</label>
            <a download="u2w-preset.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(config,null,2))}>Export build settings (.json) ↓</a>
          </div>
        </details>}
      </div>
      <div className="sample">
        <div className="simulation">
          <span className={'halo'+(dark?' dark':'')+(active && play?' breathing':'')} aria-hidden="true" />
          <div><label htmlFor="level">Simulated battery · {level}%</label>
          <input type="range" id="level" min="1" max="100" value={level} onChange={e=>{const n=+e.target.value;setLevel(n);if(n<=percent)setPlay(true)}} /></div>
          <b>{dark ? 'Off' : active ? play?'Pulsing':'Paused' : 'Steady'}</b>
        </div>
        <button type="button" disabled={dark || !percent} onClick={preview}>{active && play?'Pause pulse':'Play pulse'}</button>
      </div>
    </section>
    <details className="shortcuts">
      <summary>Receiver shortcuts · custom Elite 500 Hz firmware</summary>
      <p>On 2.4 GHz, Home recalls your last radio mode. Hold X while powering on for regular XInput at 1,000 Hz or B for Elite at 500 Hz. In the B mode, hold LB + RB + Menu (+) for 1.5 seconds to switch between Elite and DInput. A receiver power cycle resets that choice to Elite. Use DInput for gyro.</p>
    </details>
    <div className="credit">Unofficial · No data upload · <a href="https://github.com/JshStadler/ultimate-2-studio">Source</a> · Based on <a href="https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux">Miguel Sanz Boragan’s configurator</a></div>
  </>
}

