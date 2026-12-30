// Driving adapter: a tela só chama os casos de uso da ConfigSession e guarda edição no reducer.
import { useEffect, useEffectEvent, useReducer, useState } from 'react'
import { NoAnswerError } from '../../application/link'
import type { ConfigSession, Plan, Snapshot } from '../../application/config-session'
import type { ConfigDoc } from '../../domain/types'
import { profileLabel } from '../../domain/values'
import type { ExtraChange } from '../../application/default-buttons'
import { Firmware } from './Firmware'
import { Guide } from './Guide'
import type { ProfileIndex } from '../../domain/values'
import { Editor, activeProfile, firmware } from './Editor'
import { ICONS } from './icons'
import { LivePad } from './Pad'
import type { Callout, PanelKey } from './pad-geometry'
import { Review } from './Review'
import { initial, reducer } from './state'
import type { Wiring } from './wiring'
import './styles.css'
import { Battery, supports } from './Battery'
import { Mods } from './Mods'

const UDEV = 'KERNEL=="hidraw*", ATTRS{idVendor}=="2dc8", TAG+="uaccess"'
const PROFILES: (ProfileIndex | 3)[] = [3, 0, 1, 2]

function message(e: unknown): string {
  if (e instanceof NoAnswerError) {
    return 'No response. Move a stick or press a button and try again. Reconnect if needed.'
  }
  return (e as Error).message
}

// mesmo --bg do styles.css, pra barra do navegador no celular acompanhar a página
const THEME_COLOR = { light: '#f5f4f8', dark: '#141416' }

// sem escolha a página segue o prefers-color-scheme; o botão fixa o oposto do q tá na tela
function flipTheme() {
  const root = document.documentElement
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  const next = dark ? 'light' : 'dark'
  root.dataset.theme = next
  // tema fixo: as duas metas (uma por media) passam a ter a mesma cor
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', THEME_COLOR[next]))
}

function Landing({ wiring, busy, onConnect }: { wiring: Wiring; busy: boolean; onConnect: (demo: boolean) => void }) {
  const { supported } = wiring
  return (
    <section className="hero">
      <div className="hero-art" translate="no"><LivePad source={wiring} /></div>
      <div className="hero-copy">
        <p className="eyebrow"><span translate="no">WebHID</span> · USB &amp; 2.4 GHz</p>
        <h1><span translate="no">8BitDo Ultimate 2</span> Studio</h1>
        <p className="lead">
          Remap buttons, tune sticks and triggers, and adjust the RGB rings. Close Ultimate Software, then connect by USB or power on with Home + X for 2.4 GHz. Choose the 8BitDo device in the browser prompt.
        </p>
        {!supported && (
          <p role="alert" id="no-webhid" className="warn">
            {ICONS.alert}
            <span>Use desktop Chrome or Edge for WebHID. You can still explore the demo.</span>
          </p>
        )}
        <div className="cta">
          <button type="button" className="primary big" disabled={busy || !supported} aria-describedby={supported ? undefined : 'no-webhid'}
            onClick={() => onConnect(false)}>
            {ICONS.link}Connect controller
          </button>
          <button type="button" className="big" disabled={busy} onClick={() => onConnect(true)}>{ICONS.flask}Try demo</button>
          <Firmware disabled={busy} />
        </div>
        <details className="udev">
          <summary>Linux USB permissions</summary>
          <p>Chrome needs permission to access the controller. The upstream project uses this rule.</p>
          <pre translate="no"><code>{UDEV}</code></pre>
          <p>Save it in <code translate="no">/etc/udev/rules.d/70-8bitdo-u2.rules</code>, run <code translate="no">sudo udevadm control --reload</code> and reconnect the controller.</p>
        </details>
      </div>
    </section>
  )
}

