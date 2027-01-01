// Edição staged do perfil escolhido, um painel por categoria: nada aqui fala com o controle, só despacha pro reducer.
import { ringLevel, scaleRings } from '../../domain/ring-brightness'
import { useRef, useState } from 'react'
import type { CSSProperties, Dispatch, ReactNode } from 'react'
import type { Snapshot } from '../../application/config-session'
import { PIDS, THEMES } from '../../domain/packet'
import { desktopDefaults,desktopActions,desktopNames,DEFAULT_KEYS, KEYCODES, RING_IDLE, defaultSlot } from '../../domain/record'
import type { BUTTONS } from '../../domain/record'
import type { ConfigDoc, Slot } from '../../domain/types'
import { gamepadModeName, profileIndex, profileLabel } from '../../domain/values'
import { DefaultExtras, type ExtrasProps } from './DefaultExtras'
import { assignment } from '../../application/default-buttons'
import { ICONS } from './icons'
import type { PanelKey } from './pad-geometry'
import type { Action, State } from './state'

export const PANELS: [PanelKey, string][] = [['buttons', 'Buttons'], ['sticks', 'Sticks'], ['triggers', 'Triggers'], ['leds', 'Tuning'], ['profile', 'Profile']]
export const THEME_LABEL: Readonly<Record<number, string>> = { 2: 'Dynamic', 3: 'Wheel', 4: 'Custom', 5: 'Off' }
export const themeLabel = (t: number | null) => THEME_LABEL[t ?? -1] ?? 'unknown'
export const firmware = ({ info }: Snapshot) => `${(info.firmware / 100).toFixed(2)}${info.beta ? ` beta ${info.beta}` : ''}`

const KEY_NAMES = [...new Set(Object.values(KEYCODES))]
type Button = (typeof BUTTONS)[number]
// P1/P2 são as borboletas de trás, P3/P4 os botões pequenos do lado do LB/RB (docs/PROTOCOL.md)
const GROUPS: [string, Button[]][] = [
  ['Face buttons', ['A', 'B', 'X', 'Y']], ['Shoulders and triggers', ['LB', 'RB', 'LT', 'RT', 'P3', 'P4']], ['D-pad', ['Up', 'Down', 'Left', 'Right']],
  ['Centre', ['Select', 'Start', 'Star', 'Home']], ['Stick clicks', ['L3', 'R3']], ['Back paddles', ['P1', 'P2']],
]
const ALIAS: Partial<Record<Button, [string, string]>> = { P1: ['PR', 'P1'], P2: ['PL', 'P2'], P3: ['L4', 'P3'], P4: ['R4', 'P4'] }
const PRESETS = ['#7c3aed', '#ff2d75', '#ff8a00', '#ffd60a', '#30d158', '#00c7be', '#0a84ff', '#ffffff']

interface Props extends ExtrasProps {
  state: State
  dispatch: Dispatch<Action>
  panel: PanelKey
  onPanel: (p: PanelKey) => void
  changed: ReadonlySet<string>
}

