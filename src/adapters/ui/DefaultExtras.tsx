import { useState } from 'react'
import { assignment, choices, extraNames, type ExtraChange } from '../../application/default-buttons'

export interface ExtrasProps {
  extras:number[] | null
  accessExtras:(change?:ExtraChange)=>void
}

export function DefaultExtras({extras,accessExtras,active,wired}:ExtrasProps & {active:boolean;wired:boolean}) {
  const [id,setId]=useState(0)
  const [mask,setMask]=useState(-1)
  if (!active || !wired) return <p className="custom-note">Factory reference only. To read live shortcuts with the Default extension, connect via USB in XInput and activate Default on the controller.</p>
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
    <legend>Default shortcuts · USB</legend>
    <p className="hint">{extras?'Last read from the controller. Read again after changing a shortcut on the pad.':'Factory reference only. Reading live shortcuts requires the Default firmware extension.'}</p>
    <button type="button" onClick={()=>{setMask(-1);accessExtras()}}>Read Default shortcuts</button>
    {extras && <>
      <label>Extra button<select value={id} onChange={e=>{setId(+e.target.value);setMask(-1)}}>
        {extraNames.map((name,i)=><option key={name} value={i}>{name}</option>)}
      </select></label>
      <label>New assignment<select value={mask} onChange={e=>setMask(+e.target.value)}>
        <option value={-1}>Choose…</option>
        {choices.map(([v,name])=><option key={v} value={v}>{v==='0'?'Unassigned':name}</option>)}
      </select></label>
      <p>{extraNames[id]} · {before}{mask>=0?' → '+next:''}</p>
      <button type="button" disabled={mask<0||before===next} onClick={apply}>Apply Default shortcut</button>
      <p className="hint">Applies separately from profile edits. Power off normally afterward to save.</p>
    </>}
  </fieldset>
}