export function App({ wiring, autoApply=true }: { wiring: Wiring; autoApply?:boolean }) {
  const [s, dispatch] = useReducer(reducer, initial)
  const [session, setSession] = useState<ConfigSession | null>(null)
  const [extras,setExtras]=useState<number[] | null>(null)
  const [auto,setAuto]=useState(autoApply)
  const [battery,setBattery]=useState<number|null>(null)
  const [reading, setReading] = useState(0)
  const [panel, setPanel] = useState<PanelKey>('buttons')
  const [jump, setJump] = useState<{ field: string } | null>(null)
  const busy = s.phase === 'busy'
  const snap = s.snap
  useEffect(() => {
    if (!session || s.demo || s.phase !== 'ready') return
    let ended = false
    const timer = setInterval(async () => {
      if (document.hidden) return
      const header = await session.profileHeader().catch(() => null)
      if (header && !ended) {
        if (header[18]!==3 && !s.snap?.record.toDoc().power) setExtras(null)
        dispatch({type:'hardware',header})
      }
    }, 850)
    return () => { ended = true; clearInterval(timer) }
  }, [session,s.demo,s.phase,s.snap])

  // foco depois do painel montar; perfil vazio não tem o campo
  useEffect(() => {
    if (jump) document.getElementById(jump.field)?.focus()
  }, [jump])

  async function run(text: string, job: () => Promise<void>) {
    dispatch({ type: 'busy', text })
    try {
      await job()
    } catch (e) {
      dispatch({ type: 'failed', text: message(e) })
    }
  }

  const connect = (demo: boolean) => run('Reading controller settings…', async () => {
    const opened = demo ? wiring.openDemo() : await wiring.openReal()
    if (!opened) return dispatch({ type: 'failed', text: 'Choose the 8BitDo device in XInput mode. Hold X while plugging in USB, or start with Home + X on 2.4 GHz.' })
    const read = await opened.session.connect()
    if (!opened.demo && !supports(read)) {
      await opened.session.disconnect()
      throw new Error('This version supports Ultimate 2 Wireless v1.10 in XInput mode with USB or receiver v1.06.')
    }
    setExtras(opened.demo?[0,0,0,0]:null)
    setBattery(null)
    setPanel('buttons')
    setSession(opened.session)
    dispatch({ type: 'loaded', snap: read, demo: opened.demo, text: 'Settings loaded.' })
  })

  const reread = () => run('Reading settings again…', async () => {
    const read = await (session as ConfigSession).readConfig()
    if (!s.demo && !supports(read)) throw new Error('Controller mode changed. Disconnect and reconnect in XInput.')
    if(!s.demo)setExtras(null)
    setReading(n=>n+1)
    dispatch({ type: 'loaded', snap: read, demo: s.demo, text: 'Settings reloaded. Local edits discarded.' })
  })

  // o plano é puro (só compara registro), dá pra montar a cada render e contar o q tá staged
  function draft(): { plan: Plan; count: number } | { problem: string } | null {
    if (!snap || !session) return null
    try {
      const plan = session.planChanges(snap.record, s.doc as ConfigDoc, snap.theme, s.theme)
      return { plan, count: plan.changed.length + (plan.theme === null ? 0 : 1) }
    } catch (e) {
      return { problem: message(e) }
    }
  }
  const pending = draft()
  const changed = new Set(pending && 'plan' in pending ? pending.plan.changed : [])

  const confirm = (plan:Plan=s.plan as Plan) => run('Writing and verifying settings…', async () => {
    const sess = session as ConfigSession
    if (!s.demo) {
      const current = await sess.readConfig()
      if (!snap || !supports(current) || current.info.receiver?.edition !== snap.info.receiver?.edition || !current.record.equals(snap.record) || current.theme !== snap.theme || current.info.devicePid !== snap.info.devicePid)
        throw new Error('Controller settings changed. Reload before saving.')
    }
    const out = await sess.applyChanges(sess.confirm(plan))
    if (plan.theme !== null && plan.theme !== out.theme) throw new Error('Could not verify the new LED theme. Reload the controller settings.')
    dispatch({ type: 'written', ...out })
  })

  const accessExtras = (change?:ExtraChange)=>run(change?'Applying Default shortcut…':'Reading Default shortcuts…',async()=>{
    setExtras(null)
    let values:number[]
    if(s.demo){
      values=extras?.slice() ?? [0,0,0,0]
      if(change)values[change.id]=change.mask
    }else {
      const real=session as ConfigSession
      values= s.doc?.power ? await real.extras(change,true) : await real.extras(change)
    }
    setExtras(values)
    dispatch({type:'extras',text:change?'Default mapping verified in memory. Power off normally to save.':'Default mappings loaded.'})
  })

  const disconnect = () => run('Disconnecting…', async () => {
    await (session as ConfigSession).disconnect()
    setSession(null)
    dispatch({ type: 'disconnected' })
  })

  function backup() {
    const url = URL.createObjectURL(new Blob([(snap as Snapshot).record.toBytes().buffer as ArrayBuffer]))
    const a = document.createElement('a')
    a.href = url
    // mesmo formato do `u2ctl backup`, dá pra restaurar com `u2ctl restore`
    a.download = 'ultimate2-backup.bin'
    a.click()
    URL.revokeObjectURL(url)
  }

  function onJump(c: Callout) {
    setPanel(c.panel)
    setJump({ field: c.field })
  }

  const doc = s.doc as ConfigDoc
  const show = pending && ('problem' in pending || pending.count > 0)
  const unsaved = !!show
  // o diálogo de revisão não tem focus trap próprio: o resto da página sai do Tab e do leitor de tela
  const review = s.phase === 'review'
  // A paused drag is still an edit. Release may occur outside the slider.
  const [sliders, setSliders] = useState<number[]>([])
  const dragging = sliders.length > 0
  useEffect(() => {
    if (!dragging) return
    const release = (e: PointerEvent) => setSliders(ids => ids.filter(id => id !== e.pointerId))
    const clear = () => setSliders([])
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      window.removeEventListener('blur', clear)
    }
  }, [dragging])
  const readyToSave=auto && !dragging && s.phase==='ready' && s.status?.tone!=='error' && !!pending && 'plan' in pending && pending.count>0
  const saveLatest=useEffectEvent(()=>{
    if(readyToSave && pending && 'plan' in pending) void confirm(pending.plan)
  })
  useEffect(()=>{
    if(!readyToSave)return
    const timer=setTimeout(()=>saveLatest(),400)
    return ()=>clearTimeout(timer)
  },[readyToSave,s.doc,s.theme])
  const brightness=doc?.lights?.brightness ?? 0
  const threshold=doc?.lights?.warning ?? 0
  const pct=s.demo ? 18 : battery
  const pulsing=!!(brightness && pct!=null && pct>0 && pct<=threshold)

  // staged só existe na tela, recarregar ou fechar a aba perde tudo
  useEffect(() => {
    if (!unsaved) return
    const stop = (e: Event) => e.preventDefault()
    addEventListener('beforeunload', stop)
    return () => removeEventListener('beforeunload', stop)
  }, [unsaved])

  return (
    <div className="app" data-pulse={pulsing?(brightness<8?'up':'down'):undefined}
      style={{'--home':brightness?0.23+0.77*Math.sqrt(brightness/100):0} as React.CSSProperties}>
      <a className="skip" href="#conteudo" inert={review}>Skip to content</a>
      <header className="topbar" inert={review || busy}>
        <div className="brand">
          <span className="logo" aria-hidden="true">{ICONS.buttons}</span>
          <span translate="no">8BitDo Ultimate 2</span>
          <span className="tag">Studio</span>
        </div>
        {snap && (
          <div className="profiles" role="group" aria-label="Profiles">
            {PROFILES.map((i) => (
              <button key={i} type="button" aria-pressed={panel!=='leds' && i === s.profile} onClick={() => {if(panel==='leds')setPanel('buttons'); dispatch({ type: 'profile', index: i })}}>
                {i === 3 ? 'Default' : profileLabel(i)}
                {i === doc.cur_slot && <span className="dot" aria-hidden="true" title="Active on controller" />}
              </button>
            ))}
            <button type="button" className="lighting-tab" aria-pressed={panel==='leds'} onClick={()=>setPanel('leds')}>Tuning</button>
          </div>
        )}
        <button type="button" className="guide-link" onClick={()=>{
          const guide=document.querySelector<HTMLDetailsElement>('#guide')
          if (guide) {guide.open=true;guide.querySelector('summary')?.focus();guide.scrollIntoView?.({block:'start'})}
        }}>Guide</button>
        <button type="button" className="icon-btn theme-toggle" aria-label="Toggle theme" title="Toggle light or dark mode" onClick={flipTheme}>
          {ICONS.theme}
        </button>
      </header>

      {s.demo && (
        <p className="demo" inert={review}>{ICONS.flask}<span><strong>Demo ·</strong> Changes stay in this simulation.</span></p>
      )}

      <main id="conteudo" inert={review || busy}>
        {!snap && s.status?.tone === 'error' && <div className="connection-error">{s.status.text}</div>}
        {!snap ? (
          <><Landing wiring={wiring} busy={busy} onConnect={connect} /></>
        ) : (
          <div className="workspace" onPointerDownCapture={e => {
            if (e.target instanceof HTMLInputElement && e.target.type === 'range' && e.button === 0) {
              const id = e.pointerId
              setSliders(ids => [...ids, id])
            }
          }}>
            <section className="device" aria-labelledby="device-title">
              <h1 id="device-title" translate="no">Ultimate 2</h1>
              {!s.demo && session && <Battery onReading={setBattery} threshold={doc.lights?.warning ?? 20} key={reading} session={session} snap={snap} idle={s.phase==='ready'} />}
              <p className="sub">{`Active profile · ${activeProfile(snap.record.toDoc())}`}</p>
              <LivePad source={session as ConfigSession} demo={s.demo} onJump={onJump} />
              <p className="hint">{s.demo ? 'Select a control on the diagram to see it light up.' : 'Press a controller button to see it light up.'}</p>
              <p className="link-pill">
                {s.demo ? ICONS.flask : ICONS.link}
                <span>{s.demo ? 'Simulated controller' : 'Connected via WebHID'}</span>
              </p>
            </section>
            <div className="editing">
            <div className="edit-options">
              <label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)} /> Auto-apply</label>
              <small>{auto?'After 0.4 seconds':'Review before saving'}</small>
            </div>
            {panel==='leds' ? <div className="edithead"><h2>Tuning</h2><p>Home and the ring effect are shared. Ring brightness and colors are saved per profile and effect.</p></div> : s.profile===3 ? (
              <div className="edithead"><h2>Default</h2>
                <p>{doc.defaults?'Buttons and stick deadzones are saved separately from Profiles 1–3.':'Home and profile lights are shared across profiles.'}</p>
              </div>
            ) : <div className="edithead"><h2>Editing {profileLabel(s.profile)}</h2><p>Choose a control to change.{doc.cur_slot===3?' Default is active. Edits apply to the selected custom profile.':''}</p></div>}
            <Editor key={reading} state={s} dispatch={dispatch} panel={panel} onPanel={setPanel} changed={changed} auto={auto} extras={extras} accessExtras={accessExtras} />
            </div>
          </div>
        )}
        <Guide />
        <Mods />
      </main>

      <footer className="statusbar" inert={review}>
        {show && (!auto || 'problem' in pending || s.status?.tone==='error') && (
          <section className="actionbar" aria-label="Pending changes" data-problem={'problem' in pending || undefined}>
            <p aria-live="polite">
              {'problem' in pending ? pending.problem : `${pending.count} ${pending.count === 1 ? 'change' : 'changes'}`}
              <small>{'problem' in pending ? 'Correct the value before saving.' : 'Review your edits before saving.'}</small>
            </p>
            <div className="actionbar-buttons">
              <button type="button" disabled={busy} onClick={() => dispatch({ type: 'discard' })}>Discard</button>
              <button type="button" className="primary" disabled={busy || 'problem' in pending}
                onClick={() => dispatch({ type: 'review', plan: (pending as { plan: Plan }).plan })}>
                Review changes
              </button>
            </div>
          </section>
        )}
        <div className="statusrow">
          <p role="status" aria-live="polite" className={`status ${s.status?.tone ?? ''} ${busy ? 'busy' : ''}`}>{!snap && s.status?.tone === 'error' ? 'Connection failed' : readyToSave?'Applying changes soon…':s.status?.text}</p>
          {snap && (
            <div className="session">
              <button type="button" disabled={busy} onClick={backup} title="Download the original 1,592-byte profile record">{ICONS.download}Backup</button>
              <button type="button" disabled={busy} onClick={() => { if (!unsaved || window.confirm('Discard your unsaved changes and reload?')) void reread() }} title="Reload from the controller and discard edits">{ICONS.reload}Reload</button>
              <button type="button" disabled={busy} onClick={() => { if (!unsaved || window.confirm('Disconnect and discard your unsaved changes?')) void disconnect() }}>{ICONS.power}Disconnect</button>
            </div>
          )}
          {snap && <span className="fw">{`firmware ${firmware(snap)}`}</span>}
        </div>
      </footer>

      {s.phase === 'review' && (
        <Review plan={s.plan as Plan} doc={doc} theme={(snap as Snapshot).theme} onConfirm={()=>confirm()} onCancel={() => dispatch({ type: 'cancel' })} />
      )}
    </div>
  )
}
