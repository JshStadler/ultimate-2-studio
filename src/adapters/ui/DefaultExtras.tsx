import { useEffect, useEffectEvent, useState } from 'react'
import { assignment, choices, extraNames, type ExtraChange } from '../../application/default-buttons'

export interface ExtrasProps {
  auto:boolean
  extras:number[] | null
  accessExtras:(change?:ExtraChange)=>void
}

export function DefaultExtras({extras,accessExtras,active,wired,auto}:ExtrasProps & {active:boolean;wired:boolean}) {
  const [pending,setPending]=useState<ExtraChange|null>(null)
  const load=useEffectEvent(()=>{ if(!extras)accessExtras() })
  useEffect(()=>{
    if(!active || !wired)return
    const timer=setTimeout(()=>load(),50)
    return ()=>clearTimeout(timer)
  },[active,wired])
  const submit=useEffectEvent(()=>{
    if(pending && active && wired && pending.before===extras){
      setPending(null)
      accessExtras(pending)
    }
  })
  useEffect(()=>{
    if(!auto || !active || !extras || !pending)return
    const timer=setTimeout(()=>submit(),400)
    return ()=>clearTimeout(timer)
  },[auto,active,extras,pending])
  if (!active || !wired) return <p className="custom-note">To edit PR, PL, L4 and R4, activate Default on the controller with custom firmware over USB or receiver XInput.</p>
  const draft=pending && pending.before===extras ? pending : null
  function apply(){
    if(!draft)return
    const {id,mask,before}=draft
    if(window.confirm(`Default · ${extraNames[id]}\n${assignment(before[id] as number,id)} → ${assignment(mask,id)}\n\nApply this shortcut now? Power off normally afterward to save it.`)){
      setPending(null)
      accessExtras(draft)
    }
  }
  return <fieldset className="card runtime">
    <legend>Default · Extra buttons</legend>
    {extras && <div className="shortcuts">
      {extraNames.map((name,id)=>{
        const saved=assignment(extras[id] as number,id)
        const value=draft?.id===id ? assignment(draft.mask,id) : saved
        const known=choices.some(([v])=>assignment(Number(v),id)===value)
        return <label className="remap" key={name} data-custom={value!=='Unassigned'||undefined}>
          {name}
          <select id={'map-P'+(id+1)} aria-label={name} value={value}
            disabled={!!draft && draft.id!==id}
            onChange={e=>{
              const mask=choices.find(([v])=>assignment(Number(v),id)===e.target.value)?.[0]
              setPending(mask===undefined || e.target.value===saved?null:{id,mask:Number(mask),before:extras})
            }}>
            {!known && <option>{value}</option>}
            {choices.map(([v])=><option key={v}>{assignment(Number(v),id)}</option>)}
          </select>
        </label>
      })}
    </div>}
    <p className="hint">{extras?'Change one at a time. Power off normally to keep the assignments.':'Reading the four assignments from custom firmware…'}</p>
    {draft && !auto && <button type="button" onClick={apply}>Apply Default shortcut</button>}
    {draft && <button type="button" onClick={()=>setPending(null)}>Cancel shortcut</button>}
    {!draft && <button type="button" onClick={()=>accessExtras()}>Refresh shortcuts</button>}
  </fieldset>
}
