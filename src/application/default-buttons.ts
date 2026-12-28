import {buildRequest, CMD_READ, CFG_SIZE} from '../domain/packet'
import type {ReportChannel} from './ports'
import {KEYCODES} from '../domain/record'

export const extraNames = ['PR','PL','L4','R4'] as const
export const passthrough = [0x2000000,0x4000000,0x200000,0x40000000] as const
export const choices = Object.entries(KEYCODES).filter(([n]) => Number(n)<=65535 && n!=='2' && n!=='4')
export type ExtraChange = {id: number; mask: number; before: number[]}

export function assignment(raw: number, index: number) {
  if (!raw || raw===passthrough[index]) return 'Unassigned'
  if (raw>65535) return 'Unknown (0x'+raw.toString(16)+')'
  return Object.entries(KEYCODES).filter(([n])=>Number(n)<65536 && (raw & Number(n))!==0).map(([,name])=>name).join(' + ')
}

// The optional firmware extension accepts one physical button per request.
// Every write returns the old state. A new read verifies the active mapping.
export async function defaultButtons(channel:ReportChannel, change?: ExtraChange, unified=false) {
  const exchange = async (write?:ExtraChange) => {
    const report = new Uint8Array(64)
    report.set([129,119,55,85,0,1])
    if (write) {
      const {id, mask, before}=write
      if (!Number.isInteger(id) || id<0 || id>=4 || !choices.some(([v])=>Number(v)===mask))
        throw new Error('Unsupported Default mapping.')
      const view=new DataView(report.buffer)
      report[4]=id+1
      view.setUint16(6,mask,true)
      view.setUint32(8,before[id] as number,true)
    }
    // An older firmware treats this as an ordinary 20-byte header read.
    const frame=unified ? buildRequest(CMD_READ,{sub:0x5537,total:CFG_SIZE,data:report.slice(4,24)}) : report
    return new Promise<number[]>((resolve,reject)=>{
      const off=channel.onReport(r=>{
        if(unified) {
          if(r.length!==64 || r[0]!==2 || r[1]!==4 || r[4]!==2 || r[5]!==0 || r[6]!==20) return
          const v=new DataView(r.buffer,r.byteOffset,r.byteLength)
          if(v.getUint32(18,true)!==0x33443255)return
          clearTimeout(timer)
          off()
          resolve(extraNames.map((_,i)=>v.getUint32(22+i*4,true)))
          return
        }
        if(r.length!==64 || r[0]!==2 || r[1]!==55 || r[2]!==85 || r[3]!==20 || r[4]!==0) return
        const view=new DataView(r.buffer,r.byteOffset,r.byteLength)
        clearTimeout(timer)
        off()
        resolve(extraNames.map((_,i)=>view.getUint32(5+i*4,true)))
      })
      const timer=setTimeout(()=>{
        off()
        reject(new Error('No reply from the Default extension. Check the controller firmware and XInput mode.'))
      },900)
      channel.send(frame).catch(e=>{clearTimeout(timer);off();reject(e)})
    })
  }
  const current=await exchange()
  if (!change) return current
  const {id,mask,before}=change
  if (before.length!==4 || current.some((v,i)=>v!==before[i]))
    throw new Error('Default changed. Read again before editing.')
  await exchange(change)
  const after=await exchange()
  if (after.some((v,i)=>v!==(i===id ? mask || passthrough[id] : before[i])))
    throw new Error('Could not verify Default. Read again before editing.')
  return after
}
