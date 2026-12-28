import { useState } from 'react'
import './mods.css'

export function Mods() {
  const [percent, setPercent] = useState(20)
  const [mirror, setMirror] = useState(() => new URLSearchParams(location.search).get('profiles') === 'shared')
  const [level, setLevel] = useState(18)
  const active = level <= percent
  const config = { format: 'u2w-1.10-v1', lowBatteryPercent: percent, bluetoothProfiles: mirror }
  return <>
    <section className="modbox" aria-labelledby="lab">
      <div className="modcopy">
        <p className="eyebrow">Custom firmware · offline preset</p>
        <h2 id="lab">Wireless settings</h2>
        <p>Preview a silent Home ring warning and export settings for the separate, experimental edition 1 builder. This file cannot change the controller on its own.</p>
        <div className="simulation">
          <span className={'halo'+(active?' breathing':'')} aria-hidden="true" />
          <div><label htmlFor="level">Simulated battery · {level}%</label>
          <input type="range" id="level" min="1" max="100" value={level} onChange={e=>setLevel(+e.target.value)} /></div>
          <b>{active?'Pulsing':'Steady'}</b>
        </div>
      </div>
      <div className="modtools">
        <label htmlFor="threshold">Warn at or below <strong>{percent}%</strong></label>
        <input id="threshold" type="range" min="5" max="40" step="5" value={percent} onChange={e=>setPercent(+e.target.value)} />
        <label className="blechoice"><input type="checkbox" checked={mirror} onChange={e=>setMirror(e.target.checked)} />Use PC button profiles over Bluetooth</label>
        <p>Off by default. This untested build option aims to cycle PC profiles with the profile button. It excludes macros.</p>
        <a download="u2w-preset.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(config,null,2))}>Download preset ↓</a>
      </div>
    </section>
    <details className="shortcuts">
      <summary>Receiver shortcuts · custom Elite 500 Hz firmware</summary>
      <p>On 2.4 GHz, Home recalls your last radio mode. Hold X while powering on for regular XInput at 1,000 Hz or B for Elite at 500 Hz. In the B mode, hold LB + RB + Menu (+) for 1.5 seconds to switch between Elite and DInput. A receiver power cycle resets that choice to Elite. Use DInput for gyro.</p>
    </details>
    <div className="credit">Unofficial · No data upload · <a href="https://github.com/JshStadler/ultimate-2-studio">Source</a> · Based on <a href="https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux">Miguel Sanz Boragan’s configurator</a></div>
  </>
}

