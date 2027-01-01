// Confirmação explícita: lista cada campo q vai mudar (antes -> depois) antes de qualquer escrita.
import type { Plan } from '../../application/config-session'
import type { ConfigDoc } from '../../domain/types'
import { desktopNames,desktopActions } from '../../domain/record'
import { themeLabel } from './Editor'
import { ICONS } from './icons'

const raw = (doc: unknown, path: string) => String(path.split('/').reduce((n, k) => (n as Record<string, unknown>)[k], doc))
function at(doc:unknown,path:string) {
  if(path.startsWith('desktop/'))return desktopActions[(doc as ConfigDoc).desktop?.[desktopNames.indexOf(path.slice(8))] ?? 0] ?? 'Unknown'
  const v=raw(doc,path)
  if(path.startsWith('power/'))return v==='true'?'On':'Off'
  if(path==='lights/timeout')return v==='0'?'Always on':v==='8'?'Off':v+' s'
  return path.startsWith('lights/') ? v==='0'?'Off':v+'%' : v
}
const physical: Record<string,string> = {P1:'PR',P2:'PL',P3:'L4',P4:'R4'}
const label = (path: string) => path.replace('desktopTimeout','Mouse idle timeout (minutes)').replace('desktop/','Mouse mode / ').replace('power/dockBrightness','Dock brightness (%)').replace('power/ringIdle','Idle rings (seconds)').replace('power/muteRumble','Mute rumble on low battery').replace('power/darkRings','Turn off stick rings on low battery').replace('power/stickAwake','Sticks keep awake').replace('defaults/left','Default · Left deadzone').replace('defaults/right','Default · Right deadzone').replace('defaults/mapping/','Default · ').replace('lights/brightness','Home brightness').replace('lights/timeout','Profile light timeout').replace('lights/warning','Battery warning').replace(/^slots\/(\d)\//, (_, i: string) => `Profile ${Number(i) + 1} · `).replace(/mapping\/(P[1234])$/, (_,key:string) => physical[key] as string)

interface Props {
  plan: Plan
  doc: ConfigDoc
  theme: number | null
  onConfirm: () => void
  onCancel: () => void
}

function Change({ what, before, after }: { what: string; before: string; after: string }) {
  return (
    <li>
      <span className="what">{what}</span>{' '}
      <span className="diff"><span className="before">{before}</span> → <span className="after">{after}</span></span>
    </li>
  )
}

export function Review({ plan, doc, theme, onConfirm, onCancel }: Props) {
  const before = plan.base.toDoc()
  return (
    <div className="backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="review-title" aria-describedby="review-text" className="dialog"
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}>
        <div className="dialog-head">
          {ICONS.alert}
          <h2 id="review-title">Review changes</h2>
        </div>
        <p id="review-text">Saving writes these settings to the controller and reads them back for verification. Keep the controller connected.</p>
        {plan.changed.includes('lights/brightness') && doc.lights?.brightness===0 &&
          <p role="alert" className="light-warning">Saving 0% turns off the Home ring and hides the low-battery warning.</p>}
        <ul className="changes">
          {plan.changed.map((p) => {
            if (p === 'cur_slot') return <Change key={p} what="Active profile" before={'Profile '+(before.cur_slot+1)} after="Default" />
            const slot = /^slots\/([012])\/(flag|name)$/.exec(p)
            if (slot && doc.slots[Number(slot[1])]?.flag === 'off') {
              const i = Number(slot[1])
              return slot[2] === 'name' ? null : <Change key={p} what={'Profile '+(i+1)} before={before.slots[i]?.name || 'Enabled'} after="Deleted" />
            }
            return <Change key={p} what={label(p)} before={at(before, p)} after={at(doc, p)} />
          })}
          {plan.theme !== null && <Change what="Ring effect" before={themeLabel(theme)} after={themeLabel(plan.theme)} />}
        </ul>
        <div className="dialog-actions">
          <button type="button" autoFocus onClick={onCancel}>Cancel</button>
          <button type="button" className="primary" onClick={onConfirm}>Save to controller</button>
        </div>
      </div>
    </div>
  )
}
