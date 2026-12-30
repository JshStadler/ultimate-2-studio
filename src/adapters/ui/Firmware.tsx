import {useEffect, useRef, useState} from 'react'
import {channel,firmwarePath,inspect,normal,pin,prepare,program,sectors,select} from '../../application/firmware'
import type {Target,Version} from '../../application/firmware'
import manifest from '../../application/firmware.json'
import './firmware.css'

type Snapshot=Awaited<ReturnType<typeof inspect>>
function save(kind:Target,s:Snapshot){
  const a=document.createElement('a')
  const url=URL.createObjectURL(new Blob([s.bytes.slice()]))
  a.href=url
  a.download='ultimate2-'+kind+'-'+s.version+'-'+pin(kind,s.version).slice(0,12)+'.bin'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
export function Firmware({disabled}:{disabled:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const device=useRef<HIDDevice|null>(null)
  const [kind,setKind]=useState<Target>('receiver')
  const [step,setStep]=useState<'start'|'boot'|'review'|'done'|'failed'>('start')
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [percent,setPercent]=useState(0)
  const [error,setError]=useState('')
  const [snapshot,setSnapshot]=useState<Snapshot>()
  const [to,setTo]=useState<Version>('desktop')
  const [saved,setSaved]=useState(false)
  const [agree,setAgree]=useState(false)
  const [candidate,setCandidate]=useState<Uint8Array>()
  const writing=useRef(false)
  const pad=kind==='pad'
  const labels={stock:'Stock '+(pad?'1.10':'1.06'),desktop:pad?'Desktop':'Desktop · 125 Hz mouse',trial:pad?'Trial · editable buttons':'Trial · 500 Hz mouse'}
  const progress=(s:string,p:number)=>{setStatus(s);setPercent(Math.round(100*p))}
  useEffect(()=>{
    if(!busy)return
    function prevent(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',prevent)
    return ()=>window.removeEventListener('beforeunload',prevent)
  },[busy])
  function closeDevice(){
    const d=device.current;device.current=null
    if(d?.opened)void d.close().catch(()=>{})
  }
  useEffect(()=>closeDevice,[])
  function reset(){
    closeDevice();setSnapshot(undefined);setCandidate(undefined);setSaved(false)
    setStatus('');setError('');setStep('start');setAgree(false);writing.current=false
  }
  async function run(job:()=>Promise<void>){
    setError('');setBusy(true);progress('Waiting for USB',0)
    try{await job()}catch(e){
      closeDevice()
      setError(e instanceof Error?e.message:String(e))
      setStep(writing.current?'failed':step==='review'?'start':step)
    }finally{setBusy(false)}
  }
  async function scan(){
    const d=await select(kind,true,navigator.hid)
    device.current=d
    const s=await inspect(kind,channel(d),progress)
    setSnapshot(s);setTo(s.version==='desktop'?'trial':'desktop');setStep('review')
  }
  async function review(){
    if(!snapshot)return
    progress('Checking patch and final image',0)
    setCandidate(await prepare(kind,snapshot.version,to,snapshot.bytes))
  }
  async function install(){
    if(!snapshot || !candidate || !device.current?.opened || !agree || !saved)throw new Error('Reconnect and review the firmware first.')
    await program(kind,channel(device.current),snapshot.bytes,candidate,progress,()=>{writing.current=true})
    writing.current=false;closeDevice();setStep('done')
  }
  return <>
    <button type="button" className="big" disabled={disabled} onClick={()=>dialog.current?.showModal()}>Firmware</button>
    <dialog ref={dialog} className="firmware" aria-labelledby="fw-title" onCancel={e=>{if(busy)e.preventDefault()}} onClose={reset}>
      <div className="fw-head"><div><p className="eyebrow">Ultimate 2 Wireless · PC</p><h2 id="fw-title">Firmware</h2></div>
        <button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>Close</button></div>
      <p className="fw-note">Experimental · An interrupted update can leave the device unusable. Save your work, close Ultimate Software and connect one device at a time. Keep USB connected during writes.</p>
      <div className="fw-choices">
        {(['receiver','pad'] as const).map(k=><button key={k} type="button" disabled={busy || step!=='start'} aria-pressed={k===kind}
          onClick={()=>{reset();setKind(k)}}>{k==='pad'?'Controller · 6012':'Receiver · 6013'}</button>)}
      </div>
      {step==='start' && <>
        <p>{pad?'Black PC model, edition 1, v1.10. Unplug the dock and receiver. Hold X while connecting the controller directly by USB in normal mode. Select the 8BitDo configuration interface.':'PC receiver v1.06 only. Turn off the controller. Plug the small receiver directly into USB without the dock. The check restarts it in firmware mode.'}</p>
        <p>Desktop includes mouse mode, keyboard shortcuts and smooth scrolling. Install the receiver first, then the controller for independent button mappings. Trials are optional and unverified on hardware.</p>
        {navigator.hid?<button type="button" disabled={busy} className="primary" onClick={()=>run(async()=>{
          await normal(kind,await select(kind,false,navigator.hid));setStep('boot')
        })}>{pad?'Check controller':'Check & restart receiver'}</button>:<p>Use desktop Chrome or Edge with WebHID for USB access.</p>}
      </>}
      {step==='boot' && <>
        <h3>Read firmware</h3>
        <p>{pad?'Unplug USB, hold Home until off, then hold LB + RB while plugging the same controller back in. Release both.':'Keep the receiver plugged in. Wait a few seconds for it to restart.'} Select 8BitDo Boot. This step only reads the device.</p>
        <button type="button" className="primary" disabled={busy} onClick={()=>run(scan)}>Read & verify</button>
      </>}
      {step==='review' && snapshot && <>
        <p>Installed · <strong>{labels[snapshot.version]}</strong></p>
        <div><button type="button" disabled={busy} onClick={()=>{save(kind,snapshot);setSaved(true)}}>Download backup</button>
          <p className="hint">Firmware only. Keep the file locally. Studio can return to a recognized version using the same menu. It cannot recover a partially written device.</p></div>
        <label>Target firmware <select disabled={busy} value={to} onChange={e=>{setTo(e.target.value as Version);setCandidate(undefined);setAgree(false)}}>
          {(['desktop','trial','stock'] as const).filter(v=>v!==snapshot.version).map(v=><option key={v} value={v}>{labels[v]}</option>)}
        </select></label>
        <p>{to==='trial'?(pad?'Remap 18 buttons in Tuning. Install the 500 Hz trial receiver first for the adjustable mouse timeout (2 hours by default) and entry flash.':'The mouse targets 500 Hz. Gamepad timing stays unchanged.'):to==='stock'?'Remove the custom firmware on this device.':'Use the original desktop controls with negotiated smooth scrolling.'}</p>
        {!candidate?<button type="button" disabled={busy || !saved} onClick={()=>run(review)}>Prepare update</button>:<>
          <p>Verified image · {sectors(kind,snapshot.bytes,candidate).length} sectors to write</p>
          <label className="fw-confirm"><input type="checkbox" checked={agree} disabled={busy} onChange={e=>setAgree(e.target.checked)}/>I saved my backup, kept the same device connected and accept the risk of a failed flash.</label>
          <button type="button" className="primary" disabled={!agree || busy || !saved} onClick={()=>run(install)}>Flash {pad?'controller':'receiver'}</button>
        </>}
      </>}
      {busy && <div role="status">{status} · {percent}%<progress max="100" value={percent}/></div>}
      {step==='done' && <div role="status"><h3>Full readback verified</h3><p>{labels[to]} installed. {pad?'Unplug USB and hold Home until off. Start with X + Home on 2.4G.':'Unplug and reconnect the receiver before using it.'}</p></div>}
      {error && <p role="alert">{error} {step==='failed'?'A write started. Keep USB connected. Do not power-cycle. Preserve the backup and seek recovery help.':'No sectors were written.'}</p>}
      {step!=='start' && step!=='failed' && !busy && <button type="button" onClick={reset}>{step==='done'?'Another device':'Start over'}</button>}
      <details><summary>Downloads & source</summary>
        <p>These binary patches use the firmware on your device. Studio checks full image hashes locally. Never flash a patch file directly.</p>
        {(['desktop','trial'] as const).map(v=><a key={v} href={firmwarePath+manifest[kind][v].file} download>{labels[v]} · patch</a>)}
        <a href={firmwarePath+'source.zip'} download>Build source & licenses</a><a href={firmwarePath+'manifest.json'}>SHA-256 manifest</a>
      </details>
    </dialog>
  </>
}
