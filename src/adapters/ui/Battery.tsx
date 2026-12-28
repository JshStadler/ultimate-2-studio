import { useEffect, useState } from 'react'
import type { ConfigSession, Snapshot } from '../../application/config-session'

export function supports(s: Snapshot) {
  const {devicePid, firmware, receiver} = s.info
  return firmware === 110 && s.record.toDoc().gamepad_mode === 3 &&
    (devicePid === 0x6012 || (devicePid === 0x6013 && receiver?.firmware === 106))
}

export function Battery({snap, session, idle}: {snap: Snapshot; session: ConfigSession; idle: boolean}) {
  const {receiver, firmware, charging, battery} = snap.info
  const [current, setCurrent] = useState({charging, battery})
  useEffect(() => {
    if (!receiver || !idle) return
    let stopped = false
    const timer = setInterval(async () => {
      if (document.hidden) return
      const info = await session.battery().catch(()=>null)
      if (!stopped) {
        setCurrent(info && info.firmware === firmware && info.edition === receiver.edition
          ? info : {charging:false, battery:null})
      }
    }, 30000)
    return () => { stopped = true; clearInterval(timer) }
  }, [receiver, idle, session, firmware])
  const pct = current.battery
  return <div className="battery" data-low={pct != null && pct <= 20}>
    <span>{receiver ? '2.4 GHz' : 'USB'} · XInput</span>
    {receiver ? <>
      <span className="cell" aria-hidden="true"><i style={{width:(pct ?? 0)+'%'}} /></span>
      <strong>{pct == null ? 'Battery unavailable' : (current.charging?'Charging · ':'Battery ')+pct+'%'}</strong>
    </> : <span title="Use the 2.4 GHz receiver in XInput mode to see battery level">Battery via receiver only</span>}
  </div>
}