export function Editor({ state, dispatch, panel, onPanel, changed, extras, accessExtras, auto }: Props) {
  const doc = state.doc as ConfigDoc
  const wide = doc.lights && state.snap?.record.toBytes()[505] !== 0xd2
  const factory = state.profile === 3
  const n = state.profile === 3 ? 0 : state.profile
  const reference = defaultSlot(doc,n,"").slots[n]
  const live = factory && (doc.power || doc.cur_slot===3) ? extras : null
  if (live) live.forEach((raw,i)=>{ reference.mapping['P'+(i+1)] = assignment(raw,i) })
  const slot = factory ? {...reference,mapping:{...reference.mapping,...doc.defaults?.mapping}} : doc.slots[n]
  const edit = (fn: (s: Slot) => void) => { if (!factory) dispatch({ type: 'edit', fn: (d) => fn(d.slots[n]) }) }
  const ctx: Ctx = { slot, edit, dirty: (path) => !factory && changed.has(`slots/${n}/${path}`) }
  const title = (PANELS.find(([k]) => k === panel) as [PanelKey, string])[1]
  const empty = (
    <div className="empty">
      <p>This profile is empty.</p>
      <button type="button" className="primary" onClick={() => dispatch({ type: 'edit', fn: (d) => void (d.slots[n] = defaultSlot(d, n, profileLabel(n)).slots[n]) })}>
        Create from defaults
      </button>
    </div>
  )
  const body: Record<PanelKey, () => ReactNode> = {
    buttons: () => <Buttons {...ctx} hideExtras={!!live} defaultKeys={factory ? doc.defaults?.mapping : undefined}
      assign={(key,value)=>dispatch({type:'edit',fn:d=>{if(d.defaults)d.defaults.mapping[key]=value}})}
      modified={key=>changed.has('defaults/mapping/'+key)} defaults={live ? defaultSlot(doc,n,'').slots[n].mapping : reference.mapping} readOnly={factory} />,
    sticks: () => <Ranges {...ctx} sec="sticks" />,
    triggers: () => <Ranges {...ctx} sec="triggers" />,
    leds: () => null,
    profile: () => <Profile key={state.profile} {...ctx} state={state} auto={auto} />,
  }

  return (
    <>
      {panel!=='leds' && <div className="tiles profile-tools" role="group" aria-label="Categories">
        {PANELS.filter(([k])=>k!=='leds').map(([key, name]) => (
          <button key={key} type="button" className="tile" aria-pressed={key === panel} onClick={() => onPanel(key)}>
            {ICONS[key]}<span>{name}</span>
          </button>
        ))}
      </div>}
      <section className="panel" aria-labelledby="panel-title">
        <h2 id="panel-title">{panel==='leds'?'Shared lighting':title}</h2>
        {panel==='buttons' && factory && <DefaultExtras extras={live} accessExtras={accessExtras}
          active={!!doc.power || doc.cur_slot===3} auto={auto} wired={!!wide}/>}
        {!factory && (panel==='sticks' || panel==='triggers') &&
          <p className="custom-note">{profileLabel(n)} only · {panel==='sticks'?'Deadzones, ranges, axis inversion and swaps':'Trigger ranges, swaps and rumble'} are saved separately for each custom profile.</p>}
        {panel==='buttons' && !factory && slot.flag==='enabled' && <p className="custom-note">◆ Custom mapping · Hover for the default</p>}
        {panel==='leds' && doc.lights && (
          <fieldset className="card runtime">
            <legend>Controller lights · all profiles</legend>
            {(['brightness','timeout','warning'] as const).map(key=>{
              const value = doc.lights?.[key] ?? 0
              const label = {brightness:'Home brightness',timeout:'Profile light timeout',warning:'Battery warning'}[key]
              const set = (next:number) => dispatch({type:'edit',fn:d=>{ if(d.lights) d.lights[key]=next }})
              if (key==='timeout') return <label key={key}>{label}
                <select value={value} onChange={e=>set(+e.target.value)}>
                  {Array.from({length:9},(_,v)=>
                    <option key={v} value={v}>{v===0?'Always on':v===8?'Off':v+' s'}</option>)}
                </select>
              </label>
              const min = key==='brightness' && !wide ? 1 : 0
              const max = key==='brightness' ? (wide?100:15) : (wide?99:50)
              const text = value===0 ? '0% · Off' : value+'%'
              return <div key={key} className="light-slider">
                <label htmlFor={'light-'+key}>{key==='brightness' && <span className="home-sample home-glow" aria-hidden="true"/>}{label}<strong aria-hidden="true">{text}</strong></label>
                <input id={'light-'+key} type="range" min={min} max={max} step={1}
                  value={value} aria-valuetext={text} onChange={e=>set(+e.target.value)}
                  style={{'--p':((value-min)/(max-min)*100)+'%'} as CSSProperties} />
                {key==='brightness' && !value && <p role="alert" className="light-warning">At 0% the Home ring stays dark, including the low-battery warning. Reconnect by USB to turn it back on.</p>}
              </div>
            })}
            {doc.power?.dockBrightness!==undefined && <div className="light-slider">
              <label htmlFor="light-dock">Dock brightness<strong aria-hidden="true">{doc.power.dockBrightness ? doc.power.dockBrightness+'%' : 'Off'}</strong></label>
              <input id="light-dock" type="range" min={0} max={100} step={1} value={doc.power.dockBrightness}
                aria-valuetext={doc.power.dockBrightness ? doc.power.dockBrightness+'%' : 'Off'}
                onChange={e=>{
                  const level=+e.target.value
                  dispatch({type:'edit',fn:d=>{if(d.power)d.power.dockBrightness=level}})
                }} style={{'--p':doc.power.dockBrightness+'%'} as CSSProperties} />
              <p className="hint">Applies on the next docking. At 0% the dock light stays off. At 100% it uses the original fade.</p>
            </div>}
            {doc.lights.warning>0 && doc.lights.brightness>0 && <p className="hint">On battery power, the Home ring pulses at {doc.lights.warning}% or below.</p>}
            <p className="hint">The preview follows the reported battery level, even on USB. Reconnect Bluetooth to load saved changes.</p>
          </fieldset>
        )}
        {panel==='leds' && doc.power && <>
          <fieldset className="card runtime">
            <legend>Battery saver · All profiles</legend>
            <p className="hint">{doc.lights?.warning
              ? `On battery at ${doc.lights.warning}% or below. Normal output returns above that level or on external power.`
              : 'Set Battery warning above zero to enable automatic saving.'}</p>
            {(['muteRumble','darkRings'] as const).map(k=><Switch key={k}
              label={k==='muteRumble'?'Mute rumble':'Turn off stick rings'}
              checked={!!doc.power?.[k]} onChange={v=>dispatch({type:'edit',fn:d=>{if(d.power)d.power[k]=v}})}/>)}
            <p className="hint">The Home warning stays independent. Saved colors and motor strengths are preserved.</p>
          </fieldset>
          <fieldset className="card runtime">
            <legend>Sleep · All profiles</legend>
            {doc.power.ringIdle!==undefined && <>
              <label>Turn off idle rings
                <select value={doc.power.ringIdle} onChange={e=>{
                  const delay=Number(e.target.value)
                  dispatch({type:'edit',fn:d=>{if(d.power)d.power.ringIdle=delay}})
                }}>
                  {RING_IDLE.map(s=><option key={s} value={s}>{s===0?'Original behavior':s<60?s+' seconds':s===60?'1 minute':'2 minutes'}</option>)}
                </select>
              </label>
              <p className="hint">On battery, Bluetooth and 2.4 GHz use this delay. Input restores your ring effect unless battery saver has turned it off. The controller stays connected.</p>
            </>}
            <Switch label="Sticks keep the controller awake" checked={doc.power.stickAwake}
              onChange={v=>dispatch({type:'edit',fn:d=>{if(d.power)d.power.stickAwake=v}})}/>
            <p className="hint">Holding either stick past 12.5% on any axis counts as activity while connected. Resting the controller on a stick can keep it awake.</p>
          </fieldset>
        </>}
        {panel==='leds' && doc.desktop && <fieldset>
          <legend>Mouse &amp; keyboard</legend>
          <p className="hint">Shared across profiles in 2.4 GHz XInput mouse mode. Hold + and minus together for one second to switch. Tap them separately for next and previous track.</p>
          <label>Power off after
            <select value={doc.desktopTimeout} onChange={e=>{
              const minutes=Number(e.target.value)
              dispatch({type:'edit',fn:d=>{d.desktopTimeout=minutes}})
            }}>
              {Array.from({length:46},(_,i)=>15+5*i).map(m=><option key={m} value={m}>
                {m%60===0?m/60+' h':m+' min'}
              </option>)}
            </select>
          </label>
          <p className="hint">Mouse mode only. Requires Desktop Plus on the receiver. Gamepad sleep and idle ring lighting stay separate.</p>
          <div className="desktop-bindings">
          {desktopNames.map((name,i)=><label key={name} data-changed={doc.desktop?.[i]!==desktopDefaults[i]}>
            {name}<select aria-label={'Mouse mode '+name} value={doc.desktop?.[i]} onChange={e=>{
              const value=Number(e.target.value)
              dispatch({type:'edit',fn:d=>{if(d.desktop)d.desktop[i]=value}})
            }}>
              {desktopActions.map((action,id)=><option value={id} key={id}>{action}</option>)}
            </select></label>)}
          </div>
          <button type="button" onClick={()=>dispatch({type:'edit',fn:d=>{d.desktop=[...desktopDefaults]}})}>Reset desktop buttons</button>
        </fieldset>}
        {panel==='leds' && <RingEffect theme={state.theme} onTheme={(t) => dispatch({type:'theme',theme:t})} />}
        {panel==='leds' && <RingColors doc={doc} start={n} dispatch={dispatch} changed={changed} theme={state.theme}/>}
        {factory && panel==='buttons' && doc.defaults && <p className="custom-note">Default · USB and receiver XInput. Home and Star stay fixed. Bluetooth uses the factory layout for these 16 buttons.</p>}
        {slot.flag !== 'enabled' && panel!=='leds' && empty}
        {factory && panel==='sticks' && (doc.defaults ? <fieldset className="card runtime">
          <legend>Default · Inner deadzones</legend>
          {(['left','right'] as const).map(k=><Slider key={k} label={k==='left'?'Left deadzone':'Right deadzone'} id={'default-'+k}
            max={127} value={doc.defaults?.[k] ?? 0} changed={changed.has('defaults/'+k)}
            onChange={v=>dispatch({type:'edit',fn:d=>{if(d.defaults)d.defaults[k]=v}})}/>)}
          <p className="hint">0 gives full sensitivity. Increase until drift stops. The outer limit stays at 128.</p>
        </fieldset> : <p className="hint">Adjustable Default deadzones require newer custom firmware. Profiles 1–3 have separate stick settings.</p>)}
        {factory && panel!=='buttons' && panel!=='profile'
          ? (panel==='leds' || panel==='sticks' ? null : <p className="hint">The controller only reports these settings for Profiles 1–3.</p>)
          : (slot.flag === 'enabled' || panel === 'profile') && body[panel]()}
      </section>
    </>
  )
}

