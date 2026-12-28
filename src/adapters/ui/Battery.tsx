import { useEffect, useState } from 'react'
import type { ConfigSession, Snapshot } from '../../application/config-session'

export function supports(s: Snapshot) {
  const {devicePid, firmware, receiver} = s.info
  return firmware === 110 && s.record.toDoc().gamepad_mode === 3 &&
    (devicePid === 0x6012 || (devicePid === 0x6013 && receiver?.firmware === 106))
}

export function Battery({snap, session, idle, onReading, threshold=20}: {onReading?:(v:number|null)=>void; threshold?:number; snap: Snapshot; session: ConfigSession; idle: boolean}) {
  const {receiver, firmware, charging, battery} = snap.info
  const [current, setCurrent] = useState({charging, battery})
  useEffect(() => {
    if (!idle) return
    let stopped = false
    const refresh = async () => {
      if (document.hidden) return
      const info = await session.battery().catch(()=>null)
      if (!stopped) {
        setCurrent(info && info.firmware === firmware && (!receiver || info.edition === receiver.edition)
          ? info : {charging:false, battery:null})
      }
    }
    // The receiver already reported its paired pad during connection.
    if (!receiver) void refresh()
    const timer = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [receiver, idle, session, firmware])
  const pct = current.battery
  useEffect(()=>{onReading?.(pct ?? null)},[pct,onReading])
  return <div className="battery" data-low={pct != null && pct>0 && pct <= threshold}>
    <span>{receiver ? '2.4 GHz' : 'USB'} · XInput</span>
    <span className="cell" aria-hidden="true"><i style={{width:(pct ?? 0)+'%'}} /></span>
    <strong>{pct == null ? 'Battery unavailable' : (current.charging?'Charging · ':'Battery ')+pct+'%'}</strong>
  </div>
}
