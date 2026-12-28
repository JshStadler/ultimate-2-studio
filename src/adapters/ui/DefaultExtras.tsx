import { useEffect, useEffectEvent, useState } from 'react'
import { assignment, choices, extraNames, type ExtraChange } from '../../application/default-buttons'

export interface ExtrasProps {
  auto:boolean
  extras:number[] | null
  accessExtras:(change?:ExtraChange)=>void
}

export function DefaultExtras({extras,accessExtras,active,wired,auto}:ExtrasProps & {active:boolean;wired:boolean}) {
  const [id,setId]=useState(0)
  const [mask,setMask]=useState(-1)
  const load=useEffectEvent(()=>{ if(!extras) accessExtras() })
  useEffect(()=>{
    if(!active || !wired)return
    const timer=setTimeout(()=>load(),50)
    return ()=>clearTimeout(timer)
  },[active,wired])
  const submit=useEffectEvent(()=>{
    if(extras && active && wired && mask>=0 && assignment(extras[id] as number,id)!==assignment(mask,id)){
      setMask(-1)
      accessExtras({id,mask,before:extras})
    }
  })
  useEffect(()=>{
    if(!auto || !active || !extras || mask<0)return
    const timer=setTimeout(()=>submit(),400)
    return ()=>clearTimeout(timer)
  },[auto,active,extras,mask,id])
  if (!active || !wired) return <p className="custom-note">To edit PR, PL, L4 and R4, activate Default on the controller with custom firmware over USB or receiver XInput.</p>
  const before=extras && assignment(extras[id] as number,id)
  const next=assignment(mask,id)
  function apply(){
    if(!extras || mask<0 || before===next) return
    if(window.confirm(`Default · ${extraNames[id]}\n${before} → ${next}\n\nApply this shortcut now? Power off normally afterward to save it.`)){
      setMask(-1)
      accessExtras({id,mask,before:extras})
    }
  }
  return <fieldset className="card runtime">
    <legend>Default shortcuts · XInput</legend>
    <p className="hint">{extras?'Last read from the controller. Read again after changing a shortcut on the pad.':'Live shortcuts require the custom controller firmware for USB and receiver.'}</p>
    <button type="button" onClick={()=>{setMask(-1);accessExtras()}}>Refresh shortcuts</button>
    {extras && <>
      <label>Extra button<select value={id} onChange={e=>{setId(+e.target.value);setMask(-1)}}>
        {extraNames.map((name,i)=><option key={name} value={i}>{name}</option>)}
      </select></label>
      <label>New assignment<select value={mask} onChange={e=>setMask(+e.target.value)}>
        <option value={-1}>Choose…</option>
        {choices.map(([v,name])=><option key={v} value={v}>{v==='0'?'Unassigned':name}</option>)}
      </select></label>
      <p>{extraNames[id]} · {before}{mask>=0?' → '+next:''}</p>
      {!auto && <button type="button" disabled={mask<0||before===next} onClick={apply}>Apply Default shortcut</button>}
      <p className="hint">Applies separately from profile edits. Power off normally afterward to save.</p>
    </>}
  </fieldset>
}