interface Ctx {
  slot: Slot
  edit: (fn: (s: Slot) => void) => void
  dirty: (path: string) => boolean
}

const mark = (on: boolean) => (on ? { 'data-changed': '' } : {})

function Buttons({ slot, edit, dirty, defaults, readOnly,defaultKeys,assign,modified,hideExtras }: Ctx & {hideExtras:boolean; defaultKeys:Record<string,string>|undefined; assign:(key:string,value:string)=>void; modified:(key:string)=>boolean; defaults: Slot['mapping']; readOnly: boolean}) {
  return (
    <div className="groups">
      {GROUPS.filter(([,buttons])=>!hideExtras || buttons.some(b=>!ALIAS[b])).map(([group, buttons]) => (
        <fieldset key={group} className="card">
          <legend>{group}</legend>
          {buttons.filter(b=>!hideExtras || !ALIAS[b]).map((b) => {
            const value = slot.mapping[b] as string
            const alias = ALIAS[b]
            const ordinary = !!defaultKeys?.[b]
            return (
              <div key={b} className="remap" data-custom={value!=='Unassigned' && value!==defaults[b] || undefined} title={value!=='Unassigned' && value!==defaults[b] ? 'Default · '+defaults[b] : undefined} translate="no" {...mark(ordinary?modified(b):dirty(`mapping/${b}`))}>
                <label htmlFor={`map-${b}`} className="key">{alias ? <>{alias[0]} <small>({alias[1]})</small></> : b}</label>
                <span className="to" aria-hidden="true">{ICONS.arrow}</span>
                <select disabled={readOnly && !ordinary} id={`map-${b}`} value={value} onChange={(e) => ordinary ? assign(b,e.target.value) : edit((s) => void (s.mapping[b] = e.target.value))}>
                  {(ordinary ? DEFAULT_KEYS : KEY_NAMES.includes(value) ? KEY_NAMES : [value, ...KEY_NAMES]).map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
            )
          })}
        </fieldset>
      ))}
    </div>
  )
}

interface SliderProps {
  id: string
  label: string
  max: number
  value: number
  changed: boolean
  onChange: (v: number) => void
}

function Slider({ id, label, max, value, changed, onChange }: SliderProps) {
  const set = (e: { target: { value: string } }) => onChange(Number(e.target.value))
  return (
    <div className="slider" {...mark(changed)}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={0} max={max} value={value} onChange={set} style={{ '--p': `${(Math.min(value, max) / max) * 100}%` } as CSSProperties} />
      <input type="number" aria-label={`${label} (value)`} min={0} max={max} value={value} onChange={set} />
    </div>
  )
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

// features fica num campo só (máscara); formato unknown não vira toggle pra não estragar o q tá lá
function Features({ slot, edit, list }: Ctx & { list: [string, string][] }) {
  const features = slot.special.features
  if (!Array.isArray(features)) return null
  return (
    <div className="switches">
      {list.map(([f, label]) => (
        <Switch key={f} label={label} checked={features.includes(f)}
          onChange={(on) => edit((s) => void (s.special.features = on ? [...features, f] : features.filter((x) => x !== f)))} />
      ))}
    </div>
  )
}

function UnknownFeatures({ slot }: Ctx) {
  const features = slot.special.features
  return Array.isArray(features) ? null : <p className="hint">Unknown options ({features}) will be preserved.</p>
}

type Side = 'left' | 'right'
type Sec = 'sticks' | 'triggers'
const SIDES: [Side, string, string][] = [['left', 'L', 'Left'], ['right', 'R', 'Right']]
const RANGES: Record<Sec, { max: number; unit: string; start: string; end: string; both: [string, string][] }> = {
  sticks: { max: 128, unit: 'S', start: 'dead zone', end: 'range', both: [['swap_sticks', 'Swap sticks'], ['swap_LS_dpad', 'Swap left stick and D-pad']] },
  triggers: { max: 255, unit: 'T', start: 'start', end: 'end', both: [['swap_triggers', 'Swap triggers'], ['trigger_rumble', 'Trigger rumble']] },
}

// analógicos e gatilhos têm a mesma forma: start/fim por lado, mais as features dos dois
function Ranges({ sec, ...ctx }: Ctx & { sec: Sec }) {
  const { slot, edit, dirty } = ctx
  const { max, unit, both } = RANGES[sec]
  const pct = (v: number) => (Math.min(v, max) / max) * 100
  return (
    <div className="cards">
      {SIDES.map(([side, k, name]) => {
        const short = `${k}${unit}`
        const value = (end: 'start' | 'end') => slot[sec][`${side}_${end}`]
        return (
          <div key={side} className="card">
            <h3>{sec === 'sticks' ? `${name} stick` : short}</h3>
            {sec === 'sticks' ? (
              <svg className="preview-stick" viewBox="-50 -50 100 100" aria-hidden="true">
                <circle className="outer" r={46} />
                <circle className="reach" r={(pct(value('end')) * 46) / 100} />
                <circle className="dead" r={(pct(value('start')) * 46) / 100} />
              </svg>
            ) : (
              <div className="preview-trigger" aria-hidden="true">
                <span style={{ left: `${pct(value('start'))}%`, right: `${100 - pct(value('end'))}%` }} />
              </div>
            )}
            {(['start', 'end'] as const).map((end) => (
              <Slider key={end} id={`${sec}-${side}_${end}`} label={`${short} ${RANGES[sec][end]}`} max={max} value={value(end)}
                changed={dirty(`${sec}/${side}_${end}`)} onChange={(v) => edit((s) => void (s[sec][`${side}_${end}`] = v))} />
            ))}
            {sec === 'sticks' && <Features {...ctx} list={[[`invert_${short}_X`, `Invert ${short} X`], [`invert_${short}_Y`, `Invert ${short} Y`]]} />}
          </div>
        )
      })}
      <div className="card wide">
        <h3>Both sides</h3>
        <Features {...ctx} list={both} />
        <UnknownFeatures {...ctx} />
      </div>
    </div>
  )
}

type ColorKey = 'color' | 'bg_color'

function RingEffect({theme,onTheme}: {theme:number|null; onTheme:(t:number)=>void}) {
  return (
      <fieldset className="card runtime ring-mode">
        <legend>Ring effect · all profiles</legend>
        <div className="segmented">
          {Object.keys(THEMES).map(Number).map((t) => (
            <label key={t}>
              <input type="radio" name="led-theme" checked={theme === t} onChange={() => onTheme(t)} />
              <span>{THEME_LABEL[t]}</span>
            </label>
          ))}
        </div>
        <p className="hint">The effect applies to all profiles. Colors and speed belong to Profiles 1–3. Default uses built-in colors.</p>
      </fieldset>
  )
}

function RingColors({doc,start,theme,changed,dispatch}:{doc:ConfigDoc;start:number;theme:number|null;changed:ReadonlySet<string>;dispatch:Dispatch<Action>}) {
  const [pick,setPick]=useState(start)
  // Rescale from the first palette to prevent rounding losses on repeated drags.
  const sources=useRef(new Map<string,{base:string[];last:string}>())
  const enabled=doc.slots.flatMap((s,i)=>s.flag==='enabled'?[i]:[])
  const i=enabled.includes(pick)?pick:enabled[0]
  if(i===undefined)return <p className="hint">Create a custom profile to edit RGB colors.</p>
  const n=profileIndex(i)
  const effect=theme===4?'led_single':theme===3?'led_hotwheel':'led_dynamic'
  const slot=doc.slots[n]
  const enabledColors=slot[effect].flag==='enabled'
  const colors=effect==='led_single'?slot.led_single.colors:[slot[effect].color,slot[effect].bg_color]
  const pct=ringLevel(colors)
  const update=(fn:(s:Slot)=>void)=>dispatch({type:'edit',fn:d=>fn(d.slots[n])})
  const adjust=(level:number)=>{
    const key=n+'-'+effect
    const cached=sources.current.get(key)
    const base=cached?.last===colors.join() ? cached.base : colors
    const next=scaleRings(base,level)
    sources.current.set(key,{base,last:next.join()})
    update(s=>{
      if(effect==='led_single')s.led_single.colors=next.slice()
      else {
        s[effect].color=next[0] as string
        s[effect].bg_color=next[1] as string
      }
    })
  }
  return <>
    <fieldset className="card runtime">
      <legend>RGB colors</legend>
      <label>Edit colors for<select value={n} onChange={e=>setPick(+e.target.value)}>
        {enabled.map(j=><option key={j} value={j}>{profileLabel(profileIndex(j))}</option>)}
      </select></label>
      {doc.cur_slot!==n && <p className="hint">Activate {profileLabel(n)} on the controller to see these colors.</p>}
      {theme===5 && <p className="hint">Rings are off. You can still edit the Dynamic palette.</p>}
      <Switch label="Use profile colors" checked={enabledColors}
        onChange={on=>update(s=>{s[effect].flag=on?'enabled':'disabled'})}/>
      {enabledColors ? <>
        <div className="light-slider">
          <label htmlFor="ring-level">Ring brightness<strong aria-hidden="true">{pct}%</strong></label>
          <input id="ring-level" type="range" min={1} max={100} value={pct||1} disabled={!pct} aria-valuetext={pct+'%'}
            onChange={e=>adjust(+e.target.value)} style={{'--p':pct+'%'} as CSSProperties}/>
        </div>
        <p className="hint">{pct?'Scales all RGB values for this effect. Turn off Use profile colors to try the built-in Menu + D-pad controls.':'Choose a non-black color to adjust brightness.'}</p>
      </> : <p className="hint">Using built-in colors. Your saved colors are kept. Wait for the profile light to time out, then use Menu + ↑ or ↓ for brightness or Wheel speed.</p>}
    </fieldset>
    {enabledColors && <Leds slot={doc.slots[n]} theme={theme} dirty={path=>changed.has(`slots/${n}/${path}`)}
      edit={update}/> }
  </>
}

function Leds({ slot, edit, dirty,theme }: Ctx & {theme:number|null}) {
  if(theme===4) {
    const colors=slot.led_single.colors
    const paint=(color:string,index?:number)=>edit(s=>{
      s.led_single.flag='enabled'
      if(index===undefined)s.led_single.colors.fill(color)
      else s.led_single.colors[index]=color
    })
    return <fieldset className="card runtime">
      <legend>Custom · 24 LEDs</legend>
      <label>Set all colors<input type="color" value={colors[0]} onChange={e=>paint(e.target.value)}/></label>
      <div className="pixels">{colors.map((c,j)=><label key={j} {...mark(dirty('led_single/colors/'+j))}>
        {j+1}<input aria-label={'LED '+(j+1)} type="color" value={c} onChange={e=>paint(e.target.value,j)}/>
      </label>)}</div>
    </fieldset>
  }
  const effect=theme===3?'led_hotwheel':'led_dynamic'
  const paint=(key:ColorKey,c:string)=>edit(s=>{s[effect].flag='enabled';s[effect][key]=c})
  const { color, bg_color: bg } = slot[effect]
  const fields: [ColorKey, string][] = [['color', 'Effect colour'], ['bg_color', 'Background colour']]
  return (
    <div className="cards">

      <div className="card">
        <h3>{theme===3?'Wheel':'Dynamic'}</h3>
        {theme===3 && <label>Wheel speed<select value={slot.led_hotwheel.speed} onChange={e=>edit(s=>{s.led_hotwheel.flag='enabled';s.led_hotwheel.speed=+e.target.value})}>
          {Array.from({length:15},(_,j)=><option key={j} value={j+1}>{j+1}</option>)}
        </select></label>}
        <div className="led-preview" aria-hidden="true" style={{ '--c': color, '--bg': bg } as CSSProperties}><span /><span /></div>
      </div>
      <div className="card">
        {fields.map(([key, label]) => (
          <div key={key} className="color" {...mark(dirty(`${effect}/${key}`))}>
            <label htmlFor={`led-${key}`}>{label}</label>
            <div className="color-row">
              <input id={`led-${key}`} type="color" value={slot[effect][key]} onChange={(e) => paint(key,e.target.value)} />
              <code translate="no">{slot[effect][key]}</code>
            </div>
            <div className="presets">
              {PRESETS.map((c) => (
                <button key={c} type="button" aria-label={`${label}: ${c}`} style={{ background: c }} onClick={() => paint(key,c)} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Profile({ slot, edit, state, auto }: Ctx & { state: State; auto: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const snap = state.snap as Snapshot
  const read = snap.record.toDoc()
  const pid = snap.info.devicePid
  const n = state.profile
  function remove() {
    if (n === 3 || state.phase !== 'ready') return
    dialog.current?.close()
    // Zero is the firmware's deleted flag. Drop staged edits for this slot
    // and leave the other slots, extension bytes and macro storage alone.
    const original = read.slots[n]
    edit(s => Object.assign(s, original, original.flag === 'enabled' ? {flag:'off', name:''} : {}))
  }
  return (
    <div className="cards">
      {n!==3 && slot.flag === 'enabled' && (
        <div className="card">
          <label htmlFor="profile-name">Profile name</label>
          <input id="profile-name" name="profile-name" className="text" autoComplete="off" spellCheck={false} value={slot.name} maxLength={16} onChange={(e) => edit((s) => void (s.name = e.target.value))} />
          <p className="hint">Up to 16 characters. Also shown in Ultimate Software.</p>
          <button type="button" className="remove-profile" disabled={state.phase !== 'ready'}
            onClick={() => dialog.current?.showModal()}>Delete profile</button>
          <dialog ref={dialog} className="profile-confirm" aria-labelledby="delete-title" aria-describedby="delete-impact">
              <h2 id="delete-title">Delete {profileLabel(n)}?</h2>
              <p id="delete-impact">This removes {slot.name ? <strong>{slot.name}</strong> : 'this profile'} from the profile cycle.
                {read.cur_slot === n && ' The controller will switch to Default.'} You can reuse this slot by creating a new profile from defaults.</p>
              <p className="hint">{auto ? 'Studio will save the deletion automatically.' : 'Review and save to apply the deletion. You can discard it before saving.'}</p>
              <div className="dialog-actions">
                <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
                <button type="button" className="remove-profile" onClick={remove}>Delete {profileLabel(n)}</button>
              </div>
          </dialog>
        </div>
      )}
      <section className="card" aria-labelledby="info-title">
        <h3 id="info-title">Controller</h3>
        <dl className="info">
          <dt>Firmware</dt>
          <dd>{firmware(snap)}</dd>
          <dt>Reported PID</dt>
          <dd translate="no">{`0x${pid.toString(16).padStart(4, '0')} (${PIDS[pid] ?? '?'})`}</dd>
          <dt>Mode</dt>
          <dd>{gamepadModeName(read.gamepad_mode)}</dd>
          <dt>Active profile</dt>
          <dd>{activeProfile(read)}</dd>
          <dt>Ring effect</dt>
          <dd>{themeLabel(snap.theme)}</dd>
        </dl>
        {!state.demo && <p className="hint">The browser keeps reading the gamepad during configuration so the controller can respond.</p>}
      </section>
    </div>
  )
}

export const activeProfile = (doc: ConfigDoc) => (doc.cur_slot < 3 ? profileLabel(profileIndex(doc.cur_slot)) : 'Default')
